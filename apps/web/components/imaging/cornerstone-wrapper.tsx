"use client";

import * as React from "react";
import type { DicomTool } from "./dicom-toolbar";

interface CornerstoneWrapperProps {
  fileUrls: string[];
  onLoad?: (
    api: {
      setTool: (tool: DicomTool) => void;
      setInvert: (inverted: boolean) => void;
      setFrame: (frame: number) => void;
      play: () => void;
      pause: () => void;
      reset: () => void;
    },
    totalFrames: number
  ) => void;
  onFrameChange?: (frame: number) => void;
}

// Cornerstone module types (loaded dynamically)
type CornerstoneCore = typeof import("@cornerstonejs/core");
type CornerstoneTools = typeof import("@cornerstonejs/tools");

// Global initialization state to prevent re-initialization
let cornerstoneInitialized = false;
let initializationPromise: Promise<void> | null = null;
let globalToolsRegistered = false;

// Store modules globally after first load
let cornerstoneCore: CornerstoneCore | null = null;
let cornerstoneTools: CornerstoneTools | null = null;

async function initializeCornerstoneOnce(): Promise<{
  core: CornerstoneCore;
  tools: CornerstoneTools;
}> {
  // If already initialized, return cached modules
  if (cornerstoneInitialized && cornerstoneCore && cornerstoneTools) {
    return { core: cornerstoneCore, tools: cornerstoneTools };
  }

  // If initialization is in progress, wait for it
  if (initializationPromise) {
    await initializationPromise;
    if (cornerstoneCore && cornerstoneTools) {
      return { core: cornerstoneCore, tools: cornerstoneTools };
    }
  }

  // Start initialization
  initializationPromise = (async () => {
    try {
      console.log("[Cornerstone] Starting initialization...");

      // Dynamic imports
      cornerstoneCore = await import("@cornerstonejs/core");
      cornerstoneTools = await import("@cornerstonejs/tools");
      const cornerstoneDicomImageLoader = await import(
        "@cornerstonejs/dicom-image-loader"
      );

      console.log("[Cornerstone] Modules loaded, initializing core...");

      // Initialize cornerstone core with larger cache
      await cornerstoneCore.init();

      // Configure image cache size (500 MB default, increase for better performance)
      cornerstoneCore.cache.setMaxCacheSize(1024 * 1024 * 1024); // 1 GB cache

      console.log("[Cornerstone] Core initialized, initializing DICOM image loader...");

      // Initialize DICOM image loader with web workers for codec support
      // This will also initialize the JPEG2000, JPEG-LS, and other codecs
      try {
        await cornerstoneDicomImageLoader.init({
          maxWebWorkers: navigator.hardwareConcurrency || 4,
        });
        console.log("[Cornerstone] DICOM image loader initialized");
      } catch (loaderError) {
        // Log but don't fail - some codecs might not load but basic DICOM will still work
        console.warn("[Cornerstone] DICOM loader init warning:", loaderError);
      }

      // Initialize tools
      await cornerstoneTools.init();

      cornerstoneInitialized = true;
      console.log("[Cornerstone] Initialized successfully with web workers");
    } catch (error) {
      console.error("[Cornerstone] Initialization failed:", error);
      throw error;
    }
  })();

  await initializationPromise;

  if (!cornerstoneCore || !cornerstoneTools) {
    throw new Error("Failed to initialize Cornerstone modules");
  }

  return { core: cornerstoneCore, tools: cornerstoneTools };
}

export function CornerstoneWrapper({
  fileUrls,
  onLoad,
  onFrameChange,
}: CornerstoneWrapperProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [isLoaded, setIsLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [loadingProgress, setLoadingProgress] = React.useState(0);
  const [loadingStatus, setLoadingStatus] = React.useState<string>("Initializing...");

  const renderingEngineRef = React.useRef<InstanceType<
    CornerstoneCore["RenderingEngine"]
  > | null>(null);
  const viewportIdRef = React.useRef<string>(`viewport_${Math.random().toString(36).slice(2)}`);
  const renderingEngineIdRef = React.useRef<string>(`engine_${Math.random().toString(36).slice(2)}`);
  const imageIdsRef = React.useRef<string[]>([]);
  const currentFrameRef = React.useRef<number>(0);
  const playIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const isInvertedRef = React.useRef(false);
  const wheelCleanupRef = React.useRef<(() => void) | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toolGroupRef = React.useRef<any>(null);

  React.useEffect(() => {
    if (!containerRef.current || fileUrls.length === 0) return;

    let isMounted = true;

    async function setupViewer() {
      try {
        setLoadError(null);
        setLoadingProgress(0);
        setLoadingStatus("Initializing viewer...");

        // Initialize Cornerstone (only once globally)
        const { core, tools } = await initializeCornerstoneOnce();

        if (!isMounted || !containerRef.current) return;

        setLoadingStatus("Setting up viewport...");

        // Create rendering engine
        const renderingEngine = new core.RenderingEngine(renderingEngineIdRef.current);
        renderingEngineRef.current = renderingEngine;

        // Create viewport
        const viewportInput = {
          viewportId: viewportIdRef.current,
          type: core.Enums.ViewportType.STACK,
          element: containerRef.current,
          defaultOptions: {
            background: [0, 0, 0] as [number, number, number],
          },
        };

        renderingEngine.enableElement(viewportInput);

        // Prepare image IDs with wadouri scheme
        const imageIds = fileUrls.map((url) => {
          const absoluteUrl = url.startsWith("/")
            ? `${window.location.origin}${url}`
            : url;
          return `wadouri:${absoluteUrl}`;
        });
        imageIdsRef.current = imageIds;

        // Get viewport
        const viewport = renderingEngine.getViewport(
          viewportIdRef.current
        ) as InstanceType<typeof core.StackViewport>;

        // Check which images are already cached
        let cachedCount = 0;
        const uncachedImageIds: string[] = [];

        for (const imageId of imageIds) {
          const cachedImage = core.cache.getImageLoadObject(imageId);
          if (cachedImage) {
            cachedCount++;
          } else {
            uncachedImageIds.push(imageId);
          }
        }

        if (cachedCount > 0) {
          console.log(`[Cornerstone] ${cachedCount}/${imageIds.length} images already cached`);
          setLoadingProgress((cachedCount / imageIds.length) * 100);
        }

        // Load uncached images with progress tracking
        let loadedCount = cachedCount;
        const totalImages = imageIds.length;
        const failedImages: string[] = [];

        // For large studies, limit initial load and lazy load the rest
        const MAX_INITIAL_LOAD = 50;
        const imagesToLoadNow = uncachedImageIds.slice(0, MAX_INITIAL_LOAD);
        const remainingImages = uncachedImageIds.slice(MAX_INITIAL_LOAD);

        if (uncachedImageIds.length > MAX_INITIAL_LOAD) {
          setLoadingStatus(`Loading first ${MAX_INITIAL_LOAD} of ${uncachedImageIds.length} images...`);
        } else {
          setLoadingStatus(`Loading ${uncachedImageIds.length} images...`);
        }

        // Load initial batch in parallel (with concurrency limit to avoid overwhelming)
        const BATCH_SIZE = 6; // Load 6 images at a time in parallel
        const codecErrors: string[] = [];

        for (let i = 0; i < imagesToLoadNow.length; i += BATCH_SIZE) {
          if (!isMounted) return;

          const batch = imagesToLoadNow.slice(i, i + BATCH_SIZE);
          const results = await Promise.allSettled(
            batch.map((imageId) => core.imageLoader.loadAndCacheImage(imageId))
          );

          // Process results
          results.forEach((result, idx) => {
            const imageId = batch[idx];
            if (result.status === "rejected" && imageId) {
              const errorMsg = result.reason instanceof Error ? result.reason.message : String(result.reason);
              console.warn(`[Cornerstone] Failed to load image: ${imageId}`, errorMsg);
              failedImages.push(imageId);

              // Track codec-related errors
              if (errorMsg.includes("codec") || errorMsg.includes("decoder") ||
                  errorMsg.includes("JPEG2000") || errorMsg.includes("JPEG-LS") ||
                  errorMsg.includes("transfer syntax") || errorMsg.includes("compressed")) {
                if (!codecErrors.includes(errorMsg)) {
                  codecErrors.push(errorMsg);
                }
              }
            }
            loadedCount++;
          });

          if (isMounted) {
            setLoadingProgress((loadedCount / totalImages) * 100);
            setLoadingStatus(`Loading ${loadedCount}/${totalImages}...`);
          }
        }

        // Log codec errors summary if any
        if (codecErrors.length > 0) {
          console.error("[Cornerstone] Codec errors encountered:", codecErrors);
        }

        // Log if there are remaining images to lazy load
        if (remainingImages.length > 0) {
          console.log(`[Cornerstone] ${remainingImages.length} images will be lazy-loaded on scroll`);
        }

        if (!isMounted) return;

        // If all images failed, show error with more details
        if (failedImages.length === imageIds.length) {
          const hasCodecErrors = codecErrors.length > 0;
          const errorMessage = hasCodecErrors
            ? "Failed to load DICOM images. The files use a compressed format (like JPEG2000 or JPEG-LS) that may not be fully supported in this browser."
            : "Failed to load any DICOM images. The files may be corrupted or in an unsupported format.";
          setLoadError(errorMessage);
          return;
        }

        // Filter out failed images from the stack
        const validImageIds = imageIds.filter((id) => !failedImages.includes(id));

        if (validImageIds.length === 0) {
          setLoadError("No valid DICOM images could be loaded.");
          return;
        }

        // Set the stack on viewport
        setLoadingStatus("Rendering...");
        await viewport.setStack(validImageIds, 0);
        viewport.render();

        if (!isMounted) return;

        setIsLoaded(true);

        // Setup tools (only add if not already added)
        const toolGroupId = `toolGroup_${renderingEngineIdRef.current}`;

        try {
          // Register tools globally once (safe to call multiple times, but we track it)
          if (!globalToolsRegistered) {
            try { tools.addTool(tools.ZoomTool); } catch { /* already added */ }
            try { tools.addTool(tools.PanTool); } catch { /* already added */ }
            try { tools.addTool(tools.WindowLevelTool); } catch { /* already added */ }
            try { tools.addTool(tools.StackScrollTool); } catch { /* already added */ }
            globalToolsRegistered = true;
            console.log("[Cornerstone] Global tools registered");
          }

          // Destroy existing tool group if it exists (cleanup from previous mount)
          try {
            const existingGroup = tools.ToolGroupManager.getToolGroup(toolGroupId);
            if (existingGroup) {
              tools.ToolGroupManager.destroyToolGroup(toolGroupId);
            }
          } catch { /* ignore if doesn't exist */ }

          // Create new tool group for this viewport
          const toolGroup = tools.ToolGroupManager.createToolGroup(toolGroupId);

          if (toolGroup) {
            toolGroup.addTool(tools.ZoomTool.toolName);
            toolGroup.addTool(tools.PanTool.toolName);
            toolGroup.addTool(tools.WindowLevelTool.toolName);
            toolGroup.addTool(tools.StackScrollTool.toolName);
            toolGroup.addViewport(viewportIdRef.current, renderingEngineIdRef.current);
            toolGroupRef.current = toolGroup;
          }
        } catch (toolError) {
          console.warn("[Cornerstone] Tool setup warning:", toolError);
        }

        // Track which images have been loaded
        const loadedImageSet = new Set<string>(imagesToLoadNow.filter(id => !failedImages.includes(id)));

        // Lazy load an image if not already loaded
        const lazyLoadImage = async (imageId: string) => {
          if (loadedImageSet.has(imageId)) return true;
          try {
            await core.imageLoader.loadAndCacheImage(imageId);
            loadedImageSet.add(imageId);
            return true;
          } catch (err) {
            console.warn(`[Cornerstone] Lazy load failed: ${imageId}`, err);
            return false;
          }
        };

        // Add mouse wheel scrolling with lazy loading
        const handleWheel = async (event: WheelEvent) => {
          event.preventDefault();
          const delta = event.deltaY > 0 ? 1 : -1;
          const newIndex = Math.max(
            0,
            Math.min(validImageIds.length - 1, currentFrameRef.current + delta)
          );
          if (newIndex !== currentFrameRef.current) {
            // Lazy load the image if needed
            const targetImageId = validImageIds[newIndex];
            if (targetImageId && !loadedImageSet.has(targetImageId)) {
              await lazyLoadImage(targetImageId);
            }

            currentFrameRef.current = newIndex;
            const vp = renderingEngine.getViewport(
              viewportIdRef.current
            ) as InstanceType<typeof core.StackViewport>;
            if (vp) {
              vp.setImageIdIndex(newIndex);
              onFrameChange?.(newIndex);
            }

            // Prefetch adjacent images
            const prefetchIndices = [newIndex - 1, newIndex + 1, newIndex - 2, newIndex + 2];
            for (const idx of prefetchIndices) {
              if (idx >= 0 && idx < validImageIds.length) {
                const prefetchImageId = validImageIds[idx];
                if (prefetchImageId && !loadedImageSet.has(prefetchImageId)) {
                  lazyLoadImage(prefetchImageId); // Don't await, load in background
                }
              }
            }
          }
        };

        const containerEl = containerRef.current;
        containerEl.addEventListener("wheel", handleWheel, { passive: false });
        wheelCleanupRef.current = () => {
          containerEl.removeEventListener("wheel", handleWheel);
        };

        // Provide API to parent
        onLoad?.(
          {
            setTool: (tool: DicomTool) => {
              const toolGroup = toolGroupRef.current;
              if (!toolGroup) return;

              // Deactivate all tools first
              try {
                toolGroup.setToolPassive(tools.ZoomTool.toolName);
                toolGroup.setToolPassive(tools.PanTool.toolName);
                toolGroup.setToolPassive(tools.WindowLevelTool.toolName);
                toolGroup.setToolPassive(tools.StackScrollTool.toolName);
              } catch { /* ignore */ }

              if (!tool) return;

              try {
                switch (tool) {
                  case "zoom":
                    toolGroup.setToolActive(tools.ZoomTool.toolName, {
                      bindings: [{ mouseButton: 1 }],
                    });
                    break;
                  case "pan":
                    toolGroup.setToolActive(tools.PanTool.toolName, {
                      bindings: [{ mouseButton: 1 }],
                    });
                    break;
                  case "windowLevel":
                    toolGroup.setToolActive(tools.WindowLevelTool.toolName, {
                      bindings: [{ mouseButton: 1 }],
                    });
                    break;
                  case "scroll":
                    toolGroup.setToolActive(tools.StackScrollTool.toolName, {
                      bindings: [{ mouseButton: 1 }],
                    });
                    break;
                }
              } catch (e) {
                console.warn("[Cornerstone] Tool activation error:", e);
              }
            },
            setInvert: (inverted: boolean) => {
              isInvertedRef.current = inverted;
              const vp = renderingEngine.getViewport(
                viewportIdRef.current
              ) as InstanceType<typeof core.StackViewport>;
              if (vp) {
                vp.setProperties({ invert: inverted });
                vp.render();
              }
            },
            setFrame: async (frame: number) => {
              if (frame >= 0 && frame < validImageIds.length) {
                // Lazy load the target image if needed
                const targetImageId = validImageIds[frame];
                if (targetImageId && !loadedImageSet.has(targetImageId)) {
                  await lazyLoadImage(targetImageId);
                }

                currentFrameRef.current = frame;
                const vp = renderingEngine.getViewport(
                  viewportIdRef.current
                ) as InstanceType<typeof core.StackViewport>;
                if (vp) {
                  vp.setImageIdIndex(frame);
                  onFrameChange?.(frame);
                }
              }
            },
            play: () => {
              if (validImageIds.length <= 1) return;
              playIntervalRef.current = setInterval(async () => {
                const nextFrame = (currentFrameRef.current + 1) % validImageIds.length;

                // Lazy load if needed
                const targetImageId = validImageIds[nextFrame];
                if (targetImageId && !loadedImageSet.has(targetImageId)) {
                  await lazyLoadImage(targetImageId);
                }

                currentFrameRef.current = nextFrame;
                const vp = renderingEngine.getViewport(
                  viewportIdRef.current
                ) as InstanceType<typeof core.StackViewport>;
                if (vp) {
                  vp.setImageIdIndex(nextFrame);
                  onFrameChange?.(nextFrame);
                }
              }, 100);
            },
            pause: () => {
              if (playIntervalRef.current) {
                clearInterval(playIntervalRef.current);
                playIntervalRef.current = null;
              }
            },
            reset: () => {
              const vp = renderingEngine.getViewport(
                viewportIdRef.current
              ) as InstanceType<typeof core.StackViewport>;
              if (vp) {
                vp.resetCamera();
                vp.setProperties({ invert: false });
                vp.setImageIdIndex(0);
                vp.render();
              }
              currentFrameRef.current = 0;
              isInvertedRef.current = false;
              onFrameChange?.(0);
            },
          },
          validImageIds.length
        );

        // Show warning if some images failed
        if (failedImages.length > 0) {
          console.warn(`[Cornerstone] ${failedImages.length} images failed to load (possibly compressed formats)`);
        }
      } catch (error) {
        console.error("[Cornerstone] Setup error:", error);
        if (isMounted) {
          const errorMsg = error instanceof Error ? error.message : "Failed to initialize DICOM viewer";
          setLoadError(errorMsg);
        }
      }
    }

    setupViewer();

    return () => {
      isMounted = false;

      // Clean up play interval
      if (playIntervalRef.current) {
        clearInterval(playIntervalRef.current);
        playIntervalRef.current = null;
      }

      // Clean up wheel listener
      if (wheelCleanupRef.current) {
        wheelCleanupRef.current();
        wheelCleanupRef.current = null;
      }

      // Store IDs for cleanup (they might get reassigned)
      const toolGroupId = `toolGroup_${renderingEngineIdRef.current}`;

      // Clean up tool group first (before rendering engine)
      if (cornerstoneTools) {
        try {
          const existingGroup = cornerstoneTools.ToolGroupManager.getToolGroup(toolGroupId);
          if (existingGroup) {
            cornerstoneTools.ToolGroupManager.destroyToolGroup(toolGroupId);
          }
        } catch (e) {
          // Ignore - tool group might already be cleaned up
        }
      }
      toolGroupRef.current = null;

      // Clean up rendering engine
      if (renderingEngineRef.current) {
        try {
          renderingEngineRef.current.destroy();
        } catch (e) {
          // Ignore - engine might already be destroyed
        }
        renderingEngineRef.current = null;
      }
    };
  }, [fileUrls, onLoad, onFrameChange]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className="w-full h-full"
        style={{ minHeight: "400px" }}
      />
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80">
          <div className="text-center p-4 max-w-md">
            <p className="text-destructive font-medium">Error loading DICOM</p>
            <p className="text-sm text-muted-foreground mt-1">{loadError}</p>
            <p className="text-xs text-muted-foreground mt-3 space-y-1">
              <span className="block">Possible causes:</span>
              <span className="block">• Compressed DICOM format (JPEG2000, JPEG-LS)</span>
              <span className="block">• Browser codec support issue</span>
              <span className="block">• File corruption or unsupported transfer syntax</span>
            </p>
            <p className="text-xs text-muted-foreground/70 mt-3">
              Check browser console for detailed error information.
            </p>
          </div>
        </div>
      )}
      {!isLoaded && !loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          <div className="text-center">
            <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full mx-auto" />
            <p className="text-sm text-muted-foreground mt-4">
              {loadingStatus}
            </p>
            {loadingProgress > 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                {Math.round(loadingProgress)}%
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

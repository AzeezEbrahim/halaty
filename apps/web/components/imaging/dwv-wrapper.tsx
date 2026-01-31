"use client";

import * as React from "react";
import { App } from "dwv";
import type { DicomTool } from "./dicom-toolbar";

// DWV's TypeScript types are incomplete - define the runtime interface we actually use
interface DwvViewController {
  getNumberOfFrames?: () => number;
  getCurrentFrame?: () => number;
  setCurrentFrame?: (frame: number) => void;
  setWindowLevelPreset?: (preset: string) => void;
}

interface DwvWrapperProps {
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

export function DwvWrapper({ fileUrls, onLoad, onFrameChange }: DwvWrapperProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const appRef = React.useRef<App | null>(null);
  const [isLoaded, setIsLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const playIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  // Helper to get the view controller with proper typing
  const getViewController = React.useCallback((app: App): DwvViewController | null => {
    const viewLayer = app.getActiveLayerGroup()?.getActiveViewLayer();
    return viewLayer?.getViewController() as unknown as DwvViewController | null;
  }, []);

  React.useEffect(() => {
    if (!containerRef.current) return;

    // Create DWV app
    const app = new App();
    appRef.current = app;

    // Initialize the app - using type assertion as DWV's TypeScript types
    // require more properties than actually needed at runtime
    app.init({
      dataViewConfigs: {
        "*": [{ divId: "dwv-container" }],
      },
      tools: {
        ZoomAndPan: {},
        WindowLevel: {},
        Scroll: {},
      },
    } as unknown as Parameters<typeof app.init>[0]);

    // Set up event listeners
    app.addEventListener("loadstart", () => {
      setLoadError(null);
    });

    app.addEventListener("loadend", () => {
      setIsLoaded(true);

      // Get number of frames
      const vc = getViewController(app);
      const numberOfFrames = vc?.getNumberOfFrames?.() ?? 1;

      // Provide API to parent
      onLoad?.(
        {
          setTool: (tool: DicomTool) => {
            if (!tool) {
              // Deselect tool
              return;
            }
            switch (tool) {
              case "zoom":
              case "pan":
                app.setTool("ZoomAndPan");
                break;
              case "windowLevel":
                app.setTool("WindowLevel");
                break;
              case "scroll":
                app.setTool("Scroll");
                break;
            }
          },
          setInvert: (inverted: boolean) => {
            const viewController = getViewController(app);
            viewController?.setWindowLevelPreset?.(inverted ? "Invert" : "default");
          },
          setFrame: (frame: number) => {
            const viewController = getViewController(app);
            viewController?.setCurrentFrame?.(frame);
            onFrameChange?.(frame);
          },
          play: () => {
            const viewController = getViewController(app);
            if (viewController) {
              const numFrames = viewController.getNumberOfFrames?.() ?? 1;
              if (numFrames > 1) {
                playIntervalRef.current = setInterval(() => {
                  const current = viewController.getCurrentFrame?.() ?? 0;
                  const next = (current + 1) % numFrames;
                  viewController.setCurrentFrame?.(next);
                  onFrameChange?.(next);
                }, 100); // 10 FPS
              }
            }
          },
          pause: () => {
            if (playIntervalRef.current) {
              clearInterval(playIntervalRef.current);
              playIntervalRef.current = null;
            }
          },
          reset: () => {
            app.resetDisplay();
            const viewController = getViewController(app);
            viewController?.setCurrentFrame?.(0);
            onFrameChange?.(0);
          },
        },
        numberOfFrames
      );
    });

    app.addEventListener("error", (event: { error: Error }) => {
      console.error("DWV error:", event.error);
      setLoadError(event.error.message || "Failed to load DICOM file");
    });

    // Load files
    if (fileUrls.length > 0) {
      app.loadURLs(fileUrls);
    }

    return () => {
      // Cleanup
      if (playIntervalRef.current) {
        clearInterval(playIntervalRef.current);
      }
      app.reset();
      appRef.current = null;
    };
  }, [fileUrls, onLoad, onFrameChange, getViewController]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        id="dwv-container"
        className="w-full h-full"
        style={{ minHeight: "400px" }}
      />
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80">
          <div className="text-center p-4">
            <p className="text-destructive font-medium">Error loading DICOM</p>
            <p className="text-sm text-muted-foreground mt-1">{loadError}</p>
          </div>
        </div>
      )}
      {!isLoaded && !loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          <div className="text-center">
            <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full mx-auto" />
            <p className="text-sm text-muted-foreground mt-4">Loading DICOM...</p>
          </div>
        </div>
      )}
    </div>
  );
}

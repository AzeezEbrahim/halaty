"use client";

import * as React from "react";
import {
  IconLoader2,
  IconFileOff,
  IconDownload,
  IconExternalLink,
  IconZoomIn,
  IconZoomOut,
  IconZoomReset,
  IconMaximize,
  IconX,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { TransformWrapper, TransformComponent, useControls, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";

export interface BboxOverlay {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  page_width: number;
  page_height: number;
  page_number?: number;
}

interface DocumentViewerProps {
  signedUrl: string | null;
  fileName: string;
  fileFormat: string;
  className?: string;
  hideDownload?: boolean;
  showFullscreen?: boolean;
  imageDisplayMode?: "interactive" | "fit";
  bboxOverlays?: BboxOverlay[];
}

function ZoomControls() {
  const { zoomIn, zoomOut, resetTransform } = useControls();

  return (
    <div className="flex items-center gap-1 me-2">
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={() => zoomOut()}
        title="Zoom out"
      >
        <IconZoomOut className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={() => resetTransform()}
        title="Reset zoom"
      >
        <IconZoomReset className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={() => zoomIn()}
        title="Zoom in"
      >
        <IconZoomIn className="h-4 w-4" />
      </Button>
    </div>
  );
}

// ─── Image Viewer with auto-fit ─────────────────────────────────────────────

/**
 * Wraps react-zoom-pan-pinch so the image is fully visible on load.
 * After the image loads we compute a scale that fits the full image inside
 * the wrapper, then call centerView(scale) to show it entirely.
 */
function ImageViewer({
  signedUrl,
  fileName,
  imgRef,
  onLoad,
  onError,
  showFullscreen,
  isFullscreen,
  onFullscreen,
  hideDownload,
  bboxOverlays,
}: {
  signedUrl: string;
  fileName: string;
  imgRef: React.RefObject<HTMLImageElement | null>;
  onLoad: () => void;
  onError: () => void;
  showFullscreen?: boolean;
  isFullscreen?: boolean;
  onFullscreen?: () => void;
  hideDownload?: boolean;
  bboxOverlays?: BboxOverlay[];
}) {
  const transformRef = React.useRef<ReactZoomPanPinchRef>(null);

  // Ref to the outer container so we can measure available space reliably
  // (the library's wrapper has `width/height: fit-content` which may report
  // the image's own size instead of the available viewport size).
  const viewportRef = React.useRef<HTMLDivElement>(null);

  /** Compute scale that fits the full image inside the viewport, then center. */
  const fitImageToView = React.useCallback(() => {
    const img = imgRef.current;
    const viewport = viewportRef.current;
    if (!img || !viewport || !img.naturalWidth || !img.naturalHeight) return false;

    const wW = viewport.offsetWidth;
    const wH = viewport.offsetHeight;
    if (!wW || !wH) return false;

    const scale = Math.min(wW / img.naturalWidth, wH / img.naturalHeight);
    // Use the library's own centerView — it reads its internal wrapper/content
    // refs to compute the correct centered position.
    transformRef.current?.centerView(scale, 0);
    return true;
  }, [imgRef]);

  const imageLoaded = React.useRef(false);

  const handleImageLoad = React.useCallback(() => {
    imageLoaded.current = true;
    onLoad();
    // Retry fitting until the viewport has settled and the library is ready.
    // Double-rAF ensures React commit + browser layout have both completed.
    const tryFit = (retriesLeft: number) => {
      if (fitImageToView() || retriesLeft <= 0) return;
      requestAnimationFrame(() => tryFit(retriesLeft - 1));
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(() => tryFit(10));
    });
  }, [onLoad, fitImageToView]);

  // Re-fit when the viewport resizes (initial layout settle, window resize,
  // sidebar toggle, etc.) — but only after the image has loaded.
  React.useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (imageLoaded.current) fitImageToView();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitImageToView]);

  return (
    <TransformWrapper
      ref={transformRef}
      initialScale={1}
      minScale={0.1}
      maxScale={5}
      centerOnInit={false}
      wheel={{ step: 0.1 }}
      doubleClick={{ mode: "reset" }}
      panning={{ velocityDisabled: true }}
      alignmentAnimation={{ disabled: true }}
    >
      {/* Compact toolbar */}
      <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-3 py-1.5 shrink-0">
        <p className="text-xs font-medium truncate text-muted-foreground">{fileName}</p>
        <div className="flex items-center gap-1">
          <ZoomControls />
          {showFullscreen && !isFullscreen && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onFullscreen}
              title="Fullscreen"
            >
              <IconMaximize className="h-3.5 w-3.5" />
            </Button>
          )}
          {!hideDownload && (
            <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
              <a href={signedUrl} download={fileName}>
                <IconDownload className="h-3.5 w-3.5 sm:me-1" />
                <span className="hidden sm:inline">Download</span>
              </a>
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
            <a href={signedUrl} target="_blank" rel="noopener noreferrer">
              <IconExternalLink className="h-3.5 w-3.5 sm:me-1" />
              <span className="hidden sm:inline">Open</span>
            </a>
          </Button>
        </div>
      </div>
      <div ref={viewportRef} className="flex-1 min-h-0 relative overflow-hidden">
        <TransformComponent
          wrapperStyle={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            background: "rgb(23 23 23)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <div className="relative inline-block">
            <img
              ref={imgRef}
              src={signedUrl}
              alt={fileName}
              className="rounded shadow-lg"
              onLoad={handleImageLoad}
              onError={onError}
              draggable={false}
            />
            {bboxOverlays?.map((bbox, i) => (
              <div
                key={i}
                className="absolute border-2 border-red-500 bg-red-500/25 rounded-sm pointer-events-none animate-in fade-in duration-200"
                style={{
                  left: `${(bbox.x1 / bbox.page_width) * 100}%`,
                  top: `${(bbox.y1 / bbox.page_height) * 100}%`,
                  width: `${((bbox.x2 - bbox.x1) / bbox.page_width) * 100}%`,
                  height: `${((bbox.y2 - bbox.y1) / bbox.page_height) * 100}%`,
                }}
              />
            ))}
          </div>
        </TransformComponent>
      </div>
    </TransformWrapper>
  );
}

// ─── PDF Bbox Overlay (renders only the highlighted page on hover) ───────────

interface PdfBboxOverlayProps {
  signedUrl: string;
  bboxOverlays: BboxOverlay[];
}

/**
 * Floats on top of the PDF iframe. When bboxOverlays has items, renders only
 * the specific page(s) that contain bboxes as canvas, positioned to fill the
 * viewer. Renders nothing when bboxOverlays is empty.
 */
function PdfBboxOverlay({ signedUrl, bboxOverlays }: PdfBboxOverlayProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = React.useState(false);
  const [canvasSize, setCanvasSize] = React.useState<{ width: number; height: number } | null>(null);

  // Which page to render (use the first bbox's page)
  const targetPage = bboxOverlays[0]?.page_number ?? 0;

  // Render only the target page when bboxes change
  React.useEffect(() => {
    if (bboxOverlays.length === 0) {
      setRendered(false);
      setCanvasSize(null);
      return;
    }

    let cancelled = false;

    async function renderPage() {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const pdf = await pdfjsLib.getDocument(signedUrl).promise;
        if (cancelled) return;

        // pdfjs pages are 1-indexed
        const pageNum = Math.min(targetPage + 1, pdf.numPages);
        const page = await pdf.getPage(pageNum);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: 1 });
        const scale = 900 / viewport.width;
        const scaledViewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = scaledViewport.width;
        canvas.height = scaledViewport.height;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          canvas,
          viewport: scaledViewport,
        }).promise;

        if (!cancelled) {
          setCanvasSize({ width: scaledViewport.width, height: scaledViewport.height });
          setRendered(true);
        }
      } catch {
        // Silently fail — iframe is still showing the PDF
      }
    }

    renderPage();
    return () => { cancelled = true; };
  }, [signedUrl, targetPage, bboxOverlays.length]);

  if (bboxOverlays.length === 0) return null;

  // Scroll to the first bbox when overlay appears
  const containerRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!rendered || !canvasSize || !containerRef.current) return;
    const firstBbox = bboxOverlays.find((b) => (b.page_number ?? 0) === targetPage);
    if (!firstBbox) return;
    const container = containerRef.current;
    // Calculate the bbox vertical position relative to container
    const bboxTopRatio = firstBbox.y1 / firstBbox.page_height;
    const scrollTarget = bboxTopRatio * container.scrollHeight - container.clientHeight / 3;
    container.scrollTo({ top: Math.max(0, scrollTarget), behavior: "smooth" });
  }, [rendered, canvasSize, bboxOverlays, targetPage]);

  return (
    <div ref={containerRef} className="absolute inset-0 z-10 overflow-auto bg-black/80">
      <div className="flex min-h-full items-start justify-center p-4">
        <div className="relative inline-block">
          <canvas ref={canvasRef} className="rounded shadow-lg max-w-full" />
          {rendered && canvasSize && bboxOverlays
            .filter((b) => (b.page_number ?? 0) === targetPage)
            .map((bbox, i) => (
              <div
                key={i}
                className="absolute border-2 border-red-500 bg-red-500/25 rounded-sm pointer-events-none animate-in fade-in duration-200"
                style={{
                  left: `${(bbox.x1 / bbox.page_width) * 100}%`,
                  top: `${(bbox.y1 / bbox.page_height) * 100}%`,
                  width: `${((bbox.x2 - bbox.x1) / bbox.page_width) * 100}%`,
                  height: `${((bbox.y2 - bbox.y1) / bbox.page_height) * 100}%`,
                }}
              />
            ))}
        </div>
      </div>
    </div>
  );
}

// ─── Main DocumentViewer ────────────────────────────────────────────────────

export function DocumentViewer({
  signedUrl,
  fileName,
  fileFormat,
  className,
  hideDownload,
  showFullscreen = false,
  imageDisplayMode = "interactive",
  bboxOverlays,
}: DocumentViewerProps) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const imgRef = React.useRef<HTMLImageElement>(null);
  const isPdf = fileFormat.toLowerCase() === "pdf";

  // Reset transient viewer state when source changes.
  React.useEffect(() => {
    setHasError(false);
    setIsLoading(true);
  }, [signedUrl, fileFormat]);

  // ESC key to exit fullscreen
  React.useEffect(() => {
    if (!isFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [isFullscreen]);

  const handleLoad = React.useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleError = React.useCallback(() => {
    setIsLoading(false);
    setHasError(true);
  }, []);

  // Check if image is already loaded (cached) on source change
  React.useEffect(() => {
    if (isPdf) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalHeight !== 0) {
      setIsLoading(false);
    }
  }, [signedUrl, isPdf]);

  // PDF iframe fallback: onLoad can miss if iframe loads before React hydrates.
  // Clear loading state after a short timeout as the browser PDF viewer has its own spinner.
  React.useEffect(() => {
    if (!isPdf || !signedUrl) return;
    const timer = setTimeout(() => setIsLoading(false), 1500);
    return () => clearTimeout(timer);
  }, [isPdf, signedUrl]);

  if (!signedUrl) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border bg-muted/30 p-8 text-center",
          className
        )}
      >
        <IconFileOff className="h-12 w-12 text-muted-foreground" />
        <p className="mt-4 text-sm font-medium">Unable to load document</p>
        <p className="mt-1 text-xs text-muted-foreground">
          The document URL could not be generated.
        </p>
      </div>
    );
  }

  if (hasError) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border bg-muted/30 p-8 text-center",
          className
        )}
      >
        <IconFileOff className="h-12 w-12 text-muted-foreground" />
        <p className="mt-4 text-sm font-medium">Failed to load document</p>
        <p className="mt-1 text-xs text-muted-foreground">
          There was an error loading the document.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setHasError(false);
              setIsLoading(true);
            }}
          >
            Try Again
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={signedUrl} target="_blank" rel="noopener noreferrer">
              <IconExternalLink className="me-2 h-4 w-4" />
              Open in New Tab
            </a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden flex flex-col h-full",
        showFullscreen && isFullscreen
          ? "fixed inset-0 z-50 bg-background rounded-none border-none"
          : "rounded-lg border",
        className
      )}
    >
      {/* Fullscreen close button */}
      {showFullscreen && isFullscreen && (
        <div className="absolute top-3 end-3 z-30">
          <Button
            variant="secondary"
            size="icon"
            className="h-9 w-9 rounded-full shadow-lg"
            onClick={() => setIsFullscreen(false)}
          >
            <IconX className="h-5 w-5" />
          </Button>
        </div>
      )}

      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
          <div className="flex flex-col items-center gap-2">
            <IconLoader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading document...</p>
          </div>
        </div>
      )}

      {isPdf ? (
        <div className="flex-1 relative min-h-0">
          {/* Maximize button */}
          {showFullscreen && !isFullscreen && (
            <div className="absolute top-2 end-2 z-20">
              <Button
                variant="secondary"
                size="icon"
                className="h-8 w-8 rounded-full shadow-md opacity-70 hover:opacity-100 transition-opacity"
                onClick={() => setIsFullscreen(true)}
                title="Fullscreen"
              >
                <IconMaximize className="h-4 w-4" />
              </Button>
            </div>
          )}
          <iframe
            src={`${signedUrl}#view=FitH`}
            title={fileName}
            className="absolute inset-0 h-full w-full"
            onLoad={handleLoad}
            onError={handleError}
          />
          {/* Bbox overlay — renders only the highlighted page on hover */}
          {bboxOverlays && bboxOverlays.length > 0 && (
            <PdfBboxOverlay signedUrl={signedUrl} bboxOverlays={bboxOverlays} />
          )}
        </div>
      ) : imageDisplayMode === "fit" ? (
        <div className="flex-1 relative min-h-0 bg-black">
          {/* Maximize button */}
          {showFullscreen && !isFullscreen && (
            <div className="absolute top-2 end-2 z-20">
              <Button
                variant="secondary"
                size="icon"
                className="h-8 w-8 rounded-full shadow-md opacity-70 hover:opacity-100 transition-opacity"
                onClick={() => setIsFullscreen(true)}
                title="Fullscreen"
              >
                <IconMaximize className="h-4 w-4" />
              </Button>
            </div>
          )}

          {!hideDownload && (
            <div className="absolute bottom-3 end-3 z-20">
              <Button variant="secondary" size="sm" asChild>
                <a href={signedUrl} download={fileName}>
                  <IconDownload className="me-2 h-4 w-4" />
                  Download
                </a>
              </Button>
            </div>
          )}

          <img
            ref={imgRef}
            src={signedUrl}
            alt={fileName}
            className="absolute inset-0 m-auto rounded shadow-lg max-w-full max-h-full object-contain"
            onLoad={handleLoad}
            onError={handleError}
            draggable={false}
          />
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-col">
          <ImageViewer
            signedUrl={signedUrl}
            fileName={fileName}
            imgRef={imgRef}
            onLoad={handleLoad}
            onError={handleError}
            showFullscreen={showFullscreen}
            isFullscreen={isFullscreen}
            onFullscreen={() => setIsFullscreen(true)}
            hideDownload={hideDownload}
            bboxOverlays={bboxOverlays}
          />
        </div>
      )}
    </div>
  );
}

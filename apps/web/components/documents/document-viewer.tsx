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
import { TransformWrapper, TransformComponent, useControls } from "react-zoom-pan-pinch";

export interface BboxOverlay {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  page_width: number;
  page_height: number;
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

  const handleLoad = () => {
    setIsLoading(false);
  };

  const handleError = () => {
    setIsLoading(false);
    setHasError(true);
  };

  // Check if image is already loaded (cached) on source change
  React.useEffect(() => {
    if (isPdf) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalHeight !== 0) {
      setIsLoading(false);
    }
  }, [signedUrl, isPdf]);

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
        "relative overflow-hidden flex flex-col",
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
          <TransformWrapper
            initialScale={1}
            minScale={0.5}
            maxScale={5}
            centerOnInit
            wheel={{ step: 0.1 }}
            doubleClick={{ mode: "reset" }}
          >
            {/* Image Toolbar */}
            <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2">
              <p className="text-sm font-medium truncate">{fileName}</p>
              <div className="flex items-center gap-2">
                <ZoomControls />
                {showFullscreen && !isFullscreen && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setIsFullscreen(true)}
                    title="Fullscreen"
                  >
                    <IconMaximize className="h-4 w-4" />
                  </Button>
                )}
                {!hideDownload && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={signedUrl} download={fileName}>
                      <IconDownload className="h-4 w-4 sm:me-2" />
                      <span className="hidden sm:inline">Download</span>
                    </a>
                  </Button>
                )}
                <Button variant="outline" size="sm" asChild>
                  <a href={signedUrl} target="_blank" rel="noopener noreferrer">
                    <IconExternalLink className="h-4 w-4 sm:me-2" />
                    <span className="hidden sm:inline">Open</span>
                  </a>
                </Button>
              </div>
            </div>
            <TransformComponent
              wrapperClass="flex-1 !min-h-0"
              contentClass="!h-full !w-full"
              wrapperStyle={{
                width: "100%",
                background: "rgb(23 23 23)",
              }}
              contentStyle={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div className="relative inline-block">
                <img
                  ref={imgRef}
                  src={signedUrl}
                  alt={fileName}
                  className="rounded shadow-lg max-w-full max-h-full object-contain"
                  onLoad={handleLoad}
                  onError={handleError}
                  draggable={false}
                />
                {bboxOverlays?.map((bbox, i) => (
                  <div
                    key={i}
                    className="absolute border-2 border-primary/60 bg-primary/10 rounded-sm pointer-events-none animate-in fade-in duration-200"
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
          </TransformWrapper>
        </div>
      )}
    </div>
  );
}

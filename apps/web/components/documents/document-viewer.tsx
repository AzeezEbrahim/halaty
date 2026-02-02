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
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";

interface DocumentViewerProps {
  signedUrl: string | null;
  fileName: string;
  fileFormat: string;
  className?: string;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.05; // Smaller step for smoother scrolling

export function DocumentViewer({
  signedUrl,
  fileName,
  fileFormat,
  className,
}: DocumentViewerProps) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const handleLoad = () => {
    setIsLoading(false);
  };

  const handleError = () => {
    setIsLoading(false);
    setHasError(true);
  };

  const zoomIn = () => {
    setZoom((prev) => Math.min(prev + ZOOM_STEP, MAX_ZOOM));
  };

  const zoomOut = () => {
    setZoom((prev) => Math.max(prev - ZOOM_STEP, MIN_ZOOM));
  };

  const resetZoom = () => {
    setZoom(1);
  };

  // Handle mouse wheel zoom
  const handleWheel = React.useCallback((e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        setZoom((prev) => Math.min(prev + ZOOM_STEP, MAX_ZOOM));
      } else {
        setZoom((prev) => Math.max(prev - ZOOM_STEP, MIN_ZOOM));
      }
    }
  }, []);

  React.useEffect(() => {
    const container = containerRef.current;
    if (container && fileFormat !== "pdf") {
      container.addEventListener("wheel", handleWheel, { passive: false });
      return () => {
        container.removeEventListener("wheel", handleWheel);
      };
    }
  }, [handleWheel, fileFormat]);

  const isPdf = fileFormat.toLowerCase() === "pdf";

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
              <IconExternalLink className="mr-2 h-4 w-4" />
              Open in New Tab
            </a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("relative rounded-lg border overflow-hidden flex flex-col h-full", className)}>
      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
          <div className="flex flex-col items-center gap-2">
            <IconLoader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading document...</p>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2">
        <p className="text-sm font-medium truncate">{fileName}</p>
        <div className="flex items-center gap-2">
          {/* Zoom controls for images */}
          {!isPdf && (
            <div className="flex items-center gap-1 mr-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={zoomOut}
                disabled={zoom <= MIN_ZOOM}
                title="Zoom out"
              >
                <IconZoomOut className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 min-w-[60px] text-xs font-medium"
                onClick={resetZoom}
                title="Reset zoom"
              >
                {Math.round(zoom * 100)}%
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={zoomIn}
                disabled={zoom >= MAX_ZOOM}
                title="Zoom in"
              >
                <IconZoomIn className="h-4 w-4" />
              </Button>
            </div>
          )}
          <Button variant="outline" size="sm" asChild>
            <a href={signedUrl} download={fileName}>
              <IconDownload className="mr-2 h-4 w-4" />
              Download
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={signedUrl} target="_blank" rel="noopener noreferrer">
              <IconExternalLink className="mr-2 h-4 w-4" />
              Open
            </a>
          </Button>
        </div>
      </div>

      {/* Viewer content */}
      {isPdf ? (
        <div className="flex-1 relative min-h-0 bg-neutral-900">
          <iframe
            src={`${signedUrl}#toolbar=0&navpanes=0`}
            title={fileName}
            className="absolute inset-0 h-full w-full"
            onLoad={handleLoad}
            onError={handleError}
          />
        </div>
      ) : (
        <div
          ref={containerRef}
          className="flex-1 overflow-auto bg-neutral-900 relative min-h-0"
          style={{
            touchAction: "pan-x pan-y",
            cursor: zoom > 1 ? "grab" : "default",
          }}
        >
          <div className="flex items-center justify-center p-4 min-h-full">
            <img
              src={signedUrl}
              alt={fileName}
              className="rounded shadow-lg"
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: "center center",
                maxWidth: zoom <= 1 ? "100%" : "none",
                maxHeight: zoom <= 1 ? "100%" : "none",
                height: "auto",
                transition: "transform 0.15s ease-out",
              }}
              onLoad={handleLoad}
              onError={handleError}
              draggable={false}
            />
          </div>
        </div>
      )}
    </div>
  );
}

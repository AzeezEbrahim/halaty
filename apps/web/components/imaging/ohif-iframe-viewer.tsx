"use client";

import * as React from "react";
import { IconLoader2, IconAlertTriangle, IconRefresh, IconMaximize, IconX } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";

interface OhifIframeViewerProps {
  src: string;
  studyTitle: string;
  studyInstanceUid?: string;
  /** When true, the inline maximize button is hidden (parent controls it) */
  hideMaximizeButton?: boolean;
  /** Controlled fullscreen state from parent */
  fullscreen?: boolean;
  /** Called when fullscreen state changes */
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

const LOAD_TIMEOUT_MS = 30_000;

export function OhifIframeViewer({ src, studyTitle, studyInstanceUid, hideMaximizeButton, fullscreen, onFullscreenChange }: OhifIframeViewerProps) {
  const [status, setStatus] = React.useState<"loading" | "ready" | "error" | "timeout">("loading");
  const [retryCount, setRetryCount] = React.useState(0);
  const [internalFullscreen, setInternalFullscreen] = React.useState(false);
  // Defer iframe rendering until after hydration so the onLoad handler
  // is attached before the browser starts loading the iframe content.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => { setMounted(true); }, []);

  // Use controlled or internal fullscreen state
  const isFullscreen = fullscreen ?? internalFullscreen;
  const setIsFullscreen = (value: boolean) => {
    setInternalFullscreen(value);
    onFullscreenChange?.(value);
  };
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // ESC key to exit fullscreen
  React.useEffect(() => {
    if (!isFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
    };
  }, [isFullscreen]);

  // Trigger background re-indexing of DICOM metadata for this study.
  // Fire-and-forget — fixes ordering for future loads.
  React.useEffect(() => {
    if (!studyInstanceUid) return;
    fetch(`/api/dicomweb/reindex/${encodeURIComponent(studyInstanceUid)}`, {
      method: "POST",
    }).catch(() => {
      // Silent — re-indexing is best-effort
    });
  }, [studyInstanceUid]);

  React.useEffect(() => {
    setStatus("loading");
    timeoutRef.current = setTimeout(() => {
      setStatus((prev) => (prev === "loading" ? "timeout" : prev));
    }, LOAD_TIMEOUT_MS);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [src, retryCount]);

  const handleLoad = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setStatus("ready");
  };

  const handleError = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setStatus("error");
  };

  const retry = () => {
    setRetryCount((c) => c + 1);
  };

  // Lock page scroll while pointer is inside the viewer
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const lockScroll = () => {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    };
    const unlockScroll = () => {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
    };

    el.addEventListener("mouseenter", lockScroll);
    el.addEventListener("mouseleave", unlockScroll);

    return () => {
      el.removeEventListener("mouseenter", lockScroll);
      el.removeEventListener("mouseleave", unlockScroll);
      unlockScroll();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-black overscroll-contain"
          : "relative w-full h-full overscroll-contain"
      }
    >
      {/* Fullscreen close button */}
      {isFullscreen && (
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

      {/* Maximize button (hidden when parent controls it) */}
      {!isFullscreen && !hideMaximizeButton && status === "ready" && (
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

      {/* Loading overlay */}
      {status === "loading" && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3">
            <IconLoader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Loading viewer for {studyTitle}...</p>
          </div>
        </div>
      )}

      {/* Error state */}
      {status === "error" && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3 text-center">
            <IconAlertTriangle className="h-8 w-8 text-destructive" />
            <p className="text-sm text-muted-foreground">Failed to load the DICOM viewer.</p>
            <Button variant="outline" size="sm" onClick={retry}>
              <IconRefresh className="me-2 h-4 w-4" />
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Timeout state */}
      {status === "timeout" && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3 text-center">
            <IconAlertTriangle className="h-8 w-8 text-amber-500" />
            <p className="text-sm text-muted-foreground">
              The viewer is taking longer than expected to load.
            </p>
            <Button variant="outline" size="sm" onClick={retry}>
              <IconRefresh className="me-2 h-4 w-4" />
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Iframe - deferred until after mount to avoid hydration race;
          key includes retryCount so retry forces a fresh load */}
      {mounted && (
        <iframe
          key={`${src}-${retryCount}`}
          src={src}
          title={`DICOM Viewer — ${studyTitle}`}
          className="w-full h-full border-0"
          allow="fullscreen"
          onLoad={handleLoad}
          onError={handleError}
        />
      )}
    </div>
  );
}

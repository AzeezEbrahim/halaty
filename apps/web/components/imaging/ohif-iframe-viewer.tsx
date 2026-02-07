"use client";

import * as React from "react";
import { IconLoader2, IconAlertTriangle, IconRefresh } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";

interface OhifIframeViewerProps {
  src: string;
  studyTitle: string;
  studyInstanceUid?: string;
}

const LOAD_TIMEOUT_MS = 30_000;

export function OhifIframeViewer({ src, studyTitle, studyInstanceUid }: OhifIframeViewerProps) {
  const [status, setStatus] = React.useState<"loading" | "ready" | "error" | "timeout">("loading");
  const [retryCount, setRetryCount] = React.useState(0);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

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

  return (
    <div className="relative w-full min-h-[calc(100vh-200px)] px-2 pt-2">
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

      {/* Iframe - key includes retryCount so retry forces a fresh load */}
      <iframe
        key={`${src}-${retryCount}`}
        src={src}
        title={`DICOM Viewer — ${studyTitle}`}
        className="w-full h-full min-h-[calc(100vh-200px)] border-0"
        allow="fullscreen"
        onLoad={handleLoad}
        onError={handleError}
      />
    </div>
  );
}

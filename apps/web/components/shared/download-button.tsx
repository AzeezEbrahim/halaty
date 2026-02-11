"use client";

import * as React from "react";
import {
  IconDownload,
  IconLoader2,
  IconCircleCheckFilled,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";

type DownloadStatus = "idle" | "downloading" | "downloaded";

interface UseFileDownloadOptions {
  /** URL to download from */
  url: string;
  /** Filename for the downloaded file */
  filename: string;
  /** Callback when download completes */
  onComplete?: () => void;
  /** Callback on error */
  onError?: (error: Error) => void;
}

export function useFileDownload({
  url,
  filename,
  onComplete,
  onError,
}: UseFileDownloadOptions) {
  const [status, setStatus] = React.useState<DownloadStatus>("idle");
  const [progress, setProgress] = React.useState(0);

  const download = React.useCallback(async () => {
    if (status === "downloading") return;

    setStatus("downloading");
    setProgress(0);

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Download failed: ${response.status}`);

      const contentLength = response.headers.get("content-length");
      const total = contentLength ? parseInt(contentLength, 10) : 0;

      if (!response.body || !total) {
        // No streaming support or unknown size — download directly
        const blob = await response.blob();
        triggerDownload(blob, filename);
        setProgress(100);
        setStatus("downloaded");
        onComplete?.();
        resetAfterDelay();
        return;
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        setProgress(Math.round((received / total) * 100));
      }

      const blob = new Blob(chunks as BlobPart[]);
      triggerDownload(blob, filename);
      setProgress(100);
      setStatus("downloaded");
      onComplete?.();
      resetAfterDelay();
    } catch (err) {
      const error = err instanceof Error ? err : new Error("Download failed");
      onError?.(error);
      setStatus("idle");
      setProgress(0);
    }
  }, [url, filename, status, onComplete, onError]);

  const resetAfterDelay = () => {
    setTimeout(() => {
      setStatus("idle");
      setProgress(0);
    }, 2000);
  };

  return { status, progress, download };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Download Button ──

interface DownloadButtonProps {
  url: string;
  filename: string;
  label?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "icon";
  className?: string;
  onError?: (error: Error) => void;
}

export function DownloadButton({
  url,
  filename,
  label = "Download",
  variant = "default",
  size = "default",
  className,
  onError,
}: DownloadButtonProps) {
  const { status, progress, download } = useFileDownload({
    url,
    filename,
    onError,
  });

  const isIcon = size === "icon";

  return (
    <Button
      variant={variant}
      size={size}
      onClick={download}
      disabled={status === "downloading"}
      className={cn(
        "relative overflow-hidden select-none",
        status === "downloading" && "bg-primary/50 hover:bg-primary/50 text-primary-foreground",
        className
      )}
    >
      {status === "idle" && (
        <>
          <IconDownload className={cn("h-4 w-4", !isIcon && "me-2")} />
          {!isIcon && label}
        </>
      )}
      {status === "downloading" && (
        <span className="z-[5] flex items-center justify-center">
          <IconLoader2 className={cn("h-4 w-4 animate-spin", !isIcon && "me-2")} />
          {!isIcon && `${progress}%`}
        </span>
      )}
      {status === "downloaded" && (
        <>
          <IconCircleCheckFilled className={cn("h-4 w-4", !isIcon && "me-2")} />
          {!isIcon && "Done"}
        </>
      )}
      {status === "downloading" && (
        <div
          className="absolute bottom-0 left-0 z-[3] h-full bg-primary transition-all duration-200 ease-in-out"
          style={{ width: `${progress}%` }}
        />
      )}
    </Button>
  );
}

// ── Download Icon Button (for table rows / compact areas) ──

interface DownloadIconButtonProps {
  url: string;
  filename: string;
  className?: string;
  onError?: (error: Error) => void;
}

export function DownloadIconButton({
  url,
  filename,
  className,
  onError,
}: DownloadIconButtonProps) {
  const { status, progress, download } = useFileDownload({
    url,
    filename,
    onError,
  });

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={download}
      disabled={status === "downloading"}
      className={cn("h-8 w-8 relative overflow-hidden", className)}
    >
      {status === "idle" && <IconDownload className="h-4 w-4" />}
      {status === "downloading" && (
        <>
          <span className="z-[5] flex items-center justify-center">
            <IconLoader2 className="h-4 w-4 animate-spin" />
          </span>
          <div
            className="absolute bottom-0 left-0 z-[3] h-full bg-primary/20 transition-all duration-200 ease-in-out"
            style={{ width: `${progress}%` }}
          />
        </>
      )}
      {status === "downloaded" && (
        <IconCircleCheckFilled className="h-4 w-4 text-green-500" />
      )}
    </Button>
  );
}

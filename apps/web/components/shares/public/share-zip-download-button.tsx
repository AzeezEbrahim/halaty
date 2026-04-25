"use client";

import * as React from "react";
import {
  IconCircleCheckFilled,
  IconDownload,
  IconLoader2,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";

type ButtonStatus = "idle" | "preparing" | "downloading" | "done" | "error";

interface ShareZipDownloadButtonProps {
  shareToken: string;
  filename: string;
  password?: string | null;
  label?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "icon";
  className?: string;
}

interface CreateJobResponse {
  jobId: string;
  status: "pending" | "processing" | "completed" | "failed";
  progressPercent: number;
}

interface JobStatusResponse {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  progressPercent: number;
  error: string | null;
  filename: string | null;
  downloadReady: boolean;
  isExpired: boolean;
}

function parseErrorMessage(data: unknown, fallback: string): string {
  if (typeof data === "object" && data !== null && "error" in data) {
    const msg = (data as { error?: unknown }).error;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseFilenameFromDisposition(header: string | null): string | null {
  if (!header) return null;

  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const simpleMatch = header.match(/filename="?([^";]+)"?/i);
  return simpleMatch?.[1] || null;
}

export function ShareZipDownloadButton({
  shareToken,
  filename,
  password,
  label = "Download ZIP",
  variant = "default",
  size = "default",
  className,
}: ShareZipDownloadButtonProps) {
  const [status, setStatus] = React.useState<ButtonStatus>("idle");
  const [progress, setProgress] = React.useState(0);

  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const resetAfterDelay = React.useCallback((delayMs = 2000) => {
    window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setStatus("idle");
      setProgress(0);
    }, delayMs);
  }, []);

  const makeHeaders = React.useCallback(() => {
    const headers: HeadersInit = {};
    if (password) {
      headers["X-Share-Password"] = password;
    }
    return headers;
  }, [password]);

  const fetchJson = React.useCallback(
    async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
      const response = await fetch(input, {
        ...init,
        headers: {
          ...makeHeaders(),
          ...(init?.headers || {}),
        },
        cache: "no-store",
      });

      const data = (await response.json().catch(() => null)) as unknown;
      if (!response.ok) {
        throw new Error(parseErrorMessage(data, "Request failed"));
      }

      return data as T;
    },
    [makeHeaders]
  );

  const pollJobUntilComplete = React.useCallback(
    async (jobId: string): Promise<JobStatusResponse> => {
      for (;;) {
        const statusData = await fetchJson<JobStatusResponse>(
          `/api/share/${shareToken}/download-zip/jobs/${jobId}`
        );

        if (!isMountedRef.current) {
          throw new Error("Component unmounted");
        }

        setProgress((current) => {
          const next = Math.max(current, statusData.progressPercent || 0);
          return Math.min(100, next);
        });

        if (statusData.status === "completed" && statusData.downloadReady) {
          return statusData;
        }

        if (statusData.status === "failed") {
          throw new Error(statusData.error || "ZIP export failed");
        }

        if (statusData.isExpired) {
          throw new Error("ZIP export expired. Please try again.");
        }

        await sleep(1000);
      }
    },
    [fetchJson, shareToken]
  );

  const downloadCompletedFile = React.useCallback(
    async (jobId: string, fallbackFilename: string) => {
      const response = await fetch(`/api/share/${shareToken}/download-zip/jobs/${jobId}/file`, {
        method: "GET",
        headers: makeHeaders(),
        cache: "no-store",
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as unknown;
        throw new Error(parseErrorMessage(data, "Failed to download ZIP"));
      }

      const blob = await response.blob();
      const serverFilename = parseFilenameFromDisposition(
        response.headers.get("content-disposition")
      );

      triggerDownload(blob, serverFilename || fallbackFilename);
    },
    [makeHeaders, shareToken]
  );

  const start = React.useCallback(async () => {
    if (status === "preparing" || status === "downloading") return;

    try {
      setStatus("preparing");
      setProgress(0);

      const createData = await fetchJson<CreateJobResponse>(
        `/api/share/${shareToken}/download-zip/jobs`,
        { method: "POST" }
      );

      setProgress(Math.max(1, createData.progressPercent || 0));

      const completed = await pollJobUntilComplete(createData.jobId);

      if (!isMountedRef.current) return;

      setProgress(100);
      setStatus("downloading");

      await downloadCompletedFile(createData.jobId, completed.filename || filename);

      if (!isMountedRef.current) return;
      setStatus("done");
      resetAfterDelay();
    } catch (error) {
      if (!isMountedRef.current) return;
      console.error("[ShareExport] Download failed:", error);
      setStatus("error");
      resetAfterDelay();
    }
  }, [
    downloadCompletedFile,
    fetchJson,
    filename,
    pollJobUntilComplete,
    resetAfterDelay,
    shareToken,
    status,
  ]);

  const isIcon = size === "icon";

  return (
    <Button
      variant={variant}
      size={size}
      onClick={start}
      disabled={status === "preparing" || status === "downloading"}
      className={cn(
        "relative overflow-hidden select-none",
        status === "preparing" && "bg-primary/50 hover:bg-primary/50 text-primary-foreground",
        className
      )}
    >
      {status === "idle" && (
        <>
          <IconDownload className={cn("h-4 w-4", !isIcon && "sm:me-2")} />
          {!isIcon && <span className="hidden sm:inline">{label}</span>}
        </>
      )}

      {status === "preparing" && (
        <span className="z-[5] flex items-center justify-center">
          <IconLoader2 className={cn("h-4 w-4 animate-spin", !isIcon && "sm:me-2")} />
          {!isIcon && <span className="hidden sm:inline">{`${progress}%`}</span>}
        </span>
      )}

      {status === "downloading" && (
        <span className="z-[5] flex items-center justify-center">
          <IconLoader2 className={cn("h-4 w-4 animate-spin", !isIcon && "sm:me-2")} />
          {!isIcon && <span className="hidden sm:inline">Downloading...</span>}
        </span>
      )}

      {status === "done" && (
        <>
          <IconCircleCheckFilled className={cn("h-4 w-4", !isIcon && "sm:me-2")} />
          {!isIcon && <span className="hidden sm:inline">Done</span>}
        </>
      )}

      {status === "error" && (
        <>
          <IconX className={cn("h-4 w-4", !isIcon && "sm:me-2")} />
          {!isIcon && <span className="hidden sm:inline">Retry</span>}
        </>
      )}

      {status === "preparing" && (
        <div
          className="absolute bottom-0 left-0 z-[3] h-full bg-primary transition-all duration-200 ease-in-out"
          style={{ width: `${progress}%` }}
        />
      )}
    </Button>
  );
}

"use client";

import * as React from "react";
import { cn } from "@workspace/ui/lib/utils";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface PdfThumbnailProps {
  url: string;
  alt?: string;
  className?: string;
  onLoad?: () => void;
  onError?: () => void;
}

/**
 * Renders a thumbnail of the first page of a PDF using pdfjs-dist.
 * Renders page 1 to an off-screen canvas, then converts to a data URL
 * so the resulting <img> supports object-fit: cover properly.
 */
export function PdfThumbnail({ url, alt = "PDF preview", className, onLoad, onError }: PdfThumbnailProps) {
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [dataUrl, setDataUrl] = React.useState<string | null>(null);
  const onLoadRef = React.useRef(onLoad);
  const onErrorRef = React.useRef(onError);
  onLoadRef.current = onLoad;
  onErrorRef.current = onError;

  React.useEffect(() => {
    let cancelled = false;

    async function renderPdf() {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const pdf = await pdfjsLib.getDocument(url).promise;
        if (cancelled) return;

        const page = await pdf.getPage(1);
        if (cancelled) return;

        // Render to an off-screen canvas
        const viewport = page.getViewport({ scale: 1 });
        const targetWidth = 400;
        const scale = targetWidth / viewport.width;
        const scaledViewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = scaledViewport.width;
        canvas.height = scaledViewport.height;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // White background for PDFs with transparency
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, canvas, viewport: scaledViewport }).promise;
        if (cancelled) return;

        setDataUrl(canvas.toDataURL("image/png"));
        setStatus("ready");
        onLoadRef.current?.();
      } catch {
        if (!cancelled) {
          setStatus("error");
          onErrorRef.current?.();
        }
      }
    }

    renderPdf();
    return () => { cancelled = true; };
  }, [url]);

  if (status === "error") {
    return null; // Let the parent fallback icon show
  }

  return (
    <>
      {status === "loading" && (
        <div className={cn("flex flex-col items-center justify-center gap-2", className)}>
          <FileTypeIcon type="document" format="pdf" size="lg" className="animate-pulse" />
        </div>
      )}
      {status === "ready" && dataUrl && (
        <img
          src={dataUrl}
          alt={alt}
          className={cn("w-full h-full object-contain object-top", className)}
        />
      )}
    </>
  );
}

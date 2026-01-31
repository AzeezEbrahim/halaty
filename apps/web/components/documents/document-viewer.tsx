"use client";

import * as React from "react";
import { IconLoader2, IconFileOff, IconDownload, IconExternalLink } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";

interface DocumentViewerProps {
  signedUrl: string | null;
  fileName: string;
  fileFormat: "pdf" | "jpg" | "png";
  className?: string;
}

export function DocumentViewer({
  signedUrl,
  fileName,
  fileFormat,
  className,
}: DocumentViewerProps) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);

  const handleLoad = () => {
    setIsLoading(false);
  };

  const handleError = () => {
    setIsLoading(false);
    setHasError(true);
  };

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
    <div className={cn("relative rounded-lg border overflow-hidden", className)}>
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
      <div className="relative aspect-[3/4] w-full bg-muted/10">
        {fileFormat === "pdf" ? (
          <iframe
            src={`${signedUrl}#toolbar=0&navpanes=0`}
            title={fileName}
            className="absolute inset-0 h-full w-full"
            onLoad={handleLoad}
            onError={handleError}
          />
        ) : (
          <img
            src={signedUrl}
            alt={fileName}
            className="absolute inset-0 h-full w-full object-contain p-4"
            onLoad={handleLoad}
            onError={handleError}
          />
        )}
      </div>
    </div>
  );
}

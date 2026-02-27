"use client";

import { DocumentViewer } from "@/components/documents/document-viewer";
import { useBboxHighlight } from "./bbox-context";

interface DocumentViewerWithBboxProps {
  signedUrl: string | null;
  fileName: string;
  fileFormat: string;
  className?: string;
}

export function DocumentViewerWithBbox(props: DocumentViewerWithBboxProps) {
  const { hoveredBboxes } = useBboxHighlight();

  return (
    <DocumentViewer
      {...props}
      bboxOverlays={hoveredBboxes}
    />
  );
}

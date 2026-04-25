"use client";

import * as React from "react";
import { IconLink } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@workspace/ui/components/tooltip";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface Document {
  id: string;
  title: string;
  filePath: string | null;
  fileFormat: string;
  documentDate: string | null;
  hospitalName: string | null;
  doctorName: string | null;
  thumbnailPath: string | null;
  contextNotes: string | null;
  linkedStudyTitle?: string | null;
}

interface BboxOverlay {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  page_width: number;
  page_height: number;
  page_number?: number;
}

interface DocumentsSectionProps {
  documents: Document[];
  /** Controlled selected doc id. Falls back to internal state when omitted. */
  selectedDocId?: string;
  onSelectDoc?: (id: string) => void;
  /** Bboxes to draw on top of the active doc — empty array hides the overlay. */
  bboxOverlays?: BboxOverlay[];
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DocumentsSection({
  documents,
  selectedDocId: controlledDocId,
  onSelectDoc,
  bboxOverlays,
}: DocumentsSectionProps) {
  const [internalDocId, setInternalDocId] = React.useState<string>(
    documents[0]?.id ?? "",
  );
  const selectedDocId = controlledDocId ?? internalDocId;
  const handleSelect = React.useCallback(
    (id: string) => {
      if (onSelectDoc) onSelectDoc(id);
      else setInternalDocId(id);
    },
    [onSelectDoc],
  );

  const selectedDoc = documents.find((d) => d.id === selectedDocId);

  return (
    <div id="documents-section" className="rounded-lg border bg-card">
      <div className="p-6">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Left: Document list (narrow sidebar) */}
          <div className="lg:w-64 flex-shrink-0 order-1 lg:order-1">
            <div className="space-y-1.5 max-h-72 lg:max-h-[640px] overflow-y-auto">
              {documents.map((doc) => {
                const isSelected = selectedDocId === doc.id;

                return (
                  <Tooltip key={doc.id}>
                    <TooltipTrigger asChild>
                      <button
                        data-doc-id={doc.id}
                        onClick={() => handleSelect(doc.id)}
                        className={cn(
                          "w-full rounded-lg text-start transition-colors p-2.5",
                          isSelected
                            ? "bg-primary/10 text-foreground"
                            : "hover:bg-muted text-muted-foreground"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          {doc.thumbnailPath ? (
                            <img
                              src={doc.thumbnailPath}
                              alt=""
                              className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
                            />
                          ) : (
                            <FileTypeIcon type="document" format={doc.fileFormat} size="sm" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{doc.title}</p>
                            <p className={cn(
                              "text-xs mt-0.5",
                              isSelected ? "text-foreground/60" : "text-muted-foreground"
                            )}>
                              {doc.documentDate ? formatDate(doc.documentDate) : doc.fileFormat.toUpperCase()}
                            </p>
                            {doc.linkedStudyTitle && (
                              <div className="flex items-center gap-1 mt-0.5">
                                <IconLink className="w-3 h-3 text-primary flex-shrink-0" />
                                <span className="text-[10px] text-primary font-medium">Linked</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </TooltipTrigger>
                    {doc.linkedStudyTitle && (
                      <TooltipContent side="right" className="max-w-64">
                        <div className="flex items-center gap-1.5">
                          <IconLink className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>Linked to: <strong>{doc.linkedStudyTitle}</strong></span>
                        </div>
                      </TooltipContent>
                    )}
                  </Tooltip>
                );
              })}
            </div>
          </div>

          {/* Right: Interactive document viewer */}
          <div className="flex-1 min-w-0 order-2 lg:order-2">
            {selectedDoc ? (
              <div className="space-y-3">
                {/* Interactive viewer — no download button */}
                <div className="h-[400px] lg:h-[600px]">
                  <DocumentViewer
                    signedUrl={selectedDoc.filePath}
                    fileName={`${selectedDoc.title}.${selectedDoc.fileFormat}`}
                    fileFormat={selectedDoc.fileFormat}
                    className="h-full"
                    hideDownload
                    bboxOverlays={bboxOverlays}
                  />
                </div>

                {/* Document metadata */}
                <div className="flex flex-wrap items-center gap-5 text-base">
                  {selectedDoc.hospitalName && (
                    <div>
                      <span className="text-muted-foreground">Hospital: </span>
                      <span className="font-medium">{selectedDoc.hospitalName}</span>
                    </div>
                  )}
                  {selectedDoc.doctorName && (
                    <div>
                      <span className="text-muted-foreground">Doctor: </span>
                      <span className="font-medium">{selectedDoc.doctorName}</span>
                    </div>
                  )}
                  {selectedDoc.documentDate && (
                    <div>
                      <span className="text-muted-foreground">Date: </span>
                      <span className="font-medium">{formatDate(selectedDoc.documentDate)}</span>
                    </div>
                  )}
                  {selectedDoc.linkedStudyTitle && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10">
                      <IconLink className="w-4 h-4 text-primary" />
                      <span className="text-primary text-sm font-medium">
                        Linked to: {selectedDoc.linkedStudyTitle}
                      </span>
                    </div>
                  )}
                </div>

                {selectedDoc.contextNotes && (
                  <div className="p-3 bg-muted/50 rounded-lg">
                    <p className="text-sm text-muted-foreground mb-1">Notes</p>
                    <p className="text-sm">{selectedDoc.contextNotes}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                Select a document to preview
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

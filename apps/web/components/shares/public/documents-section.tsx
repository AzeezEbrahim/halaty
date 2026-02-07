"use client";

import * as React from "react";
import {
  IconFileText,
  IconDownload,
  IconEye,
  IconFile,
  IconFileTypePdf,
  IconPhoto,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";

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
}

interface DocumentsSectionProps {
  documents: Document[];
}

// Get file icon based on format
function getFileIcon(format: string) {
  const lower = format.toLowerCase();
  if (lower === "pdf") return IconFileTypePdf;
  if (["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(lower)) return IconPhoto;
  return IconFile;
}

// Format date
function formatDate(dateString: string | null): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DocumentsSection({ documents }: DocumentsSectionProps) {
  const [selectedDocument, setSelectedDocument] = React.useState<Document | null>(null);
  const [showPreview, setShowPreview] = React.useState(false);

  function handleView(doc: Document) {
    setSelectedDocument(doc);
    setShowPreview(true);
  }

  function handleDownload(doc: Document) {
    if (!doc.filePath) return;
    // Create a link and trigger download
    const link = document.createElement("a");
    link.href = doc.filePath;
    link.download = `${doc.title}.${doc.fileFormat}`;
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function _closePreview() {
    setShowPreview(false);
    setSelectedDocument(null);
  }

  return (
    <section className="rounded-lg border bg-card">
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <IconFileText className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Medical Documents</h2>
          </div>
          <span className="text-sm text-muted-foreground">
            {documents.length} {documents.length === 1 ? "document" : "documents"}
          </span>
        </div>

        {/* Document Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => {
            const FileIcon = getFileIcon(doc.fileFormat);

            return (
              <div
                key={doc.id}
                className="group rounded-lg border bg-background hover:border-muted-foreground/50 transition-colors"
              >
                {/* Thumbnail / Icon */}
                <div className="aspect-[4/3] bg-muted rounded-t-lg flex items-center justify-center relative overflow-hidden">
                  {doc.thumbnailPath ? (
                    <img
                      src={doc.thumbnailPath}
                      alt={doc.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FileIcon className="w-12 h-12 text-muted-foreground" />
                  )}

                  {/* Hover Actions */}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleView(doc)}
                    >
                      <IconEye className="w-4 h-4" />
                    </Button>
                    {doc.filePath && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleDownload(doc)}
                      >
                        <IconDownload className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Info */}
                <div className="p-3">
                  <p className="font-medium truncate" title={doc.title}>
                    {doc.title}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                    <span className="uppercase text-xs font-medium bg-muted px-1.5 py-0.5 rounded">
                      {doc.fileFormat}
                    </span>
                    {doc.documentDate && (
                      <span>{formatDate(doc.documentDate)}</span>
                    )}
                  </div>
                  {(doc.hospitalName || doc.doctorName) && (
                    <p className="text-sm text-muted-foreground mt-1 truncate">
                      {doc.hospitalName}
                      {doc.hospitalName && doc.doctorName && " - "}
                      {doc.doctorName}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Document Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-4xl max-h-[90vh] p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b">
            <div className="flex items-center justify-between">
              <DialogTitle>{selectedDocument?.title}</DialogTitle>
              <div className="flex items-center gap-2">
                {selectedDocument?.filePath && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownload(selectedDocument)}
                  >
                    <IconDownload className="w-4 h-4 me-2" />
                    Download
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          {selectedDocument && (
            <div className="flex-1 overflow-auto">
              {/* Document Preview */}
              <div className="p-4">
                {!selectedDocument.filePath ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <IconFile className="w-16 h-16 text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">
                      Unable to load document preview.
                    </p>
                  </div>
                ) : selectedDocument.fileFormat.toLowerCase() === "pdf" ? (
                  <iframe
                    src={`${selectedDocument.filePath}#toolbar=0`}
                    className="w-full h-[60vh] rounded-lg border"
                    title={selectedDocument.title}
                  />
                ) : ["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(
                    selectedDocument.fileFormat.toLowerCase()
                  ) ? (
                  <img
                    src={selectedDocument.filePath}
                    alt={selectedDocument.title}
                    className="max-w-full max-h-[60vh] mx-auto rounded-lg"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <IconFile className="w-16 h-16 text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">
                      Preview not available for this file type.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() => handleDownload(selectedDocument)}
                    >
                      <IconDownload className="w-4 h-4 me-2" />
                      Download to view
                    </Button>
                  </div>
                )}
              </div>

              {/* Document Info */}
              <div className="p-4 border-t space-y-3">
                {selectedDocument.documentDate && (
                  <div>
                    <p className="text-sm text-muted-foreground">Document Date</p>
                    <p className="font-medium">{formatDate(selectedDocument.documentDate)}</p>
                  </div>
                )}
                {selectedDocument.hospitalName && (
                  <div>
                    <p className="text-sm text-muted-foreground">Hospital/Facility</p>
                    <p className="font-medium">{selectedDocument.hospitalName}</p>
                  </div>
                )}
                {selectedDocument.doctorName && (
                  <div>
                    <p className="text-sm text-muted-foreground">Doctor</p>
                    <p className="font-medium">{selectedDocument.doctorName}</p>
                  </div>
                )}
                {selectedDocument.contextNotes && (
                  <div>
                    <p className="text-sm text-muted-foreground">Notes</p>
                    <p>{selectedDocument.contextNotes}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

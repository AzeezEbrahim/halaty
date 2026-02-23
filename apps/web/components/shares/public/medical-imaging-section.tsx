"use client";

import * as React from "react";
import { IconRadioactive, IconAlertCircle, IconMaximize, IconFileText } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { OhifIframeViewer } from "@/components/imaging/ohif-iframe-viewer";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface ImagingStudy {
  id: string;
  title: string;
  modality: string;
  studyDate: string | null;
  bodyPart: string | null;
  folderPath: string;
  studyInstanceUid: string;
  aiSummary: string | null;
  itemId: string;
  contextNotes: string | null;
  includeAiSummary: boolean;
}

interface LinkedDocument {
  id: string;
  title: string;
  filePath: string | null;
  fileFormat: string;
  documentDate: string | null;
  hospitalName: string | null;
  doctorName: string | null;
  thumbnailPath: string | null;
}

interface CaseStudyItem {
  id: string;
  document: LinkedDocument | null;
  contextNotes: string | null;
  linkedImagingItemId: string | null;
}

interface MedicalImagingSectionProps {
  studies: ImagingStudy[];
  linkedDocsByImagingItemId: Map<string, CaseStudyItem[]>;
  allItems: CaseStudyItem[];
  shareToken: string;
}

const MODALITY_LABELS: Record<string, string> = {
  CT: "CT Scan",
  MR: "MRI",
  US: "Ultrasound",
  XR: "X-Ray",
  CR: "Computed Radiography",
  DX: "Digital Radiography",
  MG: "Mammography",
  NM: "Nuclear Medicine",
  PT: "PET Scan",
  RF: "Fluoroscopy",
  OTHER: "Other",
};

function formatDate(dateString: string | null): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getModalityLabel(modality: string): string {
  return MODALITY_LABELS[modality] || modality;
}

export function MedicalImagingSection({
  studies,
  linkedDocsByImagingItemId,
  shareToken,
}: MedicalImagingSectionProps) {
  const [selectedStudyId, setSelectedStudyId] = React.useState<string>(
    studies[0]?.id ?? ""
  );
  const [selectedLinkedDocId, setSelectedLinkedDocId] = React.useState<string | null>(null);
  const [isViewerFullscreen, setIsViewerFullscreen] = React.useState(false);

  const selectedStudy = studies.find((s) => s.id === selectedStudyId);

  // Get linked documents for the selected study
  const linkedItems = selectedStudy
    ? linkedDocsByImagingItemId.get(selectedStudy.itemId) || []
    : [];
  const linkedDocs = linkedItems
    .filter((item) => item.document !== null)
    .map((item) => item.document!);

  const hasLinkedDocs = linkedDocs.length > 0;

  // Auto-select first linked doc when study changes
  React.useEffect(() => {
    if (linkedDocs.length > 0) {
      setSelectedLinkedDocId(linkedDocs[0]!.id);
    } else {
      setSelectedLinkedDocId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStudyId]);

  const activeLinkedDoc = linkedDocs.find((d) => d.id === selectedLinkedDocId) || linkedDocs[0] || null;

  // Build OHIF viewer URL for the selected study
  const ohifSrc = selectedStudy
    ? `/ohif/viewer?StudyInstanceUIDs=${encodeURIComponent(
        selectedStudy.studyInstanceUid
      )}&configUrl=${encodeURIComponent(
        `/api/share/${shareToken}/dicomweb/config`
      )}`
    : "";

  return (
    <section className="space-y-3">
      {/* Section header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <IconRadioactive className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Medical Imaging</h2>
        </div>
        <span className="text-sm text-muted-foreground">
          {studies.length} {studies.length === 1 ? "study" : "studies"}
        </span>
      </div>

      {/* Main content: Viewer + Linked Document side by side */}
      {selectedStudy && (
        <div className={cn(
          "flex flex-col gap-4",
          hasLinkedDocs ? "lg:flex-row" : ""
        )}>
          {/* Left: Medical Image Viewer */}
          <div className={cn(
            "rounded-lg border bg-card overflow-hidden",
            hasLinkedDocs ? "lg:flex-[3] lg:min-w-0" : "w-full"
          )}>
            {/* Viewer header */}
            <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm">Medical Image Viewer</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                  {getModalityLabel(selectedStudy.modality)}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setIsViewerFullscreen(true)}
                title="Fullscreen"
              >
                <IconMaximize className="h-4 w-4" />
              </Button>
            </div>

            {/* Viewer disclaimer */}
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800">
              <IconAlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <p className="text-xs text-amber-800 dark:text-amber-300">
                For reference only — not FDA-cleared or CE-marked for diagnosis. Download the DICOM files and use your trusted certified viewer for clinical decisions.
              </p>
            </div>

            {/* OHIF Viewer iframe */}
            <div className="bg-black h-[400px] lg:h-[600px]">
              <OhifIframeViewer
                key={selectedStudy.studyInstanceUid}
                src={ohifSrc}
                studyTitle={selectedStudy.title}
                studyInstanceUid={selectedStudy.studyInstanceUid}
                hideMaximizeButton
                fullscreen={isViewerFullscreen}
                onFullscreenChange={setIsViewerFullscreen}
              />
            </div>

            {/* Study info bar */}
            <div className="px-4 py-2 border-t text-sm text-muted-foreground">
              {selectedStudy.title}
              {selectedStudy.bodyPart && ` \u2022 ${selectedStudy.bodyPart}`}
              <span className="ms-3">{formatDate(selectedStudy.studyDate)}</span>
            </div>
          </div>

          {/* Mobile: Link to scroll to documents section */}
          {hasLinkedDocs && activeLinkedDoc && (
            <button
              className="lg:hidden flex items-center gap-3 px-4 py-3 rounded-lg border bg-card text-sm font-medium hover:bg-accent transition-colors w-full text-start"
              onClick={() => {
                const section = document.getElementById("documents-section");
                if (section) {
                  section.scrollIntoView({ behavior: "smooth" });
                  setTimeout(() => {
                    const docBtn = section.querySelector(`[data-doc-id="${activeLinkedDoc.id}"]`);
                    if (docBtn instanceof HTMLElement) docBtn.click();
                  }, 500);
                }
              }}
            >
              <IconFileText className="h-5 w-5 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-primary">View Linked Report</p>
                <p className="text-xs text-muted-foreground truncate">{activeLinkedDoc.title}</p>
              </div>
            </button>
          )}

          {/* Right: Linked Document (Report) — desktop only */}
          {hasLinkedDocs && activeLinkedDoc && (
            <div className="hidden lg:flex rounded-lg border bg-card overflow-hidden lg:flex-[2] lg:min-w-0 flex-col">
              {/* Document header with report label */}
              <div className="flex items-center gap-2 px-4 py-3 border-b bg-muted/30">
                <span className="font-medium text-sm">Report</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted font-medium uppercase">
                  {activeLinkedDoc.fileFormat}
                </span>
              </div>

              {/* Interactive document viewer — no download button */}
              <div className="flex-1 min-h-0" style={{ height: "600px" }}>
                <DocumentViewer
                  key={`${activeLinkedDoc.id}-${activeLinkedDoc.fileFormat}`}
                  signedUrl={activeLinkedDoc.filePath}
                  fileName={`${activeLinkedDoc.title}.${activeLinkedDoc.fileFormat}`}
                  fileFormat={activeLinkedDoc.fileFormat}
                  imageDisplayMode="fit"
                  className="h-full border-0 rounded-none"
                  hideDownload
                />
              </div>

              {/* Document info bar */}
              <div className="px-4 py-2 border-t text-sm text-muted-foreground">
                {activeLinkedDoc.title}
                {activeLinkedDoc.documentDate && (
                  <span className="ms-3">{formatDate(activeLinkedDoc.documentDate)}</span>
                )}
              </div>

              {/* Multiple linked docs: tab selector */}
              {linkedDocs.length > 1 && (
                <div className="flex gap-1 px-4 py-2 border-t overflow-x-auto">
                  {linkedDocs.map((doc) => (
                    <button
                      key={doc.id}
                      onClick={() => setSelectedLinkedDocId(doc.id)}
                      className={cn(
                        "flex-shrink-0 px-3 py-1 rounded text-xs font-medium transition-colors",
                        (selectedLinkedDocId ?? linkedDocs[0]?.id) === doc.id
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted"
                      )}
                    >
                      {doc.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Studies table below the viewer — matching ImagingDataTable style */}
      {studies.length > 1 && (
        <div className="rounded-lg border bg-card">
          <div className="rounded-md border-0 max-h-80 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Modality</TableHead>
                  <TableHead>Study Date</TableHead>
                  <TableHead>Body Part</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {studies.map((study) => {
                  const isSelected = selectedStudyId === study.id;
                  return (
                    <TableRow
                      key={study.id}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected && "bg-primary/10"
                      )}
                      onClick={() => setSelectedStudyId(study.id)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-[150px] sm:min-w-[200px]">
                          <FileTypeIcon type="imaging" size="md" />
                          <span className="font-medium truncate max-w-[300px]">
                            {study.title}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {getModalityLabel(study.modality)}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDate(study.studyDate)}</TableCell>
                      <TableCell>
                        <span className="truncate max-w-[150px] block">
                          {study.bodyPart || "-"}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Context notes & AI summary below the panels */}
      {selectedStudy && (
        <div className="space-y-3">
          {selectedStudy.contextNotes && (
            <div className="p-3 bg-muted/50 rounded-lg border">
              <p className="text-sm text-muted-foreground mb-1">Notes</p>
              <p className="text-sm">{selectedStudy.contextNotes}</p>
            </div>
          )}

          {selectedStudy.includeAiSummary && selectedStudy.aiSummary && (
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm font-medium text-blue-800 dark:text-blue-300 mb-1">
                AI Analysis Summary
              </p>
              <p className="text-sm text-blue-900 dark:text-blue-100 whitespace-pre-wrap">
                {selectedStudy.aiSummary}
              </p>
              <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">
                AI-generated content should be verified by a healthcare professional.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

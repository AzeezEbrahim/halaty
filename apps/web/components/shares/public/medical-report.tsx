"use client";

import * as React from "react";
import {
  IconFolder,
  IconList,
  IconMicrophone,
  IconNotes,
  IconPill,
  IconPrinter,
  IconRadioactive,
  IconSparkles,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { FileTypeIcon } from "@/components/shared/file-type-icon";
import { VoiceNoteCard } from "./voice-note-card";
import { PatientInfoCard } from "./patient-info-card";
import { MedicalImagingSection } from "./medical-imaging-section";
import { DocumentsSection } from "./documents-section";
import { AiExtractedDataSection } from "./ai-extracted-data-section";
import { BrandLogo } from "@/components/brand-logo";
import { ReportFooter } from "./report-footer";
import { ShareZipDownloadButton } from "./share-zip-download-button";
import { PrintQRHeader } from "./print-qr-header";
import { QRCode } from "@workspace/ui/components/qr-code";
import { ConsultationRoomCard } from "@/components/consultation/consultation-room-card";
import { ShareReportToc } from "./share-report-toc";

interface CaseStudy {
  id: string;
  title: string;
  description: string | null;
  createdAt: string;
  voiceNoteUrl?: string | null;
  voiceNoteTitle?: string | null;
  profile: {
    firstName: string | null;
    lastName: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    bloodType: string | null;
    allergies: string[] | null;
    chronicConditions: string[] | null;
    heightCm: number | null;
    weightKg: number | null;
    importantNotes: string | null;
    isSmoker: boolean | null;
    isNicotineUser: boolean | null;
    familyChronicDiseases: string[] | null;
    avatarUrl: string | null;
    email: string | null;
    phone: string | null;
  } | null;
}

interface CaseStudyItem {
  id: string;
  displayOrder: number;
  contextNotes: string | null;
  includeAiSummary: boolean;
  includeExtractedData: boolean;
  linkedImagingItemId: string | null;
  document: {
    id: string;
    title: string;
    filePath: string | null;
    fileFormat: string;
    documentDate: string | null;
    hospitalName: string | null;
    doctorName: string | null;
    thumbnailPath: string | null;
  } | null;
  imagingStudy: {
    id: string;
    title: string;
    modality: string;
    studyDate: string | null;
    bodyPart: string | null;
    folderPath: string;
    studyInstanceUid: string;
    aiSummary: string | null;
  } | null;
  medication: {
    id: string;
    name: string;
    dosageAmount: number | null;
    dosageUnit: string | null;
    frequencyCount: number | null;
    frequencyUnit: string | null;
    isActive: boolean;
    instructions: string | null;
    prescribedBy: string | null;
    photoUrl: string | null;
    startDate: string | null;
    endDate: string | null;
  } | null;
}

export interface ExtractedData {
  labResults: Array<{
    id: string; testName: string; value: number | null; unit: string | null;
    refMin: number | null; refMax: number | null; isAbnormal: boolean;
    date: string | null; documentId: string | null; documentTitle: string | null;
  }>;
  vitalSigns: Array<{
    id: string; vitalType: string; valuePrimary: number; valueSecondary: number | null;
    unit: string | null; date: string | null;
    documentId: string | null; documentTitle: string | null;
  }>;
  diagnoses: Array<{
    id: string; name: string; code: string | null; codeSystem: string | null;
    date: string | null; documentId: string | null; documentTitle: string | null;
  }>;
  medications: Array<{
    id: string; name: string; dosageAmount: number | null; dosageUnit: string | null;
    frequencyCount: number | null; frequencyUnit: string | null;
    date: string | null; documentId: string | null; documentTitle: string | null;
  }>;
  /**
   * Provenance for each extracted entity — entity_id maps to a bbox on a
   * specific document/page so the share UI can scroll the doc viewer to
   * the exact spot when a row is clicked.
   */
  sources: Array<{
    entity_id: string;
    document_id: string;
    page_number: number | null;
    bounding_box: Record<string, unknown> | null;
  }>;
  /**
   * Rich shapes for the Trend Explorer — keys match `ProfileLabResult` /
   * `ProfileVitalResult` from `apps/web/hooks/use-health-trends.ts`. The
   * Trend Explorer expects snake_case + canonical_name + normalized
   * fields, so we ship those alongside the slim camelCase rows used by
   * the AI Extracted Data table. Optional so older shares without these
   * arrays don't break the UI.
   */
  labResultsTrend?: Array<{
    id: string;
    test_name: string;
    canonical_name: string | null;
    value: number;
    normalized_value: number | null;
    unit: string;
    canonical_unit: string | null;
    reference_min: number | null;
    reference_max: number | null;
    original_reference_min: number | null;
    original_reference_max: number | null;
    is_abnormal: boolean;
    mapping_method: string | null;
    test_date: string | null;
    document_id: string;
    document_title: string | null;
    document_date: string | null;
    needs_review: boolean | null;
    verified_by_user: boolean | null;
    ai_notes: string | null;
  }>;
  vitalSignsTrend?: Array<{
    id: string;
    vital_type: string;
    value_primary: number;
    value_secondary: number | null;
    unit: string;
    measurement_date: string | null;
    measurement_method: string | null;
    document_id: string;
    document_title: string | null;
    ai_notes: string | null;
  }>;
}

interface MedicalReportProps {
  caseStudy: CaseStudy;
  items: CaseStudyItem[];
  shortCode: string;
  sharePassword?: string | null;
  extractedData?: ExtractedData;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "\u2014";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatMedFrequency(unit: string | null, count: number | null): string {
  if (!unit) return "\u2014";
  if (unit === "as_needed") return "As needed";
  if (!count) return "\u2014";
  if (count === 1) {
    const labels: Record<string, string> = {
      hour: "Hourly",
      day: "Daily",
      week: "Weekly",
      month: "Monthly",
      year: "Yearly",
    };
    return labels[unit] ?? unit;
  }
  const plurals: Record<string, string> = {
    hour: "hours",
    day: "days",
    week: "weeks",
    month: "months",
    year: "years",
  };
  return `Every ${count} ${plurals[unit] ?? unit}`;
}

/** Section header with icon, title, count — sits outside the card container */
function SectionHeader({
  icon: Icon,
  title,
  count,
  countLabel,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  count: number;
  countLabel: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Icon className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold">{title}</h2>
      </div>
      <span className="text-sm text-muted-foreground">
        {count} {countLabel}
      </span>
    </div>
  );
}

/** Full-bleed dashed divider with centered icon + section title — spans edge to edge */
function SectionDivider({
  icon: Icon,
  title,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3 px-4 sm:px-6 lg:px-8 py-4 print:hidden">
      {/* Left dashed line */}
      <div
        className="flex-1 h-px"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to right, var(--color-border) 0, var(--color-border) 8px, transparent 8px, transparent 14px)",
        }}
      />
      {/* Centered icon + title */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex h-8 w-8 items-center justify-center rounded-full border bg-muted/60">
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
      </div>
      {/* Right dashed line */}
      <div
        className="flex-1 h-px"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to right, var(--color-border) 0, var(--color-border) 8px, transparent 8px, transparent 14px)",
        }}
      />
    </div>
  );
}

interface SectionEntry {
  id: string;
  key: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  content: React.ReactNode;
  tinted: boolean;
}

export function MedicalReport({
  caseStudy,
  items,
  shortCode,
  sharePassword,
  extractedData,
}: MedicalReportProps) {
  // Separate items by type
  const imagingItems = items.filter((item) => item.imagingStudy !== null);
  const imagingStudies = imagingItems.map((item) => ({
    ...item.imagingStudy!,
    itemId: item.id,
    contextNotes: item.contextNotes,
    includeAiSummary: item.includeAiSummary,
  }));

  // Build imaging item ID -> study title mapping for linked doc badges
  const imagingItemIdToTitle = new Map<string, string>();
  for (const item of imagingItems) {
    imagingItemIdToTitle.set(item.id, item.imagingStudy!.title);
  }

  const linkedDocsByImagingItemId = new Map<string, CaseStudyItem[]>();

  for (const item of items) {
    if (item.document && item.linkedImagingItemId) {
      const existing =
        linkedDocsByImagingItemId.get(item.linkedImagingItemId) || [];
      existing.push(item);
      linkedDocsByImagingItemId.set(item.linkedImagingItemId, existing);
    }
  }

  // All documents (linked + unlinked) with linked study title badge
  const allDocuments = items
    .filter((item) => item.document !== null)
    .map((item) => ({
      ...item.document!,
      contextNotes: item.contextNotes,
      linkedStudyTitle: item.linkedImagingItemId
        ? imagingItemIdToTitle.get(item.linkedImagingItemId) || null
        : null,
    }));

  const medications = items
    .filter((item) => item.medication !== null)
    .map((item) => item.medication!);
  const [selectedMedication, setSelectedMedication] = React.useState<
    (typeof medications)[number] | null
  >(null);
  const [activeSectionId, setActiveSectionId] = React.useState(
    "personal-information",
  );

  // Document viewer is controlled at this level so the AI Extracted Data
  // section can ask DocumentsSection to switch to a particular doc and
  // highlight a specific entity's bbox when the user clicks a row.
  const [selectedDocId, setSelectedDocId] = React.useState<string>(
    allDocuments[0]?.id ?? "",
  );
  const [highlightedEntityId, setHighlightedEntityId] = React.useState<
    string | null
  >(null);

  // Build entity_id -> bbox[] map from extraction sources, mirroring the
  // dashboard's BboxHighlightProvider so the same DocumentViewer overlay
  // logic works without changing the viewer.
  const entityBboxMap = React.useMemo(() => {
    const map = new Map<
      string,
      Array<{
        x1: number; y1: number; x2: number; y2: number;
        page_width: number; page_height: number; page_number?: number;
      }>
    >();
    const sources = extractedData?.sources ?? [];
    for (const src of sources) {
      if (!src.entity_id || !src.bounding_box) continue;
      const raw = src.bounding_box as Record<string, unknown>;
      const bbox = {
        x1: Number(raw.x1),
        y1: Number(raw.y1),
        x2: Number(raw.x2),
        y2: Number(raw.y2),
        page_width: Number(raw.page_width),
        page_height: Number(raw.page_height),
        page_number:
          (raw.page as number | undefined) ?? src.page_number ?? undefined,
      };
      if (
        Number.isNaN(bbox.x1) || Number.isNaN(bbox.y1) ||
        Number.isNaN(bbox.x2) || Number.isNaN(bbox.y2) ||
        Number.isNaN(bbox.page_width) || Number.isNaN(bbox.page_height) ||
        bbox.page_width === 0 || bbox.page_height === 0
      ) {
        continue;
      }
      const arr = map.get(src.entity_id) ?? [];
      arr.push(bbox);
      map.set(src.entity_id, arr);
    }
    return map;
  }, [extractedData?.sources]);

  const highlightedBboxes = React.useMemo(() => {
    if (!highlightedEntityId) return [];
    return entityBboxMap.get(highlightedEntityId) ?? [];
  }, [highlightedEntityId, entityBboxMap]);

  // Triggered when a user clicks a row in AI Extracted Data: jump to the
  // document, highlight its bbox, scroll the docs section into view.
  const locateOnDocument = React.useCallback(
    (documentId: string | null, entityId: string) => {
      if (documentId) setSelectedDocId(documentId);
      setHighlightedEntityId(entityId);
      // Defer scroll until after state commit so the doc viewer paints
      // first; smooth scroll keeps the jump from feeling abrupt.
      requestAnimationFrame(() => {
        const el = window.document.getElementById("documents-section");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
    [],
  );

  function handlePrint() {
    window.print();
  }

  // Track which sections exist so we can place dividers between them
  const sections: SectionEntry[] = [];

  // 1. Patient Information
  sections.push({
    id: "personal-information",
    key: "patient",
    icon: IconUser,
    title: "Patient Information",
    tinted: false,
    content: (
      <section className="space-y-3">
        <SectionHeader
          icon={IconUser}
          title="Patient Information"
          count={1}
          countLabel="profile"
        />
        <PatientInfoCard profile={caseStudy.profile} />
      </section>
    ),
  });

  // 2. Voice Recording (patient's own explanation)
  if (caseStudy.voiceNoteUrl) {
    sections.push({
      id: "voice-note",
      key: "voice-note",
      icon: IconMicrophone,
      title: "Patient Voice Recording",
      tinted: true,
      content: (
        <section className="space-y-3">
          <SectionHeader
            icon={IconMicrophone}
            title="Patient Voice Recording"
            count={1}
            countLabel="recording"
          />
          {/* Interactive player — screen only */}
          <div className="print:hidden">
            <VoiceNoteCard
              src={caseStudy.voiceNoteUrl!}
              title={caseStudy.voiceNoteTitle || "Voice Note"}
            />
          </div>
          {/* Print-only table */}
          <div className="hidden print:block">
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Recording</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Access</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">
                      {caseStudy.voiceNoteTitle || "Voice Note"}
                    </TableCell>
                    <TableCell>Patient Recording</TableCell>
                    <TableCell className="text-muted-foreground">
                      Scan QR code on page 1 to listen online
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </section>
      ),
    });
  }

  const medicationsSection: SectionEntry | null =
    medications.length > 0
      ? {
          id: "medication",
          key: "medications",
          icon: IconPill,
          title: "Medications",
          tinted: true,
          content: (
            <section className="space-y-3">
              <SectionHeader
                icon={IconPill}
                title="Medications"
                count={medications.length}
                countLabel={
                  medications.length === 1 ? "medication" : "medications"
                }
              />
              <Dialog
                open={Boolean(selectedMedication)}
                onOpenChange={(open) => {
                  if (!open) {
                    setSelectedMedication(null);
                  }
                }}
              >
                <div className="rounded-lg border bg-card overflow-x-auto">
                  <div className="rounded-md border-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Medication</TableHead>
                          <TableHead>Dosage</TableHead>
                          <TableHead>Frequency</TableHead>
                          <TableHead>Start Date</TableHead>
                          <TableHead>End Date</TableHead>
                          <TableHead>Notes</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {medications.map((med) => {
                          const canPreview = Boolean(med.photoUrl);

                          return (
                            <TableRow
                              key={med.id}
                              className={
                                canPreview ? "group cursor-pointer" : undefined
                              }
                              onClick={
                                canPreview
                                  ? () => {
                                      setSelectedMedication(med);
                                    }
                                  : undefined
                              }
                              onKeyDown={
                                canPreview
                                  ? (event) => {
                                      if (
                                        event.key === "Enter" ||
                                        event.key === " "
                                      ) {
                                        event.preventDefault();
                                        setSelectedMedication(med);
                                      }
                                    }
                                  : undefined
                              }
                              role={canPreview ? "button" : undefined}
                              tabIndex={canPreview ? 0 : -1}
                              aria-label={
                                canPreview ? `Preview ${med.name}` : undefined
                              }
                            >
                              <TableCell>
                                <div className="flex items-center gap-3 min-w-[180px] print:min-w-0">
                                  <div className="print:hidden shrink-0">
                                    {med.photoUrl ? (
                                      <div className="relative h-10 w-10 overflow-hidden rounded-lg bg-muted ring-offset-background transition-opacity group-hover:opacity-90">
                                        <img
                                          src={med.photoUrl}
                                          alt={med.name}
                                          className="h-full w-full object-cover"
                                        />
                                      </div>
                                    ) : (
                                      <FileTypeIcon
                                        type="medication"
                                        size="md"
                                      />
                                    )}
                                  </div>
                                  <span className="font-medium truncate max-w-[200px] print:max-w-none">
                                    {med.name}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                {med.dosageAmount && med.dosageUnit
                                  ? `${med.dosageAmount} ${med.dosageUnit}`
                                  : "\u2014"}
                              </TableCell>
                              <TableCell>
                                {formatMedFrequency(
                                  med.frequencyUnit,
                                  med.frequencyCount,
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {formatDate(med.startDate)}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                {med.endDate ? (
                                  formatDate(med.endDate)
                                ) : med.startDate ? (
                                  <span className="text-muted-foreground">
                                    Ongoing
                                  </span>
                                ) : (
                                  "\u2014"
                                )}
                              </TableCell>
                              <TableCell>
                                {med.instructions ? (
                                  <>
                                    <span className="print:hidden">
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <span className="truncate max-w-[200px] block text-sm text-muted-foreground cursor-default">
                                            {med.instructions}
                                          </span>
                                        </TooltipTrigger>
                                        <TooltipContent
                                          side="top"
                                          className="max-w-xs whitespace-pre-wrap"
                                        >
                                          {med.instructions}
                                        </TooltipContent>
                                      </Tooltip>
                                    </span>
                                    <span className="hidden print:block text-muted-foreground">
                                      {med.instructions}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-muted-foreground">
                                    {"\u2014"}
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {selectedMedication?.photoUrl && (
                  <DialogContent
                    showCloseButton={false}
                    className="max-w-lg p-0 overflow-hidden gap-0"
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b">
                      <DialogTitle className="text-sm font-medium truncate">
                        {selectedMedication.name}
                      </DialogTitle>
                      <DialogClose asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 -me-1"
                        >
                          <IconX className="h-4 w-4" />
                          <span className="sr-only">Close</span>
                        </Button>
                      </DialogClose>
                    </div>
                    <img
                      src={selectedMedication.photoUrl}
                      alt={selectedMedication.name}
                      className="w-full h-auto"
                    />
                  </DialogContent>
                )}
              </Dialog>

              {/* Print: medication photos grid */}
              {medications.some((m) => m.photoUrl) && (
                <div className="hidden print:grid grid-cols-2 gap-4 mt-4">
                  {medications
                    .filter((m) => m.photoUrl)
                    .map((med) => (
                      <div
                        key={med.id}
                        className="print-no-break border rounded-lg overflow-hidden"
                      >
                        <img
                          src={med.photoUrl!}
                          alt={med.name}
                          className="w-full h-auto max-h-[300px] object-contain bg-white"
                        />
                        <div className="px-3 py-2 border-t text-xs">
                          <p className="font-medium">{med.name}</p>
                          {med.dosageAmount && med.dosageUnit && (
                            <p className="text-muted-foreground">
                              {med.dosageAmount} {med.dosageUnit}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          ),
        }
      : null;

  const imagingSection: SectionEntry | null =
    imagingStudies.length > 0
      ? {
          id: "imaging",
          key: "imaging",
          icon: IconRadioactive,
          title: "Medical Imaging",
          tinted: false,
          content: (
            <section className="space-y-3">
              {/* Interactive viewer — screen only */}
              <div className="print:hidden">
                <MedicalImagingSection
                  studies={imagingStudies}
                  linkedDocsByImagingItemId={linkedDocsByImagingItemId}
                  allItems={items}
                  shareToken={shortCode}
                />
              </div>
              {/* Print-only table */}
              <div className="hidden print:block">
                <SectionHeader
                  icon={IconRadioactive}
                  title="Medical Imaging"
                  count={imagingStudies.length}
                  countLabel={imagingStudies.length === 1 ? "study" : "studies"}
                />
                <div className="rounded-lg border bg-card mt-3 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Study</TableHead>
                        <TableHead>Modality</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Body Part</TableHead>
                        <TableHead>Access</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {imagingStudies.map((study) => (
                        <TableRow key={study.id}>
                          <TableCell className="font-medium">
                            {study.title}
                          </TableCell>
                          <TableCell>{study.modality}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatDate(study.studyDate)}
                          </TableCell>
                          <TableCell>{study.bodyPart || "\u2014"}</TableCell>
                          <TableCell className="text-muted-foreground">
                            Scan QR code on page 1 to view
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </section>
          ),
        }
      : null;

  const documentsSection: SectionEntry | null =
    allDocuments.length > 0
      ? {
          id: "documents",
          key: "documents",
          icon: IconFolder,
          title: "Medical Documents",
          tinted: true,
          content: (
            <section className="space-y-3">
              <SectionHeader
                icon={IconFolder}
                title="Medical Documents"
                count={allDocuments.length}
                countLabel={
                  allDocuments.length === 1 ? "document" : "documents"
                }
              />
              {/* Interactive viewer — screen only */}
              <div className="print:hidden">
                <DocumentsSection
                  documents={allDocuments}
                  selectedDocId={selectedDocId}
                  onSelectDoc={(docId) => {
                    // Switching documents clears any persistent highlight from
                    // a prior "locate" action — otherwise the bbox follows the
                    // user across docs where it doesn't belong.
                    setSelectedDocId(docId);
                    setHighlightedEntityId(null);
                  }}
                  bboxOverlays={highlightedBboxes}
                />
              </div>
              {/* Print: render each document inline with its content */}
              <div className="hidden print:block space-y-6">
                {allDocuments.map((doc, docIdx) => {
                  const isImage = /^(jpe?g|png|gif|webp|bmp|tiff?)$/i.test(
                    doc.fileFormat,
                  );
                  const isPdf = /^pdf$/i.test(doc.fileFormat);
                  const previewSrc = isImage
                    ? doc.filePath
                    : isPdf && doc.thumbnailPath
                      ? doc.thumbnailPath
                      : null;

                  return (
                    <div
                      key={doc.id}
                      className={`print-no-break${docIdx > 0 ? " print-page-break" : ""}`}
                    >
                      {/* Document header */}
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-sm font-semibold">{doc.title}</h3>
                        <span className="text-xs text-muted-foreground uppercase">
                          {doc.fileFormat}
                        </span>
                      </div>

                      {/* Metadata row */}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground mb-3">
                        {doc.documentDate && (
                          <span>Date: {formatDate(doc.documentDate)}</span>
                        )}
                        {doc.hospitalName && (
                          <span>Hospital: {doc.hospitalName}</span>
                        )}
                        {doc.doctorName && (
                          <span>Doctor: {doc.doctorName}</span>
                        )}
                        {doc.linkedStudyTitle && (
                          <span>Linked to: {doc.linkedStudyTitle}</span>
                        )}
                      </div>

                      {/* Document content */}
                      {previewSrc ? (
                        <div className="border rounded-lg overflow-hidden">
                          <img
                            src={previewSrc}
                            alt={doc.title}
                            className="w-full h-auto max-h-[700px] object-contain bg-white"
                          />
                          {isPdf && (
                            <p className="text-[10px] text-muted-foreground text-center py-1 border-t">
                              PDF preview (first page) — scan QR code for full
                              document
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="border rounded-lg p-4 text-center text-xs text-muted-foreground">
                          {doc.fileFormat.toUpperCase()} file — scan QR code on
                          page 1 to view online
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ),
        }
      : null;

  if (imagingSection) {
    sections.push(imagingSection);
  }

  if (documentsSection) {
    sections.push(documentsSection);
  }

  if (medicationsSection) {
    sections.push(medicationsSection);
  }

  // 6. AI Extracted Data
  const hasExtractedData = extractedData && (
    extractedData.labResults.length > 0 || extractedData.vitalSigns.length > 0 ||
    extractedData.diagnoses.length > 0 || extractedData.medications.length > 0
  );
  if (hasExtractedData) {
    sections.push({
      id: "ai-extracted-data",
      key: "ai",
      icon: IconSparkles,
      title: "AI Extracted Data",
      tinted: false,
      content: (
        <div className="print:hidden">
          <AiExtractedDataSection
            data={extractedData}
            onLocateOnDocument={locateOnDocument}
          />
        </div>
      ),
    });
  }


  if (caseStudy.description) {
    sections.push({
      id: "notes",
      key: "notes",
      icon: IconNotes,
      title: "Notes",
      tinted: false,
      content: (
        <div className="flex gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <IconNotes className="h-4 w-4 text-primary" />
          </div>
          <div className="space-y-1 min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">
              Additional Notes
            </p>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">
              {caseStudy.description}
            </p>
          </div>
        </div>
      ),
    });
  }

  const tocItems = sections.map((section) => ({
    id: section.id,
    title: section.title,
    icon: section.icon,
  }));
  const sectionIds = sections.map((section) => section.id);
  const sectionIdsKey = sectionIds.join("|");

  function scrollToSection(sectionId: string) {
    const section = document.getElementById(sectionId);
    if (!section) return;

    setActiveSectionId(sectionId);
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${sectionId}`);
  }

  React.useEffect(() => {
    const currentSectionIds = sectionIdsKey ? sectionIdsKey.split("|") : [];
    if (currentSectionIds.length === 0) {
      return;
    }

    const hashSectionId =
      typeof window !== "undefined" ? window.location.hash.slice(1) : "";
    const fallbackSectionId =
      hashSectionId && currentSectionIds.includes(hashSectionId)
        ? hashSectionId
        : currentSectionIds[0]!;

    if (!currentSectionIds.includes(activeSectionId)) {
      setActiveSectionId(fallbackSectionId);
    }
  }, [activeSectionId, sectionIdsKey]);

  React.useEffect(() => {
    const currentSectionIds = sectionIdsKey ? sectionIdsKey.split("|") : [];
    if (currentSectionIds.length === 0) {
      return;
    }

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(
            entry.target.id,
            entry.isIntersecting ? entry.intersectionRatio : 0,
          );
        }

        let nextSectionId = currentSectionIds[0]!;
        let maxRatio = 0;

        for (const sectionId of currentSectionIds) {
          const ratio = ratios.get(sectionId) ?? 0;
          if (ratio > maxRatio) {
            maxRatio = ratio;
            nextSectionId = sectionId;
          }
        }

        if (maxRatio > 0) {
          setActiveSectionId((current) =>
            current === nextSectionId ? current : nextSectionId,
          );
        }
      },
      {
        rootMargin: "-128px 0px -55% 0px",
        threshold: [0, 0.1, 0.25, 0.4, 0.6],
      },
    );

    const elements = currentSectionIds
      .map((sectionId) => document.getElementById(sectionId))
      .filter((element): element is HTMLElement => Boolean(element));

    for (const element of elements) {
      ratios.set(element.id, 0);
      observer.observe(element);
    }

    return () => {
      observer.disconnect();
    };
  }, [sectionIdsKey]);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b print:hidden">
        <div className="max-w-[98rem] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo height={28} />
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <MobileTocButton
              items={tocItems}
              activeId={activeSectionId}
              onSelect={scrollToSection}
              shareToken={shortCode}
              sharePassword={sharePassword ?? undefined}
              caseTitle={caseStudy.title}
            />
            <Button variant="outline" size="sm" onClick={handlePrint} aria-label="Print">
              <IconPrinter className="h-4 w-4 sm:me-2" />
              <span className="hidden sm:inline">Print</span>
            </Button>
            <ShareZipDownloadButton
              shareToken={shortCode}
              filename={`${caseStudy.title || "medical-report"}.zip`}
              password={sharePassword}
              label="Download ZIP"
              size="sm"
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="print:py-0 print:max-w-none">
        {/* Print-only QR header (hidden on screen) */}
        <div className="max-w-[98rem] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <PrintQRHeader title={caseStudy.title} />
        </div>

        {/* Report Title — screen only (print shows it inside QR header) */}
        <div className="max-w-[98rem] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-4 print:hidden">
          <h1 className="text-xl sm:text-2xl font-bold">{caseStudy.title}</h1>
        </div>

        <div className="max-w-[98rem] mx-auto px-4 sm:px-6 lg:px-8 print:block lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
          <aside className="hidden lg:block print:hidden">
            <div className="sticky top-24 space-y-4">
              <ShareReportToc
                items={tocItems}
                activeId={activeSectionId}
                onSelect={scrollToSection}
              />
              <ConsultationRoomCard
                role="doctor"
                shareToken={shortCode}
                sharePassword={sharePassword ?? undefined}
                caseTitle={caseStudy.title}
              />
              <SidebarShareQr />
            </div>
          </aside>

          <div className="min-w-0">
            {/* Sections with icon dividers and alternating backgrounds */}
            {sections.map((section, idx) => (
              <React.Fragment key={section.key}>
                {/* Full-width dashed divider with icon + title */}
                {idx > 0 && (
                  <SectionDivider icon={section.icon} title={section.title} />
                )}

                {/* Section content — page break before each section after patient info */}
                <section
                  id={section.id}
                  className={`py-6 scroll-mt-28${idx > 0 ? " print-page-break" : ""}`}
                >
                  {section.content}
                </section>
              </React.Fragment>
            ))}

            {/* Footer */}
            <div className="pb-10">
              <ReportFooter shortCode={shortCode} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/**
 * Mobile-only "Sections" button that opens a Sheet drawer containing the
 * same TOC the desktop sidebar shows. Hidden at `lg:` and up where the real
 * sidebar takes over. Tapping a section closes the drawer automatically.
 */
function MobileTocButton({
  items,
  activeId,
  onSelect,
  shareToken,
  sharePassword,
  caseTitle,
}: {
  items: React.ComponentProps<typeof ShareReportToc>["items"];
  activeId: string | null;
  onSelect: (sectionId: string) => void;
  shareToken: string;
  sharePassword?: string;
  caseTitle: string;
}) {
  const [open, setOpen] = React.useState(false);
  // Slide from the side that matches text direction (left for LTR, right for
  // RTL). Reads from the document on the client; defaults to "left" for SSR.
  const isRtl =
    typeof document !== "undefined" && document.documentElement.dir === "rtl";
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="lg:hidden"
          aria-label="Sections"
        >
          <IconList className="h-4 w-4 sm:me-2" />
          <span className="hidden sm:inline">Sections</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side={isRtl ? "right" : "left"}
        className="w-80 sm:w-96 p-0 flex flex-col"
      >
        <SheetHeader className="px-4 py-4 border-b">
          <SheetTitle className="text-base">Sections</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <ShareReportToc
            items={items}
            activeId={activeId ?? ""}
            onSelect={(id) => {
              onSelect(id);
              setOpen(false);
            }}
          />
          <ConsultationRoomCard
            role="doctor"
            shareToken={shareToken}
            sharePassword={sharePassword}
            caseTitle={caseTitle}
          />
          <SidebarShareQr />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Always-visible QR card that lives under the report TOC on the desktop
 * sidebar. Mobile users get the same QR via <ShareQrButton /> in the header
 * (the sidebar itself is `hidden lg:block`, so this would never render on
 * small screens — that's why both paths exist).
 *
 * Uses the QRCode component's defaults (`var(--foreground)` /
 * `var(--background)`) so the dots flip with the active theme.
 */
function SidebarShareQr() {
  const [href, setHref] = React.useState<string | null>(null);
  React.useEffect(() => {
    setHref(window.location.href);
  }, []);

  if (!href) return null;

  return (
    <div className="rounded-lg border bg-card p-3 space-y-2">
      <p className="text-xs text-muted-foreground">Scan to open this report</p>
      <div className="flex justify-center">
        <QRCode value={href} size={140} className="rounded-md border" />
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import {
  IconDownload,
  IconFileText,
  IconMicrophone,
  IconPill,
  IconPrinter,
  IconRadioactive,
  IconSparkles,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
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
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { FileTypeIcon } from "@/components/shared/file-type-icon";
import { PatientInfoCard } from "./patient-info-card";
import { MedicalImagingSection } from "./medical-imaging-section";
import { DocumentsSection } from "./documents-section";
import { AiExtractedDataSection } from "./ai-extracted-data-section";
import { ReportFooter } from "./report-footer";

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
    frequency: string | null;
    isActive: boolean;
    instructions: string | null;
    prescribedBy: string | null;
    photoUrl: string | null;
    startDate: string | null;
    endDate: string | null;
  } | null;
}

interface MedicalReportProps {
  caseStudy: CaseStudy;
  items: CaseStudyItem[];
  shortCode: string;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "\u2014";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const FREQUENCY_LABELS: Record<string, string> = {
  once_daily: "Once daily",
  twice_daily: "Twice daily",
  three_times_daily: "3 times daily",
  four_times_daily: "4 times daily",
  every_other_day: "Every other day",
  once_weekly: "Once weekly",
  twice_weekly: "Twice weekly",
  as_needed: "As needed",
  other: "Other",
};

/** Section header with icon, title, count — sits outside the card container */
function SectionHeader({
  icon: Icon,
  title,
  count,
  countLabel,
}: {
  icon: React.ElementType;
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
function SectionDivider({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return (
    <div className="flex items-center gap-3 px-4 sm:px-6 lg:px-8 py-4">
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
  key: string;
  icon: React.ElementType;
  title: string;
  content: React.ReactNode;
  tinted: boolean;
}

export function MedicalReport({ caseStudy, items, shortCode }: MedicalReportProps) {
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

  // Build set of document IDs that are linked to imaging studies
  const linkedDocumentIds = new Set<string>();
  const linkedDocsByImagingItemId = new Map<string, CaseStudyItem[]>();

  for (const item of items) {
    if (item.document && item.linkedImagingItemId) {
      linkedDocumentIds.add(item.document.id);
      const existing = linkedDocsByImagingItemId.get(item.linkedImagingItemId) || [];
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

  function handlePrint() {
    window.print();
  }

  function handleDownloadZip() {
    window.open(`/api/s/${shortCode}/download-zip`, "_blank");
  }

  // Track which sections exist so we can place dividers between them
  const sections: SectionEntry[] = [];

  // 1. Patient Information
  sections.push({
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
          <div className="rounded-lg border bg-card overflow-hidden">
            <div className="bg-primary/5 border-b px-5 py-3">
              <p className="text-sm text-muted-foreground">
                The patient has recorded a voice note to explain their condition and symptoms in their own words. Please listen to this recording for additional context.
              </p>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <IconMicrophone className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm">
                    {caseStudy.voiceNoteTitle || "Voice Note"}
                  </p>
                </div>
              </div>
              <audio
                controls
                src={caseStudy.voiceNoteUrl}
                className="w-full"
              />
            </div>
          </div>
        </section>
      ),
    });
  }

  // 3. Medications
  if (medications.length > 0) {
    sections.push({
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
            countLabel={medications.length === 1 ? "medication" : "medications"}
          />
          <div className="rounded-lg border bg-card">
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
                  {medications.map((med) => (
                    <TableRow key={med.id}>
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-[180px]">
                          {med.photoUrl ? (
                            <Dialog>
                              <DialogTrigger asChild>
                                <button className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted cursor-pointer ring-offset-background transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                                  <img
                                    src={med.photoUrl}
                                    alt={med.name}
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              </DialogTrigger>
                              <DialogContent showCloseButton={false} className="max-w-lg p-0 overflow-hidden gap-0">
                                <div className="flex items-center justify-between px-4 py-3 border-b">
                                  <span className="text-sm font-medium truncate">{med.name}</span>
                                  <DialogClose asChild>
                                    <Button variant="ghost" size="icon" className="h-7 w-7 -me-1">
                                      <IconX className="h-4 w-4" />
                                      <span className="sr-only">Close</span>
                                    </Button>
                                  </DialogClose>
                                </div>
                                <img
                                  src={med.photoUrl}
                                  alt={med.name}
                                  className="w-full h-auto"
                                />
                              </DialogContent>
                            </Dialog>
                          ) : (
                            <FileTypeIcon type="medication" size="md" />
                          )}
                          <span className="font-medium truncate max-w-[200px]">
                            {med.name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {med.dosageAmount && med.dosageUnit
                          ? `${med.dosageAmount} ${med.dosageUnit}`
                          : "\u2014"}
                      </TableCell>
                      <TableCell>{med.frequency ? (FREQUENCY_LABELS[med.frequency] || med.frequency) : "\u2014"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(med.startDate)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {med.endDate ? formatDate(med.endDate) : (
                          med.startDate ? (
                            <span className="text-muted-foreground">Ongoing</span>
                          ) : "\u2014"
                        )}
                      </TableCell>
                      <TableCell>
                        {med.instructions ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="truncate max-w-[200px] block text-sm text-muted-foreground cursor-default">
                                {med.instructions}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs whitespace-pre-wrap">
                              {med.instructions}
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <span className="text-muted-foreground">{"\u2014"}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </section>
      ),
    });
  }

  // 4. Medical Imaging
  if (imagingStudies.length > 0) {
    sections.push({
      key: "imaging",
      icon: IconRadioactive,
      title: "Medical Imaging",
      tinted: false,
      content: (
        <section className="print:hidden space-y-3">
          <MedicalImagingSection
            studies={imagingStudies}
            linkedDocsByImagingItemId={linkedDocsByImagingItemId}
            allItems={items}
            shareToken={shortCode}
          />
        </section>
      ),
    });
  }

  // 5. Documents
  if (allDocuments.length > 0) {
    sections.push({
      key: "documents",
      icon: IconFileText,
      title: "Medical Documents",
      tinted: true,
      content: (
        <section className="space-y-3">
          <SectionHeader
            icon={IconFileText}
            title="Medical Documents"
            count={allDocuments.length}
            countLabel={allDocuments.length === 1 ? "document" : "documents"}
          />
          <DocumentsSection documents={allDocuments} />
        </section>
      ),
    });
  }

  // 6. AI Extracted Data
  sections.push({
    key: "ai",
    icon: IconSparkles,
    title: "AI Analysis",
    tinted: false,
    content: (
      <AiExtractedDataSection />
    ),
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b print:hidden">
        <div className="max-w-[100rem] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">H</span>
            </div>
            <span className="font-semibold text-sm text-muted-foreground">
              Shared Medical Report
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <IconPrinter className="h-4 w-4 me-2" />
              Print
            </Button>
            <Button size="sm" onClick={handleDownloadZip}>
              <IconDownload className="h-4 w-4 me-2" />
              Download ZIP
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="print:py-0 print:max-w-none">
        {/* Report Title */}
        <div className="max-w-[100rem] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-4">
          <h1 className="text-2xl font-bold">{caseStudy.title}</h1>
          {caseStudy.description && (
            <div className="flex gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <IconFileText className="h-4 w-4 text-primary" />
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">Additional Notes</p>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap max-h-32 overflow-y-auto">{caseStudy.description}</p>
              </div>
            </div>
          )}
        </div>

        {/* Sections with icon dividers and alternating backgrounds */}
        {sections.map((section, idx) => (
          <React.Fragment key={section.key}>
            {/* Full-width dashed divider with icon + title */}
            {idx > 0 && (
              <SectionDivider icon={section.icon} title={section.title} />
            )}

            {/* Section content */}
            <div className="max-w-[100rem] mx-auto px-4 sm:px-6 lg:px-8 py-6">
              {section.content}
            </div>
          </React.Fragment>
        ))}

        {/* Footer */}
        <div className="max-w-[100rem] mx-auto px-4 sm:px-6 lg:px-8 pb-8">
          <ReportFooter shortCode={shortCode} />
        </div>
      </main>
    </div>
  );
}

"use client";

import * as React from "react";
import { IconDownload, IconPrinter } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { PatientInfoCard } from "./patient-info-card";
import { MedicalImagingSection } from "./medical-imaging-section";
import { DocumentsSection } from "./documents-section";
import { ReportFooter } from "./report-footer";

interface CaseStudy {
  id: string;
  title: string;
  description: string | null;
  patientDisplayName: string | null;
  chiefComplaint: string | null;
  historySummary: string | null;
  createdAt: string;
  profile: {
    firstName: string | null;
    lastName: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    bloodType: string | null;
    allergies: string[] | null;
    avatarUrl: string | null;
  } | null;
}

interface CaseStudyItem {
  id: string;
  displayOrder: number;
  contextNotes: string | null;
  includeAiSummary: boolean;
  includeExtractedData: boolean;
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
    aiSummary: string | null;
  } | null;
}

interface MedicalReportProps {
  caseStudy: CaseStudy;
  items: CaseStudyItem[];
  shortCode: string;
}

export function MedicalReport({ caseStudy, items, shortCode }: MedicalReportProps) {
  // Separate documents and imaging studies
  const documents = items
    .filter((item) => item.document !== null)
    .map((item) => ({
      ...item.document!,
      contextNotes: item.contextNotes,
    }));

  const imagingStudies = items
    .filter((item) => item.imagingStudy !== null)
    .map((item) => ({
      ...item.imagingStudy!,
      contextNotes: item.contextNotes,
      includeAiSummary: item.includeAiSummary,
    }));

  function handlePrint() {
    window.print();
  }

  function handleDownloadPdf() {
    // TODO: Implement PDF download via API
    window.open(`/api/s/${shortCode}/download-pdf`, "_blank");
  }

  const formattedDate = new Date(caseStudy.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b print:hidden">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Logo */}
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
            <Button size="sm" onClick={handleDownloadPdf}>
              <IconDownload className="h-4 w-4 me-2" />
              Download PDF
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 py-8 space-y-8 print:py-0 print:max-w-none">
        {/* Report Title */}
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">{caseStudy.title}</h1>
          <p className="text-sm text-muted-foreground">
            Created: {formattedDate}
          </p>
          {caseStudy.description && (
            <p className="text-muted-foreground mt-2">{caseStudy.description}</p>
          )}
        </div>

        {/* Patient Information */}
        <PatientInfoCard
          profile={caseStudy.profile}
          patientDisplayName={caseStudy.patientDisplayName}
          chiefComplaint={caseStudy.chiefComplaint}
          historySummary={caseStudy.historySummary}
        />

        {/* Medical Imaging */}
        {imagingStudies.length > 0 && (
          <MedicalImagingSection studies={imagingStudies} />
        )}

        {/* Documents */}
        {documents.length > 0 && (
          <DocumentsSection documents={documents} />
        )}

        {/* Footer */}
        <ReportFooter shortCode={shortCode} />
      </main>
    </div>
  );
}

"use client";

import * as React from "react";
import { IconRadioactive, IconPhoto, IconInfoCircle } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";

interface ImagingStudy {
  id: string;
  title: string;
  modality: string;
  studyDate: string | null;
  bodyPart: string | null;
  folderPath: string;
  aiSummary: string | null;
  contextNotes: string | null;
  includeAiSummary: boolean;
}

interface MedicalImagingSectionProps {
  studies: ImagingStudy[];
}

// Modality display names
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

export function MedicalImagingSection({ studies }: MedicalImagingSectionProps) {
  const [selectedStudyId, setSelectedStudyId] = React.useState<string>(studies[0]?.id ?? "");

  const selectedStudy = studies.find((s) => s.id === selectedStudyId);

  // Format date
  function formatDate(dateString: string | null): string {
    if (!dateString) return "Unknown date";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  // Get modality label
  function getModalityLabel(modality: string): string {
    return MODALITY_LABELS[modality] || modality;
  }

  return (
    <section className="rounded-lg border bg-card">
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <IconRadioactive className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Medical Imaging</h2>
          </div>
          <span className="text-sm text-muted-foreground">
            {studies.length} {studies.length === 1 ? "study" : "studies"}
          </span>
        </div>

        {/* Study List */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          {studies.map((study) => (
            <button
              key={study.id}
              onClick={() => setSelectedStudyId(study.id)}
              className={cn(
                "p-4 rounded-lg border text-start transition-colors",
                selectedStudyId === study.id
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-muted-foreground/50"
              )}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                  <IconPhoto className="w-5 h-5 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{study.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {getModalityLabel(study.modality)}
                    {study.bodyPart && ` - ${study.bodyPart}`}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatDate(study.studyDate)}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Selected Study Details */}
        {selectedStudy && (
          <div className="space-y-4">
            {/* Imaging access notice (no inline viewer in public shares) */}
            <div className="p-4 rounded-lg border bg-muted/50 flex items-start gap-3">
              <IconInfoCircle className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium">DICOM Imaging Data</p>
                <p className="text-sm text-muted-foreground mt-1">
                  This study contains {getModalityLabel(selectedStudy.modality)} imaging data
                  {selectedStudy.bodyPart && ` of ${selectedStudy.bodyPart}`}.
                  Contact the provider for full imaging access.
                </p>
              </div>
            </div>

            {/* Context Notes */}
            {selectedStudy.contextNotes && (
              <div className="p-4 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Notes</p>
                <p className="text-sm">{selectedStudy.contextNotes}</p>
              </div>
            )}

            {/* AI Summary */}
            {selectedStudy.includeAiSummary && selectedStudy.aiSummary && (
              <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                <p className="text-sm font-medium text-blue-800 dark:text-blue-300 mb-2">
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
      </div>
    </section>
  );
}

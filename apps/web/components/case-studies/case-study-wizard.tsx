"use client";

import * as React from "react";
import {
  IconArrowLeft,
  IconArrowRight,
  IconLoader2,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";
import { WizardStepper, WIZARD_STEPS } from "./wizard-stepper";
import { WizardStepImaging } from "./wizard-step-imaging";
import { WizardStepDocuments } from "./wizard-step-documents";
import { WizardStepMedications } from "./wizard-step-medications";
import { WizardStepDetails } from "./wizard-step-details";

interface ImagingStudy {
  id: string;
  title: string;
  modality: string;
  study_date: string | null;
  body_part: string | null;
}

interface Document {
  id: string;
  title: string;
  document_date: string | null;
  hospital_name: string | null;
  doctor_name: string | null;
  file_format: string;
}

interface Medication {
  id: string;
  name: string;
  dosage_amount: number | null;
  dosage_unit: string | null;
  frequency: string | null;
  is_active: boolean;
}

interface CaseStudyWizardProps {
  profileId: string;
  imagingStudies: ImagingStudy[];
  documents: Document[];
  medications: Medication[];
  initialData?: {
    title: string;
    notes: string;
    selectedImagingIds: string[];
    selectedDocumentIds: string[];
    selectedMedicationIds: string[];
  };
  onSubmit: (data: {
    title: string;
    notes: string;
    imagingStudyIds: string[];
    documentIds: string[];
    medicationIds: string[];
  }) => Promise<void>;
  isSubmitting: boolean;
  mode: "create" | "edit";
}

export function CaseStudyWizard({
  imagingStudies,
  documents,
  medications,
  initialData,
  onSubmit,
  isSubmitting,
  mode,
}: CaseStudyWizardProps) {
  const { t } = useLocale();

  const [currentStep, setCurrentStep] = React.useState(0);
  const [selectedImaging, setSelectedImaging] = React.useState<Set<string>>(
    () => new Set(initialData?.selectedImagingIds ?? [])
  );
  const [selectedDocuments, setSelectedDocuments] = React.useState<Set<string>>(
    () => new Set(initialData?.selectedDocumentIds ?? [])
  );
  const [selectedMedications, setSelectedMedications] = React.useState<
    Set<string>
  >(() => {
    if (initialData?.selectedMedicationIds) {
      return new Set(initialData.selectedMedicationIds);
    }
    // Default: pre-select all active medications
    return new Set(medications.filter((m) => m.is_active).map((m) => m.id));
  });
  const [title, setTitle] = React.useState(initialData?.title ?? "");
  const [notes, setNotes] = React.useState(initialData?.notes ?? "");

  const toggleImaging = (id: string) =>
    setSelectedImaging((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleDocuments = (id: string) =>
    setSelectedDocuments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleMedications = (id: string) =>
    setSelectedMedications((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const canGoNext = currentStep < 3;
  const canGoBack = currentStep > 0;
  const isLastStep = currentStep === 3;
  const canSubmit = title.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    await onSubmit({
      title: title.trim(),
      notes: notes.trim(),
      imagingStudyIds: Array.from(selectedImaging),
      documentIds: Array.from(selectedDocuments),
      medicationIds: Array.from(selectedMedications),
    });
  };

  return (
    <div className="space-y-6">
      <WizardStepper currentStep={currentStep} steps={WIZARD_STEPS} />

      <div className="max-w-3xl mx-auto w-full">
        {currentStep === 0 && (
          <WizardStepImaging
            imagingStudies={imagingStudies}
            selectedIds={selectedImaging}
            onToggle={toggleImaging}
          />
        )}
        {currentStep === 1 && (
          <WizardStepDocuments
            documents={documents}
            selectedIds={selectedDocuments}
            onToggle={toggleDocuments}
          />
        )}
        {currentStep === 2 && (
          <WizardStepMedications
            medications={medications}
            selectedIds={selectedMedications}
            onToggle={toggleMedications}
          />
        )}
        {currentStep === 3 && (
          <WizardStepDetails
            title={title}
            onTitleChange={setTitle}
            notes={notes}
            onNotesChange={setNotes}
            imagingCount={selectedImaging.size}
            documentCount={selectedDocuments.size}
            medicationCount={selectedMedications.size}
          />
        )}

        {/* Navigation */}
        <div className="flex justify-between mt-6">
          <Button
            variant="outline"
            onClick={() => setCurrentStep((s) => s - 1)}
            disabled={!canGoBack}
          >
            <IconArrowLeft className="me-2 h-4 w-4 rtl:-scale-x-100" />
            {t("caseStudies.wizard.previous")}
          </Button>
          {isLastStep ? (
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || !canSubmit}
            >
              {isSubmitting ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {mode === "create"
                    ? t("caseStudies.wizard.creating")
                    : t("caseStudies.wizard.saving")}
                </>
              ) : mode === "create" ? (
                t("caseStudies.wizard.finish")
              ) : (
                t("caseStudies.wizard.finishEdit")
              )}
            </Button>
          ) : (
            <Button
              onClick={() => setCurrentStep((s) => s + 1)}
              disabled={!canGoNext}
            >
              {t("caseStudies.wizard.next")}
              <IconArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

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
import { WizardStepVoiceNotes } from "./wizard-step-voice-notes";
import { WizardStepProfileVisibility } from "./wizard-step-profile-visibility";
import { WizardStepDetails } from "./wizard-step-details";
import type { ProfileVisibility } from "@workspace/types/schemas";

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
  frequency_count: number | null;
  frequency_unit: string | null;
  is_active: boolean;
  photo_path: string | null;
}

interface VoiceNoteItem {
  id: string;
  title: string;
  duration_seconds: number | null;
  file_path: string;
  created_at: string;
}

const DEFAULT_VISIBILITY: ProfileVisibility = {
  showProfileImage: true,
  showName: true,
  showContactInfo: true,
  showDateOfBirth: true,
  showGender: true,
  showBloodType: true,
  showAllergies: true,
  showChronicConditions: true,
  showMeasurements: true,
  showImportantNotes: true,
  showSmokerStatus: true,
  showNicotineStatus: true,
  showFamilyChronicDiseases: true,
};

interface ProfileData {
  first_name: string;
  last_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  avatar_url: string | null;
  blood_type: string | null;
  allergies: string[] | null;
  chronic_conditions: string[] | null;
  important_notes: string | null;
  is_smoker: boolean;
  is_nicotine_user: boolean;
  family_chronic_diseases: string[] | null;
}

interface CaseStudyWizardProps {
  profileId: string;
  profile?: ProfileData;
  imagingStudies: ImagingStudy[];
  documents: Document[];
  medications: Medication[];
  voiceNotes?: VoiceNoteItem[];
  initialData?: {
    title: string;
    notes: string;
    selectedImagingIds: string[];
    selectedDocumentIds: string[];
    selectedMedicationIds: string[];
    documentImagingLinks?: Record<string, string>;
    selectedVoiceNoteId?: string | null;
    profileVisibility?: ProfileVisibility;
  };
  onSubmit: (data: {
    title: string;
    notes: string;
    imagingStudyIds: string[];
    documentIds: string[];
    medicationIds: string[];
    documentImagingLinks: Record<string, string>;
    voiceNoteId?: string | null;
    profileVisibility?: ProfileVisibility;
    idempotencyKey?: string;
  }) => Promise<void>;
  isSubmitting: boolean;
  mode: "create" | "edit";
  maxVoiceNoteDurationSeconds?: number;
}

export function CaseStudyWizard({
  profileId,
  profile,
  imagingStudies,
  documents,
  medications,
  voiceNotes,
  initialData,
  onSubmit,
  isSubmitting,
  mode,
  maxVoiceNoteDurationSeconds,
}: CaseStudyWizardProps) {
  const { t } = useLocale();

  // Stable idempotency key per wizard mount — prevents duplicate creation from concurrent submissions
  const idempotencyKey = React.useMemo(() => crypto.randomUUID(), []);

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
  const [selectedVoiceNoteId, setSelectedVoiceNoteId] = React.useState<string | null>(
    initialData?.selectedVoiceNoteId ?? null
  );
  const [localVoiceNotes, setLocalVoiceNotes] = React.useState<VoiceNoteItem[]>(voiceNotes ?? []);
  const [profileVisibility, setProfileVisibility] = React.useState<ProfileVisibility>(
    initialData?.profileVisibility ?? DEFAULT_VISIBILITY
  );
  const [title, setTitle] = React.useState(initialData?.title ?? "");
  const [notes, setNotes] = React.useState(initialData?.notes ?? "");
  const [documentImagingLinks, setDocumentImagingLinks] = React.useState<
    Record<string, string>
  >(() => initialData?.documentImagingLinks ?? {});

  // Auto-disable visibility for unfilled profile fields on new case studies
  React.useEffect(() => {
    if (mode !== "create" || !profile || initialData?.profileVisibility) return;
    const FIELD_FILLED_CHECK: Record<string, boolean> = {
      showProfileImage: !!profile.avatar_url,
      showName: !!profile.first_name,
      showContactInfo: true,
      showDateOfBirth: !!profile.date_of_birth,
      showGender: !!profile.gender,
      showBloodType: !!profile.blood_type,
      showAllergies: (profile.allergies?.length ?? 0) > 0,
      showChronicConditions: (profile.chronic_conditions?.length ?? 0) > 0,
      showMeasurements: profile.height_cm != null || profile.weight_kg != null,
      showImportantNotes: !!profile.important_notes?.trim(),
      showSmokerStatus: profile.is_smoker,
      showNicotineStatus: profile.is_nicotine_user,
      showFamilyChronicDiseases: (profile.family_chronic_diseases?.length ?? 0) > 0,
    };
    const updated = { ...DEFAULT_VISIBILITY };
    for (const [key, isFilled] of Object.entries(FIELD_FILLED_CHECK)) {
      if (!isFilled) {
        updated[key as keyof ProfileVisibility] = false;
      }
    }
    setProfileVisibility(updated);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const TOTAL_STEPS = WIZARD_STEPS.length; // 6
  const LAST_STEP = TOTAL_STEPS - 1; // 5

  const toggleImaging = (id: string) => {
    setSelectedImaging((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        // Clear any document links pointing to this imaging study
        setDocumentImagingLinks((links) => {
          const updated = { ...links };
          for (const [docId, imagingId] of Object.entries(updated)) {
            if (imagingId === id) delete updated[docId];
          }
          return updated;
        });
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleDocuments = (id: string) => {
    setSelectedDocuments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        // Clear the link for this document
        setDocumentImagingLinks((links) => {
          const updated = { ...links };
          delete updated[id];
          return updated;
        });
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleMedications = (id: string) =>
    setSelectedMedications((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const canGoNext = currentStep < LAST_STEP;
  const canGoBack = currentStep > 0;
  const isLastStep = currentStep === LAST_STEP;
  const canSubmit = title.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    await onSubmit({
      title: title.trim(),
      notes: notes.trim(),
      imagingStudyIds: Array.from(selectedImaging),
      documentIds: Array.from(selectedDocuments),
      medicationIds: Array.from(selectedMedications),
      documentImagingLinks,
      voiceNoteId: selectedVoiceNoteId,
      profileVisibility,
      idempotencyKey: mode === "create" ? idempotencyKey : undefined,
    });
  };

  const handleVoiceNoteCreated = (id: string) => {
    setSelectedVoiceNoteId(id);
    // Add a placeholder entry so it shows in the UI
    setLocalVoiceNotes((prev) => [
      { id, title: "New Recording", duration_seconds: null, file_path: "", created_at: new Date().toISOString() },
      ...prev,
    ]);
  };

  // Get selected imaging study objects for the documents step
  const selectedImagingStudyObjects = React.useMemo(
    () => imagingStudies.filter((s) => selectedImaging.has(s.id)),
    [imagingStudies, selectedImaging]
  );

  const handleDocImagingLinkChange = (docId: string, imagingId: string | null) => {
    setDocumentImagingLinks((prev) => {
      const updated = { ...prev };
      if (imagingId) {
        updated[docId] = imagingId;
      } else {
        delete updated[docId];
      }
      return updated;
    });
  };

  return (
    <div className="space-y-6">
      <WizardStepper
        currentStep={currentStep}
        steps={WIZARD_STEPS}
        onStepClick={setCurrentStep}
      />

      <div className="max-w-3xl mx-auto w-full flex flex-col">
        {currentStep < LAST_STEP ? (
          <div className="min-h-0 max-h-[calc(100dvh-280px)] sm:max-h-[540px] overflow-y-auto">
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
                selectedImagingStudies={selectedImagingStudyObjects}
                documentImagingLinks={documentImagingLinks}
                onLinkChange={handleDocImagingLinkChange}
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
              <WizardStepVoiceNotes
                voiceNotes={localVoiceNotes}
                selectedId={selectedVoiceNoteId}
                onSelect={setSelectedVoiceNoteId}
                onVoiceNoteCreated={handleVoiceNoteCreated}
                profileId={profileId}
                maxDurationSeconds={maxVoiceNoteDurationSeconds}
              />
            )}
            {currentStep === 4 && (
              <WizardStepProfileVisibility
                visibility={profileVisibility}
                onVisibilityChange={setProfileVisibility}
                profile={profile}
              />
            )}
          </div>
        ) : (
          <div>
            <WizardStepDetails
              title={title}
              onTitleChange={setTitle}
              notes={notes}
              onNotesChange={setNotes}
              imagingCount={selectedImaging.size}
              documentCount={selectedDocuments.size}
              medicationCount={selectedMedications.size}
              hasVoiceNote={!!selectedVoiceNoteId}
            />
          </div>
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

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArrowLeft, IconFolder } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { CaseStudyWizard } from "@/components/case-studies/case-study-wizard";
import { updateCaseStudyFromWizard } from "@/lib/actions/case-studies";
import { useLocale } from "@/components/providers/locale-provider";

interface ImagingStudy { id: string; title: string; modality: string; study_date: string | null; body_part: string | null; }
interface Document { id: string; title: string; document_date: string | null; hospital_name: string | null; doctor_name: string | null; file_format: string; }
interface Medication { id: string; name: string; dosage_amount: number | null; dosage_unit: string | null; frequency_count: number | null; frequency_unit: string | null; is_active: boolean; photo_path: string | null; }
interface VoiceNoteItem { id: string; title: string; duration_seconds: number | null; file_path: string; created_at: string; }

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
}

interface CaseStudyEditPageClientProps {
  caseStudyId: string;
  profileId: string;
  profile: ProfileData;
  documents: Document[];
  imagingStudies: ImagingStudy[];
  medications: Medication[];
  voiceNotes: VoiceNoteItem[];
  initialData: {
    title: string;
    notes: string;
    selectedImagingIds: string[];
    selectedDocumentIds: string[];
    selectedMedicationIds: string[];
    documentImagingLinks?: Record<string, string>;
    selectedVoiceNoteId?: string | null;
    profileVisibility?: {
      showProfileImage: boolean;
      showName: boolean;
      showContactInfo: boolean;
      showDateOfBirth: boolean;
      showGender: boolean;
      showBloodType: boolean;
      showAllergies: boolean;
      showChronicConditions: boolean;
      showMeasurements: boolean;
      showImportantNotes: boolean;
    };
  };
  maxVoiceNoteDurationSeconds?: number;
}

export function CaseStudyEditPageClient({
  caseStudyId,
  profileId,
  profile,
  documents,
  imagingStudies,
  medications,
  voiceNotes,
  initialData,
  maxVoiceNoteDurationSeconds,
}: CaseStudyEditPageClientProps) {
  const { t } = useLocale();
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (data: {
    title: string;
    notes: string;
    imagingStudyIds: string[];
    documentIds: string[];
    medicationIds: string[];
    documentImagingLinks: Record<string, string>;
    voiceNoteId?: string | null;
    profileVisibility?: Record<string, boolean>;
  }): Promise<void> => {
    setIsSubmitting(true);
    try {
      const result = await updateCaseStudyFromWizard(caseStudyId, {
        profileId,
        ...data,
      });
      if (result.success) {
        toast.success(t("caseStudies.wizard.updateSuccess"));
        router.push(`/dashboard/case-studies/${caseStudyId}`);
      } else {
        toast.error(result.error?._form?.[0] ?? t("caseStudyEdit.updateFailed") ?? "Failed to update");
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/dashboard/case-studies/${caseStudyId}`}>
            <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            <span className="sr-only">{t("common.back")}</span>
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconFolder className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{t("caseStudyEdit.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("caseStudyEdit.subtitle")}</p>
          </div>
        </div>
      </div>

      {/* Wizard in edit mode */}
      <CaseStudyWizard
        profileId={profileId}
        profile={profile}
        imagingStudies={imagingStudies}
        documents={documents}
        medications={medications}
        voiceNotes={voiceNotes}
        initialData={initialData}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        mode="edit"
        maxVoiceNoteDurationSeconds={maxVoiceNoteDurationSeconds}
      />
    </div>
  );
}

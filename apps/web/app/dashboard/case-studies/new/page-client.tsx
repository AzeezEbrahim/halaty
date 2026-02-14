"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArrowLeft, IconFolder } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { CaseStudyWizard } from "@/components/case-studies/case-study-wizard";
import { createCaseStudyFromWizard } from "@/lib/actions/case-studies";
import { trackEvent } from "@/lib/analytics";
import { useLocale } from "@/components/providers/locale-provider";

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
  photo_path: string | null;
}

interface VoiceNoteItem {
  id: string;
  title: string;
  duration_seconds: number | null;
  file_path: string;
  created_at: string;
}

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

interface CaseStudyNewPageClientProps {
  profileId: string;
  profile: ProfileData;
  documents: Document[];
  imagingStudies: ImagingStudy[];
  medications: Medication[];
  voiceNotes: VoiceNoteItem[];
  limitCheck: { allowed: boolean; current: number; max: number };
}

export function CaseStudyNewPageClient({
  profileId,
  profile,
  documents,
  imagingStudies,
  medications,
  voiceNotes,
  limitCheck,
}: CaseStudyNewPageClientProps) {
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
      const result = await createCaseStudyFromWizard({
        profileId,
        ...data,
      });
      if (result.success) {
        toast.success(t("caseStudies.wizard.createSuccess"));
        trackEvent("case_study_created", {
          case_study_id: result.data?.caseStudyId,
          document_count: data.documentIds.length,
          imaging_count: data.imagingStudyIds.length,
          medication_count: data.medicationIds.length,
          has_voice_note: !!data.voiceNoteId,
        });
        router.push(`/dashboard/case-studies/${result.data?.caseStudyId}`);
      } else {
        toast.error(result.error?._form?.[0] ?? t("caseStudyNew.createFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // If limit reached, show alert
  if (!limitCheck.allowed) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard/case-studies">
              <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
              <span className="sr-only">{t("common.back")}</span>
            </Link>
          </Button>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <IconFolder className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold">{t("caseStudyNew.title")}</h1>
              <p className="text-sm text-muted-foreground">{t("caseStudyNew.subtitle")}</p>
            </div>
          </div>
        </div>
        <Alert variant="destructive">
          <AlertTitle>{t("caseStudyNew.limitReached") || "Limit Reached"}</AlertTitle>
          <AlertDescription>
            {`You have reached your case study limit (${limitCheck.current}/${limitCheck.max}). Please upgrade your plan.`}
          </AlertDescription>
        </Alert>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/case-studies">{t("common.back")}</Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/settings/billing">{t("shareNew.upgradePlan") || "Upgrade Plan"}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/case-studies">
            <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            <span className="sr-only">{t("common.back")}</span>
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconFolder className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{t("caseStudyNew.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("caseStudyNew.subtitle")}</p>
          </div>
        </div>
      </div>

      {/* Wizard */}
      <CaseStudyWizard
        profileId={profileId}
        profile={profile}
        imagingStudies={imagingStudies}
        documents={documents}
        medications={medications}
        voiceNotes={voiceNotes}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        mode="create"
      />
    </div>
  );
}

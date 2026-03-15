"use client";
import * as React from "react";
import {
  IconPhoto,
  IconUser,
  IconPhone,
  IconCalendar,
  IconGenderBigender,
  IconDroplet,
  IconAlertTriangle,
  IconHeartbeat,
  IconRulerMeasure,
  IconNote,
  IconFlame,
  IconPill,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Switch } from "@workspace/ui/components/switch";
import { Label } from "@workspace/ui/components/label";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { useLocale } from "@/components/providers/locale-provider";
import type { ProfileVisibility } from "@workspace/types/schemas";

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

interface WizardStepProfileVisibilityProps {
  visibility: ProfileVisibility;
  onVisibilityChange: (visibility: ProfileVisibility) => void;
  profile?: ProfileData;
}

const VISIBILITY_FIELDS: {
  key: keyof ProfileVisibility;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "showProfileImage", labelKey: "caseStudies.wizard.visibilityProfileImage", icon: IconPhoto },
  { key: "showName", labelKey: "caseStudies.wizard.visibilityName", icon: IconUser },
  { key: "showContactInfo", labelKey: "caseStudies.wizard.visibilityContact", icon: IconPhone },
  { key: "showDateOfBirth", labelKey: "caseStudies.wizard.visibilityDob", icon: IconCalendar },
  { key: "showGender", labelKey: "caseStudies.wizard.visibilityGender", icon: IconGenderBigender },
  { key: "showBloodType", labelKey: "caseStudies.wizard.visibilityBloodType", icon: IconDroplet },
  { key: "showAllergies", labelKey: "caseStudies.wizard.visibilityAllergies", icon: IconAlertTriangle },
  { key: "showChronicConditions", labelKey: "caseStudies.wizard.visibilityChronic", icon: IconHeartbeat },
  { key: "showMeasurements", labelKey: "caseStudies.wizard.visibilityMeasurements", icon: IconRulerMeasure },
  { key: "showImportantNotes", labelKey: "caseStudies.wizard.visibilityNotes", icon: IconNote },
  { key: "showSmokerStatus", labelKey: "caseStudies.wizard.visibilitySmoker", icon: IconFlame },
  { key: "showNicotineStatus", labelKey: "caseStudies.wizard.visibilityNicotine", icon: IconPill },
  { key: "showFamilyChronicDiseases", labelKey: "caseStudies.wizard.visibilityFamilyDiseases", icon: IconUsersGroup },
];

/** Maps visibility keys to profile field checks */
function getFieldFilledCheck(profile: ProfileData): Record<keyof ProfileVisibility, boolean> {
  return {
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
    showSmokerStatus: true,
    showNicotineStatus: true,
    showFamilyChronicDiseases: (profile.family_chronic_diseases?.length ?? 0) > 0,
  };
}

export function WizardStepProfileVisibility({
  visibility,
  onVisibilityChange,
  profile,
}: WizardStepProfileVisibilityProps) {
  const { t } = useLocale();

  const filledCheck = React.useMemo(
    () => profile ? getFieldFilledCheck(profile) : null,
    [profile]
  );

  const isFieldFilled = (key: keyof ProfileVisibility) => {
    if (!filledCheck) return true;
    return filledCheck[key];
  };

  const handleToggle = (key: keyof ProfileVisibility) => {
    if (!isFieldFilled(key)) return;
    onVisibilityChange({ ...visibility, [key]: !visibility[key] });
  };

  const fillableFields = VISIBILITY_FIELDS.filter((f) => isFieldFilled(f.key));
  const allFillableEnabled = fillableFields.every((f) => visibility[f.key]);
  const noneEnabled = Object.values(visibility).every((v) => !v);

  const handleToggleAll = () => {
    const newValue = !allFillableEnabled;
    const updated = { ...visibility };
    for (const field of VISIBILITY_FIELDS) {
      if (isFieldFilled(field.key)) {
        updated[field.key] = newValue;
      } else {
        updated[field.key] = false;
      }
    }
    onVisibilityChange(updated);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t("caseStudies.wizard.personalInfo")}</CardTitle>
            <CardDescription>{t("caseStudies.wizard.personalInfoDesc")}</CardDescription>
          </div>
          <button
            type="button"
            onClick={handleToggleAll}
            className="text-sm text-primary hover:underline shrink-0"
          >
            {allFillableEnabled
              ? (t("caseStudies.wizard.deselectAll") || "Deselect All")
              : (t("caseStudies.wizard.selectAll") || "Select All")}
          </button>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea type="always" className="h-[250px] sm:h-[406px] -me-3">
          <div className="space-y-1 pe-3">
            {VISIBILITY_FIELDS.map((field) => {
              const FieldIcon = field.icon;
              const isEnabled = visibility[field.key];
              const isFilled = isFieldFilled(field.key);
              return (
                <div
                  key={field.key}
                  className={`flex items-center justify-between rounded-lg px-3 py-3 transition-colors ${
                    isFilled
                      ? "hover:bg-muted/50 cursor-pointer"
                      : "opacity-60 cursor-not-allowed"
                  }`}
                  onClick={() => isFilled && handleToggle(field.key)}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                      <FieldIcon className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <Label className={`text-sm font-medium ${isFilled ? "cursor-pointer" : "cursor-not-allowed"}`}>
                      {t(field.labelKey)}
                    </Label>
                    {!isFilled && (
                      <Badge variant="outline" className="text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700 text-xs">
                        {t("profileCompletion.notFilled")}
                      </Badge>
                    )}
                  </div>
                  <Switch
                    checked={isEnabled}
                    disabled={!isFilled}
                    onCheckedChange={() => isFilled && handleToggle(field.key)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              );
            })}
          </div>
          {noneEnabled && (
            <p className="text-sm text-amber-600 dark:text-amber-400 mt-4 px-3">
              {t("caseStudies.wizard.noFieldsWarning")}
            </p>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

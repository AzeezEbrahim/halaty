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
} from "@tabler/icons-react";
import { Switch } from "@workspace/ui/components/switch";
import { Label } from "@workspace/ui/components/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { useLocale } from "@/components/providers/locale-provider";
import type { ProfileVisibility } from "@workspace/types/schemas";

interface WizardStepProfileVisibilityProps {
  visibility: ProfileVisibility;
  onVisibilityChange: (visibility: ProfileVisibility) => void;
}

const VISIBILITY_FIELDS: {
  key: keyof ProfileVisibility;
  labelKey: string;
  icon: React.ElementType;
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
];

export function WizardStepProfileVisibility({
  visibility,
  onVisibilityChange,
}: WizardStepProfileVisibilityProps) {
  const { t } = useLocale();

  const handleToggle = (key: keyof ProfileVisibility) => {
    onVisibilityChange({ ...visibility, [key]: !visibility[key] });
  };

  const allEnabled = Object.values(visibility).every(Boolean);
  const noneEnabled = Object.values(visibility).every((v) => !v);

  const handleToggleAll = () => {
    const newValue = !allEnabled;
    const updated = {} as ProfileVisibility;
    for (const field of VISIBILITY_FIELDS) {
      updated[field.key] = newValue;
    }
    onVisibilityChange(updated);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>{t("caseStudies.wizard.personalInfo")}</CardTitle>
            <CardDescription>{t("caseStudies.wizard.personalInfoDesc")}</CardDescription>
          </div>
          <button
            type="button"
            onClick={handleToggleAll}
            className="text-sm text-primary hover:underline shrink-0"
          >
            {allEnabled
              ? (t("caseStudies.wizard.deselectAll") || "Deselect All")
              : (t("caseStudies.wizard.selectAll") || "Select All")}
          </button>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea type="always" className="h-[406px] -me-3">
          <div className="space-y-1 pe-3">
            {VISIBILITY_FIELDS.map((field) => {
              const FieldIcon = field.icon;
              const isEnabled = visibility[field.key];
              return (
                <div
                  key={field.key}
                  className="flex items-center justify-between rounded-lg px-3 py-3 hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => handleToggle(field.key)}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                      <FieldIcon className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <Label className="cursor-pointer text-sm font-medium">
                      {t(field.labelKey)}
                    </Label>
                  </div>
                  <Switch
                    checked={isEnabled}
                    onCheckedChange={() => handleToggle(field.key)}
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

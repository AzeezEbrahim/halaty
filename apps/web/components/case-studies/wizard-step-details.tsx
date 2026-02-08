"use client";
import * as React from "react";
import { IconPhoto, IconFileDescription, IconPill, IconMicrophone, IconCheck } from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { useLocale } from "@/components/providers/locale-provider";

interface WizardStepDetailsProps {
  title: string;
  onTitleChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  imagingCount: number;
  documentCount: number;
  medicationCount: number;
  hasVoiceNote?: boolean;
  titleError?: string;
}

export function WizardStepDetails({
  title, onTitleChange, notes, onNotesChange,
  imagingCount, documentCount, medicationCount, hasVoiceNote,
  titleError,
}: WizardStepDetailsProps) {
  const { t } = useLocale();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("caseStudies.wizard.nameAndNotes")}</CardTitle>
        <CardDescription>{t("caseStudies.wizard.nameAndNotesDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Summary */}
        <div className="space-y-2">
          <Label>{t("caseStudies.wizard.summary")}</Label>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="gap-1">
              <IconPhoto className="h-3 w-3" />
              {t("caseStudies.wizard.summaryImaging").replace("{count}", String(imagingCount))}
            </Badge>
            <Badge variant="secondary" className="gap-1">
              <IconFileDescription className="h-3 w-3" />
              {t("caseStudies.wizard.summaryDocuments").replace("{count}", String(documentCount))}
            </Badge>
            <Badge variant="secondary" className="gap-1">
              <IconPill className="h-3 w-3" />
              {t("caseStudies.wizard.summaryMedications").replace("{count}", String(medicationCount))}
            </Badge>
            {hasVoiceNote && (
              <Badge variant="secondary" className="gap-1">
                <IconMicrophone className="h-3 w-3" />
                <IconCheck className="h-3 w-3" />
              </Badge>
            )}
          </div>
        </div>

        {/* Title */}
        <div className="space-y-2">
          <Label htmlFor="wizard-title">
            {t("caseStudies.wizard.title")} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="wizard-title"
            placeholder={t("caseStudies.wizard.titlePlaceholder")}
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            required
          />
          {titleError && <p className="text-sm text-destructive">{titleError}</p>}
        </div>

        {/* Notes */}
        <div className="space-y-2">
          <Label htmlFor="wizard-notes">{t("caseStudies.wizard.notes")}</Label>
          <Textarea
            id="wizard-notes"
            placeholder={t("caseStudies.wizard.notesPlaceholder")}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            rows={4}
          />
        </div>
      </CardContent>
    </Card>
  );
}

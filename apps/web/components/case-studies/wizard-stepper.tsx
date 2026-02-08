"use client";

import {
  IconPhoto,
  IconFileDescription,
  IconPill,
  IconMicrophone,
  IconUserCheck,
  IconNotes,
  IconArrowRight,
  IconCheck,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";

interface WizardStepperProps {
  currentStep: number;
  steps: { icon: React.ElementType; labelKey: string }[];
}

export const WIZARD_STEPS = [
  { icon: IconPhoto, labelKey: "wizard.stepImaging" },
  { icon: IconFileDescription, labelKey: "wizard.stepDocuments" },
  { icon: IconPill, labelKey: "wizard.stepMedications" },
  { icon: IconMicrophone, labelKey: "wizard.stepVoiceNotes" },
  { icon: IconUserCheck, labelKey: "wizard.stepPersonalInfo" },
  { icon: IconNotes, labelKey: "wizard.stepDetails" },
];

export function WizardStepper({ currentStep, steps }: WizardStepperProps) {
  const { t } = useLocale();

  return (
    <div className="flex items-center justify-center gap-2 py-4 flex-wrap">
      {steps.map((step, index) => {
        const isActive = index === currentStep;
        const isCompleted = index < currentStep;
        const isFuture = index > currentStep;
        const StepIcon = step.icon;

        return (
          <div key={index} className="flex items-center gap-2">
            <div
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium",
                isActive && "bg-primary text-primary-foreground",
                isCompleted && "bg-muted",
                isFuture && "bg-muted text-muted-foreground"
              )}
            >
              {isCompleted ? (
                <IconCheck className="h-5 w-5" />
              ) : (
                <span
                  className={cn(
                    "h-5 w-5 rounded-full flex items-center justify-center text-xs",
                    isActive && "bg-primary-foreground text-primary",
                    isFuture && "bg-muted-foreground/20 text-muted-foreground"
                  )}
                >
                  {index + 1}
                </span>
              )}
              <StepIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t("caseStudies." + step.labelKey)}</span>
            </div>
            {index < steps.length - 1 && (
              <IconArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
            )}
          </div>
        );
      })}
    </div>
  );
}

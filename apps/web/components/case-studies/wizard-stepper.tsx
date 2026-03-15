"use client";

import {
  IconRadioactive,
  IconFolder,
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
  steps: { icon: React.ComponentType<{ className?: string }>; labelKey: string }[];
  onStepClick?: (step: number) => void;
}

export const WIZARD_STEPS = [
  { icon: IconRadioactive, labelKey: "wizard.stepImaging" },
  { icon: IconFolder, labelKey: "wizard.stepDocuments" },
  { icon: IconPill, labelKey: "wizard.stepMedications" },
  { icon: IconMicrophone, labelKey: "wizard.stepVoiceNotes" },
  { icon: IconUserCheck, labelKey: "wizard.stepPersonalInfo" },
  { icon: IconNotes, labelKey: "wizard.stepDetails" },
];

export function WizardStepper({ currentStep, steps, onStepClick }: WizardStepperProps) {
  const { t } = useLocale();

  return (
    <div className="flex items-center gap-1.5 lg:gap-2 py-4 overflow-x-auto lg:justify-center lg:overflow-visible pb-2 lg:pb-4">
      {steps.map((step, index) => {
        const isActive = index === currentStep;
        const isCompleted = index < currentStep;
        const isFuture = index > currentStep;
        const isClickable = onStepClick && !isActive;
        const StepIcon = step.icon;

        return (
          <div key={index} className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            <button
              type="button"
              disabled={!isClickable}
              onClick={() => isClickable && onStepClick(index)}
              className={cn(
                "flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-4 py-2 rounded-full text-sm font-medium transition-colors",
                isActive && "bg-primary text-primary-foreground",
                isCompleted && "bg-muted",
                isFuture && "bg-muted text-muted-foreground",
                isClickable && "cursor-pointer hover:opacity-80",
                !isClickable && isActive && "cursor-default"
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
              <span className="hidden lg:inline">{t("caseStudies." + step.labelKey)}</span>
            </button>
            {index < steps.length - 1 && (
              <IconArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground rtl:rotate-180 shrink-0" />
            )}
          </div>
        );
      })}
    </div>
  );
}

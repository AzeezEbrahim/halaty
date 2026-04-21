"use client";

import * as React from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Label } from "@workspace/ui/components/label";
import { AVATAR_COLOR_OPTIONS, DEFAULT_AVATAR_COLOR } from "@/lib/constants/profile";
import { useLocale } from "@/components/providers/locale-provider";

interface ColorPickerProps {
  value?: string | null;
  onChange?: (color: string) => void;
  className?: string;
}

const PROFILE_COLORS = AVATAR_COLOR_OPTIONS.map((value) => ({
  value,
  label: value,
}));

export function ColorPicker({
  value,
  onChange,
  className,
}: ColorPickerProps) {
  const { t } = useLocale();
  const selectedColor = value || PROFILE_COLORS[0]?.value || DEFAULT_AVATAR_COLOR;

  return (
    <div className={cn("space-y-3", className)}>
      <Label>{t("colorPicker.label")}</Label>
      <p className="text-sm text-muted-foreground">
        {t("colorPicker.description")}
      </p>

      {/* Color grid */}
      <div className="flex flex-wrap gap-2">
        {PROFILE_COLORS.map((color) => {
          const isSelected = selectedColor === color.value;

          return (
            <button
              key={color.value}
              type="button"
              onClick={() => onChange?.(color.value)}
              className={cn(
                "h-8 w-8 rounded-full transition-all relative",
                "hover:scale-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring",
                isSelected && "ring-2 ring-offset-2 ring-primary scale-110"
              )}
              style={{ backgroundColor: color.value }}
              aria-label={color.label}
              title={color.label}
            >
              {isSelected && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <IconCheck className="h-4 w-4 text-white drop-shadow-md" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Hidden input for form submission */}
      <input type="hidden" name="avatarColor" value={selectedColor} />
    </div>
  );
}

export { PROFILE_COLORS };

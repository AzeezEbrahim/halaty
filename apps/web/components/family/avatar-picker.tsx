"use client";

import * as React from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Label } from "@workspace/ui/components/label";
import { getDiceBearAvatar } from "@/lib/utils/avatar";
import { useLocale } from "@/components/providers/locale-provider";

interface AvatarPickerProps {
  value?: string | null;
  profileId?: string;
  name?: string;
  onChange?: (avatarUrl: string) => void;
  className?: string;
  /** When true (edit mode), only submit avatarUrl if explicitly selected */
  editMode?: boolean;
}

// DiceBear avatar seeds for variety
const AVATAR_SEEDS = [
  "Felix", "Aneka", "Jasper", "Luna", "Max",
  "Mia", "Leo", "Sophie", "Oscar", "Emma",
  "Charlie", "Lily", "Jack", "Zoe", "Oliver",
  "Aria", "Noah", "Chloe", "Liam", "Grace",
];

export function AvatarPicker({
  value,
  profileId,
  name = "",
  onChange,
  className,
  editMode = false,
}: AvatarPickerProps) {
  const { t } = useLocale();

  // Track if user has explicitly selected an avatar
  const [hasExplicitSelection, setHasExplicitSelection] = React.useState(false);

  // Generate a default seed - use first AVATAR_SEEDS if no name/profileId to always show valid preview
  const defaultSeed = profileId || (name.trim() ? name : (AVATAR_SEEDS[0] ?? "Felix"));
  const defaultAvatar = getDiceBearAvatar(defaultSeed);
  const selectedAvatar = value || defaultAvatar;

  const handleSelect = (avatarUrl: string) => {
    setHasExplicitSelection(true);
    onChange?.(avatarUrl);
  };

  // Reset explicit selection when dialog reopens (value changes to null)
  React.useEffect(() => {
    if (!value) {
      setHasExplicitSelection(false);
    }
  }, [value]);

  // Only include hidden input if:
  // - Not in edit mode (always include for create)
  // - Or in edit mode AND user explicitly selected an avatar
  const shouldSubmitValue = !editMode || hasExplicitSelection;

  return (
    <div className={cn("space-y-3", className)}>
      <div>
        <Label>{t("avatarPicker.label")}</Label>
        <p className="text-sm text-muted-foreground mt-1">{t("avatarPicker.description")}</p>
      </div>

      {/* Avatar grid */}
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
        {AVATAR_SEEDS.map((seed) => {
          const avatarUrl = getDiceBearAvatar(seed);
          const isSelected = selectedAvatar === avatarUrl;

          return (
            <button
              key={seed}
              type="button"
              onClick={() => handleSelect(avatarUrl)}
              className={cn(
                "h-10 w-10 rounded-full overflow-hidden transition-all relative",
                "hover:scale-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring",
                isSelected && "ring-2 ring-offset-2 ring-primary"
              )}
              aria-label={`Avatar ${seed}`}
              title={seed}
            >
              <img
                src={avatarUrl}
                alt={seed}
                className="h-full w-full object-cover"
              />
              {isSelected && (
                <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                  <IconCheck className="h-4 w-4 text-primary" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Hidden input for form submission - only include when appropriate */}
      {shouldSubmitValue && (
        <input type="hidden" name="avatarUrl" value={selectedAvatar} />
      )}
    </div>
  );
}

export { AVATAR_SEEDS, getDiceBearAvatar };

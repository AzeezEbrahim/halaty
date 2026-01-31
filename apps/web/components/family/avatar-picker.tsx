"use client";

import * as React from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Label } from "@workspace/ui/components/label";
import { getDiceBearAvatar } from "@/lib/utils/avatar";

interface AvatarPickerProps {
  value?: string | null;
  profileId?: string;
  name?: string;
  onChange?: (avatarUrl: string) => void;
  className?: string;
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
}: AvatarPickerProps) {
  // Generate a default seed from profileId or name
  const defaultSeed = profileId || name || "default";
  const defaultAvatar = getDiceBearAvatar(defaultSeed);
  const selectedAvatar = value || defaultAvatar;

  // Check if current value is a DiceBear URL
  const isDiceBearUrl = (url: string) => url.includes("api.dicebear.com");

  return (
    <div className={cn("space-y-3", className)}>
      <Label>Choose Avatar</Label>

      {/* Preview */}
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 rounded-full overflow-hidden bg-muted">
          <img
            src={selectedAvatar}
            alt="Avatar preview"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="text-sm text-muted-foreground">
          Select an avatar for this profile
        </div>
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
              onClick={() => onChange?.(avatarUrl)}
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

      {/* Hidden input for form submission */}
      <input type="hidden" name="avatarUrl" value={selectedAvatar} />
    </div>
  );
}

export { AVATAR_SEEDS, getDiceBearAvatar };

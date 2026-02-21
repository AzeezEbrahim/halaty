"use client";

import * as React from "react";
import { toast } from "sonner";
import { IconCamera, IconX } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { cn } from "@workspace/ui/lib/utils";
import { getAvatarUrl } from "@/lib/utils/avatar";
import { useLocale } from "@/components/providers/locale-provider";
import { ImageCropper } from "./image-cropper";
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";

interface AvatarUploadNewProps {
  /** Called with the cropped blob when user selects and crops an image */
  onImageSelect?: (blob: Blob | null, previewUrl: string | null) => void;
  /** Current avatar URL (for edit mode) */
  currentAvatarUrl?: string | null;
  /** Profile ID for generating fallback avatar (for edit mode) */
  profileId?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses = {
  sm: "h-16 w-16",
  md: "h-20 w-20",
  lg: "h-24 w-24",
};

const iconSizes = {
  sm: "h-6 w-6",
  md: "h-8 w-8",
  lg: "h-10 w-10",
};

/**
 * Avatar upload component for profile creation/editing.
 * Allows selecting and cropping an image before saving.
 * The parent component should handle the actual upload on form submit.
 */
export function AvatarUploadNew({
  onImageSelect,
  currentAvatarUrl,
  profileId,
  size = "md",
  className,
}: AvatarUploadNewProps) {
  const { t } = useLocale();
  const acceptTypes = React.useMemo(
    () => AVATAR_ALLOWED_MIME_TYPES.join(","),
    []
  );
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [cropperOpen, setCropperOpen] = React.useState(false);
  const [rawImageUrl, setRawImageUrl] = React.useState<string | null>(null);
  const [avatarRemoved, setAvatarRemoved] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Determine what to display: preview > current avatar > fallback
  const fallbackUrl = profileId ? getAvatarUrl(null, profileId) : null;
  const displayUrl = previewUrl ?? (avatarRemoved ? fallbackUrl : currentAvatarUrl) ?? fallbackUrl;
  const hasCurrentAvatar = currentAvatarUrl && !previewUrl && !avatarRemoved;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!(AVATAR_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Please select a supported image format");
      return;
    }

    // Validate file size
    if (file.size > AVATAR_MAX_SIZE_BYTES) {
      toast.error(`File too large. Maximum size is ${getHumanReadableLimit(STORAGE_BUCKETS.AVATARS)}`);
      return;
    }

    // Read file and open cropper
    const reader = new FileReader();
    reader.onload = (event) => {
      setRawImageUrl(event.target?.result as string);
      setCropperOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleCropComplete = (croppedBlob: Blob) => {
    // Create preview URL
    const url = URL.createObjectURL(croppedBlob);
    setPreviewUrl(url);
    onImageSelect?.(croppedBlob, url);
  };

  const handleRemove = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    } else if (currentAvatarUrl) {
      // In edit mode, mark avatar as removed
      setAvatarRemoved(true);
    }
    onImageSelect?.(null, null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Reset state when dialog reopens (currentAvatarUrl changes)
  React.useEffect(() => {
    setPreviewUrl(null);
    setAvatarRemoved(false);
  }, [currentAvatarUrl]);

  // Cleanup object URL on unmount
  React.useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  return (
    <>
      <div className={cn("space-y-2", className)}>
        <Label>{t("avatarUpload.label")}</Label>
        <div className="flex items-center gap-3">
          <div className="relative inline-block">
            <div
              className={cn(
                "relative rounded-full overflow-hidden cursor-pointer transition-opacity hover:opacity-90 bg-muted flex items-center justify-center",
                sizeClasses[size]
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              {displayUrl ? (
                <img
                  src={displayUrl}
                  alt="Avatar preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <IconCamera className={cn(iconSizes[size], "text-muted-foreground")} />
              )}

              {/* Overlay on hover when has image */}
              {displayUrl && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 hover:opacity-100 transition-opacity">
                  <IconCamera className={cn(iconSizes[size], "text-white")} />
                </div>
              )}
            </div>

            {/* Remove button - show for preview or current avatar */}
            {(previewUrl || hasCurrentAvatar) && (
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute -top-1 -end-1 h-6 w-6 rounded-full"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemove();
                }}
              >
                <IconX className="h-3 w-3" />
                <span className="sr-only">Remove photo</span>
              </Button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept={acceptTypes}
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          <div className="text-sm text-muted-foreground">
            {previewUrl || hasCurrentAvatar ? t("avatarUpload.clickToChange") : t("avatarUpload.clickToUpload")}
          </div>
        </div>
      </div>

      {/* Image Cropper Dialog */}
      {rawImageUrl && (
        <ImageCropper
          imageSrc={rawImageUrl}
          open={cropperOpen}
          onOpenChange={(open) => {
            setCropperOpen(open);
            if (!open) {
              setRawImageUrl(null);
              if (fileInputRef.current) {
                fileInputRef.current.value = "";
              }
            }
          }}
          onCropComplete={handleCropComplete}
        />
      )}
    </>
  );
}

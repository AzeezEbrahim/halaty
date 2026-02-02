"use client";

import * as React from "react";
import { toast } from "sonner";
import { IconCamera, IconUpload, IconX } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { cn } from "@workspace/ui/lib/utils";
import { uploadAvatar, removeAvatar } from "@/lib/actions/profile";
import { getAvatarUrl } from "@/lib/utils/avatar";
import { ImageCropper } from "./image-cropper";
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";

interface AvatarUploadProps {
  profileId: string;
  currentAvatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
  onUploadComplete?: (avatarUrl: string) => void;
  onRemoveComplete?: () => void;
  className?: string;
}

const sizeClasses = {
  sm: "h-16 w-16",
  md: "h-24 w-24",
  lg: "h-32 w-32",
};

const iconSizes = {
  sm: "h-6 w-6",
  md: "h-8 w-8",
  lg: "h-12 w-12",
};

export function AvatarUpload({
  profileId,
  currentAvatarUrl,
  size = "md",
  onUploadComplete,
  onRemoveComplete,
  className,
}: AvatarUploadProps) {
  const acceptTypes = React.useMemo(
    () => AVATAR_ALLOWED_MIME_TYPES.join(","),
    []
  );
  const [isUploading, setIsUploading] = React.useState(false);
  const [isRemoving, setIsRemoving] = React.useState(false);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [avatarRemoved, setAvatarRemoved] = React.useState(false);
  const [cropperOpen, setCropperOpen] = React.useState(false);
  const [rawImageUrl, setRawImageUrl] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleCropComplete = async (croppedBlob: Blob) => {
    // Show preview
    const previewReader = new FileReader();
    previewReader.onload = (event) => {
      setPreviewUrl(event.target?.result as string);
    };
    previewReader.readAsDataURL(croppedBlob);

    // Upload cropped image
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", croppedBlob, "avatar.jpg");

      const result = await uploadAvatar(profileId, formData);
      if (result.success && result.data) {
        toast.success("Avatar uploaded successfully");
        onUploadComplete?.(result.data.avatarUrl);
      } else if (!result.success) {
        toast.error(result.error?._form?.[0] ?? "Failed to upload avatar");
        setPreviewUrl(null);
      }
    } catch {
      toast.error("An error occurred while uploading");
      setPreviewUrl(null);
    } finally {
      setIsUploading(false);
      setRawImageUrl(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const clearPreview = () => {
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemove = async () => {
    if (!currentAvatarUrl || isRemoving) return;

    setIsRemoving(true);
    try {
      const result = await removeAvatar(profileId);
      if (result.success) {
        toast.success("Avatar removed successfully");
        setAvatarRemoved(true);
        setPreviewUrl(null);
        onRemoveComplete?.();
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to remove avatar");
      }
    } catch {
      toast.error("An error occurred while removing avatar");
    } finally {
      setIsRemoving(false);
    }
  };

  // Reset avatarRemoved state when currentAvatarUrl changes (e.g., new upload)
  React.useEffect(() => {
    if (currentAvatarUrl) {
      setAvatarRemoved(false);
    }
  }, [currentAvatarUrl]);

  // Show preview first, then current avatar, then DiceBear fallback if removed
  const displayUrl = previewUrl ?? (avatarRemoved ? null : currentAvatarUrl);
  // Get DiceBear fallback URL
  const fallbackUrl = getAvatarUrl(null, profileId);
  const showRemoveButton = currentAvatarUrl && !previewUrl && !avatarRemoved;

  return (
    <>
      <div className={cn("space-y-2", className)}>
        <Label>Upload Photo</Label>
        <div className="flex items-center gap-4">
          <div className="relative inline-block shrink-0">
            <div
              className={cn(
                "relative rounded-full overflow-hidden cursor-pointer transition-opacity hover:opacity-90",
                sizeClasses[size]
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              {displayUrl ? (
                <img
                  src={displayUrl}
                  alt="Avatar"
                  className="h-full w-full object-cover"
                />
              ) : (
                // Show DiceBear fallback
                <img
                  src={fallbackUrl}
                  alt="Avatar"
                  className="h-full w-full object-cover"
                />
              )}

              {/* Overlay */}
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 hover:opacity-100 transition-opacity">
                {isUploading || isRemoving ? (
                  <IconUpload className={cn(iconSizes[size], "text-white animate-pulse")} />
                ) : (
                  <IconCamera className={cn(iconSizes[size], "text-white")} />
                )}
              </div>
            </div>

            {/* Clear preview button */}
            {previewUrl && !isUploading && (
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute -top-1 -right-1 h-6 w-6 rounded-full"
                onClick={(e) => {
                  e.stopPropagation();
                  clearPreview();
                }}
              >
                <IconX className="h-3 w-3" />
                <span className="sr-only">Remove preview</span>
              </Button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept={acceptTypes}
              onChange={handleFileSelect}
              className="hidden"
              disabled={isUploading || isRemoving}
            />
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              Click the avatar to upload a custom photo
            </p>
            {/* Remove avatar button */}
            {showRemoveButton && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemove}
                disabled={isRemoving}
                className="text-muted-foreground hover:text-destructive w-fit"
              >
                <IconX className="mr-1 h-4 w-4" />
                {isRemoving ? "Removing..." : "Remove"}
              </Button>
            )}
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

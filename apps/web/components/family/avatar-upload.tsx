"use client";

import * as React from "react";
import { toast } from "sonner";
import { IconCamera, IconUpload, IconX, IconUser } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { uploadAvatar } from "@/lib/actions/profile";

interface AvatarUploadProps {
  profileId: string;
  currentAvatarUrl?: string | null;
  avatarColor?: string | null;
  initials?: string;
  size?: "sm" | "md" | "lg";
  onUploadComplete?: (avatarUrl: string) => void;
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
  avatarColor,
  initials = "?",
  size = "md",
  onUploadComplete,
  className,
}: AvatarUploadProps) {
  const [isUploading, setIsUploading] = React.useState(false);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!validTypes.includes(file.type)) {
      toast.error("Please select a JPEG, PNG, WebP, or GIF image");
      return;
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      toast.error("File too large. Maximum size is 5MB");
      return;
    }

    // Show preview
    const reader = new FileReader();
    reader.onload = (event) => {
      setPreviewUrl(event.target?.result as string);
    };
    reader.readAsDataURL(file);

    // Upload
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);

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
    }
  };

  const clearPreview = () => {
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const displayUrl = previewUrl ?? currentAvatarUrl;

  return (
    <div className={cn("relative inline-block", className)}>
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
          <div
            className={cn(
              "h-full w-full flex items-center justify-center text-white font-medium",
              avatarColor ? "" : "bg-primary"
            )}
            style={avatarColor ? { backgroundColor: avatarColor } : undefined}
          >
            {initials ? (
              <span className={cn("uppercase", size === "lg" ? "text-2xl" : size === "md" ? "text-xl" : "text-base")}>
                {initials}
              </span>
            ) : (
              <IconUser className={iconSizes[size]} />
            )}
          </div>
        )}

        {/* Overlay */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 hover:opacity-100 transition-opacity">
          {isUploading ? (
            <IconUpload className={cn(iconSizes[size], "text-white animate-pulse")} />
          ) : (
            <IconCamera className={cn(iconSizes[size], "text-white")} />
          )}
        </div>
      </div>

      {/* Clear button */}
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
          <span className="sr-only">Remove</span>
        </Button>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileSelect}
        className="hidden"
        disabled={isUploading}
      />
    </div>
  );
}

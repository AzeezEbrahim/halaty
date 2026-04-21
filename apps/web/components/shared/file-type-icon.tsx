import * as React from "react";
import {
  IconFile,
  IconFileTypePdf,
  IconPhoto,
  IconRadioactive,
  IconPill,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";

type FileTypeIconSize = "xs" | "sm" | "md" | "lg";

interface FileTypeIconProps {
  type: "document" | "imaging" | "medication";
  /** File format for documents (pdf, jpg, etc.) */
  format?: string;
  size?: FileTypeIconSize;
  className?: string;
}

const sizeMap: Record<FileTypeIconSize, { container: string; icon: string; rounded: string }> = {
  xs: { container: "h-8 w-8", icon: "h-4 w-4", rounded: "rounded-lg" },
  sm: { container: "h-9 w-9", icon: "h-4 w-4", rounded: "rounded-lg" },
  md: { container: "h-10 w-10", icon: "h-5 w-5", rounded: "rounded-lg" },
  lg: { container: "h-14 w-14", icon: "h-7 w-7", rounded: "rounded-xl" },
};

interface IconStyle {
  icon: React.ComponentType<{ className?: string }>;
  bg: string;
  text: string;
}

const documentFormats: Record<string, IconStyle> = {
  pdf: { icon: IconFileTypePdf, bg: "bg-red-500/10", text: "text-red-500" },
  jpg: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  jpeg: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  png: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  webp: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  gif: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  bmp: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  heic: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  heif: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
  tiff: { icon: IconPhoto, bg: "bg-blue-500/10", text: "text-blue-500" },
};

const defaultDocumentStyle: IconStyle = {
  icon: IconFile,
  bg: "bg-slate-500/10",
  text: "text-slate-500",
};

const imagingStyle: IconStyle = {
  icon: IconRadioactive,
  bg: "bg-foreground/10",
  text: "text-foreground/70",
};

const medicationStyle: IconStyle = {
  icon: IconPill,
  bg: "bg-emerald-500/10",
  text: "text-emerald-500",
};

/** Get the icon style config for a given type/format */
export function getFileTypeStyle(
  type: "document" | "imaging" | "medication",
  format?: string
): IconStyle {
  if (type === "document") {
    return (format ? documentFormats[format.toLowerCase()] : undefined) ?? defaultDocumentStyle;
  }
  if (type === "imaging") return imagingStyle;
  return medicationStyle;
}

/** Get the icon component for a document format */
export function getDocumentFormatIcon(format: string): React.ComponentType<{ className?: string }> {
  return documentFormats[format.toLowerCase()]?.icon ?? defaultDocumentStyle.icon;
}

/**
 * Styled file-type icon with colored background, matching the landing page design.
 * Used as fallback when thumbnails are unavailable or in list/table views.
 */
export function FileTypeIcon({ type, format, size = "xs", className }: FileTypeIconProps) {
  const sizeClasses = sizeMap[size];
  const style = getFileTypeStyle(type, format);
  const Icon = style.icon;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center",
        sizeClasses.rounded,
        style.bg,
        sizeClasses.container,
        className
      )}
    >
      <Icon className={cn(sizeClasses.icon, style.text)} />
    </div>
  );
}

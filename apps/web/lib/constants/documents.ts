import type { DocumentFormat } from "@workspace/types/records";

export const DOCUMENT_IMAGE_FORMATS: DocumentFormat[] = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "heic",
  "heif",
  "tiff",
  "tif",
  "gif",
  "bmp",
];

export const DOCUMENT_FILE_EXTENSIONS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
  ".tiff",
  ".tif",
  ".gif",
  ".bmp",
];

export const DOCUMENT_ACCEPT_ATTRIBUTE = `${DOCUMENT_FILE_EXTENSIONS.join(",")},image/*`;

export const DOCUMENT_FORMAT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All Formats" },
  { value: "pdf", label: "PDF" },
  { value: "images", label: "All Images" },
  { value: "jpg", label: "JPG" },
  { value: "jpeg", label: "JPEG" },
  { value: "png", label: "PNG" },
  { value: "webp", label: "WebP" },
  { value: "heic", label: "HEIC" },
  { value: "heif", label: "HEIF" },
  { value: "tiff", label: "TIFF" },
  { value: "tif", label: "TIF" },
  { value: "gif", label: "GIF" },
  { value: "bmp", label: "BMP" },
];

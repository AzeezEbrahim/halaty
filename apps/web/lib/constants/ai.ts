export const AI_OPERATION_OCR = "ocr" as const;

export const AI_CREDITS_PER_OCR = Number(
  process.env.AI_CREDITS_PER_OCR ?? "1"
);

export const AI_OPERATION_OCR = "ocr" as const;
export const AI_OPERATION_CHAT = "chat" as const;

/** Document extraction: OCR + LLM + normalization + embeddings */
export const AI_CREDITS_PER_EXTRACTION = Number(
  process.env.AI_CREDITS_PER_EXTRACTION ?? "3"
);

/** Chat message: query embedding + vector search + LLM response */
export const AI_CREDITS_PER_CHAT = Number(
  process.env.AI_CREDITS_PER_CHAT ?? "1"
);

/** @deprecated Use AI_CREDITS_PER_EXTRACTION instead */
export const AI_CREDITS_PER_OCR = AI_CREDITS_PER_EXTRACTION;

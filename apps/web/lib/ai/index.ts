/**
 * AI Module
 *
 * Provides AI-powered features for the Halaty health records app:
 * - OCR (Optical Character Recognition) for documents
 * - Text summarization
 * - More features coming soon...
 */

export { getAIConfig, isAIAvailable, type AIConfig, type AIProvider } from "./config";
export { performOCR, getMimeType, type OCRResult, type Biomarker } from "./ocr";

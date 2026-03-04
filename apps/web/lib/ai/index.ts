export { getAIConfig, isAIAvailable, isAIServiceConfigured, type AIConfig, type AIProvider } from "./config";
export { performOCR, getMimeType, type OCRResult, type Biomarker } from "./ocr";
export {
  triggerExtraction,
  getDocumentStatus,
  prefillDocument,
  fixLabResult,
  fixLabResultsBatch,
  renormalizeLabResult,
  renormalizeLabResultsBatch,
  sendChatMessage,
  getConversations,
  getMessages,
  type DocumentStatusResponse,
  type PrefillResponse,
  type LabResultSuggestion,
  type FixLabResultResponse,
} from "./client";

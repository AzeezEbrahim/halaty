/**
 * AI OCR Module
 *
 * Two-stage pipeline:
 * 1. Tesseract.js (free OCR) - Extract text from images
 * 2. GLM-4.7 (reasoning model) - Analyze and structure the extracted text
 */

import { getAIConfig, type AIConfig } from "./config";
import Tesseract from "tesseract.js";

// Timeout constants
const API_TIMEOUT_MS = 120000; // 120 seconds for LLM analysis

export interface Biomarker {
  name: string;
  value: number;
  unit: string;
  referenceMin?: number;
  referenceMax?: number;
  status: "normal" | "high" | "low" | "unknown";
}

export interface OCRResult {
  success: boolean;
  extractedText?: string;
  summary?: string;
  biomarkers?: Biomarker[];
  documentType?: string;
  error?: string;
}

/**
 * Create a fetch with timeout using AbortController
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number = API_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Request timed out after ${timeoutMs / 1000} seconds`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface LLMResponse {
  choices: Array<{
    finish_reason?: string;
    message: {
      content: string;
      reasoning_content?: string; // GLM-4.7 uses this for reasoning models
    };
  }>;
}

/**
 * Stage 1: Extract text from image using Tesseract.js OCR
 * Free, runs locally, supports multiple languages
 */
async function extractTextWithOCR(imageBase64: string, mimeType: string): Promise<string> {
  console.log("[OCR] Stage 1: Tesseract OCR starting");
  console.log("[OCR] Image size:", Math.round(imageBase64.length / 1024), "KB");

  const imageDataUrl = `data:${mimeType};base64,${imageBase64}`;

  try {
    // Use English + Arabic for medical documents
    const result = await Tesseract.recognize(imageDataUrl, "eng+ara", {
      logger: (m) => {
        if (m.status === "recognizing text") {
          console.log(`[OCR] Progress: ${Math.round((m.progress || 0) * 100)}%`);
        }
      },
    });

    console.log("[OCR] Stage 1 complete. Confidence:", result.data.confidence);
    console.log("[OCR] Extracted text length:", result.data.text.length);
    return result.data.text;
  } catch (error) {
    console.error("[OCR] Tesseract error:", error);
    throw new Error(`OCR failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

/**
 * Extract text from a PDF using pdf-parse v2
 */
async function extractTextFromPDF(pdfBase64: string): Promise<string> {
  console.log("[OCR] Starting PDF text extraction...");
  console.log("[OCR] PDF size:", Math.round(pdfBase64.length / 1024), "KB");

  try {
    // Dynamic import pdf-parse v2
    const { PDFParse } = await import("pdf-parse");
    const buffer = Buffer.from(pdfBase64, "base64");
    // Convert Buffer to Uint8Array for pdf-parse v2
    const uint8Array = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const parser = new PDFParse({ data: uint8Array });
    const textResult = await parser.getText();

    console.log("[OCR] PDF extraction complete. Pages:", textResult.pages.length);
    return textResult.pages.map(p => p.text).join("\n\n");
  } catch (error) {
    console.error("[OCR] PDF extraction error:", error);
    throw new Error(`PDF extraction failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

interface AnalysisResult {
  summary: string;
  biomarkers: Biomarker[];
  documentType: string;
}

/**
 * Parse biomarkers from AI response
 */
function parseBiomarkers(response: string): Biomarker[] {
  try {
    // Try multiple patterns to find JSON
    const patterns = [
      /```json\s*([\s\S]*?)\s*```/,           // Standard markdown code block
      /```\s*([\s\S]*?)\s*```/,               // Code block without language
      /\{[\s\S]*"biomarkers"\s*:\s*\[[\s\S]*\]\s*\}/, // Raw JSON object
    ];

    let jsonStr: string | null = null;

    for (const pattern of patterns) {
      const match = response.match(pattern);
      if (match) {
        jsonStr = match[1] || match[0];
        break;
      }
    }

    if (!jsonStr) {
      console.log("[OCR] No JSON block found in response");
      return [];
    }

    // Clean up the JSON string
    jsonStr = jsonStr.trim();

    // Try to parse
    const parsed = JSON.parse(jsonStr);
    console.log("[OCR] Successfully parsed JSON:", JSON.stringify(parsed).substring(0, 200));

    if (!parsed.biomarkers || !Array.isArray(parsed.biomarkers)) {
      console.log("[OCR] No biomarkers array in parsed JSON");
      return [];
    }

    const biomarkers = parsed.biomarkers.map((b: Record<string, unknown>) => ({
      name: String(b.name || ""),
      value: Number(b.value) || 0,
      unit: String(b.unit || ""),
      referenceMin: b.referenceMin !== null && b.referenceMin !== undefined ? Number(b.referenceMin) : undefined,
      referenceMax: b.referenceMax !== null && b.referenceMax !== undefined ? Number(b.referenceMax) : undefined,
      status: (b.status === "normal" || b.status === "high" || b.status === "low") ? b.status : "unknown",
    }));

    console.log("[OCR] Parsed", biomarkers.length, "biomarkers");
    return biomarkers;
  } catch (error) {
    console.error("[OCR] Failed to parse biomarkers:", error);
    console.log("[OCR] Response excerpt:", response.substring(0, 500));
    return [];
  }
}

/**
 * Parse document type from AI response
 */
function parseDocumentType(response: string): string {
  const match = response.match(/## Document Type\s*\n+([^\n#]+)/);
  return match?.[1]?.trim() ?? "Unknown";
}

/**
 * Parse unified JSON response from AI
 */
function parseUnifiedResponse(response: string): AnalysisResult {
  try {
    // First, try to parse the entire response as JSON (model may return raw JSON)
    const trimmed = response.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.biomarkers && Array.isArray(parsed.biomarkers)) {
          console.log("[OCR] Successfully parsed raw JSON response");
          return {
            summary: String(parsed.summary || ""),
            documentType: String(parsed.documentType || "Unknown"),
            biomarkers: (parsed.biomarkers || []).map((b: Record<string, unknown>) => ({
              name: String(b.name || ""),
              value: Number(b.value) || 0,
              unit: String(b.unit || ""),
              referenceMin: b.referenceMin !== null && b.referenceMin !== undefined ? Number(b.referenceMin) : undefined,
              referenceMax: b.referenceMax !== null && b.referenceMax !== undefined ? Number(b.referenceMax) : undefined,
              status: (b.status === "normal" || b.status === "high" || b.status === "low") ? b.status : "unknown",
            })),
          };
        }
      } catch {
        // Not valid JSON, continue with pattern matching
      }
    }

    // Try to find JSON object in response (may be wrapped in code blocks or inline)
    const patterns = [
      /```json\s*([\s\S]*?)\s*```/,           // Markdown code block
      /```\s*([\s\S]*?)\s*```/,               // Code block without language
      /(\{[\s\S]*"biomarkers"\s*:\s*\[[\s\S]*\][\s\S]*\})/, // Raw JSON with biomarkers array
    ];

    let jsonStr: string | null = null;

    for (const pattern of patterns) {
      const match = response.match(pattern);
      if (match) {
        jsonStr = match[1] || match[0];
        break;
      }
    }

    if (jsonStr) {
      jsonStr = jsonStr.trim();
      const parsed = JSON.parse(jsonStr);
      console.log("[OCR] Successfully parsed unified JSON");

      return {
        summary: String(parsed.summary || ""),
        documentType: String(parsed.documentType || "Unknown"),
        biomarkers: (parsed.biomarkers || []).map((b: Record<string, unknown>) => ({
          name: String(b.name || ""),
          value: Number(b.value) || 0,
          unit: String(b.unit || ""),
          referenceMin: b.referenceMin !== null && b.referenceMin !== undefined ? Number(b.referenceMin) : undefined,
          referenceMax: b.referenceMax !== null && b.referenceMax !== undefined ? Number(b.referenceMax) : undefined,
          status: (b.status === "normal" || b.status === "high" || b.status === "low") ? b.status : "unknown",
        })),
      };
    }
  } catch (error) {
    console.log("[OCR] Failed to parse unified JSON, trying section parsing:", error);
  }

  // Fallback to section-based parsing
  return {
    summary: parseSummary(response),
    biomarkers: parseBiomarkers(response),
    documentType: parseDocumentType(response),
  };
}

/**
 * Parse summary from AI response (fallback)
 */
function parseSummary(response: string): string {
  // Try to find summary section
  const match = response.match(/## Summary\s*\n+([\s\S]*?)(?:$|##)/);
  if (match?.[1]?.trim()) {
    return match[1].trim();
  }

  // Fallback: return full response minus the JSON block
  const withoutJson = response.replace(/```json[\s\S]*?```/g, "").replace(/```[\s\S]*?```/g, "");
  return withoutJson.trim() || response.trim();
}

/**
 * Stage 2: Analyze extracted text using LLM (GLM-4.7)
 */
async function analyzeWithLLM(config: AIConfig, extractedText: string): Promise<AnalysisResult> {
  const apiUrl = config.baseUrl
    ? `${config.baseUrl}/chat/completions`
    : "https://open.bigmodel.cn/api/paas/v4/chat/completions";

  console.log("[OCR] Stage 2: LLM Analysis starting");
  console.log("[OCR] API URL:", apiUrl);
  console.log("[OCR] Model:", config.model);
  console.log("[OCR] Text length:", extractedText.length, "chars");

  const analysisPrompt = `Extract all numeric health measurements from this medical document as JSON.

Output ONLY this JSON (no other text):
{"documentType":"Physical Exam","biomarkers":[{"name":"Test Name","value":123.4,"unit":"mg/dL","referenceMin":70,"referenceMax":100,"status":"normal"}],"summary":"Brief findings"}

Rules:
- Extract ALL numbers: BP (split systolic/diastolic), heart rate, BMI, weight, height, glucose, cholesterol, etc.
- status: "normal" if in range, "high" if above max, "low" if below min
- Use null for missing reference ranges

Document text:
${extractedText}`;

  const response = await fetchWithTimeout(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: "user", content: analysisPrompt }],
      max_tokens: 4000, // Increased for reasoning models
    }),
  });

  console.log("[OCR] Stage 2 response status:", response.status);

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[OCR] LLM API error:", errorText);
    throw new Error(`LLM API error: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as LLMResponse;
  const choice = data.choices[0];

  // GLM-4.7 is a reasoning model - check both content and reasoning_content
  let content = choice?.message?.content || "";
  const reasoningContent = choice?.message?.reasoning_content || "";

  console.log("[OCR] LLM finish_reason:", choice?.finish_reason);
  console.log("[OCR] LLM content length:", content.length);
  console.log("[OCR] LLM reasoning_content length:", reasoningContent.length);

  // If content is empty but reasoning_content has data, try to extract from reasoning
  if (!content && reasoningContent) {
    console.log("[OCR] Content empty, extracting from reasoning_content");
    content = reasoningContent;
  }

  console.log("[OCR] Final content length:", content.length);
  console.log("[OCR] Content preview:", content.substring(0, 500));

  // Try to parse as unified JSON first, then fall back to section parsing
  const result = parseUnifiedResponse(content);

  console.log("[OCR] Parsed summary length:", result.summary.length);
  console.log("[OCR] Parsed biomarkers count:", result.biomarkers.length);
  console.log("[OCR] Parsed document type:", result.documentType);

  return result;
}

/**
 * Main OCR function - two-stage pipeline
 * Stage 1: Tesseract OCR extracts text (free, local)
 * Stage 2: GLM-4.7 analyzes the text
 */
export async function performOCR(
  imageBase64: string,
  mimeType: string
): Promise<OCRResult> {
  try {
    const config = getAIConfig();
    console.log("[OCR] Starting two-stage document processing");
    console.log("[OCR] MIME type:", mimeType);

    let extractedText: string;

    // Stage 1: Extract text
    if (mimeType === "application/pdf") {
      extractedText = await extractTextFromPDF(imageBase64);
    } else {
      extractedText = await extractTextWithOCR(imageBase64, mimeType);
    }

    if (!extractedText || extractedText.trim().length < 10) {
      return {
        success: false,
        error: "Could not extract text from document. The image may be unclear or contain no readable text.",
      };
    }

    // Stage 2: Analyze with LLM
    const analysis = await analyzeWithLLM(config, extractedText);

    return {
      success: true,
      extractedText,
      summary: analysis.summary,
      biomarkers: analysis.biomarkers,
      documentType: analysis.documentType,
    };
  } catch (error) {
    console.error("[OCR] Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Document processing failed",
    };
  }
}

/**
 * Get MIME type from file format
 */
export function getMimeType(format: string): string {
  const mimeTypes: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    heic: "image/heic",
    heif: "image/heif",
    tiff: "image/tiff",
    tif: "image/tiff",
    gif: "image/gif",
    bmp: "image/bmp",
  };
  return mimeTypes[format.toLowerCase()] || "application/octet-stream";
}

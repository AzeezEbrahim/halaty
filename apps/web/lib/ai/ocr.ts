import { getAIConfig, type AIConfig } from "./config";

// Timeout constants
const OCR_TIMEOUT_MS = 180000; // 180 seconds for OCR (handles large PDFs up to 100 pages)
const LLM_TIMEOUT_MS = 120000; // 120 seconds for LLM analysis

// GLM-OCR API endpoint
const GLM_OCR_API_URL = process.env.GLM_OCR_API_URL ?? "https://api.z.ai/api/paas/v4/layout_parsing";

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
  pageCount?: number;
  error?: string;
}

/**
 * Create a fetch with timeout using AbortController
 */
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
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

interface GLMOCRResponse {
  id: string;
  created: number;
  model: string;
  md_results?: string;
  layout_details?: Array<Array<{
    index: number;
    label: "image" | "text" | "formula" | "table";
    bbox_2d: [number, number, number, number];
    content: string;
    height: number;
    width: number;
  }>>;
  data_info?: {
    num_pages: number;
    pages: Array<{ width: number; height: number }>;
  };
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  request_id?: string;
  error?: {
    code: string;
    message: string;
  };
}

interface LLMResponse {
  choices: Array<{
    finish_reason?: string;
    message: {
      content: string;
      reasoning_content?: string;
    };
  }>;
}

/**
 * Stage 1: Extract text from image/PDF using GLM-OCR
 * SOTA OCR model with 0.9B parameters, supports up to 100 pages
 */
async function extractTextWithGLMOCR(
  config: AIConfig,
  fileBase64: string,
  mimeType: string
): Promise<{ text: string; pageCount: number }> {
  // GLM-OCR accepts base64 with data URL prefix
  const fileInput = `data:${mimeType};base64,${fileBase64}`;

  const response = await fetchWithTimeout(
    GLM_OCR_API_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.GLM_OCR_MODEL ?? "glm-ocr",
        file: fileInput,
      }),
    },
    OCR_TIMEOUT_MS
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`GLM-OCR API error: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as GLMOCRResponse;

  if (data.error) {
    throw new Error(`GLM-OCR error: ${data.error.code} - ${data.error.message}`);
  }

  const pageCount = data.data_info?.num_pages ?? 1;

  // Extract text from markdown results (primary output)
  let extractedText = data.md_results || "";

  // If md_results is empty, try to extract from layout_details
  if (!extractedText && data.layout_details) {
    const textParts: string[] = [];
    for (const page of data.layout_details) {
      for (const element of page) {
        if (element.content) {
          textParts.push(element.content);
        }
      }
    }
    extractedText = textParts.join("\n\n");
  }

  return { text: extractedText, pageCount };
}

interface AnalysisResult {
  summary: string;
  biomarkers: Biomarker[];
  documentType: string;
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
    // Failed to parse JSON, fallback to empty result
  }

  // Fallback to empty result
  return {
    summary: response.substring(0, 500),
    biomarkers: [],
    documentType: "Unknown",
  };
}

/**
 * Stage 2: Analyze extracted text using LLM (GLM-4.7)
 */
async function analyzeWithLLM(config: AIConfig, extractedText: string): Promise<AnalysisResult> {
  if (!config.baseUrl) throw new Error("OPENAI_BASE_URL env var is required for LLM analysis");
  const apiUrl = `${config.baseUrl}/chat/completions`;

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
      max_tokens: 4000,
    }),
  }, LLM_TIMEOUT_MS);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LLM API error: ${response.status} - ${errorText}`);
  }

  const data = (await response.json()) as LLMResponse;
  const choice = data.choices[0];

  // GLM-4.7 is a reasoning model - check both content and reasoning_content
  let content = choice?.message?.content || "";
  const reasoningContent = choice?.message?.reasoning_content || "";

  // If content is empty but reasoning_content has data, try to extract from reasoning
  if (!content && reasoningContent) {
    content = reasoningContent;
  }

  return parseUnifiedResponse(content);
}

/**
 * Main OCR function - two-stage pipeline
 * Stage 1: GLM-OCR extracts text (SOTA, handles images and PDFs)
 * Stage 2: GLM-4.7 analyzes the text
 */
export async function performOCR(
  fileBase64: string,
  mimeType: string
): Promise<OCRResult> {
  try {
    const config = getAIConfig();

    // Stage 1: Extract text with GLM-OCR
    const ocrOutput = await extractTextWithGLMOCR(config, fileBase64, mimeType);

    if (!ocrOutput.text || ocrOutput.text.trim().length < 10) {
      return {
        success: false,
        error: "Could not extract text from document. The image may be unclear or contain no readable text.",
      };
    }

    // Stage 2: Analyze with LLM
    const analysis = await analyzeWithLLM(config, ocrOutput.text);

    return {
      success: true,
      extractedText: ocrOutput.text,
      summary: analysis.summary,
      biomarkers: analysis.biomarkers,
      documentType: analysis.documentType,
      pageCount: ocrOutput.pageCount,
    };
  } catch (error) {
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

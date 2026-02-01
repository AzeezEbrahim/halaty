/**
 * AI Configuration
 *
 * This module handles AI provider configuration.
 * Currently supports: GLM-4 (ZhipuAI), OpenAI, or any OpenAI-compatible API
 */

export type AIProvider = "glm" | "openai";

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model: string;
  visionModel?: string; // Separate vision model for OCR (if different from text model)
  visionApiKey?: string; // Separate API key for vision (GLM API)
  baseUrl?: string;
}

/**
 * Get the configured AI provider and settings
 */
export function getAIConfig(): AIConfig {
  // Check for OpenAI API key first (supports custom base URL)
  const openaiKey = process.env.OPENAI_API_KEY;
  const openaiBaseUrl = process.env.OPENAI_BASE_URL;
  const openaiModel = process.env.OPENAI_MODEL;
  const openaiVisionModel = process.env.OPENAI_VISION_MODEL;

  // GLM API key for vision (can be used alongside OpenAI for text analysis)
  const glmKey = process.env.GLM_API_KEY;

  if (openaiKey && !openaiKey.includes("your-") && !openaiKey.includes("sk-your-")) {
    return {
      provider: "openai",
      apiKey: openaiKey,
      model: openaiModel || "gpt-4o-mini",
      visionModel: openaiVisionModel,
      visionApiKey: glmKey || openaiKey, // Use GLM key for vision if available
      baseUrl: openaiBaseUrl,
    };
  }

  // Fall back to GLM
  if (glmKey && !glmKey.includes("your-")) {
    return {
      provider: "glm",
      apiKey: glmKey,
      model: process.env.GLM_MODEL || "glm-4v-plus",
      visionApiKey: glmKey,
      baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    };
  }

  throw new Error("No AI API key configured. Set OPENAI_API_KEY or GLM_API_KEY in .env.local");
}

/**
 * Check if AI is configured and available
 */
export function isAIAvailable(): boolean {
  try {
    const config = getAIConfig();
    // Also verify the API key is not a placeholder
    if (!config.apiKey || config.apiKey.includes("your-") || config.apiKey.includes("sk-your-")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

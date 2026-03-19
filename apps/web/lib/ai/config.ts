export type AIProvider = "glm";

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
}

/**
 * Get the configured AI settings
 */
export function getAIConfig(): AIConfig {
  // Check for GLM config first, then fallback to OpenAI-compatible config
  const apiKey = process.env.GLM_API_KEY || process.env.OPENAI_API_KEY;

  if (!apiKey || apiKey.includes("your-")) {
    throw new Error("AI service not configured. Set GLM_API_KEY or OPENAI_API_KEY in .env.local");
  }

  const baseUrl = process.env.OPENAI_BASE_URL;
  if (!baseUrl) throw new Error("OPENAI_BASE_URL env var is required");

  const model = process.env.GLM_MODEL || process.env.OPENAI_MODEL;
  if (!model) throw new Error("GLM_MODEL or OPENAI_MODEL env var is required");

  return {
    provider: "glm",
    apiKey,
    model,
    baseUrl,
  };
}

/**
 * Check if the Python AI service is configured
 */
export function isAIServiceConfigured(): boolean {
  const url = process.env.AI_SERVICE_URL;
  const key = process.env.AI_SERVICE_API_KEY;
  return Boolean(url && key && !key.includes("your-"));
}

/**
 * Check if AI is configured and available (Python service OR legacy keys)
 */
export function isAIAvailable(): boolean {
  if (isAIServiceConfigured()) {
    return true;
  }
  try {
    const config = getAIConfig();
    return Boolean(config.apiKey && !config.apiKey.includes("your-"));
  } catch {
    return false;
  }
}

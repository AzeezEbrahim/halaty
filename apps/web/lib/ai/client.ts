/**
 * HTTP client for the Python AI Service.
 *
 * Extraction endpoints use AI_SERVICE_API_KEY (service-to-service).
 * Chat endpoints use the user's Supabase access token (JWT).
 */

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY || '';

// ── Extraction (service-to-service auth) ───────────────────────────────

interface ExtractionJobResponse {
  job_id: string;
  status: string;
}

interface ExtractionStatusResponse {
  job_id: string;
  status: string;
  progress_percent: number;
  result: Record<string, unknown> | null;
  error: string | null;
}

export async function triggerExtraction(
  documentId: string,
  options?: { extractionFlow?: string; llmProvider?: string }
): Promise<ExtractionJobResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/extract`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({
      document_id: documentId,
      extraction_flow: options?.extractionFlow,
      llm_provider: options?.llmProvider,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Extraction trigger failed: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function getExtractionStatus(jobId: string): Promise<ExtractionStatusResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/extract/${jobId}`, {
    headers: {
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to get extraction status: ${response.status}`);
  }

  return response.json();
}

export async function getExtractionVisualization(jobId: string): Promise<string> {
  const response = await fetch(`${AI_SERVICE_URL}/extract/${jobId}/visualization`, {
    headers: {
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to get visualization: ${response.status}`);
  }

  return response.text();
}

// ── Chat (user JWT auth) ───────────────────────────────────────────────

interface ChatSource {
  document_id: string;
  document_title: string;
  page: number | null;
  relevance_score: number;
  excerpt: string;
  bbox: Record<string, unknown> | null;
}

interface ChatResponse {
  conversation_id: string;
  response: string;
  sources: ChatSource[];
  credits_remaining: number | null;
}

interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

interface MessageResponse {
  id: string;
  role: string;
  content: string;
  sources: ChatSource[];
  created_at: string;
}

interface ContextReference {
  type: string;
  id: string;
  title: string;
}

export async function sendChatMessage(
  profileId: string,
  message: string,
  supabaseAccessToken: string,
  options?: {
    conversationId?: string;
    llmProvider?: string;
    contextReferences?: ContextReference[];
    attachmentPaths?: string[];
  }
): Promise<ChatResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${supabaseAccessToken}`,
    },
    body: JSON.stringify({
      profile_id: profileId,
      message,
      conversation_id: options?.conversationId,
      llm_provider: options?.llmProvider,
      context_references: options?.contextReferences ?? [],
      attachment_paths: options?.attachmentPaths ?? [],
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Chat failed: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function getConversations(
  profileId: string,
  supabaseAccessToken: string
): Promise<ConversationSummary[]> {
  const response = await fetch(
    `${AI_SERVICE_URL}/chat/conversations?profile_id=${encodeURIComponent(profileId)}`,
    {
      headers: {
        Authorization: `Bearer ${supabaseAccessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to get conversations: ${response.status}`);
  }

  return response.json();
}

export async function getMessages(
  conversationId: string,
  supabaseAccessToken: string
): Promise<MessageResponse[]> {
  const response = await fetch(
    `${AI_SERVICE_URL}/chat/conversations/${conversationId}/messages`,
    {
      headers: {
        Authorization: `Bearer ${supabaseAccessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to get messages: ${response.status}`);
  }

  return response.json();
}

// ── Terminology ────────────────────────────────────────────────────────

interface NormalizeResponse {
  original_term: string;
  canonical_name: string | null;
  code: string | null;
  code_system: string | null;
  category: string | null;
  canonical_unit: string | null;
  mapping_method: string | null;
  confidence: number;
}

export async function normalizeTerm(
  term: string,
  category: string = 'lab_result'
): Promise<NormalizeResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/terminology/normalize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({ term, category }),
  });

  if (!response.ok) {
    throw new Error(`Normalization failed: ${response.status}`);
  }

  return response.json();
}

// ── Utilities ──────────────────────────────────────────────────────────

// isAIServiceConfigured is now exported from config.ts

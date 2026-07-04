/**
 * HTTP client for the Python AI Service (ai-v2).
 *
 * Document endpoints use AI_SERVICE_API_KEY (service-to-service).
 * Chat endpoints use the user's Supabase access token (JWT).
 */

// Optional at import time — document/voice-note endpoints require the Python ai-v3 service.
// On deployments without it (e.g. a free serverless showcase) these vars are unset. We do NOT
// throw at module load, so pages that merely import these actions still render; the fetch calls
// below fail at call time instead (document processing is inert on such deployments).
const AI_SERVICE_URL = process.env.AI_SERVICE_URL;
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY;

// ── Document processing (service-to-service auth) ────────────────────

interface ProcessResponse {
  job_id: string;
  status: string;
}

export interface DocumentStatusResponse {
  document_id: string;
  status: string;
  progress_percent: number;
  result: Record<string, unknown> | null;
  error: string | null;
}

export interface PrefillResponse {
  title: string | null;
  document_date: string | null;
  hospital_name: string | null;
  doctor_name: string | null;
  tags: string[];
  notes: string | null;
  document_type: string | null;
  ai_assisted: boolean;
}

export async function triggerExtraction(
  documentId: string,
  startFromLayer?: string,
): Promise<ProcessResponse> {
  const body: Record<string, string> = { document_id: documentId };
  if (startFromLayer) body.start_from_layer = startFromLayer;

  const response = await fetch(`${AI_SERVICE_URL}/documents/process`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Extraction trigger failed: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function getDocumentStatus(documentId: string): Promise<DocumentStatusResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/documents/${documentId}/status`, {
    headers: {
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to get document status: ${response.status}`);
  }

  return response.json();
}

export async function prefillDocument(
  storagePath: string,
  fileFormat: string,
  documentId?: string,
): Promise<PrefillResponse> {
  const body: Record<string, string> = {
    storage_path: storagePath,
    file_format: fileFormat,
  };
  if (documentId) {
    body.document_id = documentId;
  }

  const response = await fetch(`${AI_SERVICE_URL}/documents/prefill`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Prefill failed: ${response.status} - ${error}`);
  }

  return response.json();
}

// ── Lab result fix (service-to-service auth) ────────────────────────────

export interface LabResultSuggestion {
  lab_result_id: string;
  current_value: number | null;
  suggested_value: number | null;
  current_unit: string | null;
  suggested_unit: string | null;
  current_ref_min: number | null;
  suggested_ref_min: number | null;
  current_ref_max: number | null;
  suggested_ref_max: number | null;
  suggested_is_abnormal: boolean | null;
  confidence: number;
  reasoning: string;
}

export interface FixLabResultResponse {
  suggestions: LabResultSuggestion[];
}

export async function fixLabResult(
  labResultId: string,
  documentId: string,
): Promise<FixLabResultResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/documents/fix-lab-result`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({
      lab_result_id: labResultId,
      document_id: documentId,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Fix lab result failed: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function fixLabResultsBatch(
  documentId: string,
  labResultIds: string[],
): Promise<FixLabResultResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/documents/fix-lab-results-batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({
      document_id: documentId,
      lab_result_ids: labResultIds,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Batch fix lab results failed: ${response.status} - ${error}`);
  }

  return response.json();
}

// ── Deep Analyze (service-to-service auth) ───────────────────────────────

export interface DeepAnalyzeResponse {
  suggestions: LabResultSuggestion[];
  total_labs_checked: number;
  corrections_found: number;
}

export async function deepAnalyze(
  documentId: string,
): Promise<DeepAnalyzeResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/documents/deep-analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({ document_id: documentId }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Deep analyze failed: ${response.status} - ${error}`);
  }

  return response.json();
}

// ── Re-normalization (service-to-service auth) ──────────────────────────

export async function renormalizeLabResult(labResultId: string): Promise<void> {
  const response = await fetch(`${AI_SERVICE_URL}/documents/renormalize-lab-result`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({ lab_result_id: labResultId }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Renormalize failed: ${response.status} - ${error}`);
  }
}

export async function renormalizeLabResultsBatch(labResultIds: string[]): Promise<void> {
  const response = await fetch(`${AI_SERVICE_URL}/documents/renormalize-lab-results-batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({ lab_result_ids: labResultIds }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Batch renormalize failed: ${response.status} - ${error}`);
  }
}

// ── Voice Notes (service-to-service auth) ─────────────────────────────

export interface TranscribeResponse {
  voice_note_id: string;
  transcript: string;
  duration_seconds: number | null;
  embedding_count: number;
}

export async function transcribeVoiceNote(voiceNoteId: string): Promise<TranscribeResponse> {
  const response = await fetch(`${AI_SERVICE_URL}/voice-notes/transcribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({ voice_note_id: voiceNoteId }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Transcription failed: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function embedStandaloneData(profileId: string): Promise<{ embedding_count: number }> {
  const response = await fetch(`${AI_SERVICE_URL}/voice-notes/embed-standalone`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
    },
    body: JSON.stringify({ profile_id: profileId }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Standalone embedding failed: ${response.status} - ${error}`);
  }

  return response.json();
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

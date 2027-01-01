/**
 * Chat API route — tool-based RAG with manual tool execution.
 *
 * Flow: extract message → call tools to gather context → send context + message to LLM → stream response.
 * Tools are executed server-side before the LLM call (not via AI SDK tool calling)
 * to avoid LiteLLM streaming format incompatibilities.
 */

import { generateText, createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import { getTools } from '@/lib/ai/tools';
import { buildSystemPrompt } from '@/lib/ai/prompt-variables';
import { deductAiCredits } from '@/lib/actions/ai-credits';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { isDemoMode } from '@/lib/constants/demo';
import { getTranslations } from '@/lib/i18n/server';

// Chat LLM provider — any OpenAI-compatible endpoint.
// Default: the self-hosted LiteLLM proxy (LITELLM_URL + '/v1').
// Override CHAT_BASE_URL to point straight at another OpenAI-compatible API
// (e.g. Gemini's OpenAI endpoint) for deployments without a LiteLLM box.
// CHAT_API_KEY overrides LITELLM_API_KEY when set.
const CHAT_API_KEY = process.env.CHAT_API_KEY ?? process.env.LITELLM_API_KEY;
if (!CHAT_API_KEY && !isDemoMode()) throw new Error('CHAT_API_KEY or LITELLM_API_KEY env var is required');
const CHAT_BASE_URL =
  process.env.CHAT_BASE_URL ??
  (process.env.LITELLM_URL ? `${process.env.LITELLM_URL}/v1` : undefined);
if (!CHAT_BASE_URL && !isDemoMode()) throw new Error('CHAT_BASE_URL or LITELLM_URL env var is required');
const CHAT_MODEL = process.env.CHAT_MODEL ?? 'gemini-flash';
const CHAT_PROVIDER_LABEL = process.env.CHAT_PROVIDER_LABEL ?? 'litellm';

const chatProvider = createOpenAI({
  apiKey: CHAT_API_KEY,
  baseURL: CHAT_BASE_URL,
});

export const maxDuration = 60;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractUserMessage(body: Record<string, any>): string {
  const messages = body.messages as Array<{ role: string; parts?: Array<{ type: string; text?: string }>; content?: string }> | undefined;
  if (!messages?.length) return '';
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  if (!lastUser) return '';
  if (lastUser.parts) return lastUser.parts.filter((p) => p.type === 'text' && p.text).map((p) => p.text).join('');
  return typeof lastUser.content === 'string' ? lastUser.content : '';
}

/**
 * Pre-execute tools based on the user's message to gather context.
 * Returns a context string to inject into the system prompt.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ToolFn = { execute?: (args: any, opts?: any) => Promise<any> };

async function callTool(tool: ToolFn, args: Record<string, unknown>): Promise<unknown> {
  if (!tool.execute) return null;
  return tool.execute(args, {});
}

async function gatherContext(
  message: string,
  profileId: string,
  userId: string,
  contextReferences?: Array<{ type: string; id: string; title: string }>,
): Promise<string> {
  const tools = getTools(profileId, userId);
  const parts: string[] = [];

  // Always run a semantic search
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const searchResult = await callTool(tools.searchHealthRecords as any, { query: message }) as any;
    if (searchResult?.results?.length) {
      parts.push('## Search Results\n' + searchResult.results.map((r: { document_title: string; chunk_text: string; similarity: number }) =>
        `[${r.document_title}] (relevance: ${(r.similarity * 100).toFixed(0)}%)\n${r.chunk_text}`
      ).join('\n\n'));
    }
  } catch { /* ignore */ }

  const lower = message.toLowerCase();

  // Run relevant tools based on keywords (both English and Arabic)
  const toolCalls: Promise<void>[] = [];

  const isLabQuery = /lab|test|result|تحالي|نتائج|فحص|hemoglobin|glucose|cholesterol|cbc|تحليل/.test(lower);
  const isMedQuery = /med|drug|دواء|أدوية|علاج|pill|prescription|وصف/.test(lower);
  const isVitalQuery = /vital|blood pressure|heart|pulse|temp|ضغط|نبض|حرار|وزن|weight|height/.test(lower);
  const isDiagQuery = /diagnos|تشخيص|condition|مرض|حالة/.test(lower);
  const isDocQuery = /doc|مستند|تقرير|report|upload|ملف/.test(lower);
  const isImagingQuery = /imaging|scan|ct|mri|xray|x-ray|ultrasound|أشعة|تصوير|صورة/.test(lower);
  const isVoiceQuery = /voice|note|audio|record|صوت|تسجيل|listen/.test(lower);
  const isCaseStudyQuery = /case stud|حالة دراس|case|ملف طبي|prepared|doctor/.test(lower);
  const isShareQuery = /share|مشارك|shared|link|رابط|sent to doctor/.test(lower);
  const isSummaryQuery = /summary|ملخص|overview|health|صح|عام|what do i have|what.*record|ماذا|كل|list.*all|everything/.test(lower);

  if (isLabQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const labs = await callTool(tools.getLabResults as any, { limit: 20 }) as any;
        if (labs?.results?.length) parts.push('## Lab Results\n' + JSON.stringify(labs.results, null, 2));
      } catch { /* ignore */ }
    })());
  }

  if (isMedQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const meds = await callTool(tools.getMedications as any, { activeOnly: !lower.includes('all') }) as any;
        if (meds?.medications?.length) parts.push('## Medications\n' + JSON.stringify(meds.medications, null, 2));
      } catch { /* ignore */ }
    })());
  }

  if (isVitalQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const vitals = await callTool(tools.getVitalSigns as any, { limit: 10 }) as any;
        if (vitals?.vitals?.length) parts.push('## Vital Signs\n' + JSON.stringify(vitals.vitals, null, 2));
      } catch { /* ignore */ }
    })());
  }

  if (isDiagQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const dx = await callTool(tools.getDiagnoses as any, {}) as any;
        if (dx?.diagnoses?.length) parts.push('## Diagnoses\n' + JSON.stringify(dx.diagnoses, null, 2));
      } catch { /* ignore */ }
    })());
  }

  if (isDocQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const docs = await callTool(tools.getDocuments as any, {}) as any;
        if (docs?.documents?.length) parts.push('## Documents\n' + JSON.stringify(docs.documents, null, 2));
        else parts.push('## Documents\nNo documents found in records.');
      } catch { /* ignore */ }
    })());
  }

  if (isImagingQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const imaging = await callTool(tools.getImagingStudies as any, {}) as any;
        if (imaging?.imaging_studies?.length) parts.push('## Imaging Studies\n' + JSON.stringify(imaging.imaging_studies, null, 2));
        else parts.push('## Imaging Studies\nNo imaging studies found in records.');
      } catch { /* ignore */ }
    })());
  }

  if (isVoiceQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const vn = await callTool(tools.getVoiceNotes as any, {}) as any;
        if (vn?.voice_notes?.length) parts.push('## Voice Notes\n' + JSON.stringify(vn.voice_notes, null, 2));
        else parts.push('## Voice Notes\nNo voice notes found in records.');
      } catch { /* ignore */ }
    })());
  }

  if (isCaseStudyQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const cs = await callTool(tools.getCaseStudies as any, {}) as any;
        if (cs?.case_studies?.length) parts.push('## Case Studies\n' + JSON.stringify(cs.case_studies, null, 2));
        else parts.push('## Case Studies\nNo case studies found.');
      } catch { /* ignore */ }
    })());
  }

  if (isShareQuery || isSummaryQuery) {
    toolCalls.push((async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sh = await callTool(tools.getShares as any, {}) as any;
        if (sh?.shares?.length) parts.push('## Shares\n' + JSON.stringify(sh.shares, null, 2));
        else parts.push('## Shares\nNo shared links found.');
      } catch { /* ignore */ }
    })());
  }

  // Run all selected tools in parallel
  await Promise.all(toolCalls);

  if (contextReferences?.length) {
    for (const ref of contextReferences) {
      try {
        if (ref.type === 'document') {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const doc = await callTool(tools.getDocumentSummary as any, { documentId: ref.id }) as any;
          if (doc && !doc.error) parts.push(`## Referenced Document: ${ref.title}\n${JSON.stringify(doc, null, 2)}`);
        } else if (ref.type === 'voice_note') {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const vn = await callTool(tools.getVoiceNoteTranscript as any, { voiceNoteId: ref.id }) as any;
          if (vn && !vn.error) parts.push(`## Referenced Voice Note: ${ref.title}\n${JSON.stringify(vn, null, 2)}`);
        }
      } catch { /* ignore */ }
    }
  }

  return parts.join('\n\n---\n\n');
}

// ── Route handler ──────────────────────────────────────────────────────

export async function POST(req: Request) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body = await req.json() as Record<string, any>;
  const messageText = extractUserMessage(body);
  const profileId = body.profileId as string | undefined;
  const inputConversationId = body.conversationId as string | undefined;
  const contextReferences = body.contextReferences as Array<{ type: string; id: string; title: string }> | undefined;
  const attachments = body.attachments as Array<{ name: string; type: string; data: string }> | undefined;

  if (attachments?.length) {
    console.log('[chat] received attachments:', attachments.map((a) => `${a.name} (${a.type})`));
  }

  if (!messageText.trim() || !profileId) {
    return new Response(JSON.stringify({ error: 'message and profileId are required' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (isDemoMode()) {
    const t = await getTranslations();
    // Plain text, because the chat shows the body of an error as it is.
    return new Response(t('demo.chatOff'), { status: 403 });
  }

  // Rate limit: 15 messages per minute per user (Redis-backed for multi-instance safety)
  const { allowed } = await checkRateLimitAsync(`chat:${user.id}`, { max: 15, windowSec: 60 });
  if (!allowed) {
    return new Response(JSON.stringify({ error: 'Too many messages. Please wait a moment.' }), {
      status: 429, headers: { 'Content-Type': 'application/json' },
    });
  }

  const admin = await createAdminClient();
  const { data: userData } = await admin.from('users').select('id').eq('external_auth_id', user.id).single();
  if (!userData) {
    return new Response(JSON.stringify({ error: 'User not found' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }
  const userId = userData.id as string;

  const { data: profileData } = await admin
    .from('profiles')
    .select('id, first_name, last_name, date_of_birth, gender, blood_type, allergies, chronic_conditions, family_chronic_diseases, is_smoker, is_nicotine_user, height_cm, weight_kg, important_notes')
    .eq('id', profileId).eq('user_id', userId).single();
  if (!profileData) {
    return new Response(JSON.stringify({ error: 'Profile not found or access denied' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  // Block free tier from AI chat
  const { data: subscription } = await admin.from('subscriptions').select('tier').eq('user_id', userId).single();
  if (!subscription || subscription.tier === 'free') {
    return new Response(JSON.stringify({ error: 'AI chat requires a paid plan', code: 'UPGRADE_REQUIRED' }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }

  const creditResult = await deductAiCredits({ userId, credits: 1, operation: 'chat', referenceType: 'conversation', referenceId: inputConversationId ?? null });
  if (!creditResult.success) {
    return new Response(JSON.stringify({ error: 'Insufficient AI credits' }), { status: 402, headers: { 'Content-Type': 'application/json' } });
  }

  let conversationId = inputConversationId;
  if (conversationId) {
    const { data: conv } = await admin.from('conversations').select('id').eq('id', conversationId).eq('user_id', userId).single();
    if (!conv) {
      return new Response(JSON.stringify({ error: 'Conversation not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
  } else {
    const { data: newConv, error: convError } = await admin
      .from('conversations').insert({ user_id: userId, profile_id: profileId, title: messageText.slice(0, 100) }).select('id').single();
    if (convError || !newConv) {
      return new Response(JSON.stringify({ error: 'Failed to create conversation' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    conversationId = newConv.id as string;
  }

  // Build user message content — include @ references and attachments as visible text
  let userContent = messageText.trim();
  if (contextReferences?.length) {
    // Sanitize titles: limit length, strip control chars (prevents prompt injection via ref.title)
    const sanitizeTitle = (t: string) => t.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 200);
    const refLabels = contextReferences.map((r) => `@${sanitizeTitle(r.title)}`).join(', ');
    userContent = `[Referencing: ${refLabels}]\n${userContent}`;
  }
  if (attachments?.length) {
    const attLabels = attachments.map((a) => a.name).join(', ');
    userContent = `[Attached: ${attLabels}]\n${userContent}`;
  }

  await admin.from('chat_messages').insert({
    conversation_id: conversationId,
    role: 'user',
    content: userContent,
    context_references: contextReferences ?? [],
  });

  // Load history
  const { data: history } = await admin.from('chat_messages').select('role, content')
    .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(20);

  // Gather context from tools BEFORE calling LLM
  const context = await gatherContext(messageText, profileId, userId, contextReferences);

  // Process file attachments via Gemini vision
  let attachmentContext = '';
  if (attachments?.length) {
    const descriptions: string[] = [];
    for (const att of attachments) {
      try {
        // Use Gemini vision via LiteLLM to describe the attached file
        const visionResult = await generateText({
          model: chatProvider(CHAT_MODEL),
          messages: [{
            role: 'user' as const,
            content: [
              {
                type: 'file' as const,
                data: att.data,
                mediaType: att.type as `image/${string}`,
              },
              {
                type: 'text' as const,
                text: `Describe this medical document/image in detail. Extract any medical data, lab values, text, or relevant health information. File name: ${att.name}`,
              },
            ],
          }],
        });
        if (visionResult.text) {
          descriptions.push(`## Attached File: ${att.name}\n${visionResult.text}`);
        }
      } catch (e) {
        console.error('[chat] vision processing failed for', att.name, e);
        descriptions.push(`## Attached File: ${att.name}\n(Unable to process this file)`);
      }
    }
    attachmentContext = descriptions.join('\n\n---\n\n');
  }

  // Build system prompt from template file (services/infra/prompts/health-assistant.md)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const systemPrompt = buildSystemPrompt(
    profileData.first_name as string,
    profileData as any,
    context,
    attachmentContext,
  );

  const messages = (history ?? []).map((m: { role: string; content: string }) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));

  // Use generateText (non-streaming) to avoid LiteLLM thought_signatures breaking the stream
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      try {
        const result = await generateText({
          model: chatProvider(CHAT_MODEL),
          system: systemPrompt,
          messages,
        });

        const text = result.text || 'I was unable to generate a response. Please try again.';

        // Write text in small chunks to simulate streaming for better UX
        const chunkSize = 50;
        const partId = crypto.randomUUID();
        writer.write({ type: 'text-start', id: partId });
        for (let i = 0; i < text.length; i += chunkSize) {
          writer.write({ type: 'text-delta', delta: text.slice(i, i + chunkSize), id: partId });
        }
        writer.write({ type: 'text-end', id: partId });

        await admin.from('chat_messages').insert({
          conversation_id: conversationId, role: 'assistant', content: text, llm_provider: `${CHAT_PROVIDER_LABEL}/${CHAT_MODEL}`,
        });
        await admin.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId!);
      } catch (e) {
        console.error('[chat] error:', e);
        const partId = crypto.randomUUID();
        writer.write({ type: 'text-start', id: partId });
        writer.write({ type: 'text-delta', delta: 'Sorry, something went wrong. Please try again.', id: partId });
        writer.write({ type: 'text-end', id: partId });
      }
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: { 'X-Conversation-Id': conversationId },
  });
}

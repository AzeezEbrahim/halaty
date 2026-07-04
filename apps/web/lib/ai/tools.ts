/**
 * Tool definitions for the Halaty health AI assistant.
 *
 * Each tool allows the LLM to look up specific health data.
 * Tools use the admin Supabase client (service role, bypasses RLS).
 */

import { z } from 'zod';
import { tool, type ToolSet } from 'ai';
import { createAdminClient } from '@workspace/supabase/server';

/* eslint-disable @typescript-eslint/no-explicit-any */

// Helper to create tools with proper typing for AI SDK v6
function defineTool<P extends z.ZodObject<any>>(def: {
  description: string;
  parameters: P;
  execute: (params: z.infer<P>) => Promise<any>;
}) {
  return tool(def as any);
}

// Optional — the Python AI service powers semantic (RAG) search over embedded documents.
// When it isn't configured (e.g. a free serverless deploy with no ai-v3), searchHealthRecords
// no-ops and the assistant falls back to the direct-Supabase tools below. All other tools work.
const AI_SERVICE_URL = process.env.AI_SERVICE_URL;
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY;

// ── Tool factory ────────────────────────────────────────────────────────

export function getTools(profileId: string, _userId: string) {
  return {
    searchHealthRecords: defineTool({
      description:
        'Semantic search across all of the user\'s embedded health documents. Use for broad or open-ended health questions. Returns relevant text chunks from documents with similarity scores.',
      parameters: z.object({
        query: z.string().describe('Natural language search query'),
      }),
      execute: async ({ query }) => {
        // Semantic search requires the Python AI service; skip cleanly when it's not deployed.
        if (!AI_SERVICE_URL || !AI_SERVICE_API_KEY) {
          return { results: [], disabled: true };
        }
        try {
          const res = await fetch(`${AI_SERVICE_URL}/chat/search`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${AI_SERVICE_API_KEY}`,
            },
            body: JSON.stringify({
              query,
              profile_id: profileId,
              threshold: 0.5,
              count: 10,
            }),
          });
          if (!res.ok) return { error: `Search failed: ${res.status}` };
          return { results: await res.json() };
        } catch (e) {
          return { error: `Search unavailable: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getLabResults: defineTool({
      description:
        'Query the user\'s lab test results. Can filter by test name, date range, or abnormal-only. Returns values, units, reference ranges, and abnormality flags.',
      parameters: z.object({
        testName: z.string().optional().describe('Filter by test name (partial match, case-insensitive)'),
        dateFrom: z.string().optional().describe('Start date in YYYY-MM-DD format'),
        dateTo: z.string().optional().describe('End date in YYYY-MM-DD format'),
        abnormalOnly: z.boolean().optional().describe('Only return abnormal results'),
        limit: z.number().optional().default(30).describe('Max results (default 30)'),
      }),
      execute: async ({ testName, dateFrom, dateTo, abnormalOnly, limit }) => {
        try {
          const db = await createAdminClient();
          let q = db
            .from('lab_results')
            .select('id, test_name, canonical_name, value, normalized_value, unit, canonical_unit, reference_min, reference_max, is_abnormal, is_critical, test_date, category, document_id, documents!lab_results_document_id_fkey(title)')
            .eq('profile_id', profileId)
            .order('test_date', { ascending: false })
            .limit(limit ?? 30);

          if (testName) {
            q = q.or(`test_name.ilike.%${testName}%,canonical_name.ilike.%${testName}%`);
          }
          if (dateFrom) q = q.gte('test_date', dateFrom);
          if (dateTo) q = q.lte('test_date', dateTo);
          if (abnormalOnly) q = q.eq('is_abnormal', true);

          const { data, error } = await q;
          if (error) return { error: error.message };

          return {
            results: (data ?? []).map((r) => ({
              test_name: r.canonical_name || r.test_name,
              value: r.normalized_value ?? r.value,
              unit: r.canonical_unit || r.unit,
              reference_range: r.reference_min != null && r.reference_max != null
                ? `${r.reference_min}-${r.reference_max}`
                : null,
              is_abnormal: r.is_abnormal,
              is_critical: r.is_critical,
              test_date: r.test_date,
              category: r.category,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              document_title: (r as any).documents?.title ?? null,
            })),
            count: (data ?? []).length,
          };
        } catch (e) {
          return { error: `Failed to query lab results: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getMedications: defineTool({
      description:
        'Query the user\'s medications. Returns name, dosage, frequency, start/end dates, and prescriber information.',
      parameters: z.object({
        activeOnly: z.boolean().optional().default(true).describe('Only return active medications (default true)'),
        name: z.string().optional().describe('Filter by medication name (partial match)'),
      }),
      execute: async ({ activeOnly, name }) => {
        try {
          const db = await createAdminClient();
          let q = db
            .from('medications')
            .select('id, name, dosage_amount, dosage_unit, frequency_count, frequency_unit, start_date, end_date, is_active, instructions, prescribed_by, prescribed_for, ai_notes')
            .eq('profile_id', profileId)
            .order('start_date', { ascending: false });

          if (activeOnly) q = q.eq('is_active', true);
          if (name) q = q.ilike('name', `%${name}%`);

          const { data, error } = await q;
          if (error) return { error: error.message };
          return { medications: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query medications: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getVitalSigns: defineTool({
      description:
        'Query the user\'s vital signs (blood pressure, heart rate, temperature, weight, etc.). Returns measurements with dates.',
      parameters: z.object({
        type: z.string().optional().describe('Vital type: blood_pressure, heart_rate, temperature, respiratory_rate, oxygen_saturation, weight, height, bmi'),
        dateFrom: z.string().optional().describe('Start date in YYYY-MM-DD format'),
        dateTo: z.string().optional().describe('End date in YYYY-MM-DD format'),
        limit: z.number().optional().default(20).describe('Max results (default 20)'),
      }),
      execute: async ({ type, dateFrom, dateTo, limit }) => {
        try {
          const db = await createAdminClient();
          let q = db
            .from('vital_signs')
            .select('id, vital_type, value_primary, value_secondary, unit, measurement_date, document_id')
            .eq('profile_id', profileId)
            .order('measurement_date', { ascending: false })
            .limit(limit ?? 20);

          if (type) q = q.eq('vital_type', type);
          if (dateFrom) q = q.gte('measurement_date', dateFrom);
          if (dateTo) q = q.lte('measurement_date', dateTo);

          const { data, error } = await q;
          if (error) return { error: error.message };
          return { vitals: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query vital signs: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getDiagnoses: defineTool({
      description:
        'Get all diagnoses for the user. Returns diagnosis names, codes, dates, and source documents.',
      parameters: z.object({}),
      execute: async () => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('diagnoses')
            .select('id, name, diagnosis_code, code_system, diagnosis_date, ai_notes, document_id')
            .eq('profile_id', profileId)
            .order('diagnosis_date', { ascending: false });

          if (error) return { error: error.message };
          return { diagnoses: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query diagnoses: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getDocumentSummary: defineTool({
      description:
        'Get details about a specific document by ID. Returns title, summary, date, hospital, doctor, and extracted text.',
      parameters: z.object({
        documentId: z.string().uuid().describe('The document ID to look up'),
      }),
      execute: async ({ documentId }) => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('documents')
            .select('id, title, ai_summary, extracted_text, document_date, hospital_name, doctor_name, tags, file_format')
            .eq('id', documentId)
            .eq('profile_id', profileId)
            .single();

          if (error || !data) return { error: 'Document not found' };

          return {
            title: data.title,
            file_format: data.file_format,
            document_date: data.document_date,
            hospital_name: data.hospital_name,
            doctor_name: data.doctor_name,
            ai_summary: data.ai_summary,
            extracted_text: typeof data.extracted_text === 'string'
              ? data.extracted_text.slice(0, 3000)
              : null,
            tags: data.tags,
          };
        } catch (e) {
          return { error: `Failed to get document: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getDocuments: defineTool({
      description:
        'List all of the user\'s uploaded documents (medical reports, lab reports, prescriptions). Returns titles, dates, hospitals, and file formats.',
      parameters: z.object({}),
      execute: async () => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('documents')
            .select('id, title, document_date, hospital_name, doctor_name, file_format, processing_status, tags')
            .eq('profile_id', profileId)
            .order('document_date', { ascending: false });

          if (error) return { error: error.message };
          return { documents: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query documents: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getProfileHealth: defineTool({
      description:
        'Get the user\'s profile health metadata including blood type, allergies, chronic conditions, family medical history, smoking status, height, weight, and important notes.',
      parameters: z.object({}),
      execute: async () => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('profiles')
            .select('first_name, last_name, date_of_birth, gender, blood_type, allergies, chronic_conditions, family_chronic_diseases, is_smoker, is_nicotine_user, height_cm, weight_kg, important_notes')
            .eq('id', profileId)
            .single();

          if (error || !data) return { error: 'Profile not found' };
          return data;
        } catch (e) {
          return { error: `Failed to get profile: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getVoiceNoteTranscript: defineTool({
      description:
        'Get the transcript of a voice note by ID. Voice notes contain the user\'s spoken descriptions of symptoms, concerns, or medical history.',
      parameters: z.object({
        voiceNoteId: z.string().uuid().describe('The voice note ID'),
      }),
      execute: async ({ voiceNoteId }) => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('voice_notes')
            .select('id, title, duration_seconds, transcript, transcription_status')
            .eq('id', voiceNoteId)
            .eq('profile_id', profileId)
            .single();

          if (error || !data) return { error: 'Voice note not found' };

          if (data.transcript) {
            return {
              title: data.title,
              duration_seconds: data.duration_seconds,
              transcript: data.transcript,
            };
          }

          return {
            title: data.title,
            duration_seconds: data.duration_seconds,
            transcription_status: data.transcription_status,
            note: data.transcription_status === 'processing'
              ? 'This voice note is currently being transcribed.'
              : 'This voice note has not been transcribed yet.',
          };
        } catch (e) {
          return { error: `Failed to get voice note: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getImagingStudies: defineTool({
      description:
        'List the user\'s medical imaging studies (CT, MRI, X-ray, ultrasound, etc.). Returns study titles, modalities, body parts, dates, and AI summaries.',
      parameters: z.object({
        modality: z.string().optional().describe('Filter by modality: CT, MRI, XR, US, MG, NM, PT, etc.'),
      }),
      execute: async ({ modality }) => {
        try {
          const db = await createAdminClient();
          let q = db
            .from('imaging_studies')
            .select('id, title, modality, body_part, study_date, series_count, image_count, ai_summary, processing_status')
            .eq('profile_id', profileId)
            .order('study_date', { ascending: false });

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          if (modality) q = q.eq('modality', modality as any);

          const { data, error } = await q;
          if (error) return { error: error.message };
          return { imaging_studies: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query imaging studies: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getVoiceNotes: defineTool({
      description:
        'List the user\'s voice notes. Returns titles, durations, transcript status, and transcript text if available.',
      parameters: z.object({}),
      execute: async () => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('voice_notes')
            .select('id, title, duration_seconds, transcript, transcription_status, created_at')
            .eq('profile_id', profileId)
            .order('created_at', { ascending: false });

          if (error) return { error: error.message };
          return { voice_notes: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query voice notes: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getCaseStudies: defineTool({
      description:
        'List the user\'s case studies. A case study is a curated collection of records (documents, medications, imaging, voice notes) prepared for sharing with doctors.',
      parameters: z.object({}),
      execute: async () => {
        try {
          const db = await createAdminClient();
          const { data, error } = await db
            .from('case_studies')
            .select('id, title, description, created_at, updated_at')
            .eq('profile_id', profileId)
            .order('updated_at', { ascending: false });

          if (error) return { error: error.message };
          return { case_studies: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query case studies: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),

    getShares: defineTool({
      description:
        'List the user\'s shared links. Shares are case studies shared via secure links with doctors or healthcare providers.',
      parameters: z.object({}),
      execute: async () => {
        try {
          const db = await createAdminClient();
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { data, error } = await (db as any)
            .from('shares')
            .select('id, share_token, short_code, status, shared_via, expires_at, created_at, case_studies!inner(id, title, profile_id)')
            .eq('case_studies.profile_id', profileId)
            .order('created_at', { ascending: false });

          if (error) return { error: error.message };
          return { shares: data ?? [], count: (data ?? []).length };
        } catch (e) {
          return { error: `Failed to query shares: ${e instanceof Error ? e.message : 'unknown'}` };
        }
      },
    }),
  };
}

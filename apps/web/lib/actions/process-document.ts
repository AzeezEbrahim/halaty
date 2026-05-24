'use server';

import { createAdminClient, createServerClient } from '@workspace/supabase/server';
import { performOCR, getMimeType, isAIAvailable, type Biomarker } from '@/lib/ai';
import { triggerExtraction, getDocumentStatus, prefillDocument, isAIServiceConfigured } from '@/lib/ai';
import { AI_CREDITS_PER_EXTRACTION, AI_OPERATION_OCR } from '@/lib/constants/ai';
import { createNotificationForUser } from '@/lib/helpers/notifications';
import { deductAiCredits, refundAiCredits } from './ai-credits';
import { createProcessingJob, updateProcessingJob } from './processing-jobs';

interface ProcessResult {
  success: boolean;
  error?: string;
  extractedText?: string;
  summary?: string;
  biomarkersCount?: number;
  pagesProcessed?: number;
}

interface DocumentContext {
  filePath: string;
  fileFormat: string;
  title: string | null;
  profileId: string;
  documentDate: string | null;
  userId: string | null;
}

async function getDocumentContext(
  supabase: Awaited<ReturnType<typeof createAdminClient>>,
  documentId: string
): Promise<DocumentContext | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: document, error: docError } = await (supabase as any)
    .from('documents')
    .select('file_path, file_format, title, profile_id, document_date')
    .eq('id', documentId)
    .single();

  if (docError || !document) {
    console.error('[ProcessDoc] Document not found:', docError);
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', document.profile_id)
    .single();

  if (profileError) {
    console.error('[ProcessDoc] Failed to resolve document owner:', profileError);
  }

  return {
    filePath: document.file_path,
    fileFormat: document.file_format,
    title: document.title,
    profileId: document.profile_id,
    documentDate: document.document_date ?? null,
    userId: profile?.user_id ?? null,
  };
}

/**
 * Process a document with AI OCR
 *
 * Downloads the file from storage, runs OCR, and updates the document record.
 */
/**
 * Process a document with AI OCR.
 *
 * This function is exported for use by other server actions (e.g. documents.ts)
 * but should NOT be called directly from the client. It uses an admin client
 * to bypass RLS for background processing. The callers (createDocuments,
 * createDocument, retryDocumentProcessing) are responsible for auth verification.
 *
 * @internal - Only call from other authenticated server actions
 */
export async function processDocumentWithOCR(documentId: string): Promise<ProcessResult> {
  if (!isAIAvailable()) {
    return {
      success: false,
      error: 'AI service not configured. Set GLM_API_KEY or OPENAI_API_KEY.',
    };
  }

  // Verify caller is authenticated (defense-in-depth against direct client calls)
  const authClient = await createServerClient();
  const { data: { user: caller } } = await authClient.auth.getUser();
  if (!caller) {
    return { success: false, error: 'Authentication required' };
  }

  // Verify caller owns the document via RLS (server client carries user's JWT)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: ownedDoc } = await (authClient as any)
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .single();
  if (!ownedDoc) {
    return { success: false, error: 'Document not found' };
  }

  const supabase = await createAdminClient();
  let jobId: string | null = null;
  let context: DocumentContext | null = null;

  try {
    context = await getDocumentContext(supabase, documentId);
    if (!context) {
      throw new Error('Document not found');
    }

    const { job } = await createProcessingJob({
      job_type: AI_OPERATION_OCR,
      status: 'processing',
      document_id: documentId,
      progress_percent: 0,
      started_at: new Date().toISOString(),
    });

    jobId = job?.id ?? null;

    // Set status to processing
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('documents')
      .update({ processing_status: 'processing' })
      .eq('id', documentId);

    if (jobId) {
      await updateProcessingJob(jobId, { progress_percent: 10 });
    }

    if (!context.userId) {
      throw new Error('Document owner not found');
    }

    if (jobId) {
      await updateProcessingJob(jobId, { progress_percent: 15 });
    }

    // Deduct AI credits BEFORE starting OCR to prevent resource consumption without payment
    const creditResult = await deductAiCredits({
      userId: context.userId,
      credits: AI_CREDITS_PER_EXTRACTION,
      operation: AI_OPERATION_OCR,
      referenceType: 'document',
      referenceId: documentId,
    });

    if (!creditResult.success) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any)
        .from('documents')
        .update({ processing_status: 'failed' })
        .eq('id', documentId);

      if (jobId) {
        await updateProcessingJob(jobId, {
          status: 'failed',
          progress_percent: 100,
          error: 'Insufficient AI credits',
          completed_at: new Date().toISOString(),
        });
      }

      await createNotificationForUser(context.userId, {
        type: 'ai',
        title: 'Insufficient AI Credits',
        message: `Not enough AI credits to process "${context.title || 'Document'}". Upgrade your plan for more credits.`,
        referenceType: 'document',
        referenceId: documentId,
      });

      return {
        success: false,
        error: 'Insufficient AI credits for document processing',
      };
    }

    // Download the file from storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('documents')
      .download(context.filePath);

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file: ${downloadError?.message}`);
    }

    const arrayBuffer = await fileData.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    const mimeType = getMimeType(context.fileFormat);
    const originalSizeKB = Math.round(base64.length / 1024);

    if (originalSizeKB > 2000) {
      console.warn(
        '[ProcessDoc] Large file detected. Consider compressing images before upload.'
      );
    }

    if (jobId) {
      await updateProcessingJob(jobId, { progress_percent: 50 });
    }

    // Perform OCR
    const ocrResult = await performOCR(base64, mimeType);

    if (!ocrResult.success) {
      // Refund pre-deducted credits since OCR failed
      await refundAiCredits({
        userId: context.userId,
        credits: AI_CREDITS_PER_EXTRACTION,
        operation: AI_OPERATION_OCR,
        referenceId: documentId,
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any)
        .from('documents')
        .update({ processing_status: 'failed' })
        .eq('id', documentId);

      if (jobId) {
        await updateProcessingJob(jobId, {
          status: 'failed',
          progress_percent: 100,
          error: ocrResult.error ?? 'OCR processing failed',
          completed_at: new Date().toISOString(),
        });
      }

      await createNotificationForUser(context.userId, {
        type: 'ai',
        title: 'AI Analysis Failed',
        message: `Failed to process "${context.title || 'Document'}". Credits have been refunded. You can retry from the document page.`,
        referenceType: 'document',
        referenceId: documentId,
      });

      return {
        success: false,
        error: ocrResult.error || 'OCR processing failed',
      };
    }

    if (jobId) {
      await updateProcessingJob(jobId, { progress_percent: 70 });
    }

    // Credits already deducted before OCR (with refund on failure above)

    if (jobId) {
      await updateProcessingJob(jobId, { progress_percent: 80 });
    }

    // Update document with extracted text and summary
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (supabase as any)
      .from('documents')
      .update({
        processing_status: 'completed',
        extracted_text: ocrResult.extractedText,
        ai_summary: ocrResult.summary,
      })
      .eq('id', documentId);

    if (updateError) {
      throw new Error(`Failed to update document: ${updateError.message}`);
    }

    // Save biomarkers to lab_results table
    let biomarkersCount = 0;
    const profileId = context?.profileId;
    const documentDate = context?.documentDate ?? null;
    if (ocrResult.biomarkers && ocrResult.biomarkers.length > 0 && profileId) {
      const labResults = ocrResult.biomarkers.map((b: Biomarker) => ({
        document_id: documentId,
        profile_id: profileId,
        test_name: b.name,
        value: b.value,
        unit: b.unit,
        reference_min: b.referenceMin ?? null,
        reference_max: b.referenceMax ?? null,
        is_abnormal: b.status === 'high' || b.status === 'low',
        is_critical: false,
        test_date: documentDate,
        extraction_confidence: 0.85,
        verified_by_user: false,
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: labError } = await (supabase as any)
        .from('lab_results')
        .insert(labResults);

      if (labError) {
        console.error('[ProcessDoc] Failed to save lab results:', labError);
      } else {
        biomarkersCount = labResults.length;
      }
    }

    const biomarkerMsg = biomarkersCount > 0 ? ` Found ${biomarkersCount} biomarkers.` : '';
    await createNotificationForUser(context.userId, {
      type: 'ai',
      title: 'AI Analysis Complete',
      message: `"${context.title || 'Document'}" has been processed.${biomarkerMsg}`,
      referenceType: 'document',
      referenceId: documentId,
    });

    if (jobId) {
      await updateProcessingJob(jobId, {
        status: 'completed',
        progress_percent: 100,
        completed_at: new Date().toISOString(),
        result: {
          biomarkersCount,
          summaryLength: ocrResult.summary?.length ?? 0,
          extractedTextLength: ocrResult.extractedText?.length ?? 0,
          pagesProcessed: ocrResult.pageCount ?? 1,
        },
      });
    }

    return {
      success: true,
      extractedText: ocrResult.extractedText,
      summary: ocrResult.summary,
      biomarkersCount,
      pagesProcessed: ocrResult.pageCount ?? 1,
    };
  } catch (error) {
    console.error('Process document error:', error);

    // Refund credits if they were deducted before the failure
    if (context?.userId) {
      await refundAiCredits({
        userId: context.userId,
        credits: AI_CREDITS_PER_EXTRACTION,
        operation: AI_OPERATION_OCR,
        referenceId: documentId,
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('documents')
      .update({ processing_status: 'failed' })
      .eq('id', documentId);

    if (jobId) {
      await updateProcessingJob(jobId, {
        status: 'failed',
        progress_percent: 100,
        error: error instanceof Error ? error.message : 'Processing failed',
        completed_at: new Date().toISOString(),
      });
    }

    if (context?.userId) {
      await createNotificationForUser(context.userId, {
        type: 'ai',
        title: 'AI Analysis Failed',
        message: `Failed to process "${context.title || 'Document'}". Error: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
        referenceType: 'document',
        referenceId: documentId,
      });
    }

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Processing failed',
    };
  }
}

/**
 * Retry processing for a failed document.
 * Verifies the caller owns the document before retrying.
 */
export async function retryDocumentProcessing(documentId: string): Promise<ProcessResult> {
  // Use authenticated client to verify ownership via RLS
  const authClient = await createServerClient();
  const {
    data: { user: authUser },
  } = await authClient.auth.getUser();

  if (!authUser) {
    return { success: false, error: 'Authentication required' };
  }

  // Query with authenticated client — RLS ensures only owned documents are returned
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: document, error } = await (authClient as any)
    .from('documents')
    .select('processing_status')
    .eq('id', documentId)
    .single();

  if (error || !document) {
    return { success: false, error: 'Document not found' };
  }

  if (document.processing_status === 'processing') {
    return { success: false, error: 'Document is already being processed' };
  }

  // Use Python AI service if configured, otherwise fall back to direct OCR
  if (isAIServiceConfigured()) {
    return processDocumentViaPythonService(documentId);
  }
  return processDocumentWithOCR(documentId);
}

/**
 * Get AI prefill suggestions for a file that was just uploaded to storage.
 * Called from the upload dialog BEFORE document creation to suggest
 * form field values (date, hospital, doctor, tags, etc).
 *
 * Returns null if AI is not configured or prefill fails (non-blocking).
 */
export async function getPrefillSuggestions(
  storagePath: string,
  fileFormat: string,
): Promise<{
  title: string | null;
  documentDate: string | null;
  hospitalName: string | null;
  doctorName: string | null;
  tags: string[];
  notes: string | null;
} | null> {
  if (!isAIServiceConfigured()) return null;

  // Verify caller is authenticated
  const authClient = await createServerClient();
  const { data: { user: caller } } = await authClient.auth.getUser();
  if (!caller) return null;

  // Verify the storage path belongs to the caller (path format: {authId}/{profileId}/...)
  if (!storagePath.startsWith(`${caller.id}/`)) return null;

  try {
    const result = await prefillDocument(storagePath, fileFormat);
    if (!result.ai_assisted) return null;

    return {
      title: result.title ?? null,
      documentDate: result.document_date ?? null,
      hospitalName: result.hospital_name ?? null,
      doctorName: result.doctor_name ?? null,
      tags: result.tags ?? [],
      notes: result.notes ?? null,
    };
  } catch (e) {
    console.warn('[Prefill] Failed:', e);
    return null;
  }
}

/**
 * Rerun the pipeline from a specific layer (sandbox debug feature).
 * Creates a new job with start_from_layer hint.
 */
export async function rerunFromLayer(
  documentId: string,
  layerName: string,
): Promise<ProcessResult> {
  const ALLOWED_LAYERS = ['ingestion', 'ocr', 'extraction', 'canonical', 'targeted_vision', 'normalization', 'embedding'] as const;
  if (!ALLOWED_LAYERS.includes(layerName as typeof ALLOWED_LAYERS[number])) {
    return { success: false, error: 'Invalid layer name' };
  }

  const authClient = await createServerClient();
  const { data: { user: caller } } = await authClient.auth.getUser();
  if (!caller) {
    return { success: false, error: 'Authentication required' };
  }

  // Verify caller owns the document via RLS
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: ownedDoc } = await (authClient as any)
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .single();
  if (!ownedDoc) {
    return { success: false, error: 'Document not found' };
  }

  if (!isAIServiceConfigured()) {
    return { success: false, error: 'AI service not configured' };
  }

  try {
    await triggerExtraction(documentId, layerName);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to trigger rerun',
    };
  }
}

/**
 * Process a document via the Python AI service (async job-based).
 *
 * Creates a job on the Python service, then polls for completion.
 * The Python worker handles OCR, extraction, normalization, and embeddings.
 * Credit deduction happens on the Python side.
 */
export async function processDocumentViaPythonService(
  documentId: string,
): Promise<ProcessResult> {
  // Verify caller is authenticated
  const authClient = await createServerClient();
  const { data: { user: caller } } = await authClient.auth.getUser();
  if (!caller) {
    return { success: false, error: 'Authentication required' };
  }

  // Verify caller owns the document via RLS
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: ownedDoc } = await (authClient as any)
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .single();
  if (!ownedDoc) {
    return { success: false, error: 'Document not found' };
  }

  try {
    await triggerExtraction(documentId);

    // Poll for completion (max 5 minutes, every 5 seconds)
    const maxAttempts = 60;
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(r => setTimeout(r, 5000));

      try {
        const status = await getDocumentStatus(documentId);

        if (status.status === 'completed') {
          const { revalidatePath } = await import('next/cache');
          revalidatePath(`/dashboard/documents/${documentId}`);
          return {
            success: true,
            extractedText: undefined,
            summary: undefined,
            biomarkersCount: (status.result as Record<string, number> | null)?.lab_results ?? 0,
            pagesProcessed: (status.result as Record<string, number> | null)?.pages_processed ?? 1,
          };
        }

        if (status.status === 'failed') {
          return {
            success: false,
            error: status.error ?? 'Extraction failed',
          };
        }
      } catch {
        // Status check failed — keep polling
      }
    }

    return { success: false, error: 'Processing timeout — check back shortly' };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to trigger extraction',
    };
  }
}

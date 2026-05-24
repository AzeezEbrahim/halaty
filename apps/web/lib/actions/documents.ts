'use server';

/**
 * Document Actions
 *
 * Server actions for managing documents.
 */

import { createServerClient } from '@workspace/supabase/server';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { documentInsertSchema, documentUpdateSchema } from '@workspace/types/schemas';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@workspace/types/schemas';
import { processDocumentWithOCR, processDocumentViaPythonService } from './process-document';
import { isAIAvailable, isAIServiceConfigured } from '@/lib/ai';
import { updateStorageUsageForCurrentUser } from '@/lib/storage/usage';
import { checkDocumentLimit, checkStorageLimit, checkProfileRestriction } from '@/lib/queries/limits';
import { getDocumentSignedUrl } from '@/lib/queries/documents';

type DocumentActionResult = ActionResult<{ documentId: string }>;

/**
 * Info about an existing document that matches a file being uploaded.
 */
export interface DuplicateDocumentInfo {
  id: string;
  title: string;
  file_name: string;
  created_at: string;
}

/**
 * Check if documents with the given file names already exist for a profile.
 * Returns a map of file_name -> existing document info.
 */
export async function checkDuplicateDocuments(
  profileId: string,
  fileNames: string[]
): Promise<Record<string, DuplicateDocumentInfo>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Verify caller is authenticated (RLS also enforces ownership)
  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) return {};

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('documents')
    .select('id, title, file_name, created_at')
    .eq('profile_id', profileId)
    .in('file_name', fileNames);

  if (error || !data) return {};

  const result: Record<string, DuplicateDocumentInfo> = {};
  for (const doc of data as DuplicateDocumentInfo[]) {
    result[doc.file_name] = doc;
  }
  return result;
}

/**
 * Batch-create document records after files are uploaded.
 * Each entry in `files` creates a separate document row.
 * Shared metadata (date, hospital, doctor, tags, notes) is applied to all.
 */
export interface BatchFileEntry {
  title: string;
  filePath: string;
  fileName: string;
  fileSizeBytes: number;
  fileFormat: string;
  documentDate?: string | null;
  hospitalName?: string | null;
  doctorName?: string | null;
  notes?: string;
  tags?: string[];
}

export async function createDocuments(input: {
  profileId: string;
  files: BatchFileEntry[];
}): Promise<ActionResult<{ documentIds: string[] }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create documents'] },
    };
  }

  if (!input.files.length || input.files.length > 50) {
    return {
      success: false,
      error: { _form: ['You can upload between 1 and 50 files at a time'] },
    };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, input.profileId);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Check document limit
  const limitCheck = await checkDocumentLimit(authUser.id);
  if (limitCheck.current + input.files.length > limitCheck.max) {
    return {
      success: false,
      error: { _form: [`Document limit reached (${limitCheck.current}/${limitCheck.max}). Upgrade your plan to add more documents.`] },
    };
  }

  // Check storage limit
  const totalBytes = input.files.reduce((sum, f) => sum + f.fileSizeBytes, 0);
  const storageCheck = await checkStorageLimit(authUser.id, totalBytes);
  if (!storageCheck.allowed) {
    return {
      success: false,
      error: { _form: ['Storage limit reached. Upgrade your plan for more storage.'] },
    };
  }

  // Validate each file entry
  for (const file of input.files) {
    const result = documentInsertSchema.safeParse({
      profileId: input.profileId,
      title: file.title,
      filePath: file.filePath,
      fileName: file.fileName,
      fileSizeBytes: file.fileSizeBytes,
      fileFormat: file.fileFormat,
      documentDate: file.documentDate || null,
      hospitalName: file.hospitalName || null,
      doctorName: file.doctorName || null,
      notes: file.notes || '',
      tags: file.tags || [],
    });

    if (!result.success) {
      const errors = result.error.flatten();
      return {
        success: false,
        error: { _form: errors.formErrors.length > 0 ? errors.formErrors : [`Validation failed for "${file.fileName}"`] },
      };
    }

    // Validate file path
    if (!file.filePath.startsWith(`${authUser.id}/${input.profileId}/`)) {
      return { success: false, error: { _form: ['Invalid file path'] } };
    }
    if (file.filePath.includes('..') || file.filePath.includes('//')) {
      return { success: false, error: { _form: ['Invalid file path'] } };
    }
  }

  // Verify profile belongs to user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', input.profileId)
    .single();

  if (profileError || !profile) {
    return { success: false, error: { _form: ['Profile not found'] } };
  }

  const aiAvailable = isAIAvailable();
  const processingStatus = aiAvailable ? 'pending' : 'completed';

  const rows = input.files.map((file) => ({
    profile_id: input.profileId,
    title: file.title,
    file_path: file.filePath,
    file_name: file.fileName,
    file_size_bytes: file.fileSizeBytes,
    file_format: file.fileFormat,
    document_date: file.documentDate ?? null,
    hospital_name: file.hospitalName ?? null,
    doctor_name: file.doctorName ?? null,
    notes: file.notes || '',
    tags: file.tags || [],
    processing_status: processingStatus,
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: documents, error: createError } = await (supabase as any)
    .from('documents')
    .insert(rows)
    .select('id');

  if (createError || !documents?.length) {
    console.error('Error creating documents:', createError);
    return {
      success: false,
      error: { _form: ['Failed to create documents. Please try again.'] },
    };
  }

  const usePythonService = isAIServiceConfigured();

  // Trigger processing for each document in the background
  if (aiAvailable) {
    for (const doc of documents) {
      if (usePythonService) {
        processDocumentViaPythonService(doc.id).catch(() => {/* background job — errors handled internally */});
      } else {
        processDocumentWithOCR(doc.id).catch(() => {/* background job — errors handled internally */});
      }
    }
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/documents');
  return { success: true, data: { documentIds: documents.map((d: { id: string }) => d.id) } };
}

/**
 * Create a new document record after file upload.
 * The file should already be uploaded to storage before calling this.
 */
export async function createDocument(
  _prevState: DocumentActionResult | null,
  formData: FormData
): Promise<DocumentActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to create a document'] },
    };
  }

  // Check document limit
  const limitCheck = await checkDocumentLimit(authUser.id);
  if (!limitCheck.allowed) {
    return {
      success: false,
      error: { _form: [`Document limit reached (${limitCheck.current}/${limitCheck.max}). Upgrade your plan to add more documents.`] },
    };
  }

  // Parse form data
  const rawData = {
    profileId: formData.get('profileId'),
    title: formData.get('title'),
    filePath: formData.get('filePath'),
    fileName: formData.get('fileName'),
    fileSizeBytes: formData.get('fileSizeBytes')
      ? Number(formData.get('fileSizeBytes'))
      : undefined,
    fileFormat: formData.get('fileFormat'),
    documentDate: formData.get('documentDate') || null,
    hospitalName: formData.get('hospitalName') || null,
    doctorName: formData.get('doctorName') || null,
    notes: formData.get('notes') || '',
    tags: formData.get('tags')
      ? String(formData.get('tags'))
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [],
  };

  // Validate
  const result = documentInsertSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.fieldErrors.profileId) fieldErrors.profileId = errors.fieldErrors.profileId;
    if (errors.fieldErrors.filePath) fieldErrors.filePath = errors.fieldErrors.filePath;
    if (errors.fieldErrors.fileSizeBytes) fieldErrors.fileSizeBytes = errors.fieldErrors.fileSizeBytes;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Check profile restriction
  const restriction = await checkProfileRestriction(authUser.id, result.data.profileId);
  if (restriction.restricted) {
    return { success: false, error: { _form: ['This profile is read-only due to plan limits. Upgrade to continue.'] } };
  }

  // Check storage limit
  if (result.data.fileSizeBytes) {
    const storageCheck = await checkStorageLimit(authUser.id, result.data.fileSizeBytes);
    if (!storageCheck.allowed) {
      return { success: false, error: { _form: ['Storage limit reached. Upgrade your plan for more storage.'] } };
    }
  }

  // Verify profile belongs to user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: profile, error: profileError } = await (supabase as any)
    .from('profiles')
    .select('user_id')
    .eq('id', result.data.profileId)
    .single();

  if (profileError || !profile) {
    return {
      success: false,
      error: { _form: ['Profile not found'] },
    };
  }

  // Validate file_path matches the expected pattern for this user/profile
  // Prevents path traversal attacks (e.g., referencing another user's files)
  const filePath = result.data.filePath;
  if (!filePath.startsWith(`${authUser.id}/${result.data.profileId}/`)) {
    return {
      success: false,
      error: { _form: ['Invalid file path'] },
    };
  }

  // Reject path traversal sequences
  if (filePath.includes('..') || filePath.includes('//')) {
    return {
      success: false,
      error: { _form: ['Invalid file path'] },
    };
  }

  // Check if AI is available before creating document
  const aiAvailable = isAIAvailable();
  const processingStatus = aiAvailable ? 'pending' : 'completed';

  // Create document with initial processing status
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: document, error: createError } = await (supabase as any)
    .from('documents')
    .insert({
      profile_id: result.data.profileId,
      title: result.data.title,
      file_path: result.data.filePath,
      file_name: result.data.fileName,
      file_size_bytes: result.data.fileSizeBytes,
      file_format: result.data.fileFormat,
      document_date: result.data.documentDate ?? null,
      hospital_name: result.data.hospitalName ?? null,
      doctor_name: result.data.doctorName ?? null,
      notes: result.data.notes,
      tags: result.data.tags,
      // Set initial processing status (avoid NULL for NOT NULL column)
      processing_status: processingStatus,
    })
    .select('id')
    .single();

  if (createError || !document) {
    console.error('Error creating document:', createError);
    return {
      success: false,
      error: { _form: ['Failed to create document. Please try again.'] },
    };
  }

  const useAIService = isAIServiceConfigured();

  // Trigger processing in the background (don't await)
  if (aiAvailable) {
    if (useAIService) {
      processDocumentViaPythonService(document.id).catch(() => {/* background job — errors handled internally */});
    } else {
      processDocumentWithOCR(document.id).catch(() => {/* background job — errors handled internally */});
    }
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/documents');
  return { success: true, data: { documentId: document.id } };
}

/**
 * Update an existing document.
 */
export async function updateDocument(
  documentId: string,
  _prevState: DocumentActionResult | null,
  formData: FormData
): Promise<DocumentActionResult> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to update a document'] },
    };
  }

  // Parse form data
  const rawData: Record<string, unknown> = {};

  const title = formData.get('title');
  if (title) rawData.title = title;

  const documentDate = formData.get('documentDate');
  if (documentDate !== null) rawData.documentDate = documentDate || null;

  const hospitalName = formData.get('hospitalName');
  if (hospitalName !== null) rawData.hospitalName = hospitalName || null;

  const doctorName = formData.get('doctorName');
  if (doctorName !== null) rawData.doctorName = doctorName || null;

  const notes = formData.get('notes');
  if (notes !== null) rawData.notes = notes;

  const tagsRaw = formData.get('tags');
  if (tagsRaw !== null) {
    rawData.tags =
      typeof tagsRaw === 'string' && tagsRaw
        ? tagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : [];
  }

  // Validate
  const result = documentUpdateSchema.safeParse(rawData);
  if (!result.success) {
    const errors = result.error.flatten();
    const fieldErrors: Record<string, string[]> = {};
    if (errors.fieldErrors.title) fieldErrors.title = errors.fieldErrors.title;
    if (errors.formErrors.length > 0) fieldErrors._form = errors.formErrors;
    return {
      success: false,
      error: fieldErrors,
    };
  }

  // Build update object with snake_case keys
  const updateData: Record<string, unknown> = {};
  if (result.data.title !== undefined) updateData.title = result.data.title;
  if (result.data.documentDate !== undefined) updateData.document_date = result.data.documentDate;
  if (result.data.hospitalName !== undefined) updateData.hospital_name = result.data.hospitalName;
  if (result.data.doctorName !== undefined) updateData.doctor_name = result.data.doctorName;
  if (result.data.notes !== undefined) updateData.notes = result.data.notes;
  if (result.data.tags !== undefined) updateData.tags = result.data.tags;

  // Verify user owns this document via RLS (SELECT will fail if not owned)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existingDoc, error: fetchError } = await (supabase as any)
    .from('documents')
    .select('id')
    .eq('id', documentId)
    .single();

  if (fetchError || !existingDoc) {
    return {
      success: false,
      error: { _form: ['Document not found or access denied'] },
    };
  }

  // Update document (RLS ensures only owned profiles' documents can be updated)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('documents')
    .update(updateData)
    .eq('id', documentId);

  if (updateError) {
    console.error('Error updating document:', updateError);
    return {
      success: false,
      error: { _form: ['Failed to update document. Please try again.'] },
    };
  }

  revalidatePath('/dashboard/documents');
  revalidatePath(`/dashboard/documents/${documentId}`);
  return { success: true, data: { documentId } };
}

/**
 * Bulk delete multiple documents.
 * This also deletes the files from storage.
 */
export async function bulkDeleteDocuments(documentIds: string[]): Promise<ActionResult<{ deleted: number }>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete documents'] },
    };
  }

  if (!documentIds || documentIds.length === 0) {
    return {
      success: false,
      error: { _form: ['No documents selected'] },
    };
  }

  if (documentIds.length > 100) {
    return {
      success: false,
      error: { _form: ['Cannot delete more than 100 documents at once'] },
    };
  }

  // Get file paths for all documents
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: documents, error: fetchError } = await (supabase as any)
    .from('documents')
    .select('id, file_path')
    .in('id', documentIds);

  if (fetchError) {
    return {
      success: false,
      error: { _form: ['Failed to fetch documents'] },
    };
  }

  // Delete files from storage
  const filePaths = documents?.map((d: { file_path: string }) => d.file_path).filter(Boolean) ?? [];
  if (filePaths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from('documents')
      .remove(filePaths);

    if (storageError) {
      console.error('Error deleting files from storage:', storageError);
      // Continue with database delete even if storage delete fails
    }
  }

  // Delete AI-extracted medications linked to these documents
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('medications')
    .delete()
    .in('source_document_id', documentIds)
    .eq('ai_suggested', true);

  // Delete document records
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('documents')
    .delete()
    .in('id', documentIds);

  if (deleteError) {
    console.error('Error deleting documents:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete documents. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/documents');
  return { success: true, data: { deleted: documentIds.length } };
}

/**
 * Get the impact of deleting a document.
 * Returns information about lab results and case studies that reference this document.
 */
export interface DocumentDeletionImpact {
  labResultsCount: number;
  caseStudiesAffected: Array<{
    id: string;
    title: string;
    willBeEmpty: boolean;
    hasActiveShares: boolean;
  }>;
}

export async function getDocumentDeletionImpact(
  documentId: string
): Promise<DocumentDeletionImpact> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Verify caller is authenticated (RLS also enforces ownership)
  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) {
    return { labResultsCount: 0, caseStudiesAffected: [] };
  }

  // Count lab results associated with this document
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count: labResultsCount } = await (supabase as any)
    .from('lab_results')
    .select('id', { count: 'exact', head: true })
    .eq('document_id', documentId);

  // Check if document is part of any case studies
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: items } = await (supabase as any)
    .from('case_study_items')
    .select('case_study_id, case_studies(id, title)')
    .eq('document_id', documentId);

  // Extract unique case studies and check their status
  const caseStudiesAffected: DocumentDeletionImpact['caseStudiesAffected'] = [];
  const processedIds = new Set<string>();

  for (const item of items ?? []) {
    const cs = item.case_studies;
    if (cs && !processedIds.has(cs.id)) {
      processedIds.add(cs.id);

      // Check if this will be the only item (case study will be empty)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { count: itemCount } = await (supabase as any)
        .from('case_study_items')
        .select('id', { count: 'exact', head: true })
        .eq('case_study_id', cs.id);

      // Check if case study has active shares
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { count: shareCount } = await (supabase as any)
        .from('shares')
        .select('id', { count: 'exact', head: true })
        .eq('case_study_id', cs.id)
        .eq('status', 'active');

      caseStudiesAffected.push({
        id: cs.id,
        title: cs.title,
        willBeEmpty: itemCount === 1,
        hasActiveShares: (shareCount ?? 0) > 0,
      });
    }
  }

  return {
    labResultsCount: labResultsCount ?? 0,
    caseStudiesAffected,
  };
}

/**
 * Delete a document.
 * This also deletes the file from storage.
 */
export async function deleteDocument(documentId: string): Promise<ActionResult<void>> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Get current user
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return {
      success: false,
      error: { _form: ['You must be logged in to delete a document'] },
    };
  }

  // Get the document to find the file path
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: document, error: fetchError } = await (supabase as any)
    .from('documents')
    .select('file_path')
    .eq('id', documentId)
    .single();

  if (fetchError || !document) {
    return {
      success: false,
      error: { _form: ['Document not found'] },
    };
  }

  // Delete the file from storage
  const { error: storageError } = await supabase.storage
    .from('documents')
    .remove([document.file_path]);

  if (storageError) {
    console.error('Error deleting file from storage:', storageError);
    // Continue with database delete even if storage delete fails
  }

  // Delete AI-extracted medications linked to this document
  // (FK is ON DELETE SET NULL, but we want full cleanup)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('medications')
    .delete()
    .eq('source_document_id', documentId)
    .eq('ai_suggested', true);

  // Delete the document record
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('documents')
    .delete()
    .eq('id', documentId);

  if (deleteError) {
    console.error('Error deleting document:', deleteError);
    return {
      success: false,
      error: { _form: ['Failed to delete document. Please try again.'] },
    };
  }

  await updateStorageUsageForCurrentUser(supabase);
  revalidatePath('/dashboard/documents');
  return { success: true };
}

/**
 * Get a signed URL for a document file.
 * Client-callable server action wrapping the query function.
 * Validates the caller owns the document before generating a signed URL.
 */
export async function getDocumentSignedUrlAction(
  filePath: string
): Promise<string | null> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return null;
  }

  // Verify the file path belongs to the current user
  if (!filePath.startsWith(`${authUser.id}/`)) {
    return null;
  }

  return getDocumentSignedUrl(filePath);
}

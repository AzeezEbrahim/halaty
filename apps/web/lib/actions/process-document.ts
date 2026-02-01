"use server";

import { createServerClient, createAdminClient } from "@workspace/supabase/server";
import { performOCR, getMimeType, isAIAvailable, type Biomarker } from "@/lib/ai";
import { createNotification } from "./notifications";

interface ProcessResult {
  success: boolean;
  error?: string;
  extractedText?: string;
  summary?: string;
  biomarkersCount?: number;
}

/**
 * Process a document with AI OCR
 *
 * Downloads the file from storage, runs OCR, and updates the document record.
 */
export async function processDocumentWithOCR(documentId: string): Promise<ProcessResult> {
  console.log("[ProcessDoc] Starting processing for document:", documentId);

  // Check if AI is configured
  if (!isAIAvailable()) {
    console.log("[ProcessDoc] AI not available");
    return {
      success: false,
      error: "AI service not configured. Set GLM_API_KEY or OPENAI_API_KEY.",
    };
  }

  // Use admin client to bypass RLS for server-side processing
  const supabase = await createAdminClient();

  try {
    // Update status to processing
    console.log("[ProcessDoc] Setting status to processing");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from("documents")
      .update({ processing_status: "processing" })
      .eq("id", documentId);

    // Get the document
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: document, error: docError } = await (supabase as any)
      .from("documents")
      .select("file_path, file_format")
      .eq("id", documentId)
      .single();

    if (docError || !document) {
      console.error("[ProcessDoc] Document not found:", docError);
      throw new Error("Document not found");
    }

    console.log("[ProcessDoc] Downloading file:", document.file_path);

    // Download the file from storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(document.file_path);

    if (downloadError || !fileData) {
      console.error("[ProcessDoc] Download failed:", downloadError);
      throw new Error(`Failed to download file: ${downloadError?.message}`);
    }

    // Convert to base64
    const arrayBuffer = await fileData.arrayBuffer();
    let base64 = Buffer.from(arrayBuffer).toString("base64");
    const mimeType = getMimeType(document.file_format);
    const originalSizeKB = Math.round(base64.length / 1024);

    console.log("[ProcessDoc] File downloaded, size:", originalSizeKB, "KB");

    // Warn if image is very large (API may have issues with >2MB base64)
    if (originalSizeKB > 2000) {
      console.warn("[ProcessDoc] Large file detected. API may timeout. Consider compressing images before upload.");
    }

    console.log("[ProcessDoc] Starting OCR...");

    // Perform OCR
    const ocrResult = await performOCR(base64, mimeType);
    console.log("[ProcessDoc] OCR completed, success:", ocrResult.success);

    if (!ocrResult.success) {
      // Get document title for notification
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: docDetails } = await (supabase as any)
        .from("documents")
        .select("title")
        .eq("id", documentId)
        .single();

      // Update status to failed
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any)
        .from("documents")
        .update({ processing_status: "failed" })
        .eq("id", documentId);

      // Create failure notification
      await createNotification({
        type: "ai",
        title: "AI Analysis Failed",
        body: `Failed to process "${docDetails?.title || "Document"}". You can retry from the document page.`,
        referenceType: "document",
        referenceId: documentId,
      });

      return {
        success: false,
        error: ocrResult.error || "OCR processing failed",
      };
    }

    // Get document details for notification and profile_id
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: docDetails } = await (supabase as any)
      .from("documents")
      .select("title, profile_id, document_date")
      .eq("id", documentId)
      .single();

    // Update document with extracted text and summary
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (supabase as any)
      .from("documents")
      .update({
        processing_status: "completed",
        extracted_text: ocrResult.extractedText,
        ai_summary: ocrResult.summary,
      })
      .eq("id", documentId);

    if (updateError) {
      throw new Error(`Failed to update document: ${updateError.message}`);
    }

    // Save biomarkers to lab_results table
    let biomarkersCount = 0;
    console.log("[ProcessDoc] OCR biomarkers returned:", ocrResult.biomarkers?.length ?? 0);
    console.log("[ProcessDoc] Profile ID:", docDetails?.profile_id);
    if (ocrResult.biomarkers && ocrResult.biomarkers.length > 0 && docDetails?.profile_id) {
      console.log("[ProcessDoc] Saving", ocrResult.biomarkers.length, "biomarkers to lab_results");

      const labResults = ocrResult.biomarkers.map((b: Biomarker) => ({
        document_id: documentId,
        profile_id: docDetails.profile_id,
        test_name: b.name,
        value: b.value,
        unit: b.unit,
        reference_min: b.referenceMin ?? null,
        reference_max: b.referenceMax ?? null,
        is_abnormal: b.status === "high" || b.status === "low",
        is_critical: false,
        test_date: docDetails.document_date || null,
        extraction_confidence: 0.85, // Default confidence for AI extraction
        verified_by_user: false,
      }));

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: labError } = await (supabase as any)
        .from("lab_results")
        .insert(labResults);

      if (labError) {
        console.error("[ProcessDoc] Failed to save lab results:", labError);
      } else {
        biomarkersCount = labResults.length;
        console.log("[ProcessDoc] Saved", biomarkersCount, "lab results");
      }
    }

    // Create success notification
    const biomarkerMsg = biomarkersCount > 0 ? ` Found ${biomarkersCount} biomarkers.` : "";
    await createNotification({
      type: "ai",
      title: "AI Analysis Complete",
      body: `"${docDetails?.title || "Document"}" has been processed.${biomarkerMsg}`,
      referenceType: "document",
      referenceId: documentId,
    });

    return {
      success: true,
      extractedText: ocrResult.extractedText,
      summary: ocrResult.summary,
      biomarkersCount,
    };
  } catch (error) {
    console.error("Process document error:", error);

    // Get document title for notification
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: docDetails } = await (supabase as any)
      .from("documents")
      .select("title")
      .eq("id", documentId)
      .single();

    // Update status to failed
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from("documents")
      .update({ processing_status: "failed" })
      .eq("id", documentId);

    // Create failure notification
    await createNotification({
      type: "ai",
      title: "AI Analysis Failed",
      body: `Failed to process "${docDetails?.title || "Document"}". Error: ${error instanceof Error ? error.message : "Unknown error"}`,
      referenceType: "document",
      referenceId: documentId,
    });

    return {
      success: false,
      error: error instanceof Error ? error.message : "Processing failed",
    };
  }
}

/**
 * Retry processing for a failed document
 */
export async function retryDocumentProcessing(documentId: string): Promise<ProcessResult> {
  const supabase = await createAdminClient();

  // Verify the document exists and is in failed state
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: document, error } = await (supabase as any)
    .from("documents")
    .select("processing_status")
    .eq("id", documentId)
    .single();

  if (error || !document) {
    return { success: false, error: "Document not found" };
  }

  if (document.processing_status === "processing") {
    return { success: false, error: "Document is already being processed" };
  }

  return processDocumentWithOCR(documentId);
}

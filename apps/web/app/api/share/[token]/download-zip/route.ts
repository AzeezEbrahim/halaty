import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import archiver from "archiver";
import { PassThrough } from "stream";
import bcrypt from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";
import { enforceShareLookupRateLimit } from "@/lib/share/lookup-guard";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";

/**
 * ZIP Download endpoint for shared case studies.
 * Downloads all documents and DICOM files as a ZIP archive.
 *
 * GET /api/share/{token}/download-zip
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  // Per-IP rate limit before resolving the token (enumeration defense).
  const limited = await enforceShareLookupRateLimit(request);
  if (limited) return limited;

  try {
    const supabase = await createAdminClient();

    // Find share by token or short code
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let { data: share, error: shareError } = await (supabase as any)
      .from("shares")
      .select("id, status, requires_password, password_hash, expires_at, short_code, case_study_id")
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select("id, status, requires_password, password_hash, expires_at, short_code, case_study_id")
        .eq("short_code", token.toLowerCase())
        .single();

      if (codeError || !shareByCode) {
        return NextResponse.json({ error: "Share not found" }, { status: 404 });
      }
      share = shareByCode;
    }

    // Validate status
    if (share.status === "revoked") {
      return NextResponse.json({ error: "Share revoked" }, { status: 410 });
    }

    const now = new Date();
    if (share.expires_at && new Date(share.expires_at) < now) {
      return NextResponse.json({ error: "Share expired" }, { status: 410 });
    }

    // Over-limit case-study gate.
    {
      const eligibility = await checkCaseStudyShareEligibility(share.case_study_id);
      if (!eligibility.eligible) {
        await revokeShareById(share.id);
        return NextResponse.json(
          { error: "This share is no longer available", code: "OVERLIMIT" },
          { status: 410 },
        );
      }
    }

    // Password check
    if (share.requires_password) {
      // Rate limit: 10 attempts per 15 minutes per token
      const { allowed } = checkRateLimit(`share-pw:${token}`, { max: 10, windowSec: 900 });
      if (!allowed) {
        return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
      }

      // Header only — never accept the share password via query string, which
      // would leak the PHI gate's secret into access logs, Referer, and history.
      const password = request.headers.get("X-Share-Password");

      if (!password || !share.password_hash) {
        return NextResponse.json({ error: "Password required" }, { status: 401 });
      }

      const isValid = await bcrypt.compare(password, share.password_hash);
      if (!isValid) {
        return NextResponse.json({ error: "Invalid password" }, { status: 401 });
      }
    }

    // Fetch voice note from the case study
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: caseStudyRow } = await (supabase as any)
      .from("case_studies")
      .select(`
        voice_note:voice_notes(
          file_path,
          mime_type
        )
      `)
      .eq("id", share.case_study_id)
      .single();

    // Fetch case study items with documents and imaging studies
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: items } = await (supabase as any)
      .from("case_study_items")
      .select(`
        document:documents(
          id,
          title,
          file_path,
          file_format
        ),
        imaging_study:imaging_studies(
          id,
          title,
          folder_path
        )
      `)
      .eq("case_study_id", share.case_study_id);

    // Collect unique documents and imaging studies
    const documents: Array<{ title: string; filePath: string; fileFormat: string }> = [];
    const imagingStudyIds: Set<string> = new Set();
    const imagingStudies: Array<{ id: string; title: string; folderPath: string }> = [];

    for (const item of items || []) {
      if (item.document) {
        documents.push({
          title: item.document.title,
          filePath: item.document.file_path,
          fileFormat: item.document.file_format,
        });
      }
      if (item.imaging_study && !imagingStudyIds.has(item.imaging_study.id)) {
        imagingStudyIds.add(item.imaging_study.id);
        imagingStudies.push({
          id: item.imaging_study.id,
          title: item.imaging_study.title,
          folderPath: item.imaging_study.folder_path,
        });
      }
    }

    // Create ZIP archive and collect into a buffer
    const archive = archiver("zip", { zlib: { level: 5 } });
    const passThrough = new PassThrough();
    archive.pipe(passThrough);

    // Collect chunks into a buffer
    const chunks: Buffer[] = [];
    passThrough.on("data", (chunk: Buffer) => chunks.push(chunk));

    const bufferReady = new Promise<Buffer>((resolve, reject) => {
      passThrough.on("end", () => resolve(Buffer.concat(chunks)));
      passThrough.on("error", reject);
      archive.on("error", reject);
    });

    // Add documents
    for (const doc of documents) {
      try {
        const { data: fileData } = await supabase.storage
          .from("documents")
          .download(doc.filePath);

        if (fileData) {
          const arrayBuffer = await fileData.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const safeName = doc.title.replace(/[/\\?%*:|"<>]/g, "_");
          archive.append(buffer, {
            name: `documents/${safeName}.${doc.fileFormat}`,
          });
        }
      } catch (err) {
        console.error(`Failed to add document ${doc.title} to ZIP:`, err);
      }
    }

    // Add imaging DICOM files
    for (const study of imagingStudies) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: instances } = await (supabase as any)
          .from("imaging_instances")
          .select(`
            file_path,
            sop_instance_uid,
            series:imaging_series!inner(
              study_id
            )
          `)
          .eq("series.study_id", study.id);

        const safeStudyName = study.title.replace(/[/\\?%*:|"<>]/g, "_");

        for (const instance of instances || []) {
          try {
            const { data: fileData } = await supabase.storage
              .from("imaging")
              .download(instance.file_path);

            if (fileData) {
              const arrayBuffer = await fileData.arrayBuffer();
              const buffer = Buffer.from(arrayBuffer);
              archive.append(buffer, {
                name: `imaging/${safeStudyName}/${instance.sop_instance_uid}.dcm`,
              });
            }
          } catch (err) {
            console.error(`Failed to add DICOM instance to ZIP:`, err);
          }
        }
      } catch (err) {
        console.error(`Failed to process imaging study ${study.title}:`, err);
      }
    }

    // Add voice note if present
    if (caseStudyRow?.voice_note?.file_path) {
      try {
        const { data: vnFileData } = await supabase.storage
          .from("voice-notes")
          .download(caseStudyRow.voice_note.file_path);

        if (vnFileData) {
          const arrayBuffer = await vnFileData.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const mimeType = caseStudyRow.voice_note.mime_type || "audio/webm";
          const VOICE_EXT_MAP: Record<string, string> = {
            "audio/webm": "webm", "audio/mp4": "mp4", "audio/mpeg": "mp3",
            "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-m4a": "m4a", "audio/aac": "aac",
          };
          const ext = VOICE_EXT_MAP[mimeType.split(";")[0]?.trim()] || "webm";
          archive.append(buffer, { name: `voice-note.${ext}` });
        }
      } catch (err) {
        console.error("Failed to add voice note to ZIP:", err);
      }
    }

    // Finalize and wait for complete buffer
    archive.finalize();
    const zipBuffer = await bufferReady;

    const shortCode = share.short_code || token.slice(0, 8);

    const arrayBuffer = zipBuffer.buffer.slice(
      zipBuffer.byteOffset,
      zipBuffer.byteOffset + zipBuffer.byteLength
    ) as ArrayBuffer;

    return new NextResponse(arrayBuffer, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="medical-report-${shortCode}.zip"`,
        "Content-Length": String(zipBuffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("ZIP download error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

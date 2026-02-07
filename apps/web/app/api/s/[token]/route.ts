import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import bcrypt from "bcryptjs";

/**
 * Public API route to get share data by token.
 * No authentication required.
 *
 * Security considerations:
 * - Rate limiting (100 req/min per IP) should be implemented via:
 *   - Vercel Edge Rate Limiting (if deployed on Vercel)
 *   - @upstash/ratelimit with Redis (requires infrastructure)
 *   - Cloudflare Rate Limiting (if using Cloudflare)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  try {
    const supabase = await createAdminClient();

    // Try to find share by token first
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, prefer-const
    let { data: share, error: shareError } = await (supabase as any)
      .from("shares")
      .select(`
        id,
        status,
        requires_password,
        expires_at,
        short_code,
        share_token,
        case_study:case_studies(
          id,
          title,
          description,
          created_at,
          profile:profiles(
            first_name,
            last_name,
            date_of_birth,
            gender,
            blood_type,
            allergies,
            avatar_url
          )
        )
      `)
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // Try short code (case-insensitive)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select(`
          id,
          status,
          requires_password,
          expires_at,
          short_code,
          share_token,
          case_study:case_studies(
            id,
            title,
            description,
            created_at,
            profile:profiles(
              first_name,
              last_name,
              date_of_birth,
              gender,
              blood_type,
              allergies,
              avatar_url
            )
          )
        `)
        .ilike("short_code", token)
        .single();

      if (codeError || !shareByCode) {
        return NextResponse.json({ error: "Share not found" }, { status: 404 });
      }
      share = shareByCode;
    }

    // Check share status
    const now = new Date();
    const isExpired =
      share.status === "active" &&
      share.expires_at &&
      new Date(share.expires_at) < now;

    if (share.status === "revoked") {
      return NextResponse.json(
        { error: "This share has been revoked", status: "revoked" },
        { status: 410 }
      );
    }

    if (isExpired) {
      return NextResponse.json(
        { error: "This share has expired", status: "expired" },
        { status: 410 }
      );
    }

    // If password protected, verify password before returning data
    if (share.requires_password) {
      const password = request.nextUrl.searchParams.get("password");
      if (!password) {
        return NextResponse.json({
          id: share.id,
          requiresPassword: true,
          shortCode: share.short_code,
        });
      }

      // Fetch password hash to verify
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareWithHash } = await (supabase as any)
        .from("shares")
        .select("password_hash")
        .eq("id", share.id)
        .single();

      if (!shareWithHash?.password_hash) {
        return NextResponse.json({ error: "Share configuration error" }, { status: 500 });
      }

      const isValid = await bcrypt.compare(password, shareWithHash.password_hash);
      if (!isValid) {
        return NextResponse.json({ error: "Invalid password", valid: false }, { status: 401 });
      }
    }

    // Get case study items
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: items, error: itemsError } = await (supabase as any)
      .from("case_study_items")
      .select(`
        id,
        display_order,
        context_notes,
        include_ai_summary,
        include_extracted_data,
        document:documents(
          id,
          title,
          file_path,
          file_format,
          document_date,
          hospital_name,
          doctor_name,
          ai_summary,
          thumbnail_path
        ),
        imaging_study:imaging_studies(
          id,
          title,
          modality,
          study_date,
          body_part,
          folder_path,
          ai_summary
        ),
        medication:medications(
          id,
          name,
          dosage_amount,
          dosage_unit,
          frequency,
          is_active,
          instructions,
          prescribed_by
        )
      `)
      .eq("case_study_id", share.case_study.id)
      .order("display_order", { ascending: true });

    if (itemsError) {
      console.error("Error fetching case study items:", itemsError);
    }

    // Generate signed URLs for documents and thumbnails
    const processedItems = await Promise.all(
      (items || []).map(
        async (item: {
          id: string;
          display_order: number;
          context_notes: string;
          include_ai_summary: boolean;
          include_extracted_data: boolean;
          document: {
            id: string;
            title: string;
            file_path: string;
            file_format: string;
            document_date: string | null;
            hospital_name: string | null;
            doctor_name: string | null;
            ai_summary: string | null;
            thumbnail_path: string | null;
          } | null;
          imaging_study: {
            id: string;
            title: string;
            modality: string;
            study_date: string | null;
            body_part: string | null;
            folder_path: string;
            ai_summary: string | null;
          } | null;
          medication: {
            id: string;
            name: string;
            dosage_amount: number | null;
            dosage_unit: string | null;
            frequency: string | null;
            is_active: boolean;
            instructions: string | null;
            prescribed_by: string | null;
          } | null;
        }) => {
          let documentSignedUrl: string | null = null;
          let thumbnailSignedUrl: string | null = null;

          if (item.document) {
            // Generate signed URL for document (valid for 1 hour)
            const { data: docUrlData } = await supabase.storage
              .from("documents")
              .createSignedUrl(item.document.file_path, 3600);
            documentSignedUrl = docUrlData?.signedUrl || null;

            // Generate signed URL for thumbnail if exists
            if (item.document.thumbnail_path) {
              const { data: thumbUrlData } = await supabase.storage
                .from("documents")
                .createSignedUrl(item.document.thumbnail_path, 3600);
              thumbnailSignedUrl = thumbUrlData?.signedUrl || null;
            }
          }

          return {
            id: item.id,
            displayOrder: item.display_order,
            contextNotes: item.context_notes,
            includeAiSummary: item.include_ai_summary,
            includeExtractedData: item.include_extracted_data,
            document: item.document
              ? {
                  id: item.document.id,
                  title: item.document.title,
                  filePath: documentSignedUrl,
                  fileFormat: item.document.file_format,
                  documentDate: item.document.document_date,
                  hospitalName: item.document.hospital_name,
                  doctorName: item.document.doctor_name,
                  aiSummary: item.include_ai_summary ? item.document.ai_summary : null,
                  thumbnailPath: thumbnailSignedUrl,
                }
              : null,
            imagingStudy: item.imaging_study
              ? {
                  id: item.imaging_study.id,
                  title: item.imaging_study.title,
                  modality: item.imaging_study.modality,
                  studyDate: item.imaging_study.study_date,
                  bodyPart: item.imaging_study.body_part,
                  folderPath: item.imaging_study.folder_path,
                  aiSummary: item.include_ai_summary ? item.imaging_study.ai_summary : null,
                }
              : null,
            medication: item.medication
              ? {
                  id: item.medication.id,
                  name: item.medication.name,
                  dosageAmount: item.medication.dosage_amount,
                  dosageUnit: item.medication.dosage_unit,
                  frequency: item.medication.frequency,
                  isActive: item.medication.is_active,
                  instructions: item.medication.instructions,
                  prescribedBy: item.medication.prescribed_by,
                }
              : null,
          };
        }
      )
    );

    return NextResponse.json({
      id: share.id,
      requiresPassword: false,
      shortCode: share.short_code,
      caseStudy: {
        id: share.case_study.id,
        title: share.case_study.title,
        description: share.case_study.description,
        createdAt: share.case_study.created_at,
        profile: share.case_study.profile
          ? {
              firstName: share.case_study.profile.first_name,
              lastName: share.case_study.profile.last_name,
              dateOfBirth: share.case_study.profile.date_of_birth,
              gender: share.case_study.profile.gender,
              bloodType: share.case_study.profile.blood_type,
              allergies: share.case_study.profile.allergies,
              avatarUrl: share.case_study.profile.avatar_url,
            }
          : null,
      },
      items: processedItems,
    });
  } catch (error) {
    console.error("Error fetching share:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import bcrypt from "bcryptjs";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { enforceShareLookupRateLimit } from "@/lib/share/lookup-guard";
import { avatarStoragePath } from "@/lib/utils/avatar";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";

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

  // Per-IP rate limit BEFORE resolving the token — defends against short_code
  // enumeration (unauthenticated PHI endpoint).
  const limited = await enforceShareLookupRateLimit(request);
  if (limited) return limited;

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
          voice_note_id,
          profile_visibility,
          voice_note:voice_notes(
            id,
            title,
            file_path,
            duration_seconds,
            mime_type
          ),
          profile:profiles(
            first_name,
            last_name,
            date_of_birth,
            gender,
            blood_type,
            allergies,
            chronic_conditions,
            height_cm,
            weight_kg,
            important_notes,
            is_smoker,
            is_nicotine_user,
            family_chronic_diseases,
            avatar_url,
            user:users!profiles_user_id_fkey(email, phone)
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
            voice_note_id,
            profile_visibility,
            voice_note:voice_notes(
              id,
              title,
              file_path,
              duration_seconds,
              mime_type
            ),
            profile:profiles(
              first_name,
              last_name,
              date_of_birth,
              gender,
              blood_type,
              allergies,
              chronic_conditions,
              height_cm,
              weight_kg,
              important_notes,
              is_smoker,
              is_nicotine_user,
              family_chronic_diseases,
              avatar_url,
              user:users!profiles_user_id_fkey(email, phone)
            )
          )
        `)
        .eq("short_code", token.toLowerCase())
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

    // Lazy share deactivation: check if owner is over share limit and grace period expired
    if (share.status === "active") {
      // Get the case study owner's user ID
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: caseStudyOwner } = await (supabase as any)
        .from("case_studies")
        .select("created_by_user_id")
        .eq("id", share.case_study.id)
        .single();

      if (caseStudyOwner?.created_by_user_id) {
        const ownerId = caseStudyOwner.created_by_user_id;

        // Fetch subscription limits and downgraded_at in parallel
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const [subResult, caseStudyIdsResult] = await Promise.all([
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase as any)
            .from("subscriptions")
            .select("max_shares, downgraded_at")
            .eq("user_id", ownerId)
            .single(),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase as any)
            .from("case_studies")
            .select("id")
            .eq("created_by_user_id", ownerId),
        ]);

        const subscription = subResult.data;
        const ownerCaseStudyIds = (caseStudyIdsResult.data ?? []).map((cs: { id: string }) => cs.id);

        if (subscription && ownerCaseStudyIds.length > 0) {
          // Count active shares for this owner
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { count: activeShareCount } = await (supabase as any)
            .from("shares")
            .select("*", { count: "exact", head: true })
            .in("case_study_id", ownerCaseStudyIds)
            .eq("status", "active");

          const isOverShareLimit = (activeShareCount ?? 0) > subscription.max_shares;

          if (isOverShareLimit && subscription.downgraded_at) {
            const gracePeriodEnd = new Date(subscription.downgraded_at);
            gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 30);

            if (now >= gracePeriodEnd) {
              // Grace period expired — lazily deactivate this share
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              await (supabase as any)
                .from("shares")
                .update({ status: "revoked", updated_at: now.toISOString() })
                .eq("id", share.id);

              return NextResponse.json(
                { error: "This share has expired", status: "expired" },
                { status: 410 }
              );
            }
          }
        }
      }
    }

    // Over-limit case-study gate. Prevents a downgraded user (or a path
    // where the membership.deactivated webhook didn't fire) from keeping
    // oversized case studies shareable. Revokes the share atomically and
    // returns 410 — same shape as the existing revoked/expired branches.
    if (share.status === "active") {
      const eligibility = await checkCaseStudyShareEligibility(share.case_study.id);
      if (!eligibility.eligible) {
        await revokeShareById(share.id);
        return NextResponse.json(
          { error: "This share is no longer available", code: "OVERLIMIT" },
          { status: 410 },
        );
      }
    }

    // If password protected, verify password before returning data
    if (share.requires_password) {
      // Header only — never accept the share password via query string, which
      // would leak the PHI gate's secret into access logs, Referer, and history.
      const password = request.headers.get("X-Share-Password");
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

      // Rate limit password attempts on THIS endpoint too (10 / 15 min per
      // token). Every sibling route limits the bcrypt compare; this primary
      // data endpoint must not be a brute-force bypass.
      const { allowed: pwAllowed } = await checkRateLimitAsync(`share-pw:${token}`, { max: 10, windowSec: 900 });
      if (!pwAllowed) {
        return NextResponse.json(
          { error: "Too many attempts. Please try again later." },
          { status: 429 },
        );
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
        linked_imaging_item_id,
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
          study_instance_uid,
          ai_summary
        ),
        medication:medications(
          id,
          name,
          dosage_amount,
          dosage_unit,
          frequency_count,
          frequency_unit,
          is_active,
          instructions,
          prescribed_by,
          photo_path,
          start_date,
          end_date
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
          linked_imaging_item_id: string | null;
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
            study_instance_uid: string;
            ai_summary: string | null;
          } | null;
          medication: {
            id: string;
            name: string;
            dosage_amount: number | null;
            dosage_unit: string | null;
            frequency_count: number | null;
            frequency_unit: string | null;
            is_active: boolean;
            instructions: string | null;
            prescribed_by: string | null;
            photo_path: string | null;
            start_date: string | null;
            end_date: string | null;
          } | null;
        }) => {
          let documentSignedUrl: string | null = null;
          let thumbnailSignedUrl: string | null = null;
          let medicationPhotoUrl: string | null = null;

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

          if (item.medication?.photo_path) {
            const { data: medPhotoData } = await supabase.storage
              .from("medications")
              .createSignedUrl(item.medication.photo_path, 3600);
            medicationPhotoUrl = medPhotoData?.signedUrl || null;
          }

          return {
            id: item.id,
            displayOrder: item.display_order,
            contextNotes: item.context_notes,
            includeAiSummary: item.include_ai_summary,
            includeExtractedData: item.include_extracted_data,
            linkedImagingItemId: item.linked_imaging_item_id,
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
                  studyInstanceUid: item.imaging_study.study_instance_uid,
                  aiSummary: item.include_ai_summary ? item.imaging_study.ai_summary : null,
                }
              : null,
            medication: item.medication
              ? {
                  id: item.medication.id,
                  name: item.medication.name,
                  dosageAmount: item.medication.dosage_amount,
                  dosageUnit: item.medication.dosage_unit,
                  frequencyCount: item.medication.frequency_count,
                  frequencyUnit: item.medication.frequency_unit,
                  isActive: item.medication.is_active,
                  instructions: item.medication.instructions,
                  prescribedBy: item.medication.prescribed_by,
                  photoUrl: medicationPhotoUrl,
                  startDate: item.medication.start_date,
                  endDate: item.medication.end_date,
                }
              : null,
          };
        }
      )
    );

    // Fetch AI-extracted data for documents that have include_extracted_data enabled
    const extractedDocIds = (items || [])
      .filter((item: { include_extracted_data: boolean; document: { id: string } | null }) => item.include_extracted_data && item.document?.id)
      .map((item: { document: { id: string } }) => item.document.id);

    let extractedData: {
      labResults: Array<Record<string, unknown>>;
      vitalSigns: Array<Record<string, unknown>>;
      diagnoses: Array<Record<string, unknown>>;
      medications: Array<Record<string, unknown>>;
      // Rich shapes for the Trend Explorer — match ProfileLabResult /
      // ProfileVitalResult from `apps/web/hooks/use-health-trends.ts`.
      labResultsTrend: Array<Record<string, unknown>>;
      vitalSignsTrend: Array<Record<string, unknown>>;
      // entity_id → bbox map (for click-to-locate-on-document on the share page)
      sources: Array<{
        entity_id: string;
        document_id: string;
        page_number: number | null;
        bounding_box: Record<string, unknown> | null;
      }>;
    } = { labResults: [], vitalSigns: [], diagnoses: [], medications: [], labResultsTrend: [], vitalSignsTrend: [], sources: [] };

    if (extractedDocIds.length > 0) {
      const [labsRes, vitalsRes, dxRes, medsRes, srcRes] = await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from("lab_results")
          .select("id, test_name, canonical_name, value, normalized_value, unit, canonical_unit, reference_min, reference_max, original_reference_min, original_reference_max, is_abnormal, mapping_method, test_date, document_id, needs_review, verified_by_user, ai_notes, documents(title, document_date)")
          .in("document_id", extractedDocIds)
          .order("test_date", { ascending: true }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from("vital_signs")
          .select("id, vital_type, value_primary, value_secondary, unit, measurement_date, measurement_method, document_id, ai_notes, documents(title, document_date)")
          .in("document_id", extractedDocIds)
          .order("measurement_date", { ascending: true }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from("diagnoses")
          .select("id, name, diagnosis_code, code_system, diagnosis_date, document_id, documents(title, document_date)")
          .in("document_id", extractedDocIds)
          .order("diagnosis_date", { ascending: true }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from("medications")
          .select("id, name, dosage_amount, dosage_unit, frequency_count, frequency_unit, source_document_id, documents!medications_source_document_id_fkey(title, document_date)")
          .in("source_document_id", extractedDocIds)
          .order("name", { ascending: true }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from("extraction_sources")
          .select("entity_id, document_id, page_number, bounding_box")
          .in("document_id", extractedDocIds)
          .not("entity_id", "is", null),
      ]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      extractedData = {
        labResults: (labsRes.data ?? []).map((r: any) => ({
          id: r.id, testName: r.test_name, value: r.value, unit: r.unit,
          refMin: r.reference_min, refMax: r.reference_max, isAbnormal: r.is_abnormal,
          date: r.test_date ?? r.documents?.document_date ?? null,
          documentId: r.document_id ?? null,
          documentTitle: r.documents?.title ?? null,
        })),
        // Rich shape for the Trend Explorer — keys match ProfileLabResult.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        labResultsTrend: (labsRes.data ?? []).map((r: any) => ({
          id: r.id,
          test_name: r.test_name,
          canonical_name: r.canonical_name ?? null,
          value: r.value,
          normalized_value: r.normalized_value ?? null,
          unit: r.unit,
          canonical_unit: r.canonical_unit ?? null,
          reference_min: r.reference_min,
          reference_max: r.reference_max,
          original_reference_min: r.original_reference_min ?? null,
          original_reference_max: r.original_reference_max ?? null,
          is_abnormal: r.is_abnormal,
          mapping_method: r.mapping_method ?? null,
          test_date: r.test_date,
          document_id: r.document_id,
          document_title: r.documents?.title ?? null,
          document_date: r.documents?.document_date ?? null,
          needs_review: r.needs_review ?? null,
          verified_by_user: r.verified_by_user ?? null,
          ai_notes: r.ai_notes ?? null,
        })),
        vitalSigns: (vitalsRes.data ?? []).map((r: any) => ({
          id: r.id, vitalType: r.vital_type, valuePrimary: r.value_primary,
          valueSecondary: r.value_secondary, unit: r.unit,
          date: r.measurement_date ?? r.documents?.document_date ?? null,
          documentId: r.document_id ?? null,
          documentTitle: r.documents?.title ?? null,
        })),
        // Rich shape for the Trend Explorer — keys match ProfileVitalResult.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        vitalSignsTrend: (vitalsRes.data ?? []).map((r: any) => ({
          id: r.id,
          vital_type: r.vital_type,
          value_primary: r.value_primary,
          value_secondary: r.value_secondary ?? null,
          unit: r.unit,
          measurement_date: r.measurement_date,
          measurement_method: r.measurement_method ?? null,
          document_id: r.document_id,
          document_title: r.documents?.title ?? null,
          ai_notes: r.ai_notes ?? null,
        })),
        diagnoses: (dxRes.data ?? []).map((r: any) => ({
          id: r.id, name: r.name, code: r.diagnosis_code, codeSystem: r.code_system,
          date: r.diagnosis_date ?? r.documents?.document_date ?? null,
          documentId: r.document_id ?? null,
          documentTitle: r.documents?.title ?? null,
        })),
        medications: (medsRes.data ?? []).map((r: any) => ({
          id: r.id, name: r.name, dosageAmount: r.dosage_amount, dosageUnit: r.dosage_unit,
          frequencyCount: r.frequency_count, frequencyUnit: r.frequency_unit,
          date: r.documents?.document_date ?? null,
          documentId: r.source_document_id ?? null,
          documentTitle: r.documents?.title ?? null,
        })),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        sources: (srcRes.data ?? []).map((r: any) => ({
          entity_id: r.entity_id,
          document_id: r.document_id,
          page_number: r.page_number,
          bounding_box: r.bounding_box,
        })),
      };
    }

    // Generate signed URL for voice note if present
    let voiceNoteUrl: string | null = null;
    let voiceNoteTitle: string | null = null;
    if (share.case_study.voice_note?.file_path) {
      const { data: vnUrlData } = await supabase.storage
        .from("voice-notes")
        .createSignedUrl(share.case_study.voice_note.file_path, 3600);
      voiceNoteUrl = vnUrlData?.signedUrl || null;
      voiceNoteTitle = share.case_study.voice_note.title || null;
    }

    // Resolve avatar URL. The avatars bucket is PRIVATE, so uploaded photos
    // must be signed server-side (this route runs as service-role). External
    // URLs (DiceBear fallbacks) are used directly. avatarStoragePath()
    // normalizes relative paths AND legacy full-public-URL rows.
    let avatarSignedUrl: string | null = null;
    const rawAvatar = share.case_study.profile?.avatar_url;
    if (rawAvatar) {
      const storagePath = avatarStoragePath(rawAvatar);
      if (storagePath) {
        const { data: avatarUrlData } = await supabase.storage
          .from("avatars")
          .createSignedUrl(storagePath, 3600);
        avatarSignedUrl = avatarUrlData?.signedUrl || null;
      } else {
        // External URL (e.g. DiceBear) — safe to expose directly.
        avatarSignedUrl = rawAvatar;
      }
    }

    // Apply profile visibility filtering
    const vis = share.case_study.profile_visibility || {};
    const rawProfile = share.case_study.profile;
    const filteredProfile = rawProfile
      ? {
          firstName: vis.showName !== false ? rawProfile.first_name : null,
          lastName: vis.showName !== false ? rawProfile.last_name : null,
          dateOfBirth: vis.showDateOfBirth !== false ? rawProfile.date_of_birth : null,
          gender: vis.showGender !== false ? rawProfile.gender : null,
          bloodType: vis.showBloodType !== false ? rawProfile.blood_type : null,
          allergies: vis.showAllergies !== false ? rawProfile.allergies : null,
          chronicConditions: vis.showChronicConditions !== false ? rawProfile.chronic_conditions : null,
          heightCm: vis.showMeasurements !== false ? rawProfile.height_cm : null,
          weightKg: vis.showMeasurements !== false ? rawProfile.weight_kg : null,
          importantNotes: vis.showImportantNotes !== false ? rawProfile.important_notes : null,
          isSmoker: vis.showSmokerStatus !== false ? rawProfile.is_smoker : null,
          isNicotineUser: vis.showNicotineStatus !== false ? rawProfile.is_nicotine_user : null,
          familyChronicDiseases: vis.showFamilyChronicDiseases !== false ? rawProfile.family_chronic_diseases : null,
          avatarUrl: vis.showProfileImage !== false ? avatarSignedUrl : null,
          // Contact info defaults to HIDDEN — only exposed when the owner
          // explicitly opted in (=== true), not merely "not disabled". Avoids
          // leaking the account email/phone through a public share link by
          // default.
          email: vis.showContactInfo === true ? (rawProfile.user?.email ?? null) : null,
          phone: vis.showContactInfo === true ? (rawProfile.user?.phone ?? null) : null,
        }
      : null;

    return NextResponse.json({
      id: share.id,
      requiresPassword: false,
      shortCode: share.short_code,
      caseStudy: {
        id: share.case_study.id,
        title: share.case_study.title,
        description: share.case_study.description,
        createdAt: share.case_study.created_at,
        voiceNoteUrl,
        voiceNoteTitle,
        profile: filteredProfile,
      },
      items: processedItems,
      extractedData,
    });
  } catch (error) {
    console.error("Error fetching share:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

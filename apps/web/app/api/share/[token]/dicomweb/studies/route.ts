import { NextRequest, NextResponse } from "next/server";
import { authenticateShareDicomweb } from "../auth";
import { studyToDicomJson } from "@/lib/utils/dicomweb";

/**
 * QIDO-RS: Search for Studies (share-based)
 * GET /api/share/{token}/dicomweb/studies?StudyInstanceUID=...
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const auth = await authenticateShareDicomweb(token, request);
  if (auth instanceof NextResponse) return auth;
  const { supabase, allowedStudyInstanceUids, profileVisibility } = auth;

  if (allowedStudyInstanceUids.size === 0) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // Check if a specific UID is requested
  let studyUID =
    request.nextUrl.searchParams.get("StudyInstanceUID") ||
    request.nextUrl.searchParams.get("StudyInstanceUIDs") ||
    null;

  // Fallback: extract from Referer header (OHIF sends it)
  if (!studyUID) {
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        const refUrl = new URL(referer);
        studyUID =
          refUrl.searchParams.get("StudyInstanceUIDs") ||
          refUrl.searchParams.get("StudyInstanceUID") ||
          null;
      } catch {
        // Malformed Referer — ignore
      }
    }
  }

  const allowedUids = Array.from(allowedStudyInstanceUids);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from("imaging_studies")
    .select(`
      study_instance_uid,
      study_date,
      modality,
      title,
      body_part,
      series_count,
      image_count,
      profile:profiles!inner(
        first_name,
        last_name,
        date_of_birth,
        gender
      )
    `)
    .in("study_instance_uid", allowedUids);

  if (studyUID) {
    const uids = studyUID.split(",").map((u) => u.trim()).filter(Boolean);
    // Further restrict to the requested UIDs, but only if they're in the allowed set
    const filteredUids = uids.filter((u) => allowedStudyInstanceUids.has(u));
    if (filteredUids.length === 0) {
      return NextResponse.json([], {
        status: 200,
        headers: { "Content-Type": "application/dicom+json" },
      });
    }
    if (filteredUids.length === 1) {
      query = query.eq("study_instance_uid", filteredUids[0]);
    } else {
      query = query.in("study_instance_uid", filteredUids);
    }
  }

  const { data, error } = await query;

  if (error) {
    console.error("Share QIDO studies error:", error);
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  const mapGender = (gender: string | null): string | null => {
    if (!gender) return null;
    if (gender === "male") return "M";
    if (gender === "female") return "F";
    return "O";
  };

  const results = (data ?? []).map((row: Record<string, unknown>) => {
    const profile = row.profile as {
      first_name: string;
      last_name: string;
      date_of_birth: string | null;
      gender: string | null;
    } | null;

    return studyToDicomJson({
      study_instance_uid: row.study_instance_uid as string,
      study_date: row.study_date as string | null,
      modality: row.modality as string,
      title: row.title as string,
      body_part: row.body_part as string | null,
      series_count: row.series_count as number,
      image_count: row.image_count as number,
      // Redact patient identity per the share's profile_visibility (default
      // shown; hidden only when the owner explicitly set the flag to false).
      patient_name: profile && profileVisibility?.showName !== false
        ? `${profile.last_name}^${profile.first_name}`
        : null,
      patient_birth_date: profileVisibility?.showDateOfBirth !== false
        ? (profile?.date_of_birth ?? null)
        : null,
      patient_sex: profileVisibility?.showGender !== false
        ? mapGender(profile?.gender ?? null)
        : null,
    });
  });

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}

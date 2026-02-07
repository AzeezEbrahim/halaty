import { NextResponse } from "next/server";

/**
 * WADO-RS: Retrieve Frames
 * GET /api/dicomweb/studies/{studyUID}/series/{seriesUID}/instances/{instanceUID}/frames/{frameNumbers}
 *
 * Frame-level retrieval is not implemented. We use wadouri mode, so OHIF
 * fetches full DICOM files via the WADO-URI endpoint instead.
 * Return 501 to signal this clearly to any client that hits this route.
 */
export async function GET() {
  return NextResponse.json(
    { error: "Frame-level retrieval is not implemented. Use WADO-URI mode." },
    { status: 501 }
  );
}

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@workspace/supabase/server";

/**
 * Proxy API for DICOM file access with caching
 * Uses stable URLs so the browser can cache the files
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ instanceId: string }> }
) {
  const { instanceId } = await params;

  try {
    const supabase = await createServerClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Get the instance and verify access through the study/series relationship
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: instance, error: instanceError } = await (supabase as any)
      .from("imaging_instances")
      .select(`
        id,
        file_path,
        series:imaging_series!inner(
          study:imaging_studies!inner(
            profile:profiles!inner(
              user_id
            )
          )
        )
      `)
      .eq("id", instanceId)
      .single();

    if (instanceError || !instance) {
      return NextResponse.json({ error: "Instance not found" }, { status: 404 });
    }

    // Download the DICOM file
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("imaging")
      .download(instance.file_path);

    if (downloadError || !fileData) {
      console.error("Error downloading DICOM:", downloadError);
      return NextResponse.json(
        { error: "Failed to download file" },
        { status: 500 }
      );
    }

    // Convert to ArrayBuffer
    const arrayBuffer = await fileData.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/dicom",
        // Cache for 24 hours - DICOM files don't change
        "Cache-Control": "private, max-age=86400, immutable",
        "Content-Length": buffer.length.toString(),
      },
    });
  } catch (error) {
    console.error("Error serving DICOM file:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

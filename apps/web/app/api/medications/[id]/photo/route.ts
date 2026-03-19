import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@workspace/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const supabase = await createServerClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Get medication to check if user has access and get photo path
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: medication, error: medError } = await (supabase as any)
      .from("medications")
      .select("photo_path, name")
      .eq("id", id)
      .single();

    if (medError || !medication) {
      return NextResponse.json({ error: "Medication not found" }, { status: 404 });
    }

    if (!medication.photo_path) {
      return NextResponse.json({ error: "No photo available" }, { status: 404 });
    }

    // Download the file from medications bucket
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("medications")
      .download(medication.photo_path);

    if (downloadError || !fileData) {
      console.error("Error downloading medication photo:", downloadError);
      return NextResponse.json({ error: "Failed to load photo" }, { status: 500 });
    }

    // Determine content type from file extension
    const ext = medication.photo_path.split(".").pop()?.toLowerCase() || "jpeg";
    const contentTypeMap: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const contentType = contentTypeMap[ext] || "image/jpeg";

    // Return binary response with proper headers
    const arrayBuffer = await fileData.arrayBuffer();

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600, immutable",
        "Content-Length": arrayBuffer.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error("Error fetching medication photo:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

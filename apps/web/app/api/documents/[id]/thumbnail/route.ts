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

    // Get document to check if user has access and get file paths
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: document, error: docError } = await (supabase as any)
      .from("documents")
      .select("thumbnail_path, file_path, file_format")
      .eq("id", id)
      .single();

    if (docError || !document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    // Prefer thumbnail if available, otherwise use original file for images
    const isImage = ["jpg", "jpeg", "png", "webp", "gif", "bmp"].includes(
      document.file_format?.toLowerCase() || ""
    );

    const filePath = document.thumbnail_path || (isImage ? document.file_path : null);

    if (!filePath) {
      return NextResponse.json({ error: "No preview available" }, { status: 404 });
    }

    // Download the file directly
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(filePath);

    if (downloadError || !fileData) {
      console.error("Error downloading thumbnail:", downloadError);
      return NextResponse.json({ error: "Failed to load thumbnail" }, { status: 500 });
    }

    // Determine content type
    const contentTypeMap: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      gif: "image/gif",
      bmp: "image/bmp",
    };
    const contentType = contentTypeMap[document.file_format?.toLowerCase()] || "image/jpeg";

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
    console.error("Error fetching thumbnail:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

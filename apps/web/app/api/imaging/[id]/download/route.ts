import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@workspace/supabase/server";
import JSZip from "jszip";

/**
 * Download all DICOM files for an imaging study as a ZIP
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: studyId } = await params;

  try {
    const supabase = await createServerClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Get the study with all series and instances
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: study, error: studyError } = await (supabase as any)
      .from("imaging_studies")
      .select(`
        id,
        title,
        modality,
        series:imaging_series(
          id,
          series_number,
          series_description,
          instances:imaging_instances(
            id,
            instance_number,
            file_path
          )
        )
      `)
      .eq("id", studyId)
      .single();

    if (studyError || !study) {
      return NextResponse.json({ error: "Study not found" }, { status: 404 });
    }

    // Create ZIP file
    const zip = new JSZip();
    const studyFolder = zip.folder(
      `${study.title || "imaging-study"}-${study.modality}`
    );

    if (!studyFolder) {
      return NextResponse.json(
        { error: "Failed to create ZIP" },
        { status: 500 }
      );
    }

    // Download each instance and add to ZIP
    for (const series of study.series) {
      const seriesFolder = studyFolder.folder(
        `series-${series.series_number || "1"}-${series.series_description || "unknown"}`
      );

      if (!seriesFolder) continue;

      for (const instance of series.instances) {
        try {
          const { data: fileData, error: downloadError } =
            await supabase.storage.from("imaging").download(instance.file_path);

          if (downloadError || !fileData) {
            console.error(
              `Failed to download instance ${instance.id}:`,
              downloadError
            );
            continue;
          }

          // Add file to ZIP
          const filename = `${instance.instance_number || instance.id}.dcm`;
          seriesFolder.file(filename, await fileData.arrayBuffer());
        } catch (err) {
          console.error(`Error processing instance ${instance.id}:`, err);
        }
      }
    }

    // Generate ZIP
    const zipBuffer = await zip.generateAsync({ type: "arraybuffer" });

    // Return ZIP file
    return new NextResponse(zipBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${(study.title || "imaging-study").replace(/[^a-zA-Z0-9._-]/g, "_")}.zip"`,
        "Content-Length": zipBuffer.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error("Error creating download:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

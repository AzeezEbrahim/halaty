import { NextRequest, NextResponse } from "next/server";
import { Readable } from "node:stream";
import { createServerClient } from "@workspace/supabase/server";
import archiver from "archiver";

// Node runtime required for archiver + Readable.toWeb
export const runtime = "nodejs";
// Don't try to cache the response — every download is per-user, fresh
export const dynamic = "force-dynamic";
// Allow long-running stream (Coolify default is fine; this just avoids Vercel-style hard cap)
export const maxDuration = 300;

const DOWNLOAD_CONCURRENCY = 10;

/**
 * Stream a study's DICOM files as a ZIP. Designed for studies with many
 * instances (e.g., MRI series with 1000+ files):
 * - Streams the response body so the browser starts the download immediately
 *   instead of waiting for the whole ZIP to build (avoids Cloudflare 524 / 504
 *   on big studies).
 * - Downloads files in parallel batches (concurrency = DOWNLOAD_CONCURRENCY)
 *   so total time is dominated by the slowest batch, not the sum of all files.
 * - Uses zlib level 0 (no compression) since DICOM bytes are already compressed.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: studyId } = await params;

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: studyError } = await (supabase as any)
    .from("imaging_studies")
    .select(`
      id, title, modality,
      series:imaging_series(
        id, series_number, series_description,
        instances:imaging_instances(id, instance_number, file_path)
      )
    `)
    .eq("id", studyId)
    .single();

  if (studyError || !study) {
    return NextResponse.json({ error: "Study not found" }, { status: 404 });
  }

  type Instance = { id: string; instance_number: number | null; file_path: string };
  type Series = { id: string; series_number: number | null; series_description: string | null; instances: Instance[] };

  const seriesList: Series[] = study.series ?? [];
  const studyName = (study.title || "imaging-study").replace(/[^a-zA-Z0-9._-]/g, "_");
  const archive = archiver("zip", { zlib: { level: 0 }, store: true });

  archive.on("warning", (err) => {
    if (err.code !== "ENOENT") console.error("[imaging-zip] archive warning:", err);
  });
  archive.on("error", (err) => {
    console.error("[imaging-zip] archive error:", err);
  });

  // Kick off the streaming work in the background. Don't await — we want to
  // return the response (which carries the archive's read end) immediately.
  void (async () => {
    try {
      for (const series of seriesList) {
        const seriesPath = `series-${series.series_number ?? "1"}-${(series.series_description ?? "unknown").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const instances = series.instances ?? [];

        for (let i = 0; i < instances.length; i += DOWNLOAD_CONCURRENCY) {
          const batch = instances.slice(i, i + DOWNLOAD_CONCURRENCY);
          const downloads = await Promise.all(
            batch.map(async (inst) => {
              try {
                const { data, error } = await supabase.storage
                  .from("imaging")
                  .download(inst.file_path);
                if (error || !data) {
                  console.warn(`[imaging-zip] miss ${inst.file_path}:`, error?.message);
                  return null;
                }
                return { inst, data };
              } catch (err) {
                console.warn(`[imaging-zip] download error ${inst.file_path}:`, err);
                return null;
              }
            })
          );
          for (const dl of downloads) {
            if (!dl) continue;
            const buf = Buffer.from(await dl.data.arrayBuffer());
            const filename = `${dl.inst.instance_number ?? dl.inst.id}.dcm`;
            archive.append(buf, { name: `${seriesPath}/${filename}` });
          }
        }
      }
      await archive.finalize();
    } catch (err) {
      console.error("[imaging-zip] fatal:", err);
      archive.abort();
    }
  })();

  // Wrap the Node Readable as a web ReadableStream and return it as the body.
  const webStream = Readable.toWeb(archive) as unknown as ReadableStream<Uint8Array>;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${studyName}.zip"`,
      // No Content-Length — we don't know it until the stream finishes.
      "Cache-Control": "no-store",
    },
  });
}

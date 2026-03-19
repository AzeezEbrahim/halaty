import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@workspace/supabase/server";
import dicomParser from "dicom-parser";

// DICOM tags for pixel data extraction
const TAGS = {
  ROWS: "x00280010",
  COLUMNS: "x00280011",
  BITS_ALLOCATED: "x00280100",
  BITS_STORED: "x00280101",
  HIGH_BIT: "x00280102",
  PIXEL_REPRESENTATION: "x00280103",
  WINDOW_CENTER: "x00281050",
  WINDOW_WIDTH: "x00281051",
  RESCALE_INTERCEPT: "x00281052",
  RESCALE_SLOPE: "x00281053",
  PHOTOMETRIC_INTERPRETATION: "x00280004",
  SAMPLES_PER_PIXEL: "x00280002",
  PIXEL_DATA: "x7fe00010",
  TRANSFER_SYNTAX_UID: "x00020010",
  PLANAR_CONFIGURATION: "x00280006",
};

// Uncompressed transfer syntaxes that we can decode
const UNCOMPRESSED_TRANSFER_SYNTAXES = [
  "1.2.840.10008.1.2",      // Implicit VR Little Endian
  "1.2.840.10008.1.2.1",    // Explicit VR Little Endian
  "1.2.840.10008.1.2.2",    // Explicit VR Big Endian
  "1.2.840.10008.1.2.1.99", // Deflated Explicit VR Little Endian
];

/**
 * Simple PNG encoder for grayscale images
 * Creates an uncompressed PNG with RGBA data
 */
function createPNG(
  width: number,
  height: number,
  rgbaData: Uint8Array
): Uint8Array {
  // PNG signature
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  // CRC32 lookup table
  const crcTable: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c;
  }

  function crc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
      crc = crcTable[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
    }
    return crc ^ 0xffffffff;
  }

  function createChunk(type: string, data: Uint8Array): Uint8Array {
    const typeBytes = new TextEncoder().encode(type);
    const length = data.length;
    const chunk = new Uint8Array(length + 12);
    const view = new DataView(chunk.buffer);

    view.setUint32(0, length, false);
    chunk.set(typeBytes, 4);
    chunk.set(data, 8);

    const crcData = new Uint8Array(length + 4);
    crcData.set(typeBytes, 0);
    crcData.set(data, 4);
    view.setUint32(length + 8, crc32(crcData), false);

    return chunk;
  }

  // IHDR chunk
  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type (RGBA)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace
  const ihdr = createChunk("IHDR", ihdrData);

  // IDAT chunk - filter each row with filter type 0 (none)
  const rawData = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    rawData[y * (1 + width * 4)] = 0; // filter type
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = y * (1 + width * 4) + 1 + x * 4;
      rawData[dstIdx] = rgbaData[srcIdx]!; // R
      rawData[dstIdx + 1] = rgbaData[srcIdx + 1]!; // G
      rawData[dstIdx + 2] = rgbaData[srcIdx + 2]!; // B
      rawData[dstIdx + 3] = rgbaData[srcIdx + 3]!; // A
    }
  }

  // Compress with deflate (using simple zlib wrapper)
  // For simplicity, use uncompressed deflate blocks
  const deflateData = deflateUncompressed(rawData);
  const idat = createChunk("IDAT", deflateData);

  // IEND chunk
  const iend = createChunk("IEND", new Uint8Array(0));

  // Combine all chunks
  const png = new Uint8Array(
    signature.length + ihdr.length + idat.length + iend.length
  );
  let offset = 0;
  png.set(signature, offset);
  offset += signature.length;
  png.set(ihdr, offset);
  offset += ihdr.length;
  png.set(idat, offset);
  offset += idat.length;
  png.set(iend, offset);

  return png;
}

/**
 * Simple uncompressed deflate with zlib header
 */
function deflateUncompressed(data: Uint8Array): Uint8Array {
  // Max block size for uncompressed deflate
  const maxBlockSize = 65535;
  const numBlocks = Math.ceil(data.length / maxBlockSize);

  // Calculate total size: zlib header (2) + blocks + adler32 (4)
  let totalSize = 2 + 4; // header + adler32
  for (let i = 0; i < numBlocks; i++) {
    const blockStart = i * maxBlockSize;
    const blockSize = Math.min(maxBlockSize, data.length - blockStart);
    totalSize += 5 + blockSize; // block header (5) + data
  }

  const result = new Uint8Array(totalSize);
  let offset = 0;

  // Zlib header (CMF, FLG)
  result[offset++] = 0x78; // CMF: deflate, 32K window
  result[offset++] = 0x01; // FLG: no dict, level 0

  // Deflate blocks
  for (let i = 0; i < numBlocks; i++) {
    const isLast = i === numBlocks - 1;
    const blockStart = i * maxBlockSize;
    const blockSize = Math.min(maxBlockSize, data.length - blockStart);

    result[offset++] = isLast ? 1 : 0; // BFINAL + BTYPE=00 (stored)
    result[offset++] = blockSize & 0xff;
    result[offset++] = (blockSize >> 8) & 0xff;
    result[offset++] = ~blockSize & 0xff;
    result[offset++] = (~blockSize >> 8) & 0xff;

    result.set(data.subarray(blockStart, blockStart + blockSize), offset);
    offset += blockSize;
  }

  // Adler-32 checksum
  let a = 1,
    b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]!) % 65521;
    b = (b + a) % 65521;
  }
  const adler32 = (b << 16) | a;
  result[offset++] = (adler32 >> 24) & 0xff;
  result[offset++] = (adler32 >> 16) & 0xff;
  result[offset++] = (adler32 >> 8) & 0xff;
  result[offset++] = adler32 & 0xff;

  return result;
}

/**
 * Extract and render DICOM pixel data to RGBA
 */
function renderDicomToRGBA(
  dataSet: ReturnType<typeof dicomParser.parseDicom>,
  maxWidth: number = 128
): { width: number; height: number; data: Uint8Array } | null {
  try {
    const rows = dataSet.uint16(TAGS.ROWS);
    const columns = dataSet.uint16(TAGS.COLUMNS);
    const bitsAllocated = dataSet.uint16(TAGS.BITS_ALLOCATED) || 16;
    const pixelRepresentation = dataSet.uint16(TAGS.PIXEL_REPRESENTATION) || 0;
    const samplesPerPixel = dataSet.uint16(TAGS.SAMPLES_PER_PIXEL) || 1;
    const photometric = dataSet.string(TAGS.PHOTOMETRIC_INTERPRETATION) || "MONOCHROME2";

    if (!rows || !columns) return null;

    // Check transfer syntax - we can only decode uncompressed formats
    const transferSyntax = dataSet.string(TAGS.TRANSFER_SYNTAX_UID);
    if (transferSyntax && !UNCOMPRESSED_TRANSFER_SYNTAXES.includes(transferSyntax)) {
      console.log("Compressed transfer syntax not supported for thumbnail:", transferSyntax);
      return null;
    }

    // Get windowing values
    let windowCenter = dataSet.floatString(TAGS.WINDOW_CENTER);
    let windowWidth = dataSet.floatString(TAGS.WINDOW_WIDTH);
    const rescaleSlope = dataSet.floatString(TAGS.RESCALE_SLOPE) || 1;
    const rescaleIntercept = dataSet.floatString(TAGS.RESCALE_INTERCEPT) || 0;

    // Get pixel data
    const pixelDataElement = dataSet.elements[TAGS.PIXEL_DATA];
    if (!pixelDataElement) return null;

    // Check if pixel data is encapsulated (compressed)
    if (pixelDataElement.encapsulatedPixelData) {
      console.log("Encapsulated pixel data not supported for thumbnail");
      return null;
    }

    // Verify we have enough pixel data
    const expectedLength = rows * columns * samplesPerPixel * (bitsAllocated / 8);
    if (pixelDataElement.length < expectedLength) {
      console.log("Insufficient pixel data length:", pixelDataElement.length, "expected:", expectedLength);
      return null;
    }

    const pixelData = new Uint8Array(
      dataSet.byteArray.buffer,
      pixelDataElement.dataOffset,
      pixelDataElement.length
    );

    // Calculate scaling for thumbnail
    const scale = Math.min(1, maxWidth / Math.max(rows, columns));
    const thumbWidth = Math.round(columns * scale);
    const thumbHeight = Math.round(rows * scale);

    // Create RGBA buffer
    const rgbaData = new Uint8Array(thumbWidth * thumbHeight * 4);

    // Calculate min/max for auto-windowing if not provided
    let minValue = Infinity;
    let maxValue = -Infinity;

    if (windowCenter === undefined || windowWidth === undefined) {
      const pixelCount = rows * columns;

      for (let i = 0; i < pixelCount && i < 10000; i += 10) {
        // Sample every 10th pixel for speed
        let value: number;
        if (bitsAllocated === 8) {
          value = pixelData[i]!;
        } else if (bitsAllocated === 16) {
          if (pixelRepresentation === 1) {
            // Signed
            value = new Int16Array(
              pixelData.buffer,
              pixelDataElement.dataOffset + i * 2,
              1
            )[0]!;
          } else {
            value = new Uint16Array(
              pixelData.buffer,
              pixelDataElement.dataOffset + i * 2,
              1
            )[0]!;
          }
        } else {
          value = pixelData[i]!;
        }

        const rescaled = value * rescaleSlope + rescaleIntercept;
        minValue = Math.min(minValue, rescaled);
        maxValue = Math.max(maxValue, rescaled);
      }

      windowCenter = (maxValue + minValue) / 2;
      windowWidth = maxValue - minValue || 1;
    }

    const windowMin = windowCenter - windowWidth / 2;
    const windowMax = windowCenter + windowWidth / 2;

    // Render pixels with nearest-neighbor scaling
    for (let ty = 0; ty < thumbHeight; ty++) {
      for (let tx = 0; tx < thumbWidth; tx++) {
        const sx = Math.floor(tx / scale);
        const sy = Math.floor(ty / scale);
        const srcIdx = sy * columns + sx;

        let value: number;
        if (bitsAllocated === 8) {
          if (samplesPerPixel === 3) {
            // RGB image
            const r = pixelData[srcIdx * 3]!;
            const g = pixelData[srcIdx * 3 + 1]!;
            const b = pixelData[srcIdx * 3 + 2]!;
            const dstIdx = (ty * thumbWidth + tx) * 4;
            rgbaData[dstIdx] = r;
            rgbaData[dstIdx + 1] = g;
            rgbaData[dstIdx + 2] = b;
            rgbaData[dstIdx + 3] = 255;
            continue;
          }
          value = pixelData[srcIdx]!;
        } else if (bitsAllocated === 16) {
          if (pixelRepresentation === 1) {
            value = new Int16Array(
              pixelData.buffer,
              pixelDataElement.dataOffset + srcIdx * 2,
              1
            )[0]!;
          } else {
            value = new Uint16Array(
              pixelData.buffer,
              pixelDataElement.dataOffset + srcIdx * 2,
              1
            )[0]!;
          }
        } else {
          value = pixelData[srcIdx]!;
        }

        // Apply rescale
        const rescaled = value * rescaleSlope + rescaleIntercept;

        // Apply windowing
        let normalized = (rescaled - windowMin) / (windowMax - windowMin);
        normalized = Math.max(0, Math.min(1, normalized));

        // Handle MONOCHROME1 (inverted)
        if (photometric === "MONOCHROME1") {
          normalized = 1 - normalized;
        }

        const gray = Math.round(normalized * 255);
        const dstIdx = (ty * thumbWidth + tx) * 4;
        rgbaData[dstIdx] = gray;
        rgbaData[dstIdx + 1] = gray;
        rgbaData[dstIdx + 2] = gray;
        rgbaData[dstIdx + 3] = 255;
      }
    }

    return { width: thumbWidth, height: thumbHeight, data: rgbaData };
  } catch (error) {
    console.error("Error rendering DICOM:", error);
    return null;
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const seriesIndex = parseInt(searchParams.get("series") || "0", 10);

  try {
    const supabase = await createServerClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Get imaging study with first series and first instance
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: study, error: studyError } = await (supabase as any)
      .from("imaging_studies")
      .select("id, folder_path")
      .eq("id", id)
      .single();

    if (studyError || !study) {
      return NextResponse.json({ error: "Study not found" }, { status: 404 });
    }

    // Get all series ordered by series_number
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: allSeries, error: allSeriesError } = await (supabase as any)
      .from("imaging_series")
      .select("id")
      .eq("study_id", id)
      .order("series_number", { ascending: true });

    if (allSeriesError || !allSeries || allSeries.length === 0) {
      return NextResponse.json({ error: "No series found" }, { status: 404 });
    }

    // Try series starting from the requested index, falling back to others
    const startIndex = Math.min(seriesIndex, allSeries.length - 1);
    const seriesOrder = [
      startIndex,
      ...Array.from({ length: allSeries.length }, (_, i) => i).filter(i => i !== startIndex),
    ];

    for (const idx of seriesOrder) {
      const series = allSeries[idx];
      if (!series) continue;

      // Get all instance file_paths ordered by instance_number to pick the middle one
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: instances, error: instanceError } = await (supabase as any)
        .from("imaging_instances")
        .select("file_path")
        .eq("series_id", series.id)
        .order("instance_number", { ascending: true });

      if (instanceError || !instances || instances.length === 0) continue;

      // Pick the middle instance for a more representative thumbnail
      const middleIndex = Math.floor(instances.length / 2);
      const instance = instances[middleIndex];

      if (!instance) continue;

      // Download the DICOM file
      const { data: fileData, error: downloadError } = await supabase.storage
        .from("imaging")
        .download(instance.file_path);

      if (downloadError || !fileData) {
        console.error("Error downloading DICOM:", downloadError);
        continue;
      }

      // Parse and render DICOM
      const arrayBuffer = await fileData.arrayBuffer();
      const byteArray = new Uint8Array(arrayBuffer);

      let dataSet;
      try {
        dataSet = dicomParser.parseDicom(byteArray);
      } catch {
        continue;
      }

      const rendered = renderDicomToRGBA(dataSet, 128);
      if (!rendered) {
        // This series has compressed/unsupported format, try next series
        continue;
      }

      // Create PNG
      const png = createPNG(rendered.width, rendered.height, rendered.data);
      const buffer = Buffer.from(png);

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "private, max-age=3600, immutable",
          "Content-Length": buffer.length.toString(),
        },
      });
    }

    // No renderable instance found in any series
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Error generating thumbnail:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

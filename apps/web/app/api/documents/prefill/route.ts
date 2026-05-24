/**
 * Route Handler for document prefill — NOT a server action.
 *
 * Server actions are serialized per client in Next.js, which means
 * 50 concurrent prefill calls would execute one at a time (~100s total).
 * Route Handlers process requests concurrently, so 50 prefills complete
 * in ~3-5s.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@workspace/supabase/server';
import { prefillDocument, isAIServiceConfigured } from '@/lib/ai';

export async function POST(request: NextRequest) {
  // Verify caller is authenticated
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(null, { status: 401 });
  }

  if (!isAIServiceConfigured()) {
    return NextResponse.json(null);
  }

  const body = await request.json();
  const { storagePath, fileFormat } = body as {
    storagePath: string;
    fileFormat: string;
  };

  if (!storagePath || !fileFormat) {
    return NextResponse.json(null, { status: 400 });
  }

  // Security: verify storagePath belongs to the authenticated user
  // Storage paths follow the pattern: {authId}/{profileId}/{type}/{recordId}.{ext}
  if (!storagePath.startsWith(`${user.id}/`)) {
    return NextResponse.json(null, { status: 403 });
  }

  // Validate fileFormat against allowed types
  const ALLOWED_FORMATS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'tiff', 'tif', 'gif', 'bmp'];
  if (!ALLOWED_FORMATS.includes(fileFormat.toLowerCase())) {
    return NextResponse.json(null, { status: 400 });
  }

  try {
    const result = await prefillDocument(storagePath, fileFormat);
    if (!result.ai_assisted) {
      return NextResponse.json(null);
    }

    return NextResponse.json({
      title: result.title ?? null,
      documentDate: result.document_date ?? null,
      hospitalName: result.hospital_name ?? null,
      doctorName: result.doctor_name ?? null,
      tags: result.tags ?? [],
      notes: result.notes ?? null,
    });
  } catch (e) {
    // Surface the real error so future drift between Next.js path generation
    // and ai-v3 path validation doesn't silently degrade UX. Frontend treats
    // any non-200 as "failed" rather than "no_data" so the UI can inform user.
    // Log the real error server-side for debugging, but return a generic
    // message to the client (the frontend treats any non-200 as "failed", so
    // it doesn't need the internal detail — which could leak implementation
    // info / paths).
    const message = e instanceof Error ? e.message : String(e);
    console.error('[Prefill] Failed for', storagePath, '->', message);
    return NextResponse.json({ error: "Prefill failed" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { createServerClient, createAdminClient } from "@workspace/supabase/server";

/**
 * Authenticated avatar proxy.
 *
 * The `avatars` bucket is private (profile photos can be PHI-adjacent), so
 * uploaded avatars cannot be loaded directly. This route verifies the caller
 * owns the path and redirects to a short-lived signed URL.
 *
 * Ownership rule: avatar paths are `{authId}/{profileId}/avatar.{ext}` where
 * `authId` is the account holder's auth.uid(). All of an account's profiles
 * (owner + family members) share that prefix, so a prefix match against the
 * authenticated user's id is the correct ownership check.
 *
 * Usage: <img src="/api/avatar?path={relativeStoragePath}">. See getAvatarUrl().
 */
export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path");
  if (!path) {
    return NextResponse.json({ error: "Missing path" }, { status: 400 });
  }

  // Reject anything that isn't a plain relative path (defense against
  // traversal / absolute URLs / bucket hopping).
  if (path.includes("..") || path.startsWith("/") || /^https?:\/\//i.test(path)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Ownership: the first path segment must be the caller's auth id.
  const owner = path.split("/")[0];
  if (owner !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = await createAdminClient();
  const { data, error } = await admin.storage
    .from("avatars")
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Redirect to the signed URL. Cache privately and briefly so the browser
  // re-requests (and we re-sign) well before the 1h signature expires.
  const res = NextResponse.redirect(data.signedUrl, 307);
  res.headers.set("Cache-Control", "private, max-age=300");
  return res;
}

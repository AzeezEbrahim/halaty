import { isDemoMode } from "@/lib/constants/demo";

/** Stands in for Supabase in the public demo, for calls made by the browser. */
async function handle(request: Request): Promise<Response> {
  if (!isDemoMode()) return new Response(null, { status: 404 });
  const { demoFetch } = await import("@workspace/supabase/demo");
  const { method, url, headers } = request;
  const body = method === "GET" || method === "HEAD" ? undefined : await request.text();
  return demoFetch(url, { method, headers, body });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as HEAD };

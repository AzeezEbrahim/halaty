import { redirect, notFound } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { getCurrentUser } from "@/lib/queries/user";
import { isAdmin } from "@/lib/queries/admin";
import { SandboxClient } from "./page-client";

export default async function AiSandboxPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/signup");

  // Admin-only — show 404 for non-admins
  const admin = await isAdmin();
  if (!admin) notFound();

  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: jobs } = await (supabase as any)
    .from("processing_jobs")
    .select("*, documents(id, title, file_path, file_format)")
    .order("created_at", { ascending: false });

  return <SandboxClient jobs={jobs ?? []} />;
}

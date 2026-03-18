import { NextRequest, NextResponse } from "next/server";
import { globalSearch } from "@/lib/queries/search";
import { createServerClient } from "@workspace/supabase/server";

/**
 * Global search API endpoint.
 * Requires authentication.
 */
export async function GET(request: NextRequest) {
  // Auth check
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get("q") ?? "";
    const profileId = searchParams.get("profileId") ?? undefined;
    const typesParam = searchParams.get("types");
    const limitParam = searchParams.get("limit");

    // Parse types filter
    const validTypes = ["documents", "imaging", "medications", "case_studies"] as const;
    const types = typesParam
      ? (typesParam.split(",").filter((t) =>
          validTypes.includes(t as (typeof validTypes)[number])
        ) as typeof validTypes[number][])
      : undefined;

    // Parse limit
    const limit = limitParam ? parseInt(limitParam, 10) : undefined;

    const results = await globalSearch(query, {
      types,
      profileId,
      limit: limit && !isNaN(limit) ? limit : undefined,
    });

    return NextResponse.json(results);
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json(
      { error: "Search failed" },
      { status: 500 }
    );
  }
}

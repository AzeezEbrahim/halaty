import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@workspace/supabase/server';
import { globalSearch, getRecentRecords, type SearchResultItem } from '@/lib/queries/search';

interface FlatResult {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
}

export async function GET(request: NextRequest) {
  // Auth check
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const q = searchParams.get('q') ?? '';
  const profileId = searchParams.get('profileId');

  // Note: globalSearch and getRecentRecords use the user's supabase client
  // which has RLS — they can only access profiles that belong to this user.
  // No manual ownership check needed.

  if (!profileId) {
    return NextResponse.json([]);
  }

  try {
    const results = q.length > 0
      ? await globalSearch(q, {
          profileId,
          limit: 5,
        })
      : await getRecentRecords(profileId, 5);

    // Flatten all result types into a single list
    const flat: FlatResult[] = [];

    const addItems = (items: SearchResultItem[]) => {
      for (const item of items) {
        flat.push({
          type: item.type,
          id: item.id,
          title: item.title,
          subtitle: item.subtitle,
        });
      }
    };

    addItems(results.documents);
    addItems(results.imaging);
    addItems(results.medications);
    addItems(results.voiceNotes);
    addItems(results.caseStudies);

    return NextResponse.json(flat);
  } catch {
    return NextResponse.json([], { status: 500 });
  }
}

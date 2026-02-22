import { NextRequest, NextResponse } from 'next/server';
import { globalSearch, type SearchResultItem } from '@/lib/queries/search';

interface FlatResult {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get('q');
  const profileId = searchParams.get('profileId');

  if (!q || q.length < 1) {
    return NextResponse.json([]);
  }

  try {
    const results = await globalSearch(q, {
      profileId: profileId ?? undefined,
      limit: 5,
    });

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

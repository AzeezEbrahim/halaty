import { NextRequest, NextResponse } from 'next/server';
import { globalSearch, getRecentRecords, type SearchResultItem } from '@/lib/queries/search';

interface FlatResult {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get('q') ?? '';
  const profileId = searchParams.get('profileId');

  try {
    const results = q.length > 0
      ? await globalSearch(q, {
          profileId: profileId ?? undefined,
          limit: 5,
        })
      : profileId
        ? await getRecentRecords(profileId, 5)
        : { documents: [], imaging: [], medications: [], caseStudies: [], voiceNotes: [] };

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

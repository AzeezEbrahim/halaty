'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@workspace/ui/components/breadcrumb';
import { IconHome, IconSlash } from '@tabler/icons-react';
import { useBreadcrumb } from './breadcrumb-context';
import { useLocale } from '@/components/providers/locale-provider';

// UUID regex pattern
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function BreadcrumbNav() {
  const pathname = usePathname();
  const { dynamicLabels } = useBreadcrumb();
  const { t } = useLocale();

  // Parse the pathname into segments and skip 'dashboard'
  const segments = pathname.split('/').filter(Boolean);

  // Skip if we're only on /dashboard
  if (segments.length === 1 && segments[0] === 'dashboard') {
    return null;
  }

  // Remove 'dashboard' from segments as we're already in dashboard layout
  const filteredSegments = segments.filter(s => s !== 'dashboard');

  // Map segment names to display names using translations
  const getDisplayName = (segment: string) => {
    // Check if there's a dynamic label for this segment (e.g., UUID -> document name)
    if (dynamicLabels[segment]) {
      return dynamicLabels[segment];
    }

    // Map segment to translation key
    const segmentToTranslation: Record<string, string> = {
      documents: 'nav.documents',
      imaging: 'nav.imaging',
      medications: 'nav.medications',
      'voice-notes': 'nav.voiceNotes',
      shares: 'nav.shares',
      family: 'nav.family',
      settings: 'nav.settings',
      profile: 'breadcrumb.profile',
      billing: 'nav.billing',
      security: 'breadcrumb.security',
      notifications: 'breadcrumb.notifications',
      'case-studies': 'nav.caseStudies',
      'health-data': 'nav.healthInsights',
      'ai-assistant': 'nav.aiAssistant',
      'change-plan': 'breadcrumb.changePlan',
      'new': 'breadcrumb.new',
      'edit': 'breadcrumb.edit',
      'usage': 'breadcrumb.usage',
      'viewer': 'breadcrumb.viewer',
    };

    // If it's a UUID and no dynamic label is set, don't show it
    if (UUID_REGEX.test(segment)) {
      return null; // Will be filtered out
    }

    const translationKey = segmentToTranslation[segment];
    if (translationKey) {
      return t(translationKey);
    }

    // Fallback: capitalize the segment
    return segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
  };

  // Build breadcrumb items (keeping full paths for navigation)
  const breadcrumbItems = filteredSegments
    .map((segment, index) => {
      // Build the full path including 'dashboard'
      const path = '/dashboard/' + filteredSegments.slice(0, index + 1).join('/');
      const isLast = index === filteredSegments.length - 1;
      const displayName = getDisplayName(segment);

      // Skip segments without display names (unlabeled UUIDs)
      if (!displayName) return null;

      return {
        segment,
        path,
        isLast,
        displayName,
      };
    })
    .filter(Boolean) as Array<{
      segment: string;
      path: string;
      isLast: boolean;
      displayName: string;
    }>;

  // Recalculate isLast after filtering
  if (breadcrumbItems.length > 0) {
    breadcrumbItems.forEach((item, index) => {
      item.isLast = index === breadcrumbItems.length - 1;
    });
  }

  // Group parent paths (My Records for documents/imaging)
  const getBreadcrumbs = () => {
    const crumbs: Array<{
      displayName: string;
      path: string | null;
      isLast: boolean;
    }> = [];

    for (let i = 0; i < breadcrumbItems.length; i++) {
      const item = breadcrumbItems[i];
      if (!item) continue;

      // If we're on documents or imaging, add "My Records" parent
      if (item.segment === 'documents' || item.segment === 'imaging' || item.segment === 'medications' || item.segment === 'voice-notes') {
        const myRecordsLabel = t('breadcrumb.myRecords');
        // Only add "My Records" if not already added
        if (!crumbs.some(c => c.displayName === myRecordsLabel)) {
          crumbs.push({
            displayName: myRecordsLabel,
            path: null, // Not clickable
            isLast: false,
          });
        }
      }

      crumbs.push(item);
    }

    return crumbs;
  };

  const breadcrumbs = getBreadcrumbs();

  if (breadcrumbs.length === 0) return null;

  return (
    <div className="sticky top-(--header-height) z-40 flex items-center gap-2 px-4 lg:px-6 py-2 border-b bg-background">
      <Breadcrumb>
        <BreadcrumbList className="text-xs">
          {/* Home icon */}
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/dashboard" className="hover:text-foreground transition-colors">
                <IconHome className="h-4 w-4" />
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator>
            <IconSlash className="h-3 w-3" />
          </BreadcrumbSeparator>
          {breadcrumbs.map((item, index) => (
            <div key={index} className="flex items-center gap-1.5">
              <BreadcrumbItem>
                {item.isLast ? (
                  <BreadcrumbPage className="text-xs max-w-[200px] truncate">{item.displayName}</BreadcrumbPage>
                ) : item.path ? (
                  <BreadcrumbLink asChild>
                    <Link href={item.path} className="text-xs hover:text-foreground">
                      {item.displayName}
                    </Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbLink asChild>
                    <span className="text-xs cursor-default">{item.displayName}</span>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {index < breadcrumbs.length - 1 && (
                <BreadcrumbSeparator>
                  <IconSlash className="h-3 w-3" />
                </BreadcrumbSeparator>
              )}
            </div>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}

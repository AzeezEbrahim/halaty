'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import posthog from 'posthog-js';
import { IconAlertTriangle, IconRefresh, IconHome } from '@tabler/icons-react';
import { Button } from '@workspace/ui/components/button';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Dashboard error:', error);
    posthog.captureException(error);
  }, [error]);

  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center px-4">
      <div className="flex flex-col items-center text-center">
        <div className="rounded-full bg-destructive/10 p-4 mb-4">
          <IconAlertTriangle className="h-8 w-8 text-destructive" />
        </div>

        <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>

        <p className="text-muted-foreground mb-6 max-w-md">
          We encountered an unexpected error while loading this page.
          Please try again or return to the dashboard.
        </p>

        {error.digest && (
          <p className="text-xs text-muted-foreground mb-4 font-mono">
            Error ID: {error.digest}
          </p>
        )}

        <div className="flex gap-3">
          <Button variant="outline" onClick={reset}>
            <IconRefresh className="h-4 w-4 me-2" />
            Try again
          </Button>
          <Button asChild>
            <Link href="/dashboard">
              <IconHome className="h-4 w-4 me-2" />
              Go to dashboard
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

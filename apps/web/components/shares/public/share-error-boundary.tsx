"use client";

import * as React from "react";
import * as Sentry from "@sentry/nextjs";
import { Button } from "@workspace/ui/components/button";

function ShareErrorFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">
          This page failed to render. If you are using a browser translation
          feature (e.g. Google Translate), try turning it off and reloading.
        </p>
        <Button onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    </div>
  );
}

/**
 * Error boundary for the public share viewer.
 *
 * Doctors frequently auto-translate this bilingual (AR/EN) page. Browser
 * translation mutates the DOM out from under React, which throws
 * NotFoundError ("removeChild"/"insertBefore"/"object can not be found
 * here") during reconciliation and would otherwise white-screen the page.
 * This catches those, shows a recoverable fallback, and downgrades the
 * known translation-induced DOM errors to warnings in Sentry to cut noise.
 */
export function ShareErrorBoundary({ children }: { children: React.ReactNode }) {
  return (
    <Sentry.ErrorBoundary
      fallback={<ShareErrorFallback />}
      beforeCapture={(scope, error) => {
        const msg = error instanceof Error ? error.message : String(error);
        const isTranslateDomError =
          /removeChild|insertBefore|not a child|object can not be found/i.test(
            msg
          );
        if (isTranslateDomError) {
          scope.setLevel("warning");
          scope.setTag("cause", "browser-translation-dom-mutation");
        }
      }}
    >
      {children}
    </Sentry.ErrorBoundary>
  );
}

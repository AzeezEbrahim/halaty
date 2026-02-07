"use client";

import { IconClock } from "@tabler/icons-react";

export function ShareExpired() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md text-center">
        {/* Icon */}
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
            <IconClock className="w-8 h-8 text-amber-600 dark:text-amber-400" />
          </div>
        </div>

        {/* Title */}
        <h1 className="text-xl font-semibold mb-2">
          Share Link Expired
        </h1>
        <p className="text-muted-foreground mb-6">
          This share link has expired and is no longer available.
        </p>

        {/* Info Card */}
        <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground">
          <p>
            Please contact the patient or the person who shared this report to request a new link.
          </p>
        </div>

        {/* Branding */}
        <div className="mt-8">
          <p className="text-sm text-muted-foreground">
            Powered by <span className="font-medium">Halaty</span>
          </p>
        </div>
      </div>
    </div>
  );
}

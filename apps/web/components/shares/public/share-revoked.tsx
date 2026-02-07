"use client";

import { IconBan } from "@tabler/icons-react";

export function ShareRevoked() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md text-center">
        {/* Icon */}
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
            <IconBan className="w-8 h-8 text-red-600 dark:text-red-400" />
          </div>
        </div>

        {/* Title */}
        <h1 className="text-xl font-semibold mb-2">
          Access Revoked
        </h1>
        <p className="text-muted-foreground mb-6">
          This medical report is no longer available. The owner has revoked access to this report.
        </p>

        {/* Info Card */}
        <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground">
          <p>
            If you need access to this report, please contact the patient directly.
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

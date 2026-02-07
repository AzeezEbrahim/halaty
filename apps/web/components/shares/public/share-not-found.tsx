"use client";

import { IconFileOff } from "@tabler/icons-react";

export function ShareNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md text-center">
        {/* Icon */}
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
            <IconFileOff className="w-8 h-8 text-muted-foreground" />
          </div>
        </div>

        {/* Title */}
        <h1 className="text-xl font-semibold mb-2">
          Report Not Found
        </h1>
        <p className="text-muted-foreground mb-6">
          This medical report could not be found. The link may be invalid or the report may have been deleted.
        </p>

        {/* Info Card */}
        <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground">
          <p>
            Please check the link and try again, or contact the person who shared this report with you.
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

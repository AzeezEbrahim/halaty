"use client";

import { IconSparkles, IconInfoCircle } from "@tabler/icons-react";

export function AiExtractedDataSection() {
  return (
    <section className="rounded-lg border bg-card">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <IconSparkles className="w-5 h-5 text-muted-foreground" />
          <h2 className="text-lg font-semibold">AI Extracted Data</h2>
        </div>

        <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
          <div className="flex items-start gap-3">
            <IconInfoCircle className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-blue-800 dark:text-blue-300 text-sm">
                Coming Soon
              </p>
              <p className="text-sm text-blue-700 dark:text-blue-200 mt-1">
                AI analysis features are coming soon. AI-generated content should always
                be verified by a healthcare professional.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center py-8 text-muted-foreground text-sm">
          No AI-extracted data available for this report.
        </div>
      </div>
    </section>
  );
}

"use client";

import { IconAlertCircle } from "@tabler/icons-react";

interface ReportFooterProps {
  shortCode: string;
  expiresAt?: string | null;
}

export function ReportFooter({ shortCode, expiresAt }: ReportFooterProps) {
  const generatedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const expirationDisplay = expiresAt
    ? new Date(expiresAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Never";

  return (
    <footer className="space-y-6 mt-8 print:mt-4">
      {/* Medical Disclaimer */}
      <div className="p-4 bg-muted/50 rounded-lg border">
        <div className="flex gap-3">
          <IconAlertCircle className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground mb-1">Medical Disclaimer</p>
            <p>
              This report is for informational purposes only and does not constitute medical advice.
              All information should be verified by a qualified healthcare professional.
              AI-generated content may contain errors and should be independently verified.
            </p>
          </div>
        </div>
      </div>

      {/* Report Info */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-sm text-muted-foreground border-t pt-6">
        <div className="space-y-1">
          <p>
            <span className="text-foreground font-medium">Report ID:</span> {shortCode}
          </p>
          <p>
            <span className="text-foreground font-medium">Generated:</span> {generatedDate}
          </p>
          <p>
            <span className="text-foreground font-medium">Expires:</span> {expirationDisplay}
          </p>
        </div>

        {/* Branding */}
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-xs">H</span>
          </div>
          <div>
            <p className="text-sm">
              Powered by{" "}
              <a
                href="https://halaty.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground hover:underline"
              >
                Halaty
              </a>
            </p>
            <p className="text-xs">Secure Medical Records Management</p>
          </div>
        </div>
      </div>
    </footer>
  );
}

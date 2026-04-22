"use client";

import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

interface ReportFooterProps {
  shortCode: string;
}

export function ReportFooter({ shortCode }: ReportFooterProps) {
  const generatedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <footer className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-sm text-muted-foreground border-t pt-6 mt-8 print:mt-4 print-no-break">
      <div className="space-y-1">
        <p>
          <span className="text-foreground font-medium">Report ID:</span> {shortCode}
        </p>
        <p>
          <span className="text-foreground font-medium">Generated:</span> {generatedDate}
        </p>
      </div>

      {/* Branding + Theme */}
      <div className="flex items-center gap-3">
        <a
          href="https://halaty.org"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
        >
          <BrandLogo height={24} />
          <div>
            <p className="text-sm font-medium text-foreground">Powered by Halaty</p>
            <p className="text-xs">Secure Medical Records Hub</p>
          </div>
        </a>
        <ThemeToggle className="print:hidden" />
      </div>
    </footer>
  );
}

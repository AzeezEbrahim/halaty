"use client";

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
    </footer>
  );
}

"use client";

import * as React from "react";
import { QRCode } from "@workspace/ui/components/qr-code";

interface PrintQRHeaderProps {
  title: string;
}

export function PrintQRHeader({ title }: PrintQRHeaderProps) {
  // window.location is browser-only; defer until mount.
  const [href, setHref] = React.useState<string | null>(null);
  React.useEffect(() => {
    setHref(window.location.href);
  }, []);

  return (
    <div className="hidden print:block print-no-break mb-6">
      <div className="flex items-start justify-between">
        {/* Left: Logo + report title */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-lg">H</span>
          </div>
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
              Shared Medical Report
            </p>
            <h1 className="text-xl font-bold mt-0.5">{title}</h1>
          </div>
        </div>

        {/* Right: QR code — fixed black-on-white for printer scannability */}
        {href && (
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            <QRCode
              value={href}
              size={120}
              fgColor="#000000"
              bgColor="#ffffff"
              className="border border-black/10"
            />
            <p className="text-[10px] text-muted-foreground text-center max-w-[140px] leading-tight">
              Scan to open this report online
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

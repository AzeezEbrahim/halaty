"use client";

import * as React from "react";
import QRCode from "qrcode";

interface PrintQRHeaderProps {
  title: string;
}

export function PrintQRHeader({ title }: PrintQRHeaderProps) {
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    QRCode.toDataURL(window.location.href, {
      width: 150,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" },
    }).then(setQrDataUrl);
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

        {/* Right: QR code */}
        {qrDataUrl && (
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            <img src={qrDataUrl} alt="QR code" className="w-[120px] h-[120px]" />
            <p className="text-[10px] text-muted-foreground text-center max-w-[140px] leading-tight">
              Scan to open this report online
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

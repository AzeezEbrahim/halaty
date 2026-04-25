"use client";

import * as React from "react";
import { IconQrcode } from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { QRCode } from "@workspace/ui/components/qr-code";

/**
 * Screen-only button on the share-page header. Opens a popover containing a
 * QR code of the current page URL — useful for showing the link to a doctor
 * in the room so they can scan it with their phone.
 *
 * Colors come from the QR component's defaults (`var(--foreground)` /
 * `var(--background)`), so the QR automatically flips when the user toggles
 * light/dark theme. Print mode is handled separately by `PrintQRHeader`.
 */
export function ShareQrButton() {
  const [href, setHref] = React.useState<string | null>(null);
  React.useEffect(() => {
    setHref(window.location.href);
  }, []);

  if (!href) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Show QR code">
          <IconQrcode className="h-4 w-4 sm:me-2" />
          <span className="hidden sm:inline">QR</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-4">
        <div className="space-y-3 w-fit">
          <p className="text-xs text-muted-foreground">Scan to open this report</p>
          <QRCode value={href} size={220} className="rounded-xl border" />
        </div>
      </PopoverContent>
    </Popover>
  );
}

"use client";

import * as React from "react";
import { CheckIcon, XIcon } from "lucide-react";
import { cn } from "@workspace/ui/lib/utils";

/**
 * Inline password-requirement row used by both the signup form and the
 * reset-password form. Green check when met, muted X when not — same look
 * as the signup checklist so the two pages feel consistent.
 */
export function PasswordRequirement({
  met,
  text,
}: {
  met: boolean;
  text: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 text-xs",
        met ? "text-green-600" : "text-muted-foreground",
      )}
    >
      {met ? (
        <CheckIcon className="size-3.5 shrink-0" />
      ) : (
        <XIcon className="size-3.5 shrink-0" />
      )}
      <span>{text}</span>
    </div>
  );
}

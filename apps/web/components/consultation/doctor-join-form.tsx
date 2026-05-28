"use client";

import * as React from "react";
import { IconVideo } from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";

interface DoctorJoinFormProps {
  shareToken: string;
  /** Forwarded to the room page so it can re-verify the password gate. */
  sharePassword?: string;
}

/**
 * Doctor-side form. Collects display name, then opens the dedicated
 * /share/[token]/room page in a new tab — keeps the report visible in the
 * original tab so the doctor can refer to it during the call.
 */
export function DoctorJoinForm({ shareToken }: DoctorJoinFormProps) {
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Please enter your name to join.");
      return;
    }
    // The share password is intentionally NOT placed in the URL. The HttpOnly
    // proof cookie set during password verification authorizes the room and
    // DICOM requests (same origin), so the secret never enters history/logs.
    const params = new URLSearchParams({ name: trimmed });
    const url = `/share/${shareToken}/room?${params.toString()}`;
    // Open in a new tab; the report stays in the original.
    window.open(url, "_blank", "noopener");
  };

  return (
    <form onSubmit={handleJoin} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="doctor-name" className="text-xs">
          Your name
        </Label>
        <Input
          id="doctor-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Dr. Ahmed"
          maxLength={80}
          autoComplete="off"
          required
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <Button type="submit" disabled={!name.trim()} className="w-full">
        <IconVideo className="h-4 w-4 me-2" />
        Enter Room
      </Button>
    </form>
  );
}

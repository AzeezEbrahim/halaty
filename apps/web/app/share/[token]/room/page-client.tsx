"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { IconLoader2, IconVideo, IconVideoOff } from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { LiveCallSurface } from "@/components/consultation/live-call-surface";

interface Props {
  shareToken: string;
}

interface RoomStatus {
  enabled: boolean;
  live: boolean;
}

interface Credentials {
  serverUrl: string;
  token: string;
  role: "patient" | "doctor";
}

/**
 * Dedicated full-tab page that hosts the LiveKit consultation. Opened in a
 * new tab from the share-page's "Enter Room" button or the dashboard's
 * "Open Room" button so the call doesn't overlay the report.
 *
 * Flow:
 *  1. Fetch /room/status to know if the room is enabled.
 *  2. Try POST /room/token with no body — if the user has a Supabase cookie
 *     for the case-study owner account, they get a patient JWT immediately.
 *     Otherwise we fall through to the doctor name form.
 *  3. Doctor enters name + (optional password from URL) → POST /room/token
 *     → mount LiveCallSurface.
 *  4. After the user clicks Leave or hangs up, we show "Call ended" and let
 *     them close the tab.
 */
export function ConsultationRoomPageClient({ shareToken }: Props) {
  const search = useSearchParams();
  const initialName = (search.get("name") || "").trim();

  const [status, setStatus] = React.useState<RoomStatus | null>(null);
  const [statusError, setStatusError] = React.useState<string | null>(null);
  const [creds, setCreds] = React.useState<Credentials | null>(null);
  const [needsName, setNeedsName] = React.useState<boolean>(!initialName);
  const [name, setName] = React.useState(initialName);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [ended, setEnded] = React.useState(false);
  const autoTriedRef = React.useRef(false);

  // Initial: probe status (cheap; tells us enabled/live state).
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/share/${shareToken}/room/status`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) setStatusError("Share not found");
          return;
        }
        const data = (await res.json()) as RoomStatus;
        if (!cancelled) setStatus(data);
      } catch {
        if (!cancelled) setStatusError("Network error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shareToken]);

  const fetchToken = React.useCallback(
    async (displayName: string | null) => {
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetch(`/api/share/${shareToken}/room/token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          // Auth travels via the HttpOnly share-access cookie (set at password
          // verification) — never the URL or a header from a URL param.
          body: JSON.stringify(displayName ? { displayName } : {}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.code === "DISPLAY_NAME_REQUIRED") {
            setNeedsName(true);
            return false;
          }
          setError(data.error || "Could not join the room.");
          return false;
        }
        setCreds({
          serverUrl: data.serverUrl,
          token: data.token,
          role: data.role,
        });
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [shareToken],
  );

  // Auto-attempt: if we already have a name (from ?name=) OR caller is the
  // authenticated owner (anon attempt will be silently 400'd), try once.
  React.useEffect(() => {
    if (!status || !status.live || creds || ended || autoTriedRef.current) return;
    autoTriedRef.current = true;
    void fetchToken(initialName || null);
  }, [status, creds, ended, initialName, fetchToken]);

  if (statusError) {
    return (
      <Centered>
        <IconVideoOff className="h-10 w-10 text-muted-foreground" />
        <h1 className="text-lg font-medium">Consultation unavailable</h1>
        <p className="text-sm text-muted-foreground">{statusError}</p>
      </Centered>
    );
  }

  if (!status) {
    return (
      <Centered>
        <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Loading consultation…</p>
      </Centered>
    );
  }

  if (!status.live) {
    return (
      <Centered>
        <IconVideoOff className="h-10 w-10 text-muted-foreground" />
        <h1 className="text-lg font-medium">Share is no longer active</h1>
        <p className="text-sm text-muted-foreground">
          This consultation room is closed because the share has been revoked or has expired.
        </p>
      </Centered>
    );
  }

  if (!status.enabled) {
    return (
      <Centered>
        <IconVideoOff className="h-10 w-10 text-muted-foreground" />
        <h1 className="text-lg font-medium">Consultation room is disabled</h1>
        <p className="text-sm text-muted-foreground">
          The patient hasn't opened the room. Please ask them to enable it from their dashboard.
        </p>
      </Centered>
    );
  }

  if (ended) {
    return (
      <Centered>
        <IconVideo className="h-10 w-10 text-muted-foreground" />
        <h1 className="text-lg font-medium">Call ended</h1>
        <p className="text-sm text-muted-foreground">You can close this tab.</p>
      </Centered>
    );
  }

  if (creds) {
    return (
      <LiveCallSurface
        serverUrl={creds.serverUrl}
        token={creds.token}
        onClose={() => setEnded(true)}
        title="Consultation Room"
      />
    );
  }

  // Doctor name form — shown when the auto-try indicated DISPLAY_NAME_REQUIRED
  // (i.e. caller is anonymous, no name was passed).
  if (needsName) {
    return (
      <Centered>
        <div className="w-full max-w-sm space-y-3">
          <div className="space-y-1">
            <h1 className="text-lg font-medium">Join consultation room</h1>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = name.trim();
              if (!trimmed) {
                setError("Please enter your name.");
                return;
              }
              void fetchToken(trimmed);
            }}
            className="space-y-3"
          >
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
                disabled={submitting}
                autoFocus
                required
              />
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <Button type="submit" disabled={submitting || !name.trim()} className="w-full">
              {submitting ? (
                <IconLoader2 className="h-4 w-4 me-2 animate-spin" />
              ) : (
                <IconVideo className="h-4 w-4 me-2" />
              )}
              Enter Room
            </Button>
          </form>
        </div>
      </Centered>
    );
  }

  // Falling through to here = auto-attempt is in flight or just failed.
  return (
    <Centered>
      {error ? (
        <>
          <IconVideoOff className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-destructive">{error}</p>
        </>
      ) : (
        <>
          <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Joining consultation…</p>
        </>
      )}
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center bg-background">
      {children}
    </div>
  );
}

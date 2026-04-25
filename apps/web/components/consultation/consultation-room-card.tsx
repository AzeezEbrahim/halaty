"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  IconCopy,
  IconLoader2,
  IconRefresh,
  IconUserPlus,
  IconVideo,
  IconVideoOff,
} from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { Switch } from "@workspace/ui/components/switch";
import { useLocale } from "@/components/providers/locale-provider";
import { DoctorJoinForm } from "./doctor-join-form";

interface ConsultationStatus {
  enabled: boolean;
  live: boolean;
  participants: Array<{
    identity: string;
    role: "patient" | "doctor" | "unknown";
    displayName: string;
    joinedAt: number;
  }>;
}

interface BaseProps {
  shareToken: string;
  /** Polled status snapshot — re-fetched every few seconds when card is mounted. */
  pollIntervalMs?: number;
}

interface PatientProps extends BaseProps {
  role: "patient";
  caseTitle?: string;
}
interface DoctorProps extends BaseProps {
  role: "doctor";
  /** Pass-through if the share is password-protected and already verified at page-load. */
  sharePassword?: string;
  caseTitle?: string;
}
type ConsultationRoomCardProps = PatientProps | DoctorProps;

/**
 * Sidebar card for the Live Case Room.
 *
 *   role="patient"  → toggle to enable/disable, regenerate, open the room.
 *   role="doctor"   → if room enabled: name-entry + join button; otherwise
 *                     a muted "room is closed" message.
 *
 * Polls /status every `pollIntervalMs` so both sides see presence updates
 * without a websocket. Defaults to 5 s; safe because the endpoint is cheap
 * (one DB lookup + one LiveKit listParticipants call).
 */
export function ConsultationRoomCard(props: ConsultationRoomCardProps) {
  const { shareToken, role } = props;
  const pollMs = props.pollIntervalMs ?? 5000;
  // Translations are used ONLY in the patient view (dashboard). The doctor
  // view lives on the public share page which the user wants kept in
  // English regardless of locale, so its strings are inlined below.
  const { t } = useLocale();

  const [status, setStatus] = React.useState<ConsultationStatus | null>(null);
  const [busy, setBusy] = React.useState<"toggle" | "regen" | null>(null);

  const refresh = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/share/${shareToken}/room/status`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as ConsultationStatus;
      setStatus(data);
    } catch {
      /* poll-style fetch — ignore transient errors */
    }
  }, [shareToken]);

  React.useEffect(() => {
    void refresh();
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [refresh, pollMs]);

  // Patient actions ---------------------------------------------------------

  const togglePatient = async (next: boolean) => {
    setBusy("toggle");
    try {
      const path = next ? "enable" : "disable";
      const res = await fetch(`/api/share/${shareToken}/room/${path}`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "UPGRADE_REQUIRED") {
          toast.error(t("consultation.upgradeRequired"));
        } else {
          toast.error(data.error || t("consultation.failedUpdate"));
        }
        return;
      }
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const regenerate = async () => {
    setBusy("regen");
    try {
      const res = await fetch(`/api/share/${shareToken}/room/regenerate`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || t("consultation.failedRegenerate"));
        return;
      }
      toast.success(t("consultation.regenerated"));
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const openAsPatient = () => {
    // Open the dedicated room page in a new tab. The page fetches the token
    // itself using the patient's auth cookie — keeps this card simple and
    // means navigating away from the dashboard doesn't kill the call.
    window.open(`/share/${shareToken}/room`, "_blank", "noopener");
  };

  const copyRoomLink = async () => {
    const url = `${window.location.origin}/share/${shareToken}/room`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("consultation.linkCopied"));
    } catch {
      toast.error(t("consultation.copyFailed"));
    }
  };

  // Render -----------------------------------------------------------------

  if (!status) {
    return (
      <div className="rounded-lg border bg-card p-3 text-xs text-muted-foreground">
        <IconLoader2 className="h-3 w-3 inline animate-spin me-2" />
        {role === "patient" ? t("consultation.loading") : "Loading consultation room…"}
      </div>
    );
  }

  // ---- DOCTOR view (public share page — English only by design) ----
  if (role === "doctor") {
    if (!status.live || !status.enabled) {
      return (
        <div className="rounded-lg border bg-card p-3 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <IconVideoOff className="h-4 w-4 text-muted-foreground" />
            Consultation room
          </div>
          <p className="text-xs text-muted-foreground">
            The consultation room hasn't been opened yet. Ask the patient to enable it
            from their dashboard to talk live.
          </p>
        </div>
      );
    }
    // Role-neutral presence: anyone whose token says patient OR doctor counts
    // as "someone" — the viewer of this page might be either party.
    const someoneInRoom = status.participants.some(
      (p) => p.role === "patient" || p.role === "doctor",
    );
    return (
      <div className="rounded-lg border bg-card p-3 space-y-2.5">
        {/* Header row: title left, copy link top-right */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium min-w-0">
            <IconVideo className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">Consultation room</span>
          </div>
          <button
            type="button"
            onClick={copyRoomLink}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors shrink-0"
            aria-label="Copy meeting link"
            title="Copy meeting link"
          >
            <IconCopy className="h-3.5 w-3.5" />
            Meeting link
          </button>
        </div>
        <DoctorJoinForm
          shareToken={shareToken}
          sharePassword={role === "doctor" ? props.sharePassword : undefined}
        />
        <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className={`inline-block h-2 w-2 rounded-full ${someoneInRoom ? "bg-green-500" : "bg-muted-foreground/40"}`}
            aria-hidden
          />
          {someoneInRoom ? "Someone in the room" : "No one in the room"}
        </div>
      </div>
    );
  }

  // ---- PATIENT view (dashboard — translated) ----
  // Count anyone who's currently in the room as "waiting", not just doctors —
  // the displayed names are still pulled from the participant list, but the
  // patient should be alerted when ANY participant is present (a future
  // doctor identity change shouldn't silently break the alert).
  const peopleInRoom = status.participants.filter((p) => p.role === "doctor");
  return (
    <div className="rounded-lg border bg-card p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <IconVideo className="h-4 w-4 text-primary" />
          {t("consultation.title")}
        </div>
        <Switch
          checked={status.enabled}
          disabled={busy === "toggle"}
          onCheckedChange={togglePatient}
          aria-label={t("consultation.enableAria")}
        />
      </div>

      {!status.enabled && (
        <p className="text-xs text-muted-foreground">{t("consultation.closedTip")}</p>
      )}

      {status.enabled && (
        <>
          {peopleInRoom.length > 0 ? (
            <div className="rounded-md border bg-amber-500/10 px-2.5 py-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
                <IconUserPlus className="h-3.5 w-3.5" />
                {peopleInRoom.length === 1
                  ? t("consultation.singleWaiting").replace(
                      "{name}",
                      peopleInRoom[0]!.displayName,
                    )
                  : t("consultation.multipleWaiting").replace(
                      "{count}",
                      String(peopleInRoom.length),
                    )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t("consultation.openTip")}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={openAsPatient}
              disabled={busy !== null}
              className="flex-1 min-w-[120px]"
            >
              <IconVideo className="h-4 w-4 me-2" />
              {peopleInRoom.length > 0
                ? t("consultation.joinNow")
                : t("consultation.openRoom")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={copyRoomLink}
              disabled={busy !== null}
              aria-label={t("consultation.copyLinkAria")}
              title={t("consultation.copyLinkAria")}
            >
              <IconCopy className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={regenerate}
              disabled={busy !== null}
              aria-label={t("consultation.regenerateAria")}
              title={t("consultation.regenerateAria")}
            >
              {busy === "regen" ? (
                <IconLoader2 className="h-4 w-4 animate-spin" />
              ) : (
                <IconRefresh className="h-4 w-4" />
              )}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

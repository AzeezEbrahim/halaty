"use client";

import * as React from "react";
import { Badge } from "@workspace/ui/components/badge";

export interface DotPopoverHandle {
  show: (pt: { data: Record<string, unknown> }) => void;
  hide: () => void;
  reset: () => void;
}

export const DotPopover = React.forwardRef<DotPopoverHandle, { containerRef?: React.RefObject<HTMLDivElement | null>; t: (key: string) => string }>(
  function DotPopover({ containerRef, t }, ref) {
    const [data, setData] = React.useState<Record<string, unknown> | null>(null);
    const [visible, setVisible] = React.useState(false);
    const [mousePos, setMousePos] = React.useState({ x: 0, y: 0 });
    const hideTimer = React.useRef<ReturnType<typeof setTimeout>>(null);
    const hasShown = React.useRef(false);

    React.useEffect(() => {
      const el = containerRef?.current;
      if (!el) return;
      const onMove = (e: MouseEvent) => {
        setMousePos({ x: e.clientX, y: e.clientY });
      };
      el.addEventListener("mousemove", onMove);
      return () => el.removeEventListener("mousemove", onMove);
    }, [containerRef]);

    React.useImperativeHandle(ref, () => ({
      show(pt) {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        setData(pt.data);
        setVisible(true);
        hasShown.current = true;
      },
      hide() {
        hideTimer.current = setTimeout(() => setVisible(false), 200);
      },
      reset() {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        setData(null);
        setVisible(false);
        hasShown.current = false;
      },
    }));

    if (!data) return null;

    const d = data;
    const above = mousePos.y > 200;

    const wasNorm = Boolean(d.wasNormalized);
    const rawVal = d.originalValue != null ? String(d.originalValue) : "—";
    const rawUnit = String(d.originalUnit || "—");
    const rawRefMin = d.originalRefMin != null ? String(d.originalRefMin) : d.refMin != null ? String(d.refMin) : null;
    const rawRefMax = d.originalRefMax != null ? String(d.originalRefMax) : d.refMax != null ? String(d.refMax) : null;
    const rawRef = rawRefMin != null || rawRefMax != null
      ? `${rawRefMin != null ? (rawRefMax != null ? rawRefMin : `> ${rawRefMin}`) : `< ${rawRefMax}`}${rawRefMin != null && rawRefMax != null ? `–${rawRefMax}` : ""}`
      : "—";
    const normVal = wasNorm && d.value != null && d.value !== d.originalValue ? String(d.value) : "—";
    const normUnit = wasNorm && d.unit && String(d.unit) !== String(d.originalUnit) ? String(d.unit) : "—";
    const nRefMin = d.refMin != null ? String(d.refMin) : null;
    const nRefMax = d.refMax != null ? String(d.refMax) : null;
    const normRef = wasNorm && (d.originalRefMin !== d.refMin || d.originalRefMax !== d.refMax) && (nRefMin != null || nRefMax != null)
      ? `${nRefMin != null ? (nRefMax != null ? nRefMin : `> ${nRefMin}`) : `< ${nRefMax}`}${nRefMin != null && nRefMax != null ? `–${nRefMax}` : ""}`
      : "—";

    return (
      <div
        className="fixed z-[9999] rounded-lg border bg-popover text-popover-foreground px-3 py-2.5 text-xs shadow-xl"
        style={{
          left: mousePos.x,
          top: above ? mousePos.y - 12 : mousePos.y + 16,
          transform: above ? "translate(-50%, -100%)" : "translate(-50%, 0)",
          opacity: visible ? 1 : 0,
          pointerEvents: visible ? "auto" : "none",
          transition: "opacity 150ms ease-out",
          minWidth: 220,
        }}
        onMouseEnter={() => { if (hideTimer.current) clearTimeout(hideTimer.current); setVisible(true); }}
        onMouseLeave={() => { hideTimer.current = setTimeout(() => setVisible(false), 200); }}
      >
        {/* Header */}
        <p className="text-muted-foreground">
          {t("healthData.dotPopover.document")}: <span className="text-foreground font-medium">{String(d.documentTitle ?? "—")}</span>
        </p>
        <p className="text-muted-foreground mt-0.5">
          {t("healthData.dotPopover.original")}: <span className="font-mono">{String(d.originalTestName || "—")}</span>
        </p>
        <p className="text-muted-foreground mt-0.5">{t("healthData.dotPopover.date")}: {String(d.date ?? "—")}</p>

        {/* Two-column Raw | Normalized table */}
        <table className="w-full mt-1.5 border-t border-border/50 text-[10px]">
          <thead>
            <tr className="text-muted-foreground">
              <th className="text-start font-normal pt-1 pe-3" />
              <th className="text-start font-medium pt-1 pe-2">{t("healthData.dotPopover.raw")}</th>
              <th className="text-start font-medium pt-1">{t("healthData.dotPopover.normalized")}</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            <tr>
              <td className="text-muted-foreground pe-3 py-px">{t("healthData.dotPopover.value")}</td>
              <td className="pe-2 py-px">{rawVal}</td>
              <td className="py-px">{normVal}</td>
            </tr>
            <tr>
              <td className="text-muted-foreground pe-3 py-px">{t("healthData.dotPopover.unit")}</td>
              <td className="pe-2 py-px">{rawUnit}</td>
              <td className="py-px">{normUnit}</td>
            </tr>
            <tr>
              <td className="text-muted-foreground pe-3 py-px">{t("healthData.dotPopover.ref")}</td>
              <td className="pe-2 py-px">{rawRef}</td>
              <td className="py-px">{normRef}</td>
            </tr>
          </tbody>
        </table>

        {/* Status */}
        <div className="mt-1.5 pt-1 border-t border-border/50">
          {t("healthData.dotPopover.status")}:{" "}
          {d.dotStatus === "abnormal" || d.dotStatus === "borderline" ? (
            <Badge variant="destructive" className="text-[9px]">{t("healthData.abnormal")}</Badge>
          ) : (
            <Badge variant="secondary" className="text-[9px]">{t("healthData.trends.normal")}</Badge>
          )}
        </div>
      </div>
    );
  }
);

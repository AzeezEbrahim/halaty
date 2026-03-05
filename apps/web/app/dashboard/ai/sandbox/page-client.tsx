"use client";

import * as React from "react";
import {
  IconCheck,
  IconX,
  IconLoader2,
  IconMinus,
  IconChevronDown,
  IconChevronRight,
  IconAlertTriangle,
  IconFlask,
  IconBrain,
  IconRefresh,
  IconTrendingUp,
  IconTrendingDown,
  IconArrowRight,
  IconChartLine,
  IconTable,
  IconHeartbeat,
} from "@tabler/icons-react";
import { Brush, CartesianGrid, Line, LineChart, XAxis, YAxis, ReferenceArea } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@workspace/ui/components/chart";
import { Badge } from "@workspace/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { createBrowserClient } from "@workspace/supabase/client";
import { retryDocumentProcessing, rerunFromLayer } from "@/lib/actions/process-document";

// ─── Types ───────────────────────────────────────────────────────────────────

interface DocumentRef {
  id: string;
  title: string;
  file_path: string;
  file_format: string;
}

interface LayerStatus {
  name: string;
  status: string;
  duration_ms: number;
  error?: string | null;
  details?: Record<string, unknown> | null;
}

interface LayerOutputs {
  ingestion?: { needs_ocr: boolean; text_length: number; text_preview?: string };
  ocr?: { method: string; num_pages: number; text_length: number; text_preview: string };
  extraction?: {
    labs: { test_name: string; value: number | null; unit: string | null; ref_min: number | null; ref_max: number | null; is_abnormal: boolean; confidence: number }[];
    medications: { name: string; dosage: string | null; frequency: string | null }[];
    vitals: { type: string; value: number | null; secondary: number | null; unit: string | null }[];
    diagnoses: { name: string; code: string | null; system: string | null; confidence: number }[];
    metadata: Record<string, unknown>;
  };
  normalization?: { changes: { test_name: string; original: string; normalized: string }[] };
  canonical?: { mappings: { type: string; original: string; canonical: string; method: string }[] };
  embedding?: { count: number };
}

interface JobResult {
  lab_results?: number;
  medications?: number;
  vital_signs?: number;
  diagnoses?: number;
  total_entities?: number;
  needs_review?: number;
  embeddings?: number;
  input_method?: string;
  ocr_method?: string;
  layer_statuses?: LayerStatus[];
  layer_outputs?: LayerOutputs;
  current_layer?: string;
}

interface ProcessingJob {
  id: string;
  document_id: string | null;
  imaging_study_id: string | null;
  job_type: string;
  status: string;
  progress_percent: number;
  result: JobResult | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  documents: DocumentRef | null;
}

interface SandboxClientProps {
  jobs: ProcessingJob[];
}

// Entity types for layer output tables
interface LabResult {
  id: string;
  test_name: string;
  value: string | null;
  unit: string | null;
  reference_min: number | null;
  reference_max: number | null;
  original_reference_min: number | null;
  original_reference_max: number | null;
  is_abnormal: boolean;
  is_critical: boolean;
  canonical_name: string | null;
  normalized_value: number | null;
  canonical_unit: string | null;
  mapping_method: string | null;
  needs_review: boolean;
  extraction_confidence: number | null;
  notes: string | null;
  ai_notes: string | null;
}

interface MedicationRow {
  id: string;
  name: string;
  dosage_amount: number | null;
  dosage_unit: string | null;
  frequency_count: number | null;
  frequency_unit: string | null;
  medication_code: string | null;
  ai_notes: string | null;
}

interface VitalSignRow {
  id: string;
  vital_type: string;
  value_primary: number | null;
  value_secondary: number | null;
  unit: string | null;
  measurement_date: string | null;
  ai_notes: string | null;
}

interface DiagnosisRow {
  id: string;
  name: string;
  diagnosis_code: string | null;
  code_system: string | null;
  diagnosis_date: string | null;
  mapping_method: string | null;
  needs_review: boolean;
  ai_notes: string | null;
}

interface DocumentEntities {
  labResults: LabResult[];
  medications: MedicationRow[];
  vitalSigns: VitalSignRow[];
  diagnoses: DiagnosisRow[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDuration(startedAt: string | null, completedAt: string | null): string {
  if (!startedAt || !completedAt) return "—";
  const ms = new Date(completedAt).getTime() - new Date(startedAt).getTime();
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

function formatTimestamp(ts: string | null): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "completed": return "default";
    case "failed": return "destructive";
    case "processing": return "secondary";
    default: return "outline";
  }
}

function layerIcon(status: string) {
  switch (status) {
    case "completed":
    case "needs_ocr":
      return <IconCheck className="h-4 w-4 text-green-600" />;
    case "failed":
      return <IconX className="h-4 w-4 text-red-600" />;
    case "processing":
      return <IconLoader2 className="h-4 w-4 text-blue-600 animate-spin" />;
    default:
      return <IconMinus className="h-4 w-4 text-muted-foreground" />;
  }
}

// ─── Entity Fetcher Hook ─────────────────────────────────────────────────────

function useDocumentEntities(documentId: string | null): {
  entities: DocumentEntities | null;
  loading: boolean;
} {
  const [entities, setEntities] = React.useState<DocumentEntities | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!documentId) {
      setEntities(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const supabase = createBrowserClient();

    Promise.all([
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any).from("lab_results").select("*").eq("document_id", documentId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any).from("medications").select("*").eq("source_document_id", documentId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any).from("vital_signs").select("*").eq("document_id", documentId),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any).from("diagnoses").select("*").eq("document_id", documentId),
    ]).then(([labs, meds, vitals, diags]) => {
      if (cancelled) return;
      setEntities({
        labResults: labs.data ?? [],
        medications: meds.data ?? [],
        vitalSigns: vitals.data ?? [],
        diagnoses: diags.data ?? [],
      });
      setLoading(false);
    });

    return () => { cancelled = true; };
  }, [documentId]);

  return { entities, loading };
}

// ─── Profile Lab Trends Hook ─────────────────────────────────────────────────

interface ProfileLabResult {
  id: string;
  test_name: string;
  canonical_name: string | null;
  value: number;
  normalized_value: number | null;
  unit: string;
  canonical_unit: string | null;
  reference_min: number | null;
  reference_max: number | null;
  original_reference_min: number | null;
  original_reference_max: number | null;
  is_abnormal: boolean;
  mapping_method: string | null;
  test_date: string | null;
  document_id: string;
  document_title: string | null;
  needs_review: boolean | null;
}

function useProfileLabTrends(profileId: string | null): {
  labs: ProfileLabResult[];
  loading: boolean;
} {
  const [labs, setLabs] = React.useState<ProfileLabResult[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!profileId) {
      setLabs([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const supabase = createBrowserClient();

    // Fetch all lab results for this profile, join with documents for title
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("lab_results")
      .select("id, test_name, canonical_name, value, normalized_value, unit, canonical_unit, reference_min, reference_max, original_reference_min, original_reference_max, is_abnormal, mapping_method, test_date, document_id, needs_review, documents(title)")
      .eq("profile_id", profileId)
      .order("test_date", { ascending: true })
      .then(({ data }: { data: unknown[] | null }) => {
        if (cancelled) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data ?? []).map((r: any) => ({
          ...r,
          document_title: r.documents?.title ?? null,
          documents: undefined,
        })) as ProfileLabResult[];
        setLabs(mapped);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [profileId]);

  return { labs, loading };
}

/** Group labs by display name (canonical_name ?? test_name) */
function groupLabsByTest(labs: ProfileLabResult[]): Map<string, ProfileLabResult[]> {
  const groups = new Map<string, ProfileLabResult[]>();
  for (const lab of labs) {
    const key = lab.canonical_name || lab.test_name;
    const existing = groups.get(key);
    if (existing) existing.push(lab);
    else groups.set(key, [lab]);
  }
  return groups;
}

// ─── Date Helpers ────────────────────────────────────────────────────────────

/** Normalize incomplete dates: "2023" → "2023-01-01", "2023-05" → "2023-05-01" */
function normalizeDate(raw: string): string {
  if (!raw) return raw;
  // Already full date YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  // Year-month only YYYY-MM
  if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`;
  // Year only YYYY
  if (/^\d{4}$/.test(raw)) return `${raw}-01-01`;
  return raw;
}

/** Format date for XAxis tick: "Jan '25" or "Mar 15" */
function formatDateTick(v: string): string {
  if (!v) return v;
  const d = normalizeDate(v);
  const date = new Date(d + "T00:00:00");
  if (Number.isNaN(date.getTime())) return v;
  const month = date.toLocaleDateString("en-US", { month: "short" });
  const year = String(date.getFullYear()).slice(2);
  return `${month} '${year}`;
}

type DateRange = "7d" | "1m" | "3m" | "6m" | "1y" | "all";

const DATE_RANGES: { key: DateRange; label: string }[] = [
  { key: "7d", label: "7D" },
  { key: "1m", label: "1M" },
  { key: "3m", label: "3M" },
  { key: "6m", label: "6M" },
  { key: "1y", label: "1Y" },
  { key: "all", label: "All" },
];

function getDateCutoff(range: DateRange): Date | null {
  if (range === "all") return null;
  const now = new Date();
  switch (range) {
    case "7d": now.setDate(now.getDate() - 7); break;
    case "1m": now.setMonth(now.getMonth() - 1); break;
    case "3m": now.setMonth(now.getMonth() - 3); break;
    case "6m": now.setMonth(now.getMonth() - 6); break;
    case "1y": now.setFullYear(now.getFullYear() - 1); break;
  }
  return now;
}

function filterByDateRange<T extends { date: string }>(data: T[], range: DateRange): T[] {
  const cutoff = getDateCutoff(range);
  if (!cutoff) return data;
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  return data.filter((d) => normalizeDate(d.date) >= cutoffStr);
}

// ─── Profile Vital Signs ─────────────────────────────────────────────────────

interface ProfileVitalResult {
  id: string;
  vital_type: string;
  value_primary: number;
  value_secondary: number | null;
  unit: string;
  measurement_date: string | null;
  measurement_method: string | null;
  document_id: string;
  document_title: string | null;
  ai_notes: string | null;
}

function useProfileVitalTrends(profileId: string | null): {
  vitals: ProfileVitalResult[];
  loading: boolean;
} {
  const [vitals, setVitals] = React.useState<ProfileVitalResult[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!profileId) {
      setVitals([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const supabase = createBrowserClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("vital_signs")
      .select("id, vital_type, value_primary, value_secondary, unit, measurement_date, measurement_method, ai_notes, document_id, documents(title)")
      .eq("profile_id", profileId)
      .order("measurement_date", { ascending: true })
      .then(({ data }: { data: unknown[] | null }) => {
        if (cancelled) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data ?? []).map((r: any) => ({
          ...r,
          document_title: r.documents?.title ?? null,
          documents: undefined,
        })) as ProfileVitalResult[];
        setVitals(mapped);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [profileId]);

  return { vitals, loading };
}

function groupVitalsByType(vitals: ProfileVitalResult[]): Map<string, ProfileVitalResult[]> {
  const groups = new Map<string, ProfileVitalResult[]>();
  for (const v of vitals) {
    const key = v.vital_type;
    const existing = groups.get(key);
    if (existing) existing.push(v);
    else groups.set(key, [v]);
  }
  return groups;
}

/** Human-readable vital type names */
function formatVitalType(type: string): string {
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Trends Section ──────────────────────────────────────────────────────────

function TrendsSection({ labs, vitals }: { labs: ProfileLabResult[]; vitals: ProfileVitalResult[] }) {
  const [selectedItem, setSelectedItem] = React.useState<string>("");
  const [activeTab, setActiveTab] = React.useState<"labs" | "vitals">("labs");

  // Reset selection when switching tabs
  const handleTabChange = React.useCallback((tab: string) => {
    setActiveTab(tab as "labs" | "vitals");
    setSelectedItem("");
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {activeTab === "labs" ? (
        <LabTrendChart labs={labs} selectedTest={selectedItem} />
      ) : (
        <VitalTrendChart vitals={vitals} selectedVital={selectedItem} />
      )}
      <TrendTableExplorer
        labs={labs}
        vitals={vitals}
        selectedItem={selectedItem}
        onSelectItem={setSelectedItem}
        activeTab={activeTab}
        onTabChange={handleTabChange}
      />
    </div>
  );
}

/** Red for abnormal values — matches landing page style */
const ABNORMAL_RED = "#ef4444";

// ─── Dot Popover (isolated state — hover never re-renders the chart) ─────────

interface DotPopoverHandle {
  show: (pt: { data: Record<string, unknown> }) => void;
  hide: () => void;
  reset: () => void;
}

const DotPopover = React.forwardRef<DotPopoverHandle, { containerRef?: React.RefObject<HTMLDivElement | null> }>(function DotPopover({ containerRef }, ref) {
  const [data, setData] = React.useState<Record<string, unknown> | null>(null);
  const [visible, setVisible] = React.useState(false);
  const [mousePos, setMousePos] = React.useState({ x: 0, y: 0 });
  const hideTimer = React.useRef<ReturnType<typeof setTimeout>>(null);
  const hasShown = React.useRef(false);

  // Track mouse position over the chart container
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
  // For raw ref: use original_reference if available (normalization saved it), else fall back to current reference (no conversion happened)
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
        Document: <span className="text-foreground font-medium">{String(d.documentTitle ?? "—")}</span>
      </p>
      <p className="text-muted-foreground mt-0.5">
        Original: <span className="font-mono">{String(d.originalTestName || "—")}</span>
      </p>
      <p className="text-muted-foreground mt-0.5">Date: {String(d.date ?? "—")}</p>

      {/* Two-column Raw | Normalized table */}
      <table className="w-full mt-1.5 border-t border-border/50 text-[10px]">
        <thead>
          <tr className="text-muted-foreground">
            <th className="text-start font-normal pt-1 pe-3" />
            <th className="text-start font-medium pt-1 pe-2">Raw</th>
            <th className="text-start font-medium pt-1">Normalized</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          <tr>
            <td className="text-muted-foreground pe-3 py-px">Value</td>
            <td className="pe-2 py-px">{rawVal}</td>
            <td className="py-px">{normVal}</td>
          </tr>
          <tr>
            <td className="text-muted-foreground pe-3 py-px">Unit</td>
            <td className="pe-2 py-px">{rawUnit}</td>
            <td className="py-px">{normUnit}</td>
          </tr>
          <tr>
            <td className="text-muted-foreground pe-3 py-px">Ref</td>
            <td className="pe-2 py-px">{rawRef}</td>
            <td className="py-px">{normRef}</td>
          </tr>
        </tbody>
      </table>

      {/* Status */}
      <div className="mt-1.5 pt-1 border-t border-border/50">
        Status:{" "}
        {d.dotStatus === "abnormal" || d.dotStatus === "borderline" ? (
          <Badge variant="destructive" className="text-[9px]">Abnormal</Badge>
        ) : (
          <Badge variant="secondary" className="text-[9px]">Normal</Badge>
        )}
      </div>
    </div>
  );
});

function LabTrendChart({ labs, selectedTest }: { labs: ProfileLabResult[]; selectedTest: string }) {
  const grouped = React.useMemo(() => groupLabsByTest(labs), [labs]);
  const [dateRange, setDateRange] = React.useState<DateRange>("all");
  const [refMode, setRefMode] = React.useState<"per-doc" | "general">("per-doc");
  // Track hovered dot's ref range key ("refMin:refMax") to highlight the matching band
  const [hoveredRefKey, setHoveredRefKey] = React.useState<string | null>(null);
  const [hoveredDotIndex, setHoveredDotIndex] = React.useState<number | null>(null);
  const popoverRef = React.useRef<DotPopoverHandle>(null);
  const chartContainerRef = React.useRef<HTMLDivElement>(null);

  // Reset popover when test or range changes
  React.useEffect(() => { popoverRef.current?.reset(); }, [selectedTest, dateRange]);

  const testData = grouped.get(selectedTest) ?? [];

  // Get reference range: widest (union) across all documents — computed first so
  // chart data can derive dotStatus (borderline = outside doc ref but inside general band)
  const allRefMins = testData
    .map((l) => l.reference_min)
    .filter((v): v is number => v != null);
  const allRefMaxs = testData
    .map((l) => l.reference_max)
    .filter((v): v is number => v != null);
  const refMin = allRefMins.length > 0 ? Math.min(...allRefMins) : undefined;
  const refMax = allRefMaxs.length > 0 ? Math.max(...allRefMaxs) : undefined;

  // Build chart data points
  const allChartData = testData.map((lab) => {
    const displayValue = lab.normalized_value ?? lab.value;
    const displayUnit = lab.canonical_unit || lab.unit;
    // Determine dot status: normal / borderline / abnormal
    // borderline = outside document's raw ref range but within the general ref band
    let dotStatus: "normal" | "borderline" | "abnormal" = "normal";
    if (lab.is_abnormal) {
      if (
        refMode === "general" && (refMin != null || refMax != null) && displayValue != null &&
        (refMin == null || displayValue >= refMin) && (refMax == null || displayValue <= refMax)
      ) {
        dotStatus = "borderline";
      } else {
        dotStatus = "abnormal";
      }
    }
    return {
      date: normalizeDate(lab.test_date ?? lab.document_id.slice(0, 8)),
      value: displayValue,
      unit: displayUnit,
      refMin: lab.reference_min,
      refMax: lab.reference_max,
      isAbnormal: lab.is_abnormal,
      dotStatus,
      documentTitle: lab.document_title ?? "Unknown",
      documentId: lab.document_id,
      labId: lab.id,
      originalTestName: lab.test_name,
      originalValue: lab.value,
      originalUnit: lab.unit,
      originalRefMin: lab.original_reference_min,
      originalRefMax: lab.original_reference_max,
      wasNormalized: lab.normalized_value !== null,
      mappingMethod: lab.mapping_method,
    };
  });

  const chartData = filterByDateRange(allChartData, dateRange);

  // Brush position ref — stores current indices without causing re-renders during drag.
  const brushRef = React.useRef({ startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length });
  if (brushRef.current.dataLength !== chartData.length) {
    brushRef.current = { startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length };
  }
  // Track the last rendered brush indices so we only re-render when they actually change.
  const renderedBrushRef = React.useRef({ startIndex: brushRef.current.startIndex, endIndex: brushRef.current.endIndex });
  const brushDirtyRef = React.useRef(false);
  const [brushVersion, setBrushVersion] = React.useState(0);
  void brushVersion;
  React.useEffect(() => {
    const handlePointerUp = () => {
      if (!brushDirtyRef.current) return;
      brushDirtyRef.current = false;
      // Only re-render if the indices actually changed — avoids snapping the
      // traveller bar back when the user drags without crossing an index boundary.
      if (
        brushRef.current.startIndex !== renderedBrushRef.current.startIndex ||
        brushRef.current.endIndex !== renderedBrushRef.current.endIndex
      ) {
        renderedBrushRef.current = { startIndex: brushRef.current.startIndex, endIndex: brushRef.current.endIndex };
        setBrushVersion((v) => v + 1);
      }
    };
    document.addEventListener("pointerup", handlePointerUp);
    return () => document.removeEventListener("pointerup", handlePointerUp);
  }, []);

  // Slice of chartData currently visible in the brush window
  const visibleData = chartData.slice(brushRef.current.startIndex, brushRef.current.endIndex + 1);

  // Compute Y-axis domain — includes data values AND ref range values so the green band is visible.
  // For the active refMode we include the ref values that will actually be rendered.
  const allValues = chartData.map((d) => d.value).filter((v): v is number => v != null);
  const activeRefValues: number[] = [];
  if (refMode === "general") {
    if (refMin != null) activeRefValues.push(refMin);
    if (refMax != null) activeRefValues.push(refMax);
  } else {
    // per-doc: collect each point's individual ref values
    for (const d of chartData) {
      if (d.refMin != null) activeRefValues.push(d.refMin);
      if (d.refMax != null) activeRefValues.push(d.refMax);
    }
  }
  const rawYMin = Math.min(...allValues, ...activeRefValues);
  const rawYMax = Math.max(...allValues, ...activeRefValues);
  const yPadding = (rawYMax - rawYMin) * 0.15 || 0.5;
  const yDomain: [number, number] = [
    Math.max(0, Math.floor((rawYMin - yPadding) * 100) / 100),
    Math.ceil((rawYMax + yPadding) * 100) / 100,
  ];

  // Build per-doc reference range bands from VISIBLE data only (bands disappear with their dots).
  type RefBand = { y1: number; y2: number; key: number; dates: string[]; rawMin: number | null; rawMax: number | null };
  const perDocRefBands = (() => {
    const seen = new Map<string, RefBand>();
    for (const d of visibleData) {
      if (d.refMin == null && d.refMax == null) continue;
      const rKey = `${d.refMin ?? ""}:${d.refMax ?? ""}`;
      if (!seen.has(rKey)) {
        seen.set(rKey, {
          y1: d.refMin ?? yDomain[0], y2: d.refMax ?? yDomain[1],
          key: seen.size, dates: [d.date], rawMin: d.refMin, rawMax: d.refMax,
        });
      } else {
        seen.get(rKey)!.dates.push(d.date);
      }
    }
    return [...seen.values()];
  })();

  // General ref range from visible data only (narrows with brush)
  const visibleRefMins = visibleData.map((d) => d.refMin).filter((v): v is number => v != null);
  const visibleRefMaxs = visibleData.map((d) => d.refMax).filter((v): v is number => v != null);
  const visibleRefMin = visibleRefMins.length > 0 ? Math.min(...visibleRefMins) : undefined;
  const visibleRefMax = visibleRefMaxs.length > 0 ? Math.max(...visibleRefMaxs) : undefined;

  const displayUnit = chartData[0]?.unit ?? "";

  const renderDot = React.useCallback((dotProps: Record<string, unknown>) => {
    const cx = dotProps.cx as number;
    const cy = dotProps.cy as number;
    const val = dotProps.value as number | undefined;
    const idx = dotProps.index as number;
    const pl = dotProps.payload as Record<string, unknown>;
    const status = (pl as { dotStatus?: string }).dotStatus ?? "normal";
    const isAbnormal = status === "abnormal" || status === "borderline";
    const pointColor = isAbnormal ? ABNORMAL_RED : "var(--foreground)";
    const displayVal = val != null
      ? (val % 1 === 0 ? String(val) : val.toFixed(1))
      : "";
    const dotRefKey = `${(pl.refMin as number | null) ?? ""}:${(pl.refMax as number | null) ?? ""}`;
    const isDimmed = hoveredDotIndex != null && hoveredDotIndex !== idx;
    return (
      <g
        key={idx}
        style={{ cursor: "pointer", opacity: isDimmed ? 0.25 : 1, transition: "opacity 0.15s" }}
        onMouseEnter={() => {
          setHoveredDotIndex(idx);
          setHoveredRefKey(dotRefKey);
          popoverRef.current?.show({ data: pl });
        }}
        onMouseLeave={() => {
          setHoveredDotIndex(null);
          setHoveredRefKey(null);
          popoverRef.current?.hide();
        }}
        onClick={(e) => {
          e.stopPropagation();
          const docId = pl.documentId as string;
          const labId = pl.labId as string;
          window.open(`/dashboard/documents/${docId}?highlight=${labId}`, "_blank");
        }}
      >
        <circle cx={cx} cy={cy} r={20} fill="transparent" />
        <circle cx={cx} cy={cy} r={4.5} fill={pointColor} stroke="var(--background)" strokeWidth={2} />
        <text fill={pointColor} x={cx} y={cy - 12} textAnchor="middle" fontSize={12} fontWeight={600}>
          {displayVal}
        </text>
      </g>
    );
  }, [hoveredDotIndex]);

  const chartConfig = {
    value: {
      label: selectedTest,
      color: "var(--foreground)",
    },
  } satisfies ChartConfig;

  if (!selectedTest) {
    return (
      <div>
        <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
          <IconChartLine className="h-4 w-4" />
          Trend Chart Explorer
        </h3>
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            <IconChartLine className="h-6 w-6 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Click a test in the table to view its trend chart.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Derive latest value + status for the header display
  const latestPoint = chartData[chartData.length - 1];
  const latestValue = latestPoint?.value;
  const latestStatus = (latestPoint as Record<string, unknown> | undefined)?.dotStatus as string | undefined ?? "normal";
  const isLatestAbnormal = latestStatus === "abnormal" || latestStatus === "borderline";

  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
        <IconChartLine className="h-4 w-4" />
        Trend Chart Explorer
      </h3>
    <Card>
      <CardHeader className="pb-2">
        {/* Row 1: Test name + abnormal badge */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">{selectedTest}</CardTitle>
            {isLatestAbnormal && (
              <span
                className="text-[9px] rounded px-1.5 py-0.5 font-medium"
                style={{ color: ABNORMAL_RED, border: `1px solid ${ABNORMAL_RED}30` }}
              >
                Abnormal
              </span>
            )}
          </div>
        </div>

        {/* Row 2: Metadata — unit, data count */}
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
          {displayUnit && <span>{displayUnit}</span>}
          {chartData.length > 0 && (
            <>
              {displayUnit && <span className="text-border">·</span>}
              <span>{chartData.length} result{chartData.length !== 1 ? "s" : ""}</span>
            </>
          )}
        </div>

        {/* Row 3: Controls — ref mode toggle | date range pills */}
        <div className="flex items-center justify-between mt-2.5">
          <div className="flex items-center rounded-md border border-border/60 p-0.5">
            <button
              type="button"
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                refMode === "per-doc"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={() => setRefMode("per-doc")}
            >
              Per-point
            </button>
            <button
              type="button"
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                refMode === "general"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={() => setRefMode("general")}
            >
              Global
            </button>
          </div>
          <div className="flex items-center rounded-md border border-border/60 p-0.5">
            {DATE_RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  dateRange === r.key
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setDateRange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            {allChartData.length > 0
              ? `No data in this range. ${allChartData.length} values total — try a wider range.`
              : "No values for this test."}
          </p>
        ) : (
          <div ref={chartContainerRef} className="relative overflow-visible">
          <ChartContainer config={chartConfig} className="aspect-auto h-[280px] w-full rounded-lg bg-muted/40">
              <LineChart
                data={chartData}
                margin={{ top: 28, right: 36, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--foreground)" strokeOpacity={0.06} />
                {/* Per-doc reference range bands */}
                {refMode === "per-doc" && perDocRefBands.map((band) => {
                  const bandKey = `${band.rawMin ?? ""}:${band.rawMax ?? ""}`;
                  const isHovered = hoveredRefKey != null && hoveredRefKey === bandKey;
                  const isHidden = hoveredRefKey != null && !isHovered;
                  if (isHidden) return null;
                  const refLabel = band.rawMin != null && band.rawMax != null
                    ? `${band.rawMin}–${band.rawMax}`
                    : band.rawMin != null ? `> ${band.rawMin}` : `< ${band.rawMax}`;
                  return (
                    <ReferenceArea
                      key={band.key}
                      y1={band.y1}
                      y2={band.y2}
                      fill="var(--foreground)"
                      fillOpacity={isHovered ? 0.08 : 0.04}
                      stroke="var(--foreground)"
                      strokeOpacity={isHovered ? 0.4 : 0.15}
                      strokeDasharray="3 3"
                      label={isHovered ? { value: refLabel, position: "insideTopRight", fontSize: 11, fill: "var(--muted-foreground)" } : undefined}
                    />
                  );
                })}
                {/* General reference range shading */}
                {refMode === "general" && (visibleRefMin !== undefined || visibleRefMax !== undefined) && (
                  <ReferenceArea
                    y1={visibleRefMin ?? yDomain[0]}
                    y2={visibleRefMax ?? yDomain[1]}
                    fill="var(--foreground)"
                    fillOpacity={0.04}
                    stroke="var(--foreground)"
                    strokeOpacity={0.25}
                    strokeDasharray="3 3"
                    label={{ value: `${visibleRefMin != null ? String(visibleRefMin) : "—"}–${visibleRefMax != null ? String(visibleRefMax) : "—"}`, position: "insideTopRight", fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                )}
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  tickFormatter={formatDateTick}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={50}
                  domain={yDomain}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                  tickFormatter={(v: number) => {
                    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
                    if (v % 1 === 0) return String(v);
                    return v.toFixed(1);
                  }}
                />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--foreground)"
                  strokeWidth={1.5}
                  dot={renderDot}
                  activeDot={false}
                  isAnimationActive={false}
                />
                {chartData.length >= 2 && (
                  <Brush
                    dataKey="date"
                    height={28}
                    stroke="var(--border)"
                    fill="var(--muted)"
                    tickFormatter={formatDateTick}
                    travellerWidth={8}
                    startIndex={brushRef.current.startIndex}
                    endIndex={brushRef.current.endIndex}
                    onChange={(range) => {
                      brushRef.current = { startIndex: range.startIndex ?? 0, endIndex: range.endIndex ?? 0, dataLength: chartData.length };
                      brushDirtyRef.current = true;
                    }}
                  />
                )}
              </LineChart>
            </ChartContainer>
            {chartData.length >= 2 && (
              <p className="text-[10px] text-muted-foreground/60 text-center mt-1">Drag to select date range</p>
            )}
            <DotPopover ref={popoverRef} containerRef={chartContainerRef} />
          </div>
        )}
      </CardContent>
    </Card>
    </div>
  );
}


const LabDot = (props: Record<string, unknown>) => {
  const cx = props.cx as number;
  const cy = props.cy as number;
  const value = props.value as number | undefined;
  const payload = props.payload as { dotStatus?: string; isAbnormal?: boolean };
  const status = payload?.dotStatus ?? "normal";
  const isAbnormal = status === "abnormal" || status === "borderline" || payload?.isAbnormal;
  const pointColor = isAbnormal ? ABNORMAL_RED : "var(--foreground)";
  const displayVal = value != null
    ? (value % 1 === 0 ? String(value) : value.toFixed(1))
    : "";
  return (
    <g>
      <circle cx={cx} cy={cy} r={4.5} fill={pointColor} stroke="var(--background)" strokeWidth={2} />
      <text fill={pointColor} x={cx} y={cy - 12} textAnchor="middle" fontSize={12} fontWeight={600}>
        {displayVal}
      </text>
    </g>
  );
};

// ─── Vital Trend Chart ───────────────────────────────────────────────────────

function VitalTrendChart({ vitals, selectedVital }: { vitals: ProfileVitalResult[]; selectedVital: string }) {
  const grouped = React.useMemo(() => groupVitalsByType(vitals), [vitals]);
  const [dateRange, setDateRange] = React.useState<DateRange>("all");

  const vitalData = grouped.get(selectedVital) ?? [];

  const allChartData = vitalData.map((v) => ({
    date: normalizeDate(v.measurement_date ?? v.document_id.slice(0, 8)),
    value: Number(v.value_primary),
    unit: v.unit,
    documentTitle: v.document_title ?? "Unknown",
    documentId: v.document_id,
    isAbnormal: false,
  }));

  const chartData = filterByDateRange(allChartData, dateRange);

  // Brush position ref — stores current indices without causing re-renders.
  const brushRef = React.useRef({ startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length });
  if (brushRef.current.dataLength !== chartData.length) {
    brushRef.current = { startIndex: Math.max(0, chartData.length - 10), endIndex: chartData.length - 1, dataLength: chartData.length };
  }

  const chartConfig = {
    value: {
      label: selectedVital ? formatVitalType(selectedVital) : "Vital",
      color: "var(--foreground)",
    },
  } satisfies ChartConfig;

  if (!selectedVital) {
    return (
      <div>
        <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
          <IconChartLine className="h-4 w-4" />
          Trend Chart Explorer
        </h3>
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            <IconChartLine className="h-6 w-6 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Click a vital in the table to view its trend chart.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const displayUnit = chartData[0]?.unit ?? "";

  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
        <IconChartLine className="h-4 w-4" />
        Trend Chart Explorer
      </h3>
    <Card>
      <CardHeader className="pb-2">
        {/* Row 1: Vital name */}
        <CardTitle className="text-base">{formatVitalType(selectedVital)}</CardTitle>

        {/* Row 2: Metadata */}
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
          {displayUnit && <span>{displayUnit}</span>}
          {chartData.length > 0 && (
            <>
              {displayUnit && <span className="text-border">·</span>}
              <span>{chartData.length} result{chartData.length !== 1 ? "s" : ""}</span>
            </>
          )}
        </div>

        {/* Row 3: Date range pills */}
        <div className="flex items-center justify-end mt-2.5">
          <div className="flex items-center rounded-md border border-border/60 p-0.5">
            {DATE_RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  dateRange === r.key
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setDateRange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">
            {allChartData.length > 0
              ? `No data in this range. ${allChartData.length} values total — try a wider range.`
              : "No values for this vital."}
          </p>
        ) : (
          <>
          <ChartContainer config={chartConfig} className="aspect-auto h-[280px] w-full rounded-lg bg-muted/40">
              <LineChart
                data={chartData}
                margin={{ top: 28, right: 36, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--foreground)" strokeOpacity={0.06} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  tickFormatter={formatDateTick}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={50}
                  tick={{ fontSize: 12, fill: "var(--foreground)", fillOpacity: 0.5 }}
                  tickFormatter={(v: number) => {
                    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
                    if (v % 1 === 0) return String(v);
                    return v.toFixed(1);
                  }}
                />
                <ChartTooltip
                  cursor={false}
                  content={<VitalTrendTooltipContent />}
                />
                <Line
                  dataKey="value"
                  type="monotone"
                  stroke="var(--foreground)"
                  strokeWidth={1.5}
                  dot={<LabDot />}
                  activeDot={() => <></>}
                />
                {chartData.length >= 2 && (
                  <Brush
                    dataKey="date"
                    height={28}
                    stroke="var(--border)"
                    fill="var(--muted)"
                    tickFormatter={formatDateTick}
                    travellerWidth={8}
                    startIndex={brushRef.current.startIndex}
                    endIndex={brushRef.current.endIndex}
                    onChange={(range) => {
                      brushRef.current = { startIndex: range.startIndex ?? 0, endIndex: range.endIndex ?? 0, dataLength: chartData.length };
                    }}
                  />
                )}
              </LineChart>
            </ChartContainer>
            {chartData.length >= 2 && (
              <p className="text-[10px] text-muted-foreground/60 text-center mt-1">Drag to select date range</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
    </div>
  );
}

function VitalTrendTooltipContent({ active, payload }: {
  active?: boolean;
  payload?: Array<{ payload: Record<string, unknown> }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
      <p className="font-medium">{String(d.documentTitle)}</p>
      <p className="font-mono mt-1">{String(d.value)} {String(d.unit)}</p>
      <p className="text-muted-foreground mt-0.5">{String(d.date)}</p>
    </div>
  );
}

// ─── Trend Table Explorer ─────────────────────────────────────────────────────

function TrendTableExplorer({ labs, vitals, selectedItem, onSelectItem, activeTab, onTabChange }: {
  labs: ProfileLabResult[];
  vitals: ProfileVitalResult[];
  selectedItem: string;
  onSelectItem: (name: string) => void;
  activeTab: "labs" | "vitals";
  onTabChange: (tab: string) => void;
}) {
  const labGrouped = React.useMemo(() => groupLabsByTest(labs), [labs]);
  const vitalGrouped = React.useMemo(() => groupVitalsByType(vitals), [vitals]);

  // Build lab summary rows
  const labRows = React.useMemo(() => {
    const rows: {
      key: string;
      originalNames: string;
      lastValue: number;
      lastUnit: string;
      status: "normal" | "borderline" | "abnormal" | "unknown";
      trend: string;
      trendDirection: "up" | "down" | "stable" | null;
      refRange: string;
      count: number;
      mappingMethod: string | null;
      needsReview: boolean;
    }[] = [];

    for (const [testName, results] of labGrouped) {
      if (results.length === 0) continue;
      const sorted = [...results].sort((a, b) => (a.test_date ?? "").localeCompare(b.test_date ?? ""));
      const last = sorted[sorted.length - 1]!;
      const lastDisplayValue = last.normalized_value ?? last.value;
      const lastDisplayUnit = last.canonical_unit || last.unit;
      // General ref band: widest across all docs for this test
      const genRefMins = results.map((r) => r.reference_min).filter((v): v is number => v != null);
      const genRefMaxs = results.map((r) => r.reference_max).filter((v): v is number => v != null);
      const genMin = genRefMins.length > 0 ? Math.min(...genRefMins) : null;
      const genMax = genRefMaxs.length > 0 ? Math.max(...genRefMaxs) : null;
      let status: "normal" | "borderline" | "abnormal" | "unknown";
      if (last.is_abnormal) {
        if (genMin != null && genMax != null && lastDisplayValue >= genMin && lastDisplayValue <= genMax) {
          status = "borderline";
        } else {
          status = "abnormal";
        }
      } else {
        status = last.reference_min !== null && last.reference_max !== null ? "normal" : "unknown";
      }
      const last10 = sorted.slice(-10);
      const trend = last10.map((l) => {
        const v = l.normalized_value ?? l.value;
        const u = l.canonical_unit || l.unit;
        return `${v % 1 === 0 ? v : v.toFixed(1)} ${u}`;
      }).join(" → ");
      let trendDirection: "up" | "down" | "stable" | null = null;
      if (sorted.length >= 2) {
        const prev = sorted[sorted.length - 2]!;
        const diff = lastDisplayValue - (prev.normalized_value ?? prev.value);
        if (Math.abs(diff) < 0.001) trendDirection = "stable";
        else if (diff > 0) trendDirection = "up";
        else trendDirection = "down";
      }
      const refEntry = [...sorted].reverse().find((l) => l.reference_min !== null && l.reference_max !== null);
      const refRange = refEntry?.reference_min != null && refEntry?.reference_max != null
        ? `${refEntry.reference_min}–${refEntry.reference_max}` : "—";

      // Collect unique original test names
      const uniqueOriginals = [...new Set(results.map((r) => r.test_name))];
      const originalNames = uniqueOriginals.join(", ");

      rows.push({
        key: testName,
        originalNames,
        lastValue: lastDisplayValue,
        lastUnit: lastDisplayUnit,
        status,
        trend,
        trendDirection,
        refRange,
        count: results.length,
        mappingMethod: last.mapping_method,
        needsReview: !!last.needs_review,
      });
    }
    return rows.sort((a, b) => a.key.localeCompare(b.key));
  }, [labGrouped]);

  // Build vital summary rows
  const vitalRows = React.useMemo(() => {
    const rows: {
      key: string;
      displayName: string;
      lastValue: number;
      lastUnit: string;
      trend: string;
      trendDirection: "up" | "down" | "stable" | null;
      count: number;
      method: string | null;
    }[] = [];

    for (const [vitalType, results] of vitalGrouped) {
      if (results.length === 0) continue;
      const sorted = [...results].sort((a, b) => (a.measurement_date ?? "").localeCompare(b.measurement_date ?? ""));
      const last = sorted[sorted.length - 1]!;
      const lastVal = Number(last.value_primary);
      const last10 = sorted.slice(-10);
      const trend = last10.map((v) => {
        const val = Number(v.value_primary);
        return `${val % 1 === 0 ? val : val.toFixed(1)} ${v.unit}`;
      }).join(" → ");
      let trendDirection: "up" | "down" | "stable" | null = null;
      if (sorted.length >= 2) {
        const prev = sorted[sorted.length - 2]!;
        const diff = lastVal - Number(prev.value_primary);
        if (Math.abs(diff) < 0.001) trendDirection = "stable";
        else if (diff > 0) trendDirection = "up";
        else trendDirection = "down";
      }
      rows.push({
        key: vitalType,
        displayName: formatVitalType(vitalType),
        lastValue: lastVal,
        lastUnit: last.unit,
        trend,
        trendDirection,
        count: results.length,
        method: last.measurement_method,
      });
    }
    return rows.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [vitalGrouped]);

  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
        <IconTable className="h-4 w-4" />
        Trend Explorer
      </h3>
    <Card>
      <CardHeader className="pb-3">
        <Tabs value={activeTab} onValueChange={onTabChange}>
          <TabsList className="h-8">
            <TabsTrigger value="labs" className="text-xs px-3 h-6">
              <IconFlask className="h-3 w-3 mr-1" />
              Labs ({labRows.length})
            </TabsTrigger>
            <TabsTrigger value="vitals" className="text-xs px-3 h-6">
              <IconHeartbeat className="h-3 w-3 mr-1" />
              Vitals ({vitalRows.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="p-0 max-h-[300px] overflow-y-auto">
        {activeTab === "labs" ? (
          labRows.length === 0 ? (
            <div className="py-6 text-center text-muted-foreground text-sm">No lab results found.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[11px] w-[120px]">Test</TableHead>
                    <TableHead className="text-[11px] w-[90px]">Original</TableHead>
                    <TableHead className="text-[11px] w-[80px]">Last</TableHead>
                    <TableHead className="text-[11px] w-[60px]">Status</TableHead>
                    <TableHead className="text-[11px] w-[140px]">Trend</TableHead>
                    <TableHead className="text-[11px] w-[60px]">Ref</TableHead>
                    <TableHead className="text-[11px] w-[50px] text-end">Flags</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {labRows.map((row) => (
                    <TableRow
                      key={row.key}
                      className={`cursor-pointer transition-colors ${selectedItem === row.key ? "bg-primary/10" : row.needsReview ? "bg-amber-500/10" : "hover:bg-muted/50"}`}
                      onClick={() => onSelectItem(row.key)}
                    >
                      <TableCell className="text-xs font-medium max-w-[120px] truncate" title={row.key}>
                        {row.key}
                        <span className="text-muted-foreground font-normal ml-1">({row.count})</span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[90px] truncate" title={row.originalNames}>
                        {row.originalNames}
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[80px] truncate" title={`${row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(2)} ${row.lastUnit}`}>
                        {row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(2)} {row.lastUnit}
                      </TableCell>
                      <TableCell className="text-xs">
                        {row.status === "abnormal" ? (
                          <Badge variant="destructive" className="text-[9px] px-1">Abnormal</Badge>
                        ) : row.status === "borderline" ? (
                          <Badge className="text-[9px] px-1 bg-yellow-500 text-black hover:bg-yellow-600">Abnormal</Badge>
                        ) : row.status === "normal" ? (
                          <Badge variant="secondary" className="text-[9px] px-1">Normal</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[140px] truncate" title={row.trend}>
                        <span className="flex items-center gap-1">
                          {row.trendDirection === "up" && <IconTrendingUp className="h-3 w-3 text-red-500 shrink-0" />}
                          {row.trendDirection === "down" && <IconTrendingDown className="h-3 w-3 text-green-500 shrink-0" />}
                          {row.trendDirection === "stable" && <IconArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />}
                          <span className="truncate">{row.trend}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">{row.refRange}</TableCell>
                      <TableCell className="text-xs text-end space-x-0.5">
                        {row.mappingMethod && <Badge variant="outline" className="text-[8px] px-0.5">{row.mappingMethod}</Badge>}
                        {row.needsReview && <Badge variant="outline" className="text-[8px] px-0.5 border-amber-500/50 text-amber-600">REV</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : (
          vitalRows.length === 0 ? (
            <div className="py-6 text-center text-muted-foreground text-sm">No vital signs found.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[11px] w-[120px]">Vital</TableHead>
                    <TableHead className="text-[11px] w-[80px]">Last</TableHead>
                    <TableHead className="text-[11px] w-[140px]">Trend</TableHead>
                    <TableHead className="text-[11px] w-[50px] text-end">Method</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vitalRows.map((row) => (
                    <TableRow
                      key={row.key}
                      className={`cursor-pointer transition-colors ${selectedItem === row.key ? "bg-primary/10" : "hover:bg-muted/50"}`}
                      onClick={() => onSelectItem(row.key)}
                    >
                      <TableCell className="text-xs font-medium max-w-[120px] truncate" title={row.displayName}>
                        {row.displayName}
                        <span className="text-muted-foreground font-normal ml-1">({row.count})</span>
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[80px] truncate" title={`${row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(1)} ${row.lastUnit}`}>
                        {row.lastValue % 1 === 0 ? row.lastValue : row.lastValue.toFixed(1)} {row.lastUnit}
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[140px] truncate" title={row.trend}>
                        <span className="flex items-center gap-1">
                          {row.trendDirection === "up" && <IconTrendingUp className="h-3 w-3 text-red-500 shrink-0" />}
                          {row.trendDirection === "down" && <IconTrendingDown className="h-3 w-3 text-green-500 shrink-0" />}
                          {row.trendDirection === "stable" && <IconArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />}
                          <span className="truncate">{row.trend}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-end">
                        {row.method && <Badge variant="outline" className="text-[8px] px-0.5">{row.method}</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        )}
      </CardContent>
    </Card>
    </div>
  );
}

// ─── Job List ────────────────────────────────────────────────────────────────

function JobList({
  jobs,
  selectedId,
  onSelect,
}: {
  jobs: ProcessingJob[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
        <IconBrain className="h-4 w-4" />
        Processing Jobs ({jobs.length})
      </h3>
      <div className="rounded-lg border overflow-x-auto max-h-[300px] overflow-y-auto">
        <Table>
          <TableHeader className="sticky top-0 bg-background z-10">
            <TableRow>
              <TableHead className="text-xs">Document</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-xs">Created</TableHead>
              <TableHead className="text-xs">Duration</TableHead>
              <TableHead className="text-xs text-end">Entities</TableHead>
            </TableRow>
          </TableHeader>
        <TableBody>
          {jobs.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                No processing jobs found
              </TableCell>
            </TableRow>
          )}
          {jobs.map((job) => (
            <TableRow
              key={job.id}
              className={`cursor-pointer transition-colors ${
                selectedId === job.id ? "bg-muted" : "hover:bg-muted/50"
              }`}
              onClick={() => onSelect(job.id)}
            >
              <TableCell className="text-sm font-medium max-w-[200px] truncate">
                {job.documents?.title ?? job.document_id?.slice(0, 8) ?? "—"}
              </TableCell>
              <TableCell>
                <Badge variant={statusVariant(job.status)} className="text-xs">
                  {job.status}
                </Badge>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                {formatTimestamp(job.created_at)}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground font-mono">
                {formatDuration(job.started_at, job.completed_at)}
              </TableCell>
              <TableCell className="text-sm text-end font-mono">
                {job.result?.total_entities ?? "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      </div>
    </div>
  );
}

// ─── Job Overview Card ───────────────────────────────────────────────────────

function JobOverview({ job }: { job: ProcessingJob }) {
  const r = job.result;

  const rows: [string, string][] = [
    ["Job ID", job.id],
    ["Document", job.documents?.title ?? "—"],
    ["File Path", job.documents?.file_path ?? "—"],
    ["File Format", job.documents?.file_format ?? "—"],
    ["Status", job.status],
    ["Created", formatTimestamp(job.created_at)],
    ["Started", formatTimestamp(job.started_at)],
    ["Completed", formatTimestamp(job.completed_at)],
    ["Duration", formatDuration(job.started_at, job.completed_at)],
    ["Progress", `${job.progress_percent}%`],
  ];

  if (r) {
    if (r.input_method) rows.push(["Input Method", r.input_method]);
    if (r.ocr_method) rows.push(["OCR Method", r.ocr_method]);
    rows.push(["Lab Results", String(r.lab_results ?? 0)]);
    rows.push(["Medications", String(r.medications ?? 0)]);
    rows.push(["Vital Signs", String(r.vital_signs ?? 0)]);
    rows.push(["Diagnoses", String(r.diagnoses ?? 0)]);
    rows.push(["Embeddings", String(r.embeddings ?? 0)]);
    rows.push(["Needs Review", String(r.needs_review ?? 0)]);
  }

  return (
    <div>
      <h3 className="text-sm font-semibold mb-2">Job Overview</h3>
      <Card>
        <CardContent className="p-0">
          <div className="divide-y divide-border">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between px-4 py-2">
                <span className="text-xs text-muted-foreground">{label}</span>
                <span className="text-xs font-mono truncate max-w-[60%] text-end">{value}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Layer Output Renderers ──────────────────────────────────────────────────

function LayerOutputView({ name, outputs }: { name: string; outputs: LayerOutputs }) {
  const data = outputs[name as keyof LayerOutputs];
  if (!data) return null;

  if (name === "ingestion" || name === "ocr") {
    const d = data as { text_preview?: string; text_length?: number };
    if (!d.text_preview) return null;
    return (
      <div className="mt-2 rounded border bg-muted/50 p-2">
        <p className="text-[10px] text-muted-foreground mb-1 font-medium">
          Text output ({d.text_length} chars)
        </p>
        <pre className="text-[11px] font-mono whitespace-pre-wrap break-all max-h-[150px] overflow-y-auto">
          {d.text_preview}
        </pre>
      </div>
    );
  }

  if (name === "extraction") {
    const d = data as NonNullable<LayerOutputs["extraction"]>;
    return (
      <div className="mt-2 space-y-2">
        {d.labs.length > 0 && (
          <div className="rounded border overflow-x-auto">
            <p className="text-[10px] text-muted-foreground px-2 pt-1.5 font-medium">Labs ({d.labs.length})</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] py-1">Test</TableHead>
                  <TableHead className="text-[10px] py-1">Value</TableHead>
                  <TableHead className="text-[10px] py-1">Unit</TableHead>
                  <TableHead className="text-[10px] py-1">Ref</TableHead>
                  <TableHead className="text-[10px] py-1 text-end">Flags</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.labs.map((l, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-[11px] py-1 font-medium">{l.test_name}</TableCell>
                    <TableCell className="text-[11px] py-1 font-mono">{l.value ?? "—"}</TableCell>
                    <TableCell className="text-[11px] py-1 text-muted-foreground">{l.unit ?? "—"}</TableCell>
                    <TableCell className="text-[11px] py-1 text-muted-foreground font-mono">
                      {l.ref_min != null && l.ref_max != null ? `${l.ref_min}–${l.ref_max}` : "—"}
                    </TableCell>
                    <TableCell className="text-[11px] py-1 text-end space-x-1">
                      {l.is_abnormal && <Badge variant="destructive" className="text-[8px] px-0.5">ABN</Badge>}
                      <span className="text-muted-foreground font-mono">{(l.confidence * 100).toFixed(0)}%</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {d.medications.length > 0 && (
          <div className="rounded border overflow-x-auto">
            <p className="text-[10px] text-muted-foreground px-2 pt-1.5 font-medium">Meds ({d.medications.length})</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] py-1">Name</TableHead>
                  <TableHead className="text-[10px] py-1">Dosage</TableHead>
                  <TableHead className="text-[10px] py-1">Frequency</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.medications.map((m, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-[11px] py-1 font-medium">{m.name}</TableCell>
                    <TableCell className="text-[11px] py-1 text-muted-foreground font-mono">{m.dosage ?? "—"}</TableCell>
                    <TableCell className="text-[11px] py-1 text-muted-foreground font-mono">{m.frequency ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {d.vitals.length > 0 && (
          <div className="rounded border overflow-x-auto">
            <p className="text-[10px] text-muted-foreground px-2 pt-1.5 font-medium">Vitals ({d.vitals.length})</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] py-1">Type</TableHead>
                  <TableHead className="text-[10px] py-1">Value</TableHead>
                  <TableHead className="text-[10px] py-1">Unit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.vitals.map((v, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-[11px] py-1 font-medium">{v.type}</TableCell>
                    <TableCell className="text-[11px] py-1 font-mono">
                      {v.secondary ? `${v.value}/${v.secondary}` : String(v.value ?? "—")}
                    </TableCell>
                    <TableCell className="text-[11px] py-1 text-muted-foreground">{v.unit ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {d.diagnoses.length > 0 && (
          <div className="rounded border overflow-x-auto">
            <p className="text-[10px] text-muted-foreground px-2 pt-1.5 font-medium">Diagnoses ({d.diagnoses.length})</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] py-1">Name</TableHead>
                  <TableHead className="text-[10px] py-1">Code</TableHead>
                  <TableHead className="text-[10px] py-1">System</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.diagnoses.map((dx, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-[11px] py-1 font-medium">{dx.name}</TableCell>
                    <TableCell className="text-[11px] py-1 font-mono text-muted-foreground">{dx.code ?? "—"}</TableCell>
                    <TableCell className="text-[11px] py-1 text-muted-foreground">{dx.system ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {Object.keys(d.metadata).length > 0 && (
          <div className="rounded border bg-muted/50 p-2">
            <p className="text-[10px] text-muted-foreground mb-1 font-medium">Metadata</p>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
              {Object.entries(d.metadata).map(([k, v]) => (
                <span key={k} className="text-[11px]">
                  <span className="text-muted-foreground font-medium">{k}:</span>{" "}
                  <span className="font-mono">{String(v)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (name === "normalization") {
    const d = data as NonNullable<LayerOutputs["normalization"]>;
    if (d.changes.length === 0) return <p className="text-[11px] text-muted-foreground mt-1">No unit conversions needed</p>;
    return (
      <div className="mt-2 rounded border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-[10px] py-1">Test</TableHead>
              <TableHead className="text-[10px] py-1">Original</TableHead>
              <TableHead className="text-[10px] py-1">Normalized</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {d.changes.map((c, i) => (
              <TableRow key={i}>
                <TableCell className="text-[11px] py-1 font-medium">{c.test_name}</TableCell>
                <TableCell className="text-[11px] py-1 font-mono text-muted-foreground">{c.original}</TableCell>
                <TableCell className="text-[11px] py-1 font-mono">{c.normalized}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (name === "canonical") {
    const d = data as NonNullable<LayerOutputs["canonical"]>;
    if (d.mappings.length === 0) return <p className="text-[11px] text-muted-foreground mt-1">No mappings</p>;
    return (
      <div className="mt-2 rounded border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-[10px] py-1">Type</TableHead>
              <TableHead className="text-[10px] py-1">Original</TableHead>
              <TableHead className="text-[10px] py-1">Canonical</TableHead>
              <TableHead className="text-[10px] py-1 text-end">Method</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {d.mappings.map((m, i) => (
              <TableRow key={i}>
                <TableCell className="text-[11px] py-1">
                  <Badge variant="outline" className="text-[8px] px-1">{m.type}</Badge>
                </TableCell>
                <TableCell className="text-[11px] py-1 text-muted-foreground">{m.original}</TableCell>
                <TableCell className="text-[11px] py-1 font-medium">{m.canonical}</TableCell>
                <TableCell className="text-[11px] py-1 text-end font-mono text-muted-foreground">{m.method}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  return null;
}

// ─── Layer Timeline ──────────────────────────────────────────────────────────

function LayerTimeline({ layers, outputs, currentLayer, jobStatus, documentId }: { layers: LayerStatus[]; outputs?: LayerOutputs; currentLayer?: string; jobStatus?: string; documentId?: string | null }) {
  const [expandedLayers, setExpandedLayers] = React.useState<Set<string>>(new Set());
  const [rerunningLayer, setRerunningLayer] = React.useState<string | null>(null);
  const [retrying, setRetrying] = React.useState(false);

  const canReanalyze = !!documentId && (jobStatus === "completed" || jobStatus === "failed");

  const handleReanalyze = async () => {
    if (!documentId) return;
    setRetrying(true);
    try {
      await retryDocumentProcessing(documentId);
    } catch {
      // polling will pick up the new job
    }
    setRetrying(false);
  };

  const handleRerunLayer = async (layerName: string) => {
    if (!documentId) return;
    setRerunningLayer(layerName);
    try {
      await rerunFromLayer(documentId, layerName);
    } catch {
      // polling will pick up new job
    }
    setRerunningLayer(null);
  };

  const toggleLayer = (name: string) => {
    setExpandedLayers((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  // Build display layers: completed layers + in-progress indicator
  const displayLayers = [...layers];
  if (jobStatus === "processing" && currentLayer) {
    // Add a "processing" entry for the current layer if not already in the list
    const alreadyPresent = layers.some((l) => l.name === currentLayer.toLowerCase().replace(/\s+/g, "_"));
    if (!alreadyPresent) {
      displayLayers.push({
        name: currentLayer,
        status: "processing",
        duration_ms: 0,
      });
    }
  }

  const reanalyzeButton = canReanalyze && (
    <Button
      variant="outline"
      size="sm"
      className="gap-1.5 text-xs shrink-0"
      onClick={handleReanalyze}
      disabled={retrying}
    >
      {retrying ? (
        <IconLoader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <IconRefresh className="h-3.5 w-3.5" />
      )}
      Reanalyze
    </Button>
  );

  if (displayLayers.length === 0) {
    const isRunning = jobStatus === "processing" || jobStatus === "pending";
    return (
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold">Pipeline Layers</h3>
          {reanalyzeButton}
        </div>
        <Card>
          <CardContent className="py-6">
            {isRunning ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <IconLoader2 className="h-4 w-4 animate-spin" />
                <span>Waiting for layer data...</span>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No layer data available for this job.</p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold">Pipeline Layers</h3>
        {reanalyzeButton}
      </div>
      <Card>
        <CardContent className="p-0">
        <div className="relative">
          {displayLayers.map((layer, i) => {
            const hasOutput = outputs && outputs[layer.name as keyof LayerOutputs];
            const isExpanded = expandedLayers.has(layer.name);

            return (
              <div key={`${layer.name}-${i}`} className="flex gap-3 px-4 py-3 border-b last:border-b-0">
                <div className="flex flex-col items-center">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background">
                    {layerIcon(layer.status)}
                  </div>
                  {i < displayLayers.length - 1 && (
                    <div className="w-px flex-1 bg-border mt-1" />
                  )}
                </div>
                <div className="flex-1 min-w-0 pb-1">
                  <div
                    className={`flex items-center gap-2 flex-wrap ${hasOutput ? "cursor-pointer" : ""}`}
                    onClick={() => hasOutput && toggleLayer(layer.name)}
                  >
                    {hasOutput && (
                      isExpanded
                        ? <IconChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        : <IconChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    )}
                    <span className="text-sm font-medium capitalize">{layer.name}</span>
                    <Badge variant={statusVariant(layer.status)} className="text-[10px]">
                      {layer.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground font-mono">
                      {layer.duration_ms >= 1000
                        ? `${(layer.duration_ms / 1000).toFixed(1)}s`
                        : `${layer.duration_ms}ms`}
                    </span>
                    {documentId && layer.status !== "processing" && layer.status !== "skipped" && (
                      <button
                        className="text-[10px] text-muted-foreground hover:text-foreground transition-colors ml-auto shrink-0"
                        onClick={(e) => { e.stopPropagation(); handleRerunLayer(layer.name); }}
                        disabled={rerunningLayer !== null}
                        title={`Rerun from ${layer.name}`}
                      >
                        {rerunningLayer === layer.name ? (
                          <IconLoader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <IconRefresh className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>

                  {layer.error && (
                    <p className="text-xs text-red-600 mt-1 font-mono break-all">
                      {layer.error}
                    </p>
                  )}

                  {layer.details && Object.keys(layer.details).length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                      {Object.entries(layer.details).map(([k, v]) => (
                        <span key={k} className="text-[11px] text-muted-foreground">
                          <span className="font-medium">{k}:</span>{" "}
                          <span className="font-mono">{String(v)}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {isExpanded && outputs && (
                    <LayerOutputView name={layer.name} outputs={outputs} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
    </div>
  );
}

// ─── Entity Output Tables ────────────────────────────────────────────────────

function EntityTables({ entities, loading }: { entities: DocumentEntities | null; loading: boolean }) {
  if (loading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <IconLoader2 className="h-5 w-5 mx-auto mb-2 animate-spin" />
          <p className="text-sm">Loading entities...</p>
        </CardContent>
      </Card>
    );
  }

  if (!entities) return null;

  const { labResults, medications, vitalSigns, diagnoses } = entities;
  const total = labResults.length + medications.length + vitalSigns.length + diagnoses.length;

  if (total === 0) {
    return (
      <div>
        <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
          <IconFlask className="h-4 w-4" />
          Extracted Entities
        </h3>
        <Card>
          <CardContent className="py-6">
            <p className="text-sm text-muted-foreground">No entities extracted.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
        <IconFlask className="h-4 w-4" />
        Extracted Entities ({total})
      </h3>
    <Card>
      <CardContent className="p-0">
        <Tabs defaultValue={labResults.length > 0 ? "labs" : medications.length > 0 ? "meds" : vitalSigns.length > 0 ? "vitals" : "diags"}>
          <div className="px-4 pt-1">
            <TabsList className="w-full">
              <TabsTrigger value="labs" className="flex-1 text-xs gap-1">
                Labs
                {labResults.length > 0 && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">{labResults.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="meds" className="flex-1 text-xs gap-1">
                Meds
                {medications.length > 0 && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">{medications.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="vitals" className="flex-1 text-xs gap-1">
                Vitals
                {vitalSigns.length > 0 && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">{vitalSigns.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="diags" className="flex-1 text-xs gap-1">
                Dx
                {diagnoses.length > 0 && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">{diagnoses.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="labs" className="mt-0">
            {labResults.length === 0 ? (
              <p className="text-sm text-muted-foreground px-4 py-4">None</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[11px]">Test</TableHead>
                      <TableHead className="text-[11px]">Raw Value</TableHead>
                      <TableHead className="text-[11px]">Raw Unit</TableHead>
                      <TableHead className="text-[11px]">Raw Ref</TableHead>
                      <TableHead className="text-[11px] border-s border-dashed w-[100px]" title="Canonical Name">Can. Name</TableHead>
                      <TableHead className="text-[11px] border-s-2 border-dashed border-yellow-500/40">Norm Value</TableHead>
                      <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40">Norm Unit</TableHead>
                      <TableHead className="text-[11px] border-s border-dashed border-yellow-500/40 border-e-2">Norm Ref</TableHead>
                      <TableHead className="text-[11px] border-s border-dashed">Method</TableHead>
                      <TableHead className="text-[11px]">AI Notes</TableHead>
                      <TableHead className="text-[11px] text-end">Flags</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {labResults.map((lab) => (
                      <TableRow key={lab.id}>
                        <TableCell className="text-xs font-medium">{lab.test_name}</TableCell>
                        <TableCell className="text-xs font-mono">{lab.value ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{lab.unit ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono">
                          {(() => {
                            const rMin = lab.original_reference_min ?? (lab.normalized_value == null ? lab.reference_min : null);
                            const rMax = lab.original_reference_max ?? (lab.normalized_value == null ? lab.reference_max : null);
                            return rMin != null || rMax != null ? `${rMin ?? "—"}–${rMax ?? "—"}` : "—";
                          })()}
                        </TableCell>
                        <TableCell className="text-xs border-s border-dashed max-w-[100px] truncate" title={lab.canonical_name ?? undefined}>
                          {lab.canonical_name ?? "—"}
                        </TableCell>
                        <TableCell className={cn("text-xs font-mono", lab.normalized_value != null && String(lab.normalized_value) !== String(lab.value) ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : lab.normalized_value == null && "text-muted-foreground italic")}>
                          {lab.normalized_value ?? lab.value ?? "—"}
                        </TableCell>
                        <TableCell className={cn("text-xs text-muted-foreground", lab.canonical_unit && lab.unit && lab.canonical_unit.toLowerCase() !== lab.unit.toLowerCase() ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : lab.normalized_value == null && "italic")}>
                          {lab.normalized_value != null ? (lab.canonical_unit ?? "—") : (lab.unit ?? "—")}
                        </TableCell>
                        <TableCell className={cn("text-xs text-muted-foreground font-mono", lab.original_reference_min != null && lab.original_reference_min !== lab.reference_min ? "border border-dashed border-yellow-500/40 bg-yellow-500/5" : "")}>
                          {lab.reference_min != null && lab.reference_max != null
                            ? `${lab.reference_min}–${lab.reference_max}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs border-s border-dashed">
                          {lab.mapping_method ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[9px] px-1.5 py-0 font-mono",
                                lab.mapping_method === "alias" && "border-emerald-500/50 text-emerald-600 bg-emerald-500/10",
                                lab.mapping_method === "embedding" && "border-blue-500/50 text-blue-600 bg-blue-500/10",
                                lab.mapping_method === "llm" && "border-purple-500/50 text-purple-600 bg-purple-500/10",
                                lab.mapping_method === "unmapped" && "border-red-500/50 text-red-600 bg-red-500/10",
                              )}
                            >
                              {lab.mapping_method}
                            </Badge>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[100px] truncate" title={lab.ai_notes ?? undefined}>
                          {lab.ai_notes ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-end space-x-1">
                          {lab.is_abnormal && <Badge variant="destructive" className="text-[9px] px-1">ABN</Badge>}
                          {lab.is_critical && <Badge variant="destructive" className="text-[9px] px-1">CRIT</Badge>}
                          {lab.needs_review && <Badge variant="outline" className="text-[9px] px-1">REVIEW</Badge>}
                          {lab.extraction_confidence !== null && (
                            <span className="text-muted-foreground font-mono">{(lab.extraction_confidence * 100).toFixed(0)}%</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="meds" className="mt-0">
            {medications.length === 0 ? (
              <p className="text-sm text-muted-foreground px-4 py-4">None</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[11px]">Name</TableHead>
                      <TableHead className="text-[11px]">Dosage</TableHead>
                      <TableHead className="text-[11px]">Frequency</TableHead>
                      <TableHead className="text-[11px] text-end">AI Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {medications.map((med) => (
                      <TableRow key={med.id}>
                        <TableCell className="text-xs font-medium">{med.name}</TableCell>
                        <TableCell className="text-xs font-mono">
                          {med.dosage_amount && med.dosage_unit
                            ? `${med.dosage_amount} ${med.dosage_unit}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs font-mono">
                          {med.frequency_count && med.frequency_unit
                            ? `${med.frequency_count}x ${med.frequency_unit}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-end text-muted-foreground max-w-[100px] truncate" title={med.ai_notes ?? undefined}>
                          {med.ai_notes ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="vitals" className="mt-0">
            {vitalSigns.length === 0 ? (
              <p className="text-sm text-muted-foreground px-4 py-4">None</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[11px]">Type</TableHead>
                      <TableHead className="text-[11px]">Value</TableHead>
                      <TableHead className="text-[11px]">Unit</TableHead>
                      <TableHead className="text-[11px]">AI Notes</TableHead>
                      <TableHead className="text-[11px] text-end">Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vitalSigns.map((vs) => (
                      <TableRow key={vs.id}>
                        <TableCell className="text-xs font-medium">{vs.vital_type}</TableCell>
                        <TableCell className="text-xs font-mono">
                          {vs.value_secondary
                            ? `${vs.value_primary}/${vs.value_secondary}`
                            : String(vs.value_primary ?? "—")}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{vs.unit ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[100px] truncate" title={vs.ai_notes ?? undefined}>
                          {vs.ai_notes ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-end text-muted-foreground">
                          {vs.measurement_date ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="diags" className="mt-0">
            {diagnoses.length === 0 ? (
              <p className="text-sm text-muted-foreground px-4 py-4">None</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[11px]">Diagnosis</TableHead>
                      <TableHead className="text-[11px]">Code</TableHead>
                      <TableHead className="text-[11px]">System</TableHead>
                      <TableHead className="text-[11px]">Method</TableHead>
                      <TableHead className="text-[11px]">AI Notes</TableHead>
                      <TableHead className="text-[11px] text-end">Flags</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {diagnoses.map((dx) => (
                      <TableRow key={dx.id}>
                        <TableCell className="text-xs font-medium">{dx.name}</TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {dx.diagnosis_code ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {dx.code_system ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {dx.mapping_method ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[100px] truncate" title={dx.ai_notes ?? undefined}>
                          {dx.ai_notes ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-end">
                          {dx.needs_review && <Badge variant="outline" className="text-[9px] px-1">REVIEW</Badge>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
    </div>
  );
}

// ─── Error Panel ─────────────────────────────────────────────────────────────

function ErrorPanel({ error }: { error: string }) {
  return (
    <Alert variant="destructive">
      <IconAlertTriangle className="h-4 w-4" />
      <AlertTitle>Pipeline Error</AlertTitle>
      <AlertDescription className="font-mono text-xs break-all mt-1">
        {error}
      </AlertDescription>
    </Alert>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function SandboxClient({ jobs: initialJobs }: SandboxClientProps) {
  const [jobs, setJobs] = React.useState(initialJobs);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialJobs[0]?.id ?? null
  );
  const selectedJob = jobs.find((j) => j.id === selectedId) ?? null;
  const { entities, loading: entitiesLoading } = useDocumentEntities(
    selectedJob?.status === "completed" ? selectedJob.document_id : null
  );

  // Resolve profile_id from the selected document for profile-wide trend queries
  const [profileId, setProfileId] = React.useState<string | null>(null);
  React.useEffect(() => {
    const docId = selectedJob?.document_id;
    if (!docId) {
      setProfileId(null);
      return;
    }
    const supabase = createBrowserClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("documents")
      .select("profile_id")
      .eq("id", docId)
      .single()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(({ data }: { data: any }) => {
        setProfileId(data?.profile_id ?? null);
      });
  }, [selectedJob?.document_id]);

  const { labs: profileLabs, loading: labsLoading } = useProfileLabTrends(profileId);
  const { vitals: profileVitals, loading: vitalsLoading } = useProfileVitalTrends(profileId);
  const trendsLoading = labsLoading || vitalsLoading;

  // Poll for job updates — reliable regardless of realtime/RLS quirks
  React.useEffect(() => {
    const hasInFlight = jobs.some(
      (j) => j.status === "pending" || j.status === "processing"
    );
    if (!hasInFlight) return;

    const supabase = createBrowserClient();
    const interval = setInterval(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any)
        .from("processing_jobs")
        .select("*, documents(id, title, file_path, file_format)")
        .order("created_at", { ascending: false });

      if (data) setJobs(data);
    }, 2000);

    return () => clearInterval(interval);
  }, [jobs]);

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <IconBrain className="h-5 w-5 text-primary" />
        <div>
          <h1 className="text-xl font-semibold">AI Pipeline Sandbox</h1>
          <p className="text-sm text-muted-foreground">
            Debug view for processing jobs — {jobs.length} jobs loaded
          </p>
        </div>
      </div>

      {/* Row 1: Trend Chart Explorer | Trend Table */}
      {(profileLabs.length > 0 || profileVitals.length > 0) && (
        <TrendsSection labs={profileLabs} vitals={profileVitals} />
      )}
      {trendsLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <IconLoader2 className="h-4 w-4 animate-spin" />
          Loading profile trends...
        </div>
      )}

      {/* Row 2: Extracted Entities (3/4) | Processing Jobs (1/4) */}
      <div className="grid gap-4 lg:grid-cols-[3fr_1fr]">
        <EntityTables entities={entities} loading={entitiesLoading} />
        <JobList jobs={jobs} selectedId={selectedId} onSelect={setSelectedId} />
      </div>

      {/* Row 3: Pipeline Layers | Job Overview */}
      <div className="grid gap-4 lg:grid-cols-2">
        {selectedJob ? (
          <>
            <LayerTimeline
              layers={selectedJob.result?.layer_statuses ?? []}
              outputs={selectedJob.result?.layer_outputs}
              currentLayer={selectedJob.result?.current_layer}
              jobStatus={selectedJob.status}
              documentId={selectedJob.document_id}
            />
            <div className="space-y-4">
              <JobOverview job={selectedJob} />
              {selectedJob.error && <ErrorPanel error={selectedJob.error} />}
            </div>
          </>
        ) : (
          <Card className="lg:col-span-2">
            <CardContent className="py-12 text-center text-muted-foreground">
              <IconFlask className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Select a job to view pipeline details</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

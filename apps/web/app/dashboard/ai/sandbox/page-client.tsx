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
} from "@tabler/icons-react";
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
  is_abnormal: boolean;
  is_critical: boolean;
  canonical_name: string | null;
  normalized_value: number | null;
  canonical_unit: string | null;
  mapping_method: string | null;
  needs_review: boolean;
  extraction_confidence: number | null;
}

interface MedicationRow {
  id: string;
  name: string;
  dosage_amount: number | null;
  dosage_unit: string | null;
  frequency_count: number | null;
  frequency_unit: string | null;
  medication_code: string | null;
}

interface VitalSignRow {
  id: string;
  vital_type: string;
  value_primary: number | null;
  value_secondary: number | null;
  unit: string | null;
  measurement_date: string | null;
}

interface DiagnosisRow {
  id: string;
  name: string;
  diagnosis_code: string | null;
  code_system: string | null;
  diagnosis_date: string | null;
  mapping_method: string | null;
  needs_review: boolean;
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
    <div className="rounded-lg border overflow-x-auto">
      <Table>
        <TableHeader>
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
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Job Overview</CardTitle>
      </CardHeader>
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

  if (displayLayers.length === 0) {
    const isRunning = jobStatus === "processing" || jobStatus === "pending";
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Pipeline Layers</CardTitle>
        </CardHeader>
        <CardContent>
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
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Pipeline Layers</CardTitle>
      </CardHeader>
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
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Extracted Entities</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">No entities extracted.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Extracted Entities ({total})</CardTitle>
      </CardHeader>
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
                      <TableHead className="text-[11px]">Value</TableHead>
                      <TableHead className="text-[11px]">Unit</TableHead>
                      <TableHead className="text-[11px]">Ref</TableHead>
                      <TableHead className="text-[11px]">Canonical</TableHead>
                      <TableHead className="text-[11px]">Method</TableHead>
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
                          {lab.reference_min !== null && lab.reference_max !== null
                            ? `${lab.reference_min}–${lab.reference_max}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {lab.canonical_name ? (
                            <span className="text-muted-foreground">
                              {lab.canonical_name}
                              {lab.normalized_value !== null && (
                                <span className="font-mono ml-1">
                                  ({lab.normalized_value} {lab.canonical_unit})
                                </span>
                              )}
                            </span>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground font-mono">
                          {lab.mapping_method ?? "—"}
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
                      <TableHead className="text-[11px] text-end">Code</TableHead>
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
                        <TableCell className="text-xs text-end text-muted-foreground font-mono">
                          {med.medication_code ?? "—"}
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

// ─── Raw JSON Panel ──────────────────────────────────────────────────────────

function RawJsonPanel({ data }: { data: unknown }) {
  const [open, setOpen] = React.useState(false);

  return (
    <Card>
      <CardHeader
        className="pb-3 cursor-pointer select-none"
        onClick={() => setOpen(!open)}
      >
        <div className="flex items-center gap-2">
          {open ? (
            <IconChevronDown className="h-4 w-4" />
          ) : (
            <IconChevronRight className="h-4 w-4" />
          )}
          <CardTitle className="text-sm">Raw JSON</CardTitle>
        </div>
      </CardHeader>
      {open && (
        <CardContent className="pt-0">
          <pre className="text-[11px] font-mono bg-muted rounded-lg p-3 overflow-x-auto max-h-[500px] overflow-y-auto whitespace-pre-wrap break-all">
            {JSON.stringify(data, null, 2)}
          </pre>
        </CardContent>
      )}
    </Card>
  );
}

// ─── Job Detail ──────────────────────────────────────────────────────────────

function JobDetail({ job }: { job: ProcessingJob }) {
  const r = job.result;
  const layers = r?.layer_statuses ?? [];
  const [retrying, setRetrying] = React.useState(false);

  const handleReanalyze = async () => {
    if (!job.document_id) return;
    setRetrying(true);
    try {
      await retryDocumentProcessing(job.document_id);
    } catch {
      // polling will pick up the new job
    }
    setRetrying(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold truncate">
          {job.documents?.title ?? "Job Detail"}
        </h2>
        {job.document_id && (job.status === "completed" || job.status === "failed") && (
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
        )}
      </div>

      <JobOverview job={job} />

      <LayerTimeline layers={layers} outputs={r?.layer_outputs} currentLayer={r?.current_layer} jobStatus={job.status} documentId={job.document_id} />

      {job.error && <ErrorPanel error={job.error} />}

      <RawJsonPanel data={{ ...job, documents: undefined }} />
    </div>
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
        .order("created_at", { ascending: false })
        .limit(50);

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

      {/* Layout: list + entities (left) | job detail (right) */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <JobList jobs={jobs} selectedId={selectedId} onSelect={setSelectedId} />
          <EntityTables entities={entities} loading={entitiesLoading} />
        </div>

        <div className="space-y-4">
          {selectedJob ? (
            <JobDetail job={selectedJob} />
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                <IconFlask className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Select a job to view details</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

import { NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import { requireAdmin } from "@/lib/queries/admin";

/**
 * GET /api/ai/pipeline-stats
 * Aggregates pipeline monitoring data from Supabase + LiteLLM.
 * Admin-only (sandbox page).
 */
export async function GET() {
  const guard = await requireAdmin();
  if (guard) return guard;

  const admin = await createAdminClient();

  const LITELLM_URL = process.env.LITELLM_URL;
  if (!LITELLM_URL) return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
  const LITELLM_KEY = process.env.LITELLM_API_KEY ?? process.env.LITELLM_MASTER_KEY;
  if (!LITELLM_KEY) return NextResponse.json({ error: "Server configuration error" }, { status: 500 });

  const [
    jobStats,
    labStats,
    mappingStats,
    topCanonical,
    unmappedLabs,
    reviewLabs,
    recentJobs,
    litellmSpend,
    perDocStats,
    layerBreakdown,
    confidenceDistribution,
    visionVerifyImpact,
    ocrMethodDistribution,
    perJobLayerDetails,
    loincStats,
    categoryBreakdown,
    entityBreakdown,
    throughputTimeline,
  ] = await Promise.all([
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (admin as any).rpc("pipeline_job_stats").then((r: { data: unknown }) => r.data),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (admin as any).rpc("pipeline_lab_stats").then((r: { data: unknown }) => r.data),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (admin as any).rpc("pipeline_mapping_stats").then((r: { data: unknown }) => r.data),

    // Top canonical mappings
    admin
      .from("lab_results")
      .select("canonical_name")
      .not("canonical_name", "is", null)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const counts = new Map<string, number>();
        for (const row of r.data ?? []) {
          counts.set(row.canonical_name, (counts.get(row.canonical_name) ?? 0) + 1);
        }
        return [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 25)
          .map(([name, count]) => ({ canonical_name: name, count }));
      }),

    // Unmapped labs
    admin
      .from("lab_results")
      .select("test_name, value, unit, ai_notes, document_id")
      .is("canonical_name", null)
      .limit(50)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => r.data ?? []),

    // Needs review labs
    admin
      .from("lab_results")
      .select("test_name, value, unit, canonical_name, ai_notes, document_id, extraction_confidence, mapping_method")
      .eq("needs_review", true)
      .limit(50)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => r.data ?? []),

    // Recent jobs with full result
    admin
      .from("processing_jobs")
      .select("id, status, created_at, started_at, completed_at, result, error, document_id, documents(title)")
      .eq("job_type", "ocr")
      .order("created_at", { ascending: false })
      .limit(200)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => r.data ?? []),

    // LiteLLM spend logs (last 1000)
    fetchLitellmSpend(LITELLM_URL, LITELLM_KEY),

    // Per-document lab counts + entity counts
    admin
      .from("lab_results")
      .select("document_id, canonical_name, mapping_method, extraction_confidence, needs_review, is_abnormal, documents(title)")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const docs = new Map<string, {
          title: string; labs: number; mapped: number; unmapped: number;
          needs_review: number; abnormal: number; avg_confidence: number;
          confidences: number[]; methods: Record<string, number>;
        }>();
        for (const row of r.data ?? []) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = row as any;
          const docId = r.document_id;
          const existing = docs.get(docId) ?? {
            title: r.documents?.title ?? docId.slice(0, 8),
            labs: 0, mapped: 0, unmapped: 0, needs_review: 0, abnormal: 0,
            avg_confidence: 0, confidences: [] as number[], methods: {} as Record<string, number>,
          };
          existing.labs++;
          if (r.canonical_name) existing.mapped++; else existing.unmapped++;
          if (r.needs_review) existing.needs_review++;
          if (r.is_abnormal) existing.abnormal++;
          if (r.extraction_confidence != null) existing.confidences.push(r.extraction_confidence);
          const method = (r.mapping_method ?? "unmapped") as string;
          existing.methods[method] = (existing.methods[method] ?? 0) + 1;
          docs.set(docId, existing);
        }
        return [...docs.entries()]
          .map(([id, d]) => ({
            document_id: id, title: d.title, lab_count: d.labs,
            mapped: d.mapped, unmapped: d.unmapped,
            needs_review: d.needs_review, abnormal: d.abnormal,
            avg_confidence: d.confidences.length > 0
              ? d.confidences.reduce((a, b) => a + b, 0) / d.confidences.length : 0,
            methods: d.methods,
          }))
          .sort((a, b) => b.lab_count - a.lab_count);
      }),

    // Layer timing breakdown from recent jobs
    admin
      .from("processing_jobs")
      .select("result")
      .eq("job_type", "ocr")
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(200)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const timings = new Map<string, number[]>();
        for (const job of r.data ?? []) {
          const layers = job.result?.layer_statuses as { name: string; duration_ms: number; status: string }[] | undefined;
          if (!layers) continue;
          for (const layer of layers) {
            if (layer.duration_ms > 0) {
              const existing = timings.get(layer.name) ?? [];
              existing.push(layer.duration_ms);
              timings.set(layer.name, existing);
            }
          }
        }
        return [...timings.entries()].map(([name, durations]) => ({
          name,
          avg: Math.round(durations.reduce((a, b) => a + b, 0) / durations.length),
          min: Math.min(...durations),
          max: Math.max(...durations),
          p50: percentile(durations, 50),
          p95: percentile(durations, 95),
          p99: percentile(durations, 99),
          count: durations.length,
          total: durations.reduce((a, b) => a + b, 0),
          stddev: stddev(durations),
        })).sort((a, b) => b.avg - a.avg);
      }),

    // Confidence distribution
    admin
      .from("lab_results")
      .select("extraction_confidence")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const buckets = new Map<string, number>();
        for (const row of r.data ?? []) {
          const conf = row.extraction_confidence as number | null;
          if (conf == null) continue;
          const bucket = `${(Math.floor(conf * 10) / 10).toFixed(1)}`;
          buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
        }
        return [...buckets.entries()]
          .sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]))
          .map(([bucket, count]) => ({ confidence: bucket, count }));
      }),

    // Vision verify impact analysis
    admin
      .from("lab_results")
      .select("ai_notes")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        let confirmed = 0;
        let visionAdded = 0;
        let notConfirmed = 0;
        let valueDisagree = 0;
        let refFromVision = 0;
        let unitFromVision = 0;
        let abnormalFromVision = 0;

        for (const row of r.data ?? []) {
          const notes = (row.ai_notes ?? "") as string;
          if (notes.includes("Confirmed by vision")) confirmed++;
          if (notes.includes("Added by vision")) visionAdded++;
          if (notes.includes("Not confirmed by vision")) notConfirmed++;
          if (notes.includes("Vision disagrees")) valueDisagree++;
          if (notes.includes("from vision") && notes.includes("Ref")) refFromVision++;
          if (notes.includes("Unit") && notes.includes("from vision")) unitFromVision++;
          if (notes.includes("Abnormal flag detected by vision")) abnormalFromVision++;
        }

        return {
          confirmed,
          vision_added: visionAdded,
          not_confirmed: notConfirmed,
          value_disagree: valueDisagree,
          ref_from_vision: refFromVision,
          unit_from_vision: unitFromVision,
          abnormal_from_vision: abnormalFromVision,
        };
      }),

    // OCR method distribution
    admin
      .from("processing_jobs")
      .select("result")
      .eq("job_type", "ocr")
      .eq("status", "completed")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const methods = new Map<string, { count: number; avg_pages: number; pages: number[] }>();
        for (const job of r.data ?? []) {
          const ocrMethod = (job.result?.ocr_method ?? job.result?.input_method ?? "unknown") as string;
          const ocrOutput = job.result?.layer_outputs?.ocr;
          const pages = ocrOutput?.num_pages ?? 0;
          const existing = methods.get(ocrMethod) ?? { count: 0, avg_pages: 0, pages: [] };
          existing.count++;
          existing.pages.push(pages);
          methods.set(ocrMethod, existing);
        }
        return [...methods.entries()].map(([method, data]) => ({
          method,
          count: data.count,
          avg_pages: data.pages.length > 0
            ? Math.round(data.pages.reduce((a, b) => a + b, 0) / data.pages.length * 10) / 10
            : 0,
          total_pages: data.pages.reduce((a, b) => a + b, 0),
        })).sort((a, b) => b.count - a.count);
      }),

    // Per-job layer breakdown (for waterfall chart data)
    admin
      .from("processing_jobs")
      .select("id, result, started_at, completed_at, document_id, documents(title)")
      .eq("job_type", "ocr")
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(50)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        return (r.data ?? []).map((job: Record<string, unknown>) => {
          const result = job.result as Record<string, unknown> | null;
          const layers = (result?.layer_statuses ?? []) as { name: string; duration_ms: number; status: string }[];
          const totalMs = job.started_at && job.completed_at
            ? new Date(job.completed_at as string).getTime() - new Date(job.started_at as string).getTime()
            : layers.reduce((a, l) => a + l.duration_ms, 0);
          return {
            id: (job.id as string).slice(0, 8),
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            title: (job as any).documents?.title ?? (job.id as string).slice(0, 8),
            total_ms: totalMs,
            labs: result?.lab_results ?? 0,
            meds: result?.medications ?? 0,
            vitals: result?.vital_signs ?? 0,
            diagnoses: result?.diagnoses ?? 0,
            needs_review: result?.needs_review ?? 0,
            ocr_method: result?.ocr_method ?? result?.input_method ?? "unknown",
            layers: layers.map(l => ({ name: l.name, ms: l.duration_ms, status: l.status })),
          };
        });
      }),

    // LOINC coverage + top codes + category breakdown
    admin
      .from("lab_results")
      .select("test_code, canonical_name, mapping_method")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const rows = (r.data ?? []) as { test_code: string | null; canonical_name: string | null; mapping_method: string | null }[];
        const total = rows.length;
        const withLoinc = rows.filter(r => r.test_code).length;
        const withoutLoinc = total - withLoinc;

        // Top LOINC codes
        const codeCounts = new Map<string, { canonical_name: string; count: number }>();
        for (const row of rows) {
          if (!row.test_code) continue;
          const existing = codeCounts.get(row.test_code);
          if (existing) {
            existing.count++;
          } else {
            codeCounts.set(row.test_code, { canonical_name: row.canonical_name ?? row.test_code, count: 1 });
          }
        }
        const topCodes = [...codeCounts.entries()]
          .sort((a, b) => b[1].count - a[1].count)
          .map(([code, data]) => ({ code, canonical_name: data.canonical_name, count: data.count }));

        // Mapping method breakdown for LOINC vs non-LOINC
        const loincByMethod = new Map<string, number>();
        const customByMethod = new Map<string, number>();
        for (const row of rows) {
          const method = row.mapping_method ?? "unmapped";
          if (row.test_code) {
            loincByMethod.set(method, (loincByMethod.get(method) ?? 0) + 1);
          } else {
            customByMethod.set(method, (customByMethod.get(method) ?? 0) + 1);
          }
        }

        return {
          total,
          with_loinc: withLoinc,
          without_loinc: withoutLoinc,
          loinc_rate: total > 0 ? withLoinc / total : 0,
          top_codes: topCodes,
          loinc_by_method: Object.fromEntries(loincByMethod),
          custom_by_method: Object.fromEntries(customByMethod),
        };
      }),

    // Category breakdown from canonical_concepts
    admin
      .from("canonical_concepts")
      .select("category, code_system, concept_type")
      .eq("concept_type", "lab_test")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const rows = (r.data ?? []) as { category: string | null; code_system: string | null }[];
        const categories = new Map<string, { total: number; loinc: number; custom: number }>();
        for (const row of rows) {
          const cat = row.category ?? "uncategorized";
          const existing = categories.get(cat) ?? { total: 0, loinc: 0, custom: 0 };
          existing.total++;
          if (row.code_system === "LOINC") existing.loinc++; else existing.custom++;
          categories.set(cat, existing);
        }
        return [...categories.entries()]
          .sort((a, b) => b[1].total - a[1].total)
          .map(([category, data]) => ({ category, ...data }));
      }),

    // Entity counts by type
    Promise.all([
      admin.from("lab_results").select("id", { count: "exact", head: true }),
      admin.from("medications").select("id", { count: "exact", head: true }),
      admin.from("vital_signs").select("id", { count: "exact", head: true }),
      admin.from("diagnoses").select("id", { count: "exact", head: true }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ]).then(([labs, meds, vitals, diags]: any[]) => ({
      lab_results: labs.count ?? 0,
      medications: meds.count ?? 0,
      vital_signs: vitals.count ?? 0,
      diagnoses: diags.count ?? 0,
      total: (labs.count ?? 0) + (meds.count ?? 0) + (vitals.count ?? 0) + (diags.count ?? 0),
    })),

    // Throughput timeline (jobs per hour over last 24h)
    admin
      .from("processing_jobs")
      .select("created_at, status, started_at, completed_at")
      .eq("job_type", "ocr")
      .order("created_at", { ascending: true })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r: any) => {
        const byHour = new Map<string, { total: number; completed: number; failed: number; avg_duration: number; durations: number[] }>();
        for (const job of r.data ?? []) {
          const hour = new Date(job.created_at).toISOString().slice(0, 13) + ":00";
          const existing = byHour.get(hour) ?? { total: 0, completed: 0, failed: 0, avg_duration: 0, durations: [] };
          existing.total++;
          if (job.status === "completed") existing.completed++;
          if (job.status === "failed") existing.failed++;
          if (job.started_at && job.completed_at) {
            existing.durations.push(new Date(job.completed_at).getTime() - new Date(job.started_at).getTime());
          }
          byHour.set(hour, existing);
        }
        return [...byHour.entries()].map(([hour, data]) => ({
          hour,
          ...data,
          avg_duration: data.durations.length > 0
            ? Math.round(data.durations.reduce((a, b) => a + b, 0) / data.durations.length)
            : 0,
          durations: undefined,
        }));
      }),
  ]);

  return NextResponse.json({
    jobStats: jobStats ?? {},
    labStats: labStats ?? {},
    mappingStats: mappingStats ?? [],
    topCanonical,
    unmappedLabs,
    reviewLabs,
    recentJobs,
    litellmSpend,
    perDocStats,
    layerBreakdown,
    confidenceDistribution,
    visionVerifyImpact,
    ocrMethodDistribution,
    perJobLayerDetails,
    loincStats,
    categoryBreakdown,
    entityBreakdown,
    throughputTimeline,
  });
}

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)] ?? 0;
}

function stddev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
  return Math.round(Math.sqrt(variance));
}

interface SpendLog {
  model: string;
  model_group: string;
  call_type: string;
  spend: number;
  total_tokens: number;
  prompt_tokens: number;
  completion_tokens: number;
  startTime: string;
  endTime: string;
  status: string;
  end_user: string;
  cache_hit: string;
}

async function fetchLitellmSpend(baseUrl: string, apiKey: string) {
  try {
    const res = await fetch(`${baseUrl}/spend/logs?limit=1000`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
    });
    if (!res.ok) return { logs: [], summary: {}, modelBreakdown: [], callTypeBreakdown: [], hourlySpend: [] };
    const logs = (await res.json()) as SpendLog[];

    // Aggregate by model
    const byModel = new Map<string, {
      requests: number;
      total_tokens: number;
      prompt_tokens: number;
      completion_tokens: number;
      total_spend: number;
      latencies: number[];
    }>();

    // Aggregate by call_type
    const byCallType = new Map<string, { count: number; tokens: number; spend: number }>();

    // Aggregate by hour
    const byHour = new Map<string, { requests: number; spend: number; tokens: number }>();

    for (const log of logs) {
      if (!log.model) continue;
      const key = log.model_group || log.model;

      // By model
      const existing = byModel.get(key) ?? {
        requests: 0, total_tokens: 0, prompt_tokens: 0,
        completion_tokens: 0, total_spend: 0, latencies: [],
      };
      existing.requests++;
      existing.total_tokens += log.total_tokens ?? 0;
      existing.prompt_tokens += log.prompt_tokens ?? 0;
      existing.completion_tokens += log.completion_tokens ?? 0;
      existing.total_spend += log.spend ?? 0;
      if (log.startTime && log.endTime) {
        const latency = new Date(log.endTime).getTime() - new Date(log.startTime).getTime();
        existing.latencies.push(latency);
      }
      byModel.set(key, existing);

      // By call type
      const ct = byCallType.get(log.call_type) ?? { count: 0, tokens: 0, spend: 0 };
      ct.count++;
      ct.tokens += log.total_tokens ?? 0;
      ct.spend += log.spend ?? 0;
      byCallType.set(log.call_type, ct);

      // By hour
      if (log.startTime) {
        const hour = new Date(log.startTime).toISOString().slice(0, 13) + ":00";
        const h = byHour.get(hour) ?? { requests: 0, spend: 0, tokens: 0 };
        h.requests++;
        h.spend += log.spend ?? 0;
        h.tokens += log.total_tokens ?? 0;
        byHour.set(hour, h);
      }
    }

    const modelBreakdown = [...byModel.entries()].map(([model, data]) => ({
      model,
      ...data,
      avg_latency_ms: data.latencies.length > 0
        ? Math.round(data.latencies.reduce((a, b) => a + b, 0) / data.latencies.length)
        : 0,
      p50_latency_ms: data.latencies.length > 0 ? percentile(data.latencies, 50) : 0,
      p95_latency_ms: data.latencies.length > 0 ? percentile(data.latencies, 95) : 0,
      p99_latency_ms: data.latencies.length > 0 ? percentile(data.latencies, 99) : 0,
      min_latency_ms: data.latencies.length > 0 ? Math.min(...data.latencies) : 0,
      max_latency_ms: data.latencies.length > 0 ? Math.max(...data.latencies) : 0,
      latencies: undefined,
    })).sort((a, b) => b.total_spend - a.total_spend);

    const callTypeBreakdown = [...byCallType.entries()].map(([type, data]) => ({
      call_type: type, ...data,
    })).sort((a, b) => b.count - a.count);

    const hourlySpend = [...byHour.entries()]
      .map(([hour, data]) => ({ hour, ...data }))
      .sort((a, b) => a.hour.localeCompare(b.hour));

    // Total spend
    const totalSpend = logs.reduce((acc, l) => acc + (l.spend ?? 0), 0);
    const totalTokens = logs.reduce((acc, l) => acc + (l.total_tokens ?? 0), 0);
    const totalRequests = logs.filter(l => l.model).length;
    const cacheHits = logs.filter(l => l.cache_hit === "True").length;
    const errorCount = logs.filter(l => l.status !== "success").length;

    return {
      logs: logs.slice(0, 100).map(l => ({
        model: l.model_group || l.model,
        call_type: l.call_type,
        tokens: l.total_tokens,
        prompt_tokens: l.prompt_tokens,
        completion_tokens: l.completion_tokens,
        spend: l.spend,
        latency_ms: l.startTime && l.endTime
          ? new Date(l.endTime).getTime() - new Date(l.startTime).getTime()
          : 0,
        time: l.startTime,
        status: l.status,
        cache_hit: l.cache_hit === "True",
        end_user: l.end_user,
      })),
      summary: {
        total_spend: totalSpend,
        total_tokens: totalTokens,
        total_requests: totalRequests,
        cache_hits: cacheHits,
        cache_hit_rate: totalRequests > 0 ? cacheHits / totalRequests : 0,
        avg_cost_per_request: totalRequests > 0 ? totalSpend / totalRequests : 0,
        error_count: errorCount,
        error_rate: totalRequests > 0 ? errorCount / totalRequests : 0,
      },
      modelBreakdown,
      callTypeBreakdown,
      hourlySpend,
    };
  } catch (e) {
    console.error("Failed to fetch LiteLLM spend:", e);
    return { logs: [], summary: {}, modelBreakdown: [], callTypeBreakdown: [], hourlySpend: [] };
  }
}

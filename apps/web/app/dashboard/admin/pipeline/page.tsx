"use client";

import { useEffect, useState } from "react";

export default function AdminPipeline() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/ai/pipeline-stats")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64 text-muted-foreground">Loading...</div>;
  if (!data) return <div className="text-muted-foreground">Failed to load pipeline stats</div>;

  const jobs = data.jobStats;
  const layers = data.layerTiming || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Pipeline Monitor</h1>
        {process.env.NEXT_PUBLIC_PREFECT_DASHBOARD_URL && (
          <a href={process.env.NEXT_PUBLIC_PREFECT_DASHBOARD_URL} target="_blank" rel="noopener noreferrer"
            className="rounded-md border px-3 py-1.5 text-xs hover:bg-muted transition-colors">
            Open Prefect Dashboard
          </a>
        )}
      </div>

      {/* Job stats */}
      {jobs && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Total", value: jobs.total },
            { label: "Completed", value: jobs.completed },
            { label: "Failed", value: jobs.failed },
            { label: "Processing", value: jobs.processing },
            { label: "Pending", value: jobs.pending },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-lg font-semibold">{s.value ?? 0}</p>
            </div>
          ))}
        </div>
      )}

      {/* Layer timing */}
      {layers.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-3">Layer Timing (seconds)</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-2">Layer</th>
                <th className="p-2">Avg</th>
                <th className="p-2">P50</th>
                <th className="p-2">P95</th>
                <th className="p-2">P99</th>
                <th className="p-2">Count</th>
              </tr>
            </thead>
            <tbody>
              {layers.map((l: any) => (
                <tr key={l.layer} className="border-b">
                  <td className="p-2 font-medium">{l.layer}</td>
                  <td className="p-2">{l.avg?.toFixed(2) ?? "—"}</td>
                  <td className="p-2">{l.p50?.toFixed(2) ?? "—"}</td>
                  <td className="p-2">{l.p95?.toFixed(2) ?? "—"}</td>
                  <td className="p-2">{l.p99?.toFixed(2) ?? "—"}</td>
                  <td className="p-2 text-muted-foreground">{l.count ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Recent failed jobs */}
      {data.recentFailed?.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-3">Recent Failures</h2>
          <div className="space-y-2">
            {data.recentFailed.slice(0, 10).map((j: any) => (
              <div key={j.id} className="rounded-lg border border-destructive/30 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="font-mono">{j.document_id?.slice(0, 8)}...</span>
                  <span className="text-muted-foreground">{new Date(j.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-destructive">{j.error || "Unknown error"}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

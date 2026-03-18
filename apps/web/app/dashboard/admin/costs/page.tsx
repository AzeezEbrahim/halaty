"use client";

import { useEffect, useState } from "react";

export default function AdminCosts() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/costs").then(r => r.json()).then(setData).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64 text-muted-foreground">Loading...</div>;

  const byOp = data?.transactions?.byOperation || {};
  const topSpenders = data?.transactions?.topSpenders || [];
  const spendLogs = data?.spendLogs || [];

  // Aggregate LiteLLM spend by model
  const byModel: Record<string, { calls: number; spend: number; tokens: number }> = {};
  for (const log of spendLogs) {
    const model = log.model || "unknown";
    if (!byModel[model]) byModel[model] = { calls: 0, spend: 0, tokens: 0 };
    byModel[model].calls++;
    byModel[model].spend += log.spend || 0;
    byModel[model].tokens += (log.completion_tokens || 0) + (log.prompt_tokens || 0);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Cost Tracking</h1>

      {/* Credit usage by operation */}
      <div>
        <h2 className="text-sm font-semibold mb-3">Credits Used This Month (by operation)</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Object.entries(byOp).map(([op, credits]) => (
            <div key={op} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{op}</p>
              <p className="text-lg font-semibold">{credits as number}</p>
            </div>
          ))}
          {Object.keys(byOp).length === 0 && (
            <div className="col-span-4 text-sm text-muted-foreground">No credit usage this month</div>
          )}
        </div>
      </div>

      {/* LiteLLM model costs */}
      <div>
        <h2 className="text-sm font-semibold mb-3">LiteLLM Spend (by model)</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="p-2">Model</th>
              <th className="p-2">Calls</th>
              <th className="p-2">Tokens</th>
              <th className="p-2">Spend ($)</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(byModel).sort(([,a], [,b]) => b.spend - a.spend).map(([model, stats]) => (
              <tr key={model} className="border-b">
                <td className="p-2 font-mono text-xs">{model}</td>
                <td className="p-2">{stats.calls}</td>
                <td className="p-2">{stats.tokens.toLocaleString()}</td>
                <td className="p-2 font-medium">${stats.spend.toFixed(4)}</td>
              </tr>
            ))}
            {Object.keys(byModel).length === 0 && (
              <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">No LiteLLM spend logs</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Top spenders */}
      <div>
        <h2 className="text-sm font-semibold mb-3">Top Users by Credit Usage</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="p-2">Email</th>
              <th className="p-2">Credits Used</th>
            </tr>
          </thead>
          <tbody>
            {topSpenders.map((s: any) => (
              <tr key={s.userId} className="border-b">
                <td className="p-2 font-mono text-xs">{s.email}</td>
                <td className="p-2 font-medium">{s.credits}</td>
              </tr>
            ))}
            {topSpenders.length === 0 && (
              <tr><td colSpan={2} className="p-4 text-center text-muted-foreground">No usage data</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

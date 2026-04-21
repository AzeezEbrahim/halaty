"use client";

import { useEffect, useState } from "react";

interface Stats {
  users: { total: number; tiers: { free: number; basic: number; family: number } };
  credits: { usedThisMonth: number };
  documents: { today: number; week: number; total: number };
  voice: { sessionsToday: number };
  jobs: { active: number };
}

interface Service {
  name: string;
  status: "healthy" | "unhealthy" | "unknown";
  latencyMs: number;
  detail?: string;
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold mt-1">{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
    </div>
  );
}

function HealthDot({ status }: { status: Service["status"] }) {
  const color = status === "healthy" ? "bg-green-500" : status === "unhealthy" ? "bg-red-500" : "bg-yellow-500";
  return <span className={`inline-block h-2 w-2 rounded-full ${color}`} />;
}

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [health, setHealth] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/stats").then(r => r.json()).catch(() => null),
      fetch("/api/admin/health").then(r => r.json()).catch(() => ({ services: [] })),
    ]).then(([s, h]) => {
      setStats(s);
      setHealth(h.services || []);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Admin Overview</h1>

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total Users" value={stats?.users.total ?? 0} />
        <StatCard label="Free / Basic / Family" value={`${stats?.users.tiers?.free ?? 0} / ${stats?.users.tiers?.basic ?? 0} / ${stats?.users.tiers?.family ?? 0}`} />
        <StatCard label="AI Credits (this month)" value={stats?.credits.usedThisMonth ?? 0} />
        <StatCard label="Active Jobs" value={stats?.jobs.active ?? 0} />
        <StatCard label="Docs Today" value={stats?.documents.today ?? 0} />
        <StatCard label="Docs This Week" value={stats?.documents.week ?? 0} />
        <StatCard label="Total Documents" value={stats?.documents.total ?? 0} />
        <StatCard label="Voice Sessions Today" value={stats?.voice.sessionsToday ?? 0} sub="credits used on voice" />
      </div>

      {/* Service Health */}
      <div>
        <h2 className="text-sm font-semibold mb-3">Service Health</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {health.map((s) => (
            <div key={s.name} className="flex items-center gap-2 rounded-lg border p-3">
              <HealthDot status={s.status} />
              <div>
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  {s.status === "healthy" ? `${s.latencyMs}ms` : s.detail || "down"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

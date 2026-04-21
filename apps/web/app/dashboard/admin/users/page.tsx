"use client";

import { useEffect, useState, useCallback } from "react";

interface User {
  id: string;
  email: string;
  created_at: string;
  subscriptions: { tier: string; status: string } | null;
  ai_credits: { credits_remaining: number; credits_monthly_allocation: number } | null;
  profiles: { id: string; first_name: string; last_name: string }[];
}

export default function AdminUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);

  const fetchUsers = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: "25", search });
    fetch(`/api/admin/users?${params}`)
      .then((r) => r.json())
      .then((d) => { setUsers(d.users || []); setTotal(d.total || 0); setLoading(false); })
      .catch(() => setLoading(false));
  }, [page, search]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const loadDetail = (userId: string) => {
    setSelected(userId);
    fetch(`/api/admin/users/${userId}`).then(r => r.json()).then(setDetail);
  };

  const updateUser = async (userId: string, payload: any) => {
    await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    fetchUsers();
    if (selected === userId) loadDetail(userId);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Users ({total})</h1>
        <input
          type="text"
          placeholder="Search by email..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="rounded-md border px-3 py-1.5 text-sm w-64 bg-background"
        />
      </div>

      <div className="flex gap-4">
        {/* User table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="p-2">Email</th>
                <th className="p-2">Tier</th>
                <th className="p-2">Credits</th>
                <th className="p-2">Profiles</th>
                <th className="p-2">Joined</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">Loading...</td></tr>
              ) : users.map((u) => (
                <tr
                  key={u.id}
                  className={`border-b hover:bg-muted/50 cursor-pointer ${selected === u.id ? "bg-muted/50" : ""}`}
                  onClick={() => loadDetail(u.id)}
                >
                  <td className="p-2 font-mono text-xs">{u.email}</td>
                  <td className="p-2">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      u.subscriptions?.tier === "family" ? "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200" :
                      u.subscriptions?.tier === "basic" ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" :
                      "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                    }`}>
                      {u.subscriptions?.tier || "free"}
                    </span>
                  </td>
                  <td className="p-2 text-xs">
                    {u.ai_credits ? `${u.ai_credits.credits_remaining}/${u.ai_credits.credits_monthly_allocation}` : "—"}
                  </td>
                  <td className="p-2 text-xs">{u.profiles?.length || 0}</td>
                  <td className="p-2 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</td>
                  <td className="p-2">
                    <select
                      className="rounded border px-1.5 py-0.5 text-xs bg-background"
                      value={u.subscriptions?.tier || "free"}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => updateUser(u.id, { subscription: { tier: e.target.value } })}
                    >
                      <option value="free">Free</option>
                      <option value="basic">Basic</option>
                      <option value="family">Family</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
            <span>Page {page} of {Math.ceil(total / 25) || 1}</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="rounded border px-2 py-1 disabled:opacity-50">Prev</button>
              <button disabled={page * 25 >= total} onClick={() => setPage(p => p + 1)} className="rounded border px-2 py-1 disabled:opacity-50">Next</button>
            </div>
          </div>
        </div>

        {/* Detail panel */}
        {detail && (
          <div className="w-80 shrink-0 rounded-lg border p-4 text-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{detail.user?.email}</h3>
              <button onClick={() => { setSelected(null); setDetail(null); }} className="text-xs text-muted-foreground hover:text-foreground">Close</button>
            </div>
            <div className="space-y-2 text-xs">
              <p><span className="text-muted-foreground">ID:</span> <span className="font-mono">{detail.user?.id}</span></p>
              <p><span className="text-muted-foreground">Tier:</span> {detail.subscription?.tier || "free"}</p>
              <p><span className="text-muted-foreground">Status:</span> {detail.subscription?.status || "—"}</p>
              <p><span className="text-muted-foreground">Credits:</span> {detail.credits?.credits_remaining}/{detail.credits?.credits_monthly_allocation}</p>
              <p><span className="text-muted-foreground">Documents:</span> {detail.docCount}</p>
              <p><span className="text-muted-foreground">Profiles:</span> {detail.profiles?.length}</p>
            </div>
            <div>
              <p className="text-xs font-medium mb-1">Recent Credit Transactions</p>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {detail.transactions?.slice(0, 20).map((t: any) => (
                  <div key={t.id} className="flex justify-between text-[11px] text-muted-foreground">
                    <span>{t.operation} ({t.credits_used})</span>
                    <span>{new Date(t.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-2 border-t">
              <button
                onClick={() => updateUser(detail.user.id, { credits: { credits_remaining: detail.credits?.credits_monthly_allocation || 20 } })}
                className="rounded bg-foreground text-background px-3 py-1 text-xs hover:opacity-90"
              >
                Reset Credits
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

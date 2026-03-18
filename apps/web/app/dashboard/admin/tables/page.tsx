"use client";

import { useEffect, useState, useCallback } from "react";

const DEFAULT_TABLE = "users";

export default function AdminTables() {
  const [table, setTable] = useState(DEFAULT_TABLE);
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [allowedTables, setAllowedTables] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchCol, setSearchCol] = useState("");
  const [editingCell, setEditingCell] = useState<{ rowId: string; col: string } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: "25", search, searchCol });
    fetch(`/api/admin/tables/${table}?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setRows(d.rows || []);
        setTotal(d.total || 0);
        if (d.allowedTables) setAllowedTables(d.allowedTables);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [table, page, search, searchCol]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const startEdit = (rowId: string, col: string, value: any) => {
    setEditingCell({ rowId, col });
    setEditValue(typeof value === "object" ? JSON.stringify(value) : String(value ?? ""));
  };

  const saveEdit = async () => {
    if (!editingCell) return;
    setSaving(true);
    let parsedValue: any = editValue;
    try { parsedValue = JSON.parse(editValue); } catch { /* keep as string */ }

    await fetch(`/api/admin/tables/${table}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editingCell.rowId, updates: { [editingCell.col]: parsedValue } }),
    });
    setEditingCell(null);
    setSaving(false);
    fetchData();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">Tables</h1>
        <select
          value={table}
          onChange={(e) => { setTable(e.target.value); setPage(1); setSearch(""); }}
          className="rounded-md border px-2 py-1 text-sm bg-background"
        >
          {allowedTables.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">{total} rows</span>
      </div>

      {/* Search */}
      <div className="flex gap-2">
        <select
          value={searchCol}
          onChange={(e) => setSearchCol(e.target.value)}
          className="rounded-md border px-2 py-1 text-xs bg-background w-36"
        >
          <option value="">Column...</option>
          {columns.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input
          type="text"
          placeholder="Search..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="rounded-md border px-3 py-1 text-xs bg-background flex-1 max-w-xs"
        />
      </div>

      {/* Table */}
      <div className="overflow-auto max-h-[calc(100vh-280px)] border rounded-lg">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted">
            <tr>
              {columns.map((c) => (
                <th key={c} className="p-2 text-left font-medium text-muted-foreground whitespace-nowrap border-b">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={columns.length || 1} className="p-4 text-center text-muted-foreground">Loading...</td></tr>
            ) : rows.map((row) => (
              <tr key={row.id} className="border-b hover:bg-muted/30">
                {columns.map((col) => {
                  const isEditing = editingCell?.rowId === row.id && editingCell?.col === col;
                  const val = row[col];
                  const display = typeof val === "object" && val !== null ? JSON.stringify(val).slice(0, 60) : String(val ?? "");

                  return (
                    <td key={col} className="p-2 max-w-[200px] truncate whitespace-nowrap">
                      {isEditing ? (
                        <div className="flex gap-1">
                          <input
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") saveEdit(); if (e.key === "Escape") setEditingCell(null); }}
                            className="rounded border px-1 py-0.5 text-xs bg-background w-full"
                            autoFocus
                          />
                          <button onClick={saveEdit} disabled={saving} className="text-green-600 text-[10px]">
                            {saving ? "..." : "Save"}
                          </button>
                        </div>
                      ) : (
                        <span
                          className="cursor-pointer hover:underline"
                          onDoubleClick={() => col !== "id" && col !== "created_at" && startEdit(row.id, col, val)}
                          title={String(val ?? "")}
                        >
                          {display || <span className="text-muted-foreground/50">null</span>}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Page {page} of {Math.ceil(total / 25) || 1}</span>
        <div className="flex gap-2">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="rounded border px-2 py-1 disabled:opacity-50">Prev</button>
          <button disabled={page * 25 >= total} onClick={() => setPage(p => p + 1)} className="rounded border px-2 py-1 disabled:opacity-50">Next</button>
        </div>
      </div>

      <p className="text-[10px] text-muted-foreground">Double-click a cell to edit. Press Enter to save, Escape to cancel.</p>
    </div>
  );
}

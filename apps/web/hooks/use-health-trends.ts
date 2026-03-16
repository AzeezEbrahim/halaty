"use client";

import * as React from "react";
import { createBrowserClient } from "@workspace/supabase/client";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ProfileLabResult {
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
  document_date: string | null;
  needs_review: boolean | null;
  verified_by_user: boolean | null;
  ai_notes: string | null;
}

export interface ProfileVitalResult {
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

// ─── Hooks ───────────────────────────────────────────────────────────────────

export function useProfileLabTrends(profileId: string | null, _version?: number): {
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("lab_results")
      .select("id, test_name, canonical_name, value, normalized_value, unit, canonical_unit, reference_min, reference_max, original_reference_min, original_reference_max, is_abnormal, mapping_method, test_code, test_date, document_id, needs_review, verified_by_user, ai_notes, documents(title, document_date, created_at)")
      .eq("profile_id", profileId)
      .order("test_date", { ascending: true })
      .then(({ data }: { data: unknown[] | null }) => {
        if (cancelled) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data ?? []).map((r: any) => ({
          ...r,
          document_title: r.documents?.title ?? null,
          document_date: r.documents?.document_date ?? r.documents?.created_at?.slice(0, 10) ?? null,
          documents: undefined,
        })) as ProfileLabResult[];
        setLabs(mapped);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [profileId, _version]);

  return { labs, loading };
}

export function useProfileVitalTrends(profileId: string | null, _version?: number): {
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
  }, [profileId, _version]);

  return { vitals, loading };
}

// ─── Profile Medications Hook ────────────────────────────────────────────────

export interface ProfileMedication {
  id: string;
  name: string;
  dosage_amount: number | null;
  dosage_unit: string | null;
  frequency_count: number | null;
  frequency_unit: string | null;
  medication_code: string | null;
  document_id: string;
  document_title: string | null;
  document_date: string | null;
}

export function useProfileMedications(profileId: string | null, _version?: number): {
  medications: ProfileMedication[];
  loading: boolean;
} {
  const [medications, setMedications] = React.useState<ProfileMedication[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!profileId) {
      setMedications([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const supabase = createBrowserClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("medications")
      .select("id, name, dosage_amount, dosage_unit, frequency_count, frequency_unit, medication_code, source_document_id, documents!medications_source_document_id_fkey(title, document_date, created_at)")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .then(({ data }: { data: unknown[] | null }) => {
        if (cancelled) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data ?? []).map((r: any) => ({
          ...r,
          document_id: r.source_document_id,
          document_title: r.documents?.title ?? null,
          document_date: r.documents?.document_date ?? r.documents?.created_at?.slice(0, 10) ?? null,
          documents: undefined,
          source_document_id: undefined,
        })) as ProfileMedication[];
        setMedications(mapped);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [profileId, _version]);

  return { medications, loading };
}

// ─── Profile Vital Signs Hook (for entity table) ────────────────────────────

export interface ProfileVitalSign {
  id: string;
  vital_type: string;
  value_primary: number;
  value_secondary: number | null;
  unit: string;
  measurement_date: string | null;
  document_id: string;
  document_title: string | null;
  document_date: string | null;
}

export function useProfileVitalSigns(profileId: string | null, _version?: number): {
  vitalSigns: ProfileVitalSign[];
  loading: boolean;
} {
  const [vitalSigns, setVitalSigns] = React.useState<ProfileVitalSign[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!profileId) {
      setVitalSigns([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const supabase = createBrowserClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("vital_signs")
      .select("id, vital_type, value_primary, value_secondary, unit, measurement_date, document_id, documents(title, document_date, created_at)")
      .eq("profile_id", profileId)
      .order("measurement_date", { ascending: false })
      .then(({ data }: { data: unknown[] | null }) => {
        if (cancelled) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data ?? []).map((r: any) => ({
          ...r,
          document_title: r.documents?.title ?? null,
          document_date: r.documents?.document_date ?? r.documents?.created_at?.slice(0, 10) ?? null,
          documents: undefined,
        })) as ProfileVitalSign[];
        setVitalSigns(mapped);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [profileId, _version]);

  return { vitalSigns, loading };
}

// ─── Profile Diagnoses Hook ──────────────────────────────────────────────────

export interface ProfileDiagnosis {
  id: string;
  name: string;
  diagnosis_code: string | null;
  code_system: string | null;
  diagnosis_date: string | null;
  mapping_method: string | null;
  needs_review: boolean | null;
  document_id: string;
  document_title: string | null;
  document_date: string | null;
}

export function useProfileDiagnoses(profileId: string | null, _version?: number): {
  diagnoses: ProfileDiagnosis[];
  loading: boolean;
} {
  const [diagnoses, setDiagnoses] = React.useState<ProfileDiagnosis[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!profileId) {
      setDiagnoses([]);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const supabase = createBrowserClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("diagnoses")
      .select("id, name, diagnosis_code, code_system, diagnosis_date, mapping_method, needs_review, document_id, documents(title, document_date, created_at)")
      .eq("profile_id", profileId)
      .order("diagnosis_date", { ascending: false })
      .then(({ data }: { data: unknown[] | null }) => {
        if (cancelled) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mapped = (data ?? []).map((r: any) => ({
          ...r,
          document_title: r.documents?.title ?? null,
          document_date: r.documents?.document_date ?? r.documents?.created_at?.slice(0, 10) ?? null,
          documents: undefined,
        })) as ProfileDiagnosis[];
        setDiagnoses(mapped);
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [profileId, _version]);

  return { diagnoses, loading };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Group labs by display name (canonical_name ?? test_name) */
export function groupLabsByTest(labs: ProfileLabResult[]): Map<string, ProfileLabResult[]> {
  const groups = new Map<string, ProfileLabResult[]>();
  for (const lab of labs) {
    const key = lab.canonical_name || lab.test_name;
    const existing = groups.get(key);
    if (existing) existing.push(lab);
    else groups.set(key, [lab]);
  }
  return groups;
}

export function groupVitalsByType(vitals: ProfileVitalResult[]): Map<string, ProfileVitalResult[]> {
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
export function formatVitalType(type: string): string {
  return type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Date Helpers ────────────────────────────────────────────────────────────

/** Normalize incomplete dates: "2023" → "2023-01-01", "2023-05" → "2023-05-01" */
export function normalizeDate(raw: string): string {
  if (!raw) return raw;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`;
  if (/^\d{4}$/.test(raw)) return `${raw}-01-01`;
  return raw;
}

/** Format date for XAxis tick: "Jan '25" */
export function formatDateTick(v: string): string {
  if (!v) return v;
  const d = normalizeDate(v);
  const date = new Date(d + "T00:00:00");
  if (Number.isNaN(date.getTime())) return v;
  const month = date.toLocaleDateString("en-US", { month: "short" });
  const year = String(date.getFullYear()).slice(2);
  return `${month} '${year}`;
}

export type DateRange = "7d" | "1m" | "3m" | "6m" | "1y" | "all";

export const DATE_RANGES: { key: DateRange; label: string }[] = [
  { key: "7d", label: "7D" },
  { key: "1m", label: "1M" },
  { key: "3m", label: "3M" },
  { key: "6m", label: "6M" },
  { key: "1y", label: "1Y" },
  { key: "all", label: "All" },
];

export function getDateCutoff(range: DateRange): Date | null {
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

export function filterByDateRange<T extends { date: string }>(data: T[], range: DateRange): T[] {
  const cutoff = getDateCutoff(range);
  if (!cutoff) return data;
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  return data.filter((d) => normalizeDate(d.date) >= cutoffStr);
}

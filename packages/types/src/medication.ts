import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Database Row Types
// =============================================================================

type MedicationsTable = Database['public']['Tables']['medications'];

/** Full medication row from database */
export type Medication = MedicationsTable['Row'];

/** Fields for inserting a new medication */
export type MedicationInsert = MedicationsTable['Insert'];

/** Fields for updating an existing medication */
export type MedicationUpdate = MedicationsTable['Update'];

// =============================================================================
// Domain Types
// =============================================================================

/** Medication with computed status */
export interface MedicationWithStatus extends Medication {
  /** Whether medication is currently within start/end date range */
  isWithinDateRange: boolean;
  /** Days remaining until end date (null if no end date) */
  daysRemaining: number | null;
  /** Whether refill is needed soon (e.g., < 7 days remaining) */
  needsRefill: boolean;
}

/** Medication summary for list views */
export interface MedicationSummary {
  id: string;
  name: string;
  dosageAmount: number | null;
  dosageUnit: string | null;
  frequency: string | null;
  isActive: boolean;
  photoPath: string | null;
  startDate: string | null;
  endDate: string | null;
}

/** Grouped medications by status */
export interface MedicationsGrouped {
  active: Medication[];
  inactive: Medication[];
}

/** Valid dosage units matching DB constraint */
export const DOSAGE_UNITS = [
  'mg', 'g', 'mcg', 'ml', 'IU',
  'tablet', 'capsule', 'drop', 'puff', 'patch', 'unit',
] as const;
export type DosageUnit = (typeof DOSAGE_UNITS)[number];

/** Common medication frequencies matching DB constraint */
export const MEDICATION_FREQUENCIES = [
  'once_daily',
  'twice_daily',
  'three_times_daily',
  'four_times_daily',
  'every_4_hours',
  'every_6_hours',
  'every_8_hours',
  'every_12_hours',
  'once_weekly',
  'as_needed',
] as const;
export type MedicationFrequency = (typeof MEDICATION_FREQUENCIES)[number];

/** Medication reminder settings */
export interface MedicationReminder {
  medicationId: string;
  enabled: boolean;
  times: string[]; // HH:mm format
  daysOfWeek: number[]; // 0 = Sunday, 6 = Saturday
}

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
  frequencyCount: number | null;
  frequencyUnit: string | null;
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

/** Valid frequency units matching DB constraint */
export const FREQUENCY_UNITS = [
  'hour', 'day', 'week', 'month', 'year',
] as const;
export type FrequencyUnit = (typeof FREQUENCY_UNITS)[number];

/** All valid frequency_unit values including as_needed */
export const ALL_FREQUENCY_UNITS = [...FREQUENCY_UNITS, 'as_needed'] as const;
export type FrequencyUnitAll = (typeof ALL_FREQUENCY_UNITS)[number];

/** Medication reminder settings */
export interface MedicationReminder {
  medicationId: string;
  enabled: boolean;
  times: string[]; // HH:mm format
  daysOfWeek: number[]; // 0 = Sunday, 6 = Saturday
}

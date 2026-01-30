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
  dosage: string | null;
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

/** Common medication frequencies */
export const MEDICATION_FREQUENCIES = [
  'Once daily',
  'Twice daily',
  'Three times daily',
  'Four times daily',
  'Every 4 hours',
  'Every 6 hours',
  'Every 8 hours',
  'Every 12 hours',
  'Once weekly',
  'As needed',
  'Before meals',
  'After meals',
  'At bedtime',
] as const;
export type MedicationFrequency = (typeof MEDICATION_FREQUENCIES)[number];

/** Medication reminder settings */
export interface MedicationReminder {
  medicationId: string;
  enabled: boolean;
  times: string[]; // HH:mm format
  daysOfWeek: number[]; // 0 = Sunday, 6 = Saturday
}

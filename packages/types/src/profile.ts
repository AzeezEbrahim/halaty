import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Enum Types
// =============================================================================

export type ProfileType = Database['public']['Enums']['profile_type'];
export type Gender = Database['public']['Enums']['gender'];
export type Relationship = Database['public']['Enums']['relationship'];

// =============================================================================
// Database Row Types
// =============================================================================

type ProfilesTable = Database['public']['Tables']['profiles'];

/** Full profile row from database */
export type Profile = ProfilesTable['Row'];

/** Fields for inserting a new profile */
export type ProfileInsert = ProfilesTable['Insert'];

/** Fields for updating an existing profile */
export type ProfileUpdate = ProfilesTable['Update'];

// =============================================================================
// Domain Types
// =============================================================================

/** Profile with record counts (for profile list display) */
export interface ProfileWithStats extends Profile {
  documentsCount: number;
  imagingStudiesCount: number;
  medicationsCount: number;
  caseStudiesCount: number;
}

/** Profile summary for quick selection UI */
export interface ProfileSummary {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
  relationship: Relationship;
  profileType: ProfileType;
  displayOrder: number;
}

/** Profile medical info subset */
export interface ProfileMedicalInfo {
  heightCm: number | null;
  weightKg: number | null;
  bloodType: string | null;
  allergies: string[];
  chronicConditions: string[];
  importantNotes: string;
  isSmoker: boolean;
  isNicotineUser: boolean;
  familyChronicDiseases: string[];
}

/** Valid blood type values */
export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

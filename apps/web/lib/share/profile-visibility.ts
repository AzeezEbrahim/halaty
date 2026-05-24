/**
 * Shared profile-visibility filter for shared case studies.
 *
 * `case_studies.profile_visibility` (jsonb) lets the owner choose which profile
 * fields a share recipient may see. The on-page viewer applies this, but the
 * PDF/ZIP exports historically did not — so a recipient could pull fields the
 * owner chose to hide. Centralizing the field→flag mapping here keeps every
 * surface (viewer + exports) in sync and prevents drift.
 *
 * Default is SHOWN: a field is only redacted when its flag is explicitly
 * `false` (matches the viewer's `vis.showX !== false` semantics and the DB
 * default where every flag is `true`).
 */
export interface ProfileVisibility {
  showName?: boolean;
  showDateOfBirth?: boolean;
  showGender?: boolean;
  showBloodType?: boolean;
  showAllergies?: boolean;
  showContactInfo?: boolean;
  showMeasurements?: boolean;
  showProfileImage?: boolean;
  showImportantNotes?: boolean;
  showChronicConditions?: boolean;
  showSmokerStatus?: boolean;
  showNicotineStatus?: boolean;
  showFamilyChronicDiseases?: boolean;
}

/** Maps a raw (snake_case) profile column to the visibility flag that gates it. */
const FIELD_TO_FLAG: Record<string, keyof ProfileVisibility> = {
  first_name: "showName",
  last_name: "showName",
  date_of_birth: "showDateOfBirth",
  gender: "showGender",
  blood_type: "showBloodType",
  allergies: "showAllergies",
  height_cm: "showMeasurements",
  weight_kg: "showMeasurements",
  important_notes: "showImportantNotes",
  chronic_conditions: "showChronicConditions",
  is_smoker: "showSmokerStatus",
  is_nicotine_user: "showNicotineStatus",
  family_chronic_diseases: "showFamilyChronicDiseases",
  avatar_url: "showProfileImage",
  email: "showContactInfo",
  phone: "showContactInfo",
};

/**
 * Returns a shallow copy of `profile` with any field the owner chose to hide
 * set to `null`. Only nulls keys that are actually present on the object, so
 * it is safe to pass partially-selected profile rows.
 */
export function applyProfileVisibility<T extends Record<string, unknown>>(
  profile: T | null | undefined,
  visibility: ProfileVisibility | null | undefined
): T | null {
  if (!profile) return null;
  const vis = visibility ?? {};
  const out: Record<string, unknown> = { ...profile };
  for (const [field, flag] of Object.entries(FIELD_TO_FLAG)) {
    if (field in out && vis[flag] === false) {
      out[field] = null;
    }
  }
  return out as T;
}

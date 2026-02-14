/**
 * Profile completion tracking utility.
 * Checks 6 required fields: first_name, last_name, date_of_birth, gender, height_cm, weight_kg
 */

interface ProfileLike {
  first_name: string;
  last_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  height_cm: number | null;
  weight_kg: number | null;
}

type ProfileField = "first_name" | "last_name" | "date_of_birth" | "gender" | "height_cm" | "weight_kg";

interface ProfileCompletion {
  percentage: number;
  completed: number;
  total: number;
  missingFields: ProfileField[];
  isComplete: boolean;
}

const REQUIRED_FIELDS: { key: ProfileField; check: (p: ProfileLike) => boolean }[] = [
  { key: "first_name", check: (p) => !!p.first_name?.trim() },
  { key: "last_name", check: (p) => !!p.last_name?.trim() },
  { key: "date_of_birth", check: (p) => !!p.date_of_birth },
  { key: "gender", check: (p) => !!p.gender && p.gender !== "prefer_not_to_say" },
  { key: "height_cm", check: (p) => p.height_cm != null },
  { key: "weight_kg", check: (p) => p.weight_kg != null },
];

export function getProfileCompletion(profile: ProfileLike): ProfileCompletion {
  const total = REQUIRED_FIELDS.length;
  const missingFields: ProfileField[] = [];

  for (const field of REQUIRED_FIELDS) {
    if (!field.check(profile)) {
      missingFields.push(field.key);
    }
  }

  const completed = total - missingFields.length;
  const percentage = Math.round((completed / total) * 100);

  return {
    percentage,
    completed,
    total,
    missingFields,
    isComplete: missingFields.length === 0,
  };
}

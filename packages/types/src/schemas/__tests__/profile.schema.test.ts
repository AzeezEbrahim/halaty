import { describe, it, expect } from 'vitest';
import {
  profileInsertSchema,
  profileUpdateSchema,
  profileMedicalInfoSchema,
  profileReorderSchema,
  bloodTypeSchema,
  avatarColorSchema,
  genderSchema,
  relationshipSchema,
} from '../profile.schema';

describe('bloodTypeSchema', () => {
  it.each(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])('accepts %s', (bt) => {
    expect(bloodTypeSchema.safeParse(bt).success).toBe(true);
  });

  it('rejects invalid blood type', () => {
    expect(bloodTypeSchema.safeParse('X+').success).toBe(false);
    expect(bloodTypeSchema.safeParse('AB').success).toBe(false);
    expect(bloodTypeSchema.safeParse('').success).toBe(false);
  });

  it('accepts null', () => {
    expect(bloodTypeSchema.safeParse(null).success).toBe(true);
  });
});

describe('avatarColorSchema', () => {
  it('accepts valid hex color', () => {
    expect(avatarColorSchema.safeParse('#FF5733').success).toBe(true);
  });

  it('accepts URL', () => {
    expect(avatarColorSchema.safeParse('https://example.com/avatar.png').success).toBe(true);
  });

  it('rejects invalid value', () => {
    expect(avatarColorSchema.safeParse('red').success).toBe(false);
  });

  it('accepts null', () => {
    expect(avatarColorSchema.safeParse(null).success).toBe(true);
  });
});

describe('genderSchema', () => {
  it.each(['male', 'female', 'other'])('accepts %s', (g) => {
    expect(genderSchema.safeParse(g).success).toBe(true);
  });

  it('rejects unknown gender', () => {
    expect(genderSchema.safeParse('unknown').success).toBe(false);
  });
});

describe('relationshipSchema', () => {
  it.each(['self', 'spouse', 'child', 'parent', 'sibling', 'other'])('accepts %s', (r) => {
    expect(relationshipSchema.safeParse(r).success).toBe(true);
  });
});

describe('profileInsertSchema', () => {
  const validProfile = {
    userId: '00000000-0000-0000-0000-000000000001',
    profileType: 'owner',
    relationship: 'self',
    firstName: 'Ahmed',
  };

  it('accepts minimal valid profile', () => {
    expect(profileInsertSchema.safeParse(validProfile).success).toBe(true);
  });

  it('accepts full profile with all fields', () => {
    const result = profileInsertSchema.safeParse({
      ...validProfile,
      lastName: 'Al-Saud',
      dateOfBirth: '1990-01-15',
      gender: 'male',
      heightCm: 175,
      weightKg: 70,
      bloodType: 'O+',
      allergies: ['penicillin', 'peanuts'],
      chronicConditions: ['diabetes'],
      importantNotes: 'Some notes',
      isSmoker: false,
      isNicotineUser: false,
      familyChronicDiseases: ['heart disease'],
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty first name', () => {
    expect(profileInsertSchema.safeParse({ ...validProfile, firstName: '' }).success).toBe(false);
  });

  it('rejects invalid UUID', () => {
    expect(profileInsertSchema.safeParse({ ...validProfile, userId: 'not-a-uuid' }).success).toBe(false);
  });

  it('rejects invalid date format', () => {
    expect(profileInsertSchema.safeParse({ ...validProfile, dateOfBirth: '15/01/1990' }).success).toBe(false);
  });

  it('rejects height over 300cm', () => {
    expect(profileInsertSchema.safeParse({ ...validProfile, heightCm: 350 }).success).toBe(false);
  });

  it('rejects weight over 500kg', () => {
    expect(profileInsertSchema.safeParse({ ...validProfile, weightKg: 600 }).success).toBe(false);
  });

  it('defaults arrays to empty', () => {
    const result = profileInsertSchema.parse(validProfile);
    expect(result.allergies).toEqual([]);
    expect(result.chronicConditions).toEqual([]);
    expect(result.familyChronicDiseases).toEqual([]);
  });
});

describe('profileUpdateSchema', () => {
  it('accepts partial update', () => {
    expect(profileUpdateSchema.safeParse({ firstName: 'Updated' }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(profileUpdateSchema.safeParse({}).success).toBe(true);
  });

  it('rejects empty first name when provided', () => {
    expect(profileUpdateSchema.safeParse({ firstName: '' }).success).toBe(false);
  });
});

describe('profileMedicalInfoSchema', () => {
  it('accepts valid medical info', () => {
    const result = profileMedicalInfoSchema.safeParse({
      heightCm: 180,
      weightKg: 85,
      bloodType: 'AB+',
      allergies: ['latex'],
      isSmoker: true,
    });
    expect(result.success).toBe(true);
  });
});

describe('profileReorderSchema', () => {
  it('accepts valid reorder array', () => {
    const result = profileReorderSchema.safeParse([
      { id: '00000000-0000-0000-0000-000000000001', displayOrder: 1 },
      { id: '00000000-0000-0000-0000-000000000002', displayOrder: 2 },
    ]);
    expect(result.success).toBe(true);
  });

  it('rejects non-positive display order', () => {
    const result = profileReorderSchema.safeParse([
      { id: '00000000-0000-0000-0000-000000000001', displayOrder: 0 },
    ]);
    expect(result.success).toBe(false);
  });
});

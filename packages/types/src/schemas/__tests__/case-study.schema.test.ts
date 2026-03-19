import { describe, it, expect } from 'vitest';
import {
  caseStudyInsertSchema,
  caseStudyUpdateSchema,
  caseStudyItemInsertSchema,
  caseStudyItemReorderSchema,
  caseStudyItemUpdateSchema,
  caseStudyWizardSchema,
  profileVisibilitySchema,
  shareInsertSchema,
  shareUpdateSchema,
  shareVerifyPasswordSchema,
  shareStatusSchema,
  sharedViaSchema,
} from '../case-study.schema';

const UUID = '00000000-0000-0000-0000-000000000001';
const UUID2 = '00000000-0000-0000-0000-000000000002';

describe('caseStudyInsertSchema', () => {
  it('accepts valid case study', () => {
    const result = caseStudyInsertSchema.safeParse({
      profileId: UUID,
      title: 'My Case Study',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty title', () => {
    expect(caseStudyInsertSchema.safeParse({ profileId: UUID, title: '' }).success).toBe(false);
  });

  it('rejects title over 255 chars', () => {
    expect(caseStudyInsertSchema.safeParse({ profileId: UUID, title: 'x'.repeat(256) }).success).toBe(false);
  });

  it('defaults description to empty string', () => {
    const result = caseStudyInsertSchema.parse({ profileId: UUID, title: 'Test' });
    expect(result.description).toBe('');
  });
});

describe('caseStudyItemInsertSchema', () => {
  it('accepts item with documentId', () => {
    const result = caseStudyItemInsertSchema.safeParse({
      caseStudyId: UUID,
      documentId: UUID2,
    });
    expect(result.success).toBe(true);
  });

  it('accepts item with imagingStudyId', () => {
    const result = caseStudyItemInsertSchema.safeParse({
      caseStudyId: UUID,
      imagingStudyId: UUID2,
    });
    expect(result.success).toBe(true);
  });

  it('accepts item with medicationId', () => {
    const result = caseStudyItemInsertSchema.safeParse({
      caseStudyId: UUID,
      medicationId: UUID2,
    });
    expect(result.success).toBe(true);
  });

  it('rejects item with no reference id', () => {
    const result = caseStudyItemInsertSchema.safeParse({
      caseStudyId: UUID,
    });
    expect(result.success).toBe(false);
  });
});

describe('caseStudyItemReorderSchema', () => {
  it('accepts valid reorder', () => {
    const result = caseStudyItemReorderSchema.safeParse({
      caseStudyId: UUID,
      itemIds: [UUID, UUID2],
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty itemIds', () => {
    const result = caseStudyItemReorderSchema.safeParse({
      caseStudyId: UUID,
      itemIds: [],
    });
    expect(result.success).toBe(false);
  });
});

describe('caseStudyItemUpdateSchema', () => {
  it('accepts partial update', () => {
    expect(caseStudyItemUpdateSchema.safeParse({ contextNotes: 'Updated' }).success).toBe(true);
  });

  it('rejects notes over 1000 chars', () => {
    expect(caseStudyItemUpdateSchema.safeParse({ contextNotes: 'x'.repeat(1001) }).success).toBe(false);
  });
});

describe('profileVisibilitySchema', () => {
  it('accepts empty object with defaults', () => {
    const result = profileVisibilitySchema.parse({});
    expect(result.showProfileImage).toBe(true);
    expect(result.showName).toBe(true);
    expect(result.showSmokerStatus).toBe(true);
    expect(result.showNicotineStatus).toBe(true);
    expect(result.showFamilyChronicDiseases).toBe(true);
  });

  it('accepts explicit false values', () => {
    const result = profileVisibilitySchema.parse({
      showProfileImage: false,
      showBloodType: false,
      showSmokerStatus: false,
    });
    expect(result.showProfileImage).toBe(false);
    expect(result.showBloodType).toBe(false);
    expect(result.showSmokerStatus).toBe(false);
    expect(result.showName).toBe(true); // default
  });

  it('has all 13 visibility fields', () => {
    const result = profileVisibilitySchema.parse({});
    const keys = Object.keys(result);
    expect(keys).toHaveLength(13);
    expect(keys).toContain('showSmokerStatus');
    expect(keys).toContain('showNicotineStatus');
    expect(keys).toContain('showFamilyChronicDiseases');
  });
});

describe('caseStudyWizardSchema', () => {
  it('accepts valid wizard data', () => {
    const result = caseStudyWizardSchema.safeParse({
      imagingStudyIds: [],
      documentIds: [UUID],
      medicationIds: [],
      title: 'My Case',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty title', () => {
    const result = caseStudyWizardSchema.safeParse({
      imagingStudyIds: [],
      documentIds: [],
      medicationIds: [],
      title: '',
    });
    expect(result.success).toBe(false);
  });
});

describe('shareInsertSchema', () => {
  it('accepts share without password', () => {
    const result = shareInsertSchema.safeParse({
      caseStudyId: UUID,
    });
    expect(result.success).toBe(true);
  });

  it('accepts share with password', () => {
    const result = shareInsertSchema.safeParse({
      caseStudyId: UUID,
      requiresPassword: true,
      password: 'secret123',
    });
    expect(result.success).toBe(true);
  });

  it('rejects password protection without password', () => {
    const result = shareInsertSchema.safeParse({
      caseStudyId: UUID,
      requiresPassword: true,
    });
    expect(result.success).toBe(false);
  });

  it('rejects password shorter than 4 chars', () => {
    const result = shareInsertSchema.safeParse({
      caseStudyId: UUID,
      requiresPassword: true,
      password: 'abc',
    });
    expect(result.success).toBe(false);
  });
});

describe('shareUpdateSchema', () => {
  it('accepts partial update', () => {
    expect(shareUpdateSchema.safeParse({ status: 'revoked' }).success).toBe(true);
  });

  it('rejects enabling password without providing one', () => {
    expect(shareUpdateSchema.safeParse({ requiresPassword: true }).success).toBe(false);
  });

  it('accepts enabling password with password', () => {
    expect(shareUpdateSchema.safeParse({ requiresPassword: true, password: 'test1234' }).success).toBe(true);
  });
});

describe('shareVerifyPasswordSchema', () => {
  it('accepts non-empty password', () => {
    expect(shareVerifyPasswordSchema.safeParse({ password: 'test' }).success).toBe(true);
  });

  it('rejects empty password', () => {
    expect(shareVerifyPasswordSchema.safeParse({ password: '' }).success).toBe(false);
  });
});

describe('enum schemas', () => {
  it('shareStatus has correct values', () => {
    expect(shareStatusSchema.safeParse('active').success).toBe(true);
    expect(shareStatusSchema.safeParse('expired').success).toBe(true);
    expect(shareStatusSchema.safeParse('revoked').success).toBe(true);
    expect(shareStatusSchema.safeParse('deleted').success).toBe(false);
  });

  it('sharedVia has correct values', () => {
    expect(sharedViaSchema.safeParse('link').success).toBe(true);
    expect(sharedViaSchema.safeParse('qr').success).toBe(true);
    expect(sharedViaSchema.safeParse('email').success).toBe(true);
    expect(sharedViaSchema.safeParse('sms').success).toBe(false);
  });
});

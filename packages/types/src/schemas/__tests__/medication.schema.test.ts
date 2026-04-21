import { describe, it, expect } from 'vitest';
import {
  medicationInsertSchema,
  medicationUpdateSchema,
  medicationToggleActiveSchema,
  medicationBulkUpdateSchema,
  medicationDateRangeSchema,
} from '../medication.schema';

describe('medicationInsertSchema', () => {
  const validMed = {
    profileId: '00000000-0000-0000-0000-000000000001',
    name: 'Metformin',
  };

  it('accepts minimal valid medication', () => {
    expect(medicationInsertSchema.safeParse(validMed).success).toBe(true);
  });

  it('accepts full medication with all fields', () => {
    const result = medicationInsertSchema.safeParse({
      ...validMed,
      dosageAmount: 500,
      dosageUnit: 'mg',
      frequencyCount: 2,
      frequencyUnit: 'day',
      instructions: 'Take with food',
      startDate: '2024-01-01',
      endDate: '2024-06-30',
      isActive: true,
      prescribedBy: 'Dr. Smith',
      prescribedFor: 'Type 2 Diabetes',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty name', () => {
    expect(medicationInsertSchema.safeParse({ ...validMed, name: '' }).success).toBe(false);
  });

  it('rejects name over 255 characters', () => {
    expect(medicationInsertSchema.safeParse({ ...validMed, name: 'x'.repeat(256) }).success).toBe(false);
  });

  it('rejects invalid dosage unit', () => {
    expect(medicationInsertSchema.safeParse({ ...validMed, dosageUnit: 'liter' }).success).toBe(false);
  });

  it('accepts all valid dosage units', () => {
    const units = ['mg', 'g', 'mcg', 'ml', 'IU', 'tablet', 'capsule', 'drop', 'puff', 'patch', 'unit'];
    for (const unit of units) {
      expect(medicationInsertSchema.safeParse({ ...validMed, dosageUnit: unit }).success).toBe(true);
    }
  });

  it('accepts all valid frequency units', () => {
    const units = ['hour', 'day', 'week', 'month', 'year', 'as_needed'];
    for (const unit of units) {
      expect(medicationInsertSchema.safeParse({ ...validMed, frequencyUnit: unit }).success).toBe(true);
    }
  });

  it('rejects negative dosage amount', () => {
    expect(medicationInsertSchema.safeParse({ ...validMed, dosageAmount: -1 }).success).toBe(false);
  });

  it('rejects zero frequency count', () => {
    expect(medicationInsertSchema.safeParse({ ...validMed, frequencyCount: 0 }).success).toBe(false);
  });

  it('coerces string dosage to number', () => {
    const result = medicationInsertSchema.parse({ ...validMed, dosageAmount: '500' });
    expect(result.dosageAmount).toBe(500);
  });

  it('defaults isActive to true', () => {
    const result = medicationInsertSchema.parse(validMed);
    expect(result.isActive).toBe(true);
  });
});

describe('medicationUpdateSchema', () => {
  it('accepts partial update', () => {
    expect(medicationUpdateSchema.safeParse({ name: 'Updated Med' }).success).toBe(true);
  });

  it('accepts empty object', () => {
    expect(medicationUpdateSchema.safeParse({}).success).toBe(true);
  });
});

describe('medicationToggleActiveSchema', () => {
  it('accepts boolean', () => {
    expect(medicationToggleActiveSchema.safeParse({ isActive: true }).success).toBe(true);
    expect(medicationToggleActiveSchema.safeParse({ isActive: false }).success).toBe(true);
  });

  it('rejects non-boolean', () => {
    expect(medicationToggleActiveSchema.safeParse({ isActive: 'yes' }).success).toBe(false);
  });
});

describe('medicationBulkUpdateSchema', () => {
  it('accepts valid bulk operation', () => {
    const result = medicationBulkUpdateSchema.safeParse({
      ids: ['00000000-0000-0000-0000-000000000001'],
      isActive: false,
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty ids array', () => {
    const result = medicationBulkUpdateSchema.safeParse({
      ids: [],
      isActive: false,
    });
    expect(result.success).toBe(false);
  });
});

describe('medicationDateRangeSchema', () => {
  const base = {
    profileId: '00000000-0000-0000-0000-000000000001',
    name: 'Test Med',
  };

  it('accepts valid date range', () => {
    const result = medicationDateRangeSchema.safeParse({
      ...base,
      startDate: '2024-01-01',
      endDate: '2024-06-30',
    });
    expect(result.success).toBe(true);
  });

  it('accepts same start and end date', () => {
    const result = medicationDateRangeSchema.safeParse({
      ...base,
      startDate: '2024-01-01',
      endDate: '2024-01-01',
    });
    expect(result.success).toBe(true);
  });

  it('rejects end date before start date', () => {
    const result = medicationDateRangeSchema.safeParse({
      ...base,
      startDate: '2024-06-30',
      endDate: '2024-01-01',
    });
    expect(result.success).toBe(false);
  });

  it('passes when only start date provided', () => {
    const result = medicationDateRangeSchema.safeParse({
      ...base,
      startDate: '2024-01-01',
    });
    expect(result.success).toBe(true);
  });
});

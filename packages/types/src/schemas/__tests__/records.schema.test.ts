import { describe, it, expect } from 'vitest';
import {
  documentFormatSchema,
  imagingModalitySchema,
  processingStatusSchema,
  vitalTypeSchema,
  tagsSchema,
  labResultInsertSchema,
  labResultUpdateSchema,
  vitalSignInsertSchema,
  imagingStudyInsertSchema,
  imagingStudyUpdateSchema,
} from '../records.schema';

const UUID = '00000000-0000-0000-0000-000000000001';

describe('documentFormatSchema', () => {
  it.each(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'tiff', 'tif', 'gif', 'bmp'])(
    'accepts %s',
    (fmt) => {
      expect(documentFormatSchema.safeParse(fmt).success).toBe(true);
    }
  );

  it('rejects unknown format', () => {
    expect(documentFormatSchema.safeParse('docx').success).toBe(false);
    expect(documentFormatSchema.safeParse('mp4').success).toBe(false);
  });
});

describe('imagingModalitySchema', () => {
  it.each(['CT', 'MRI', 'XRAY', 'US', 'PET', 'MAMMO', 'OTHER'])('accepts %s', (m) => {
    expect(imagingModalitySchema.safeParse(m).success).toBe(true);
  });

  it('rejects lowercase', () => {
    expect(imagingModalitySchema.safeParse('ct').success).toBe(false);
  });
});

describe('processingStatusSchema', () => {
  it.each(['pending', 'processing', 'completed', 'failed'])('accepts %s', (s) => {
    expect(processingStatusSchema.safeParse(s).success).toBe(true);
  });
});

describe('vitalTypeSchema', () => {
  it.each([
    'blood_pressure',
    'heart_rate',
    'temperature',
    'respiratory_rate',
    'oxygen_saturation',
    'weight',
    'height',
    'bmi',
  ])('accepts %s', (v) => {
    expect(vitalTypeSchema.safeParse(v).success).toBe(true);
  });
});

describe('tagsSchema', () => {
  it('normalizes tags to lowercase', () => {
    const result = tagsSchema.parse(['Blood Test', 'CBC']);
    expect(result).toEqual(['blood test', 'cbc']);
  });

  it('removes duplicate tags', () => {
    const result = tagsSchema.parse(['test', 'test', 'Test']);
    expect(result).toEqual(['test']);
  });

  it('defaults to empty array', () => {
    expect(tagsSchema.parse(undefined)).toEqual([]);
  });

  it('rejects more than 20 tags', () => {
    const tags = Array.from({ length: 21 }, (_, i) => `tag${i}`);
    expect(tagsSchema.safeParse(tags).success).toBe(false);
  });

  it('rejects tags with special characters', () => {
    expect(tagsSchema.safeParse(['test@tag']).success).toBe(false);
  });

  it('accepts unicode letters (Arabic)', () => {
    expect(tagsSchema.safeParse(['فحص دم']).success).toBe(true);
  });

  it('trims whitespace', () => {
    const result = tagsSchema.parse(['  blood test  ']);
    expect(result).toEqual(['blood test']);
  });
});

describe('labResultInsertSchema', () => {
  const validLab = {
    documentId: UUID,
    profileId: UUID,
    testName: 'Hemoglobin',
    value: 14.5,
    unit: 'g/dL',
  };

  it('accepts valid lab result', () => {
    expect(labResultInsertSchema.safeParse(validLab).success).toBe(true);
  });

  it('accepts lab with all fields', () => {
    const result = labResultInsertSchema.safeParse({
      ...validLab,
      testCode: 'HGB',
      referenceMin: 12.0,
      referenceMax: 17.0,
      isAbnormal: false,
      isCritical: false,
      testDate: '2024-03-01',
      extractionConfidence: 0.95,
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty test name', () => {
    expect(labResultInsertSchema.safeParse({ ...validLab, testName: '' }).success).toBe(false);
  });

  it('rejects confidence out of range', () => {
    expect(labResultInsertSchema.safeParse({ ...validLab, extractionConfidence: 1.5 }).success).toBe(false);
    expect(labResultInsertSchema.safeParse({ ...validLab, extractionConfidence: -0.1 }).success).toBe(false);
  });

  it('defaults isAbnormal to false', () => {
    const result = labResultInsertSchema.parse(validLab);
    expect(result.isAbnormal).toBe(false);
  });
});

describe('labResultUpdateSchema', () => {
  it('accepts partial update', () => {
    expect(labResultUpdateSchema.safeParse({ value: 15.0, verifiedByUser: true }).success).toBe(true);
  });
});

describe('vitalSignInsertSchema', () => {
  const validVital = {
    profileId: UUID,
    vitalType: 'blood_pressure',
    valuePrimary: 120,
    unit: 'mmHg',
  };

  it('accepts valid vital sign', () => {
    expect(vitalSignInsertSchema.safeParse(validVital).success).toBe(true);
  });

  it('accepts with secondary value (e.g., diastolic)', () => {
    expect(
      vitalSignInsertSchema.safeParse({ ...validVital, valueSecondary: 80 }).success
    ).toBe(true);
  });
});

describe('imagingStudyInsertSchema', () => {
  it('accepts valid imaging study', () => {
    const result = imagingStudyInsertSchema.safeParse({
      profileId: UUID,
      title: 'Chest CT',
      studyInstanceUid: '1.2.3.4.5',
      modality: 'CT',
      folderPath: '/path/to/study',
    });
    expect(result.success).toBe(true);
  });
});

describe('imagingStudyUpdateSchema', () => {
  it('transforms empty string date to null', () => {
    const result = imagingStudyUpdateSchema.parse({ studyDate: '' });
    expect(result.studyDate).toBeNull();
  });

  it('transforms empty body part to null', () => {
    const result = imagingStudyUpdateSchema.parse({ bodyPart: '' });
    expect(result.bodyPart).toBeNull();
  });

  it('preserves valid date', () => {
    const result = imagingStudyUpdateSchema.parse({ studyDate: '2024-01-15' });
    expect(result.studyDate).toBe('2024-01-15');
  });
});

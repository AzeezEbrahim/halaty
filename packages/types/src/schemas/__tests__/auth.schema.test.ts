import { describe, it, expect } from 'vitest';
import {
  signUpSchema,
  signInSchema,
  resetPasswordSchema,
  updatePasswordSchema,
  verifyOtpSchema,
  resendOtpSchema,
  changePasswordSchema,
  updatePhoneSchema,
  updateEmailSchema,
  countryCodes,
} from '../auth.schema';

describe('signUpSchema', () => {
  it('accepts valid signup data', () => {
    const result = signUpSchema.safeParse({
      email: 'user@gmail.com',
      password: 'Test123!@#',
      confirmPassword: 'Test123!@#',
    });
    expect(result.success).toBe(true);
  });

  it('rejects mismatched passwords', () => {
    const result = signUpSchema.safeParse({
      email: 'user@gmail.com',
      password: 'Test123!@#',
      confirmPassword: 'Different456!@#',
    });
    expect(result.success).toBe(false);
  });

  it('rejects password without special character', () => {
    const result = signUpSchema.safeParse({
      email: 'user@gmail.com',
      password: 'Test12345',
      confirmPassword: 'Test12345',
    });
    expect(result.success).toBe(false);
  });

  it('rejects password without number', () => {
    const result = signUpSchema.safeParse({
      email: 'user@gmail.com',
      password: 'TestTest!@#',
      confirmPassword: 'TestTest!@#',
    });
    expect(result.success).toBe(false);
  });

  it('rejects password shorter than 8 characters', () => {
    const result = signUpSchema.safeParse({
      email: 'user@gmail.com',
      password: 'Te1!',
      confirmPassword: 'Te1!',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid email', () => {
    const result = signUpSchema.safeParse({
      email: 'not-an-email',
      password: 'Test123!@#',
      confirmPassword: 'Test123!@#',
    });
    expect(result.success).toBe(false);
  });

  it('rejects test/disposable email domains', () => {
    for (const domain of ['test.com', 'example.com', 'mailinator.com', 'yopmail.com']) {
      const result = signUpSchema.safeParse({
        email: `user@${domain}`,
        password: 'Test123!@#',
        confirmPassword: 'Test123!@#',
      });
      expect(result.success).toBe(false);
    }
  });

  it('accepts real email domains', () => {
    for (const domain of ['gmail.com', 'outlook.com', 'icloud.com', 'company.sa']) {
      const result = signUpSchema.safeParse({
        email: `user@${domain}`,
        password: 'Test123!@#',
        confirmPassword: 'Test123!@#',
      });
      expect(result.success).toBe(true);
    }
  });
});

describe('signInSchema', () => {
  it('accepts valid login data', () => {
    const result = signInSchema.safeParse({
      email: 'user@gmail.com',
      password: 'anypassword',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty password', () => {
    const result = signInSchema.safeParse({
      email: 'user@gmail.com',
      password: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects missing email', () => {
    const result = signInSchema.safeParse({
      password: 'test',
    });
    expect(result.success).toBe(false);
  });
});

describe('resetPasswordSchema', () => {
  it('accepts valid email', () => {
    expect(resetPasswordSchema.safeParse({ email: 'test@test.com' }).success).toBe(true);
  });

  it('rejects invalid email', () => {
    expect(resetPasswordSchema.safeParse({ email: 'invalid' }).success).toBe(false);
  });
});

describe('updatePasswordSchema', () => {
  it('accepts valid password pair', () => {
    const result = updatePasswordSchema.safeParse({
      password: 'NewPass1!',
      confirmPassword: 'NewPass1!',
    });
    expect(result.success).toBe(true);
  });

  it('rejects mismatched passwords', () => {
    const result = updatePasswordSchema.safeParse({
      password: 'NewPass1!',
      confirmPassword: 'Other1!x',
    });
    expect(result.success).toBe(false);
  });
});

describe('verifyOtpSchema', () => {
  it('accepts valid 6-digit OTP', () => {
    const result = verifyOtpSchema.safeParse({
      email: 'test@test.com',
      token: '123456',
    });
    expect(result.success).toBe(true);
  });

  it('rejects OTP shorter than 6 digits', () => {
    const result = verifyOtpSchema.safeParse({
      email: 'test@test.com',
      token: '12345',
    });
    expect(result.success).toBe(false);
  });

  it('rejects OTP longer than 6 digits', () => {
    const result = verifyOtpSchema.safeParse({
      email: 'test@test.com',
      token: '1234567',
    });
    expect(result.success).toBe(false);
  });
});

describe('resendOtpSchema', () => {
  it('accepts valid email', () => {
    expect(resendOtpSchema.safeParse({ email: 'a@b.com' }).success).toBe(true);
  });
});

describe('changePasswordSchema', () => {
  it('accepts valid change password data', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'oldpass',
      newPassword: 'NewPass1!',
      confirmPassword: 'NewPass1!',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty current password', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: '',
      newPassword: 'NewPass1!',
      confirmPassword: 'NewPass1!',
    });
    expect(result.success).toBe(false);
  });

  it('rejects mismatched new passwords', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'old',
      newPassword: 'NewPass1!',
      confirmPassword: 'DiffPass1!',
    });
    expect(result.success).toBe(false);
  });
});

describe('updatePhoneSchema', () => {
  it('accepts valid phone number', () => {
    const result = updatePhoneSchema.safeParse({
      countryCode: '+966',
      phoneNumber: '555123456',
    });
    expect(result.success).toBe(true);
  });

  it('rejects phone with letters', () => {
    const result = updatePhoneSchema.safeParse({
      countryCode: '+966',
      phoneNumber: '555abc',
    });
    expect(result.success).toBe(false);
  });

  it('rejects too short phone number', () => {
    const result = updatePhoneSchema.safeParse({
      countryCode: '+966',
      phoneNumber: '123',
    });
    expect(result.success).toBe(false);
  });
});

describe('updateEmailSchema', () => {
  it('accepts valid email change', () => {
    const result = updateEmailSchema.safeParse({
      newEmail: 'new@example.com',
      password: 'mypassword',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty password', () => {
    const result = updateEmailSchema.safeParse({
      newEmail: 'new@example.com',
      password: '',
    });
    expect(result.success).toBe(false);
  });
});

describe('countryCodes', () => {
  it('has Saudi Arabia first', () => {
    expect(countryCodes[0].code).toBe('+966');
  });

  it('has no duplicate country codes', () => {
    const codes = countryCodes.map((c) => c.code);
    const unique = new Set(codes);
    expect(unique.size).toBe(codes.length);
  });

  it('all entries have required fields', () => {
    for (const entry of countryCodes) {
      expect(entry.code).toBeTruthy();
      expect(entry.country).toBeTruthy();
      expect(entry.flag).toBeTruthy();
    }
  });
});

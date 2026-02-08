/**
 * @workspace/types/schemas
 *
 * Zod validation schemas for all domain types.
 *
 * Usage:
 * ```ts
 * import { userInsertSchema, profileUpdateSchema } from '@workspace/types/schemas';
 *
 * // Validate input
 * const result = profileUpdateSchema.safeParse(input);
 * if (!result.success) {
 *   console.error(result.error.flatten());
 * }
 *
 * // Type inference
 * import type { ProfileUpdateInput } from '@workspace/types/schemas';
 * ```
 */

// User schemas
export {
  userStatusSchema,
  appLanguageSchema,
  appThemeSchema,
  userInsertSchema,
  userPreferencesSchema,
  userUpdateSchema,
  userStatusChangeSchema,
  type UserInsertInput,
  type UserPreferencesInput,
  type UserUpdateInput,
  type UserStatusChangeInput,
} from './user.schema';

// Profile schemas
export {
  profileTypeSchema,
  genderSchema,
  relationshipSchema,
  bloodTypeSchema,
  avatarColorSchema,
  profileInsertSchema,
  profileUpdateSchema,
  profileMedicalInfoSchema,
  profileReorderSchema,
  type ProfileInsertInput,
  type ProfileUpdateInput,
  type ProfileMedicalInfoInput,
  type ProfileReorderInput,
} from './profile.schema';

// Records schemas (documents, imaging, lab results, vital signs)
export {
  recordTypeSchema,
  tagsSchema,
  tagsUpdateSchema,
  documentFormatSchema,
  imagingModalitySchema,
  processingStatusSchema,
  vitalTypeSchema,
  documentInsertSchema,
  documentUpdateSchema,
  imagingStudyInsertSchema,
  imagingStudyUpdateSchema,
  labResultInsertSchema,
  labResultUpdateSchema,
  vitalSignInsertSchema,
  vitalSignUpdateSchema,
  type DocumentInsertInput,
  type DocumentUpdateInput,
  type ImagingStudyInsertInput,
  type ImagingStudyUpdateInput,
  type LabResultInsertInput,
  type LabResultUpdateInput,
  type VitalSignInsertInput,
  type VitalSignUpdateInput,
} from './records.schema';

// Medication schemas
export {
  medicationInsertSchema,
  medicationUpdateSchema,
  medicationToggleActiveSchema,
  medicationBulkUpdateSchema,
  medicationDateRangeSchema,
  type MedicationInsertInput,
  type MedicationUpdateInput,
  type MedicationToggleActiveInput,
  type MedicationBulkUpdateInput,
} from './medication.schema';

// Auth schemas
export {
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
  type SignUpInput,
  type SignInInput,
  type ResetPasswordInput,
  type UpdatePasswordInput,
  type VerifyOtpInput,
  type ResendOtpInput,
  type ChangePasswordInput,
  type UpdatePhoneInput,
  type UpdateEmailInput,
  type ActionError,
  type ActionResult,
} from './auth.schema';

// Case study & share schemas
export {
  shareStatusSchema,
  sharedViaSchema,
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
  type ShareStatus,
  type SharedVia,
  type CaseStudyInsertInput,
  type CaseStudyUpdateInput,
  type CaseStudyItemInsertInput,
  type CaseStudyItemReorderInput,
  type CaseStudyItemUpdateInput,
  type CaseStudyWizardInput,
  type ProfileVisibility,
  type ShareInsertInput,
  type ShareUpdateInput,
  type ShareVerifyPasswordInput,
} from './case-study.schema';

// Voice note schemas
export {
  voiceNoteTitleSchema,
  type VoiceNoteTitleInput,
} from './voice-note.schema';

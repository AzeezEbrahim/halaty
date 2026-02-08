import type { Database } from '@workspace/supabase/types';
import type { Document, ImagingStudy } from './records.js';
import type { Medication } from './medication.js';

// =============================================================================
// Enum Types
// =============================================================================

export type ShareStatus = Database['public']['Enums']['share_status'];

// =============================================================================
// Case Study Types
// =============================================================================

type CaseStudiesTable = Database['public']['Tables']['case_studies'];
type CaseStudyItemsTable = Database['public']['Tables']['case_study_items'];

/** Full case study row from database */
export type CaseStudy = CaseStudiesTable['Row'];

/** Fields for inserting a new case study */
export type CaseStudyInsert = CaseStudiesTable['Insert'];

/** Fields for updating an existing case study */
export type CaseStudyUpdate = CaseStudiesTable['Update'];

/** Full case study item row from database */
export type CaseStudyItem = CaseStudyItemsTable['Row'];

/** Fields for inserting a new case study item */
export type CaseStudyItemInsert = CaseStudyItemsTable['Insert'];

/** Fields for updating an existing case study item */
export type CaseStudyItemUpdate = CaseStudyItemsTable['Update'];

/** Case study with resolved items (documents, imaging, and medications) */
export interface CaseStudyWithItems extends CaseStudy {
  items: CaseStudyItemResolved[];
}

/** Case study item with resolved document, imaging, or medication */
export interface CaseStudyItemResolved extends CaseStudyItem {
  document: Document | null;
  imagingStudy: ImagingStudy | null;
  medication: Medication | null;
}

/** Case study summary for list views */
export interface CaseStudySummary {
  id: string;
  title: string;
  description: string;
  itemCount: number;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Wizard input shape for creating/editing case studies */
export interface CaseStudyWizardData {
  imagingStudyIds: string[];
  documentIds: string[];
  medicationIds: string[];
  title: string;
  notes: string;
  documentImagingLinks?: Record<string, string>;
  voiceNoteId?: string | null;
}

// =============================================================================
// Share Types
// =============================================================================

type SharesTable = Database['public']['Tables']['shares'];
type ShareAccessLogsTable = Database['public']['Tables']['share_access_logs'];

/** Full share row from database */
export type Share = SharesTable['Row'];

/** Fields for inserting a new share */
export type ShareInsert = SharesTable['Insert'];

/** Fields for updating an existing share */
export type ShareUpdate = SharesTable['Update'];

/** Full share access log row from database */
export type ShareAccessLog = ShareAccessLogsTable['Row'];

/** Fields for inserting a new share access log */
export type ShareAccessLogInsert = ShareAccessLogsTable['Insert'];

/** Share with access statistics */
export interface ShareWithStats extends Share {
  lastAccessedAt: string | null;
  uniqueVisitors: number;
  accessLogs: ShareAccessLog[];
}

/** Share link for display */
export interface ShareLink {
  id: string;
  shareToken: string;
  shortCode: string;
  status: ShareStatus;
  requiresPassword: boolean;
  expiresAt: string | null;
  viewCount: number;
  createdAt: string;
  fullUrl: string;
  shortUrl: string;
}

/** Share creation options */
export interface ShareCreateOptions {
  caseStudyId: string;
  requiresPassword?: boolean;
  password?: string;
  expiresAt?: Date | null;
  sharedVia?: 'link' | 'qr' | 'email';
}

/** Share access attempt result */
export interface ShareAccessResult {
  success: boolean;
  error?: 'not_found' | 'expired' | 'revoked' | 'password_required' | 'invalid_password';
  share?: Share;
  caseStudy?: CaseStudyWithItems;
}

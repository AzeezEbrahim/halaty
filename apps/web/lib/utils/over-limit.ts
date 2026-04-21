/**
 * Over-Limit Detection Utility
 *
 * Pure functions to determine if a user is over their subscription limits
 * after a downgrade. Never deletes data — only flags restrictions.
 */

import type { LimitCheckResult, StorageLimitCheckResult } from '@/lib/queries/limits';

export interface OverLimitCategory {
  isOver: boolean;
  current: number;
  max: number;
}

export interface OverLimitShareCategory extends OverLimitCategory {
  gracePeriodEnd: Date | null;
  isGracePeriodActive: boolean;
}

export interface OverLimitStorageCategory {
  isOver: boolean;
  usedBytes: number;
  maxBytes: number;
}

export interface OverLimitStatus {
  isOverAnyLimit: boolean;
  profiles: OverLimitCategory;
  documents: OverLimitCategory;
  imaging: OverLimitCategory;
  voiceNotes: OverLimitCategory;
  medications: OverLimitCategory;
  caseStudies: OverLimitCategory;
  shares: OverLimitShareCategory;
  storage: OverLimitStorageCategory;
  overLimitCategories: string[];
}

const GRACE_PERIOD_DAYS = 30;

/**
 * Pure function: compute over-limit status from existing usage data.
 * No database calls — takes pre-fetched data.
 */
export function getOverLimitStatus(
  usageSummary: {
    documents: LimitCheckResult;
    imaging: LimitCheckResult;
    voiceNotes: LimitCheckResult;
    medications: LimitCheckResult;
    caseStudies: LimitCheckResult;
    shares: LimitCheckResult;
    profiles: LimitCheckResult;
  },
  storageUsage: StorageLimitCheckResult | null,
  downgradedAt: string | null,
): OverLimitStatus {
  const profiles: OverLimitCategory = {
    isOver: usageSummary.profiles.current > usageSummary.profiles.max,
    current: usageSummary.profiles.current,
    max: usageSummary.profiles.max,
  };

  const documents: OverLimitCategory = {
    isOver: usageSummary.documents.current > usageSummary.documents.max,
    current: usageSummary.documents.current,
    max: usageSummary.documents.max,
  };

  const imaging: OverLimitCategory = {
    isOver: usageSummary.imaging.current > usageSummary.imaging.max,
    current: usageSummary.imaging.current,
    max: usageSummary.imaging.max,
  };

  const voiceNotes: OverLimitCategory = {
    isOver: usageSummary.voiceNotes.current > usageSummary.voiceNotes.max,
    current: usageSummary.voiceNotes.current,
    max: usageSummary.voiceNotes.max,
  };

  const medications: OverLimitCategory = {
    isOver: usageSummary.medications.current > usageSummary.medications.max,
    current: usageSummary.medications.current,
    max: usageSummary.medications.max,
  };

  const caseStudies: OverLimitCategory = {
    isOver: usageSummary.caseStudies.current > usageSummary.caseStudies.max,
    current: usageSummary.caseStudies.current,
    max: usageSummary.caseStudies.max,
  };

  // Grace period for shares: 30 days from downgrade date
  let gracePeriodEnd: Date | null = null;
  let isGracePeriodActive = false;
  if (downgradedAt) {
    gracePeriodEnd = new Date(downgradedAt);
    gracePeriodEnd.setDate(gracePeriodEnd.getDate() + GRACE_PERIOD_DAYS);
    isGracePeriodActive = new Date() < gracePeriodEnd;
  }

  const shares: OverLimitShareCategory = {
    isOver: usageSummary.shares.current > usageSummary.shares.max,
    current: usageSummary.shares.current,
    max: usageSummary.shares.max,
    gracePeriodEnd,
    isGracePeriodActive,
  };

  const storage: OverLimitStorageCategory = {
    isOver: storageUsage ? storageUsage.usedBytes > storageUsage.maxBytes : false,
    usedBytes: storageUsage?.usedBytes ?? 0,
    maxBytes: storageUsage?.maxBytes ?? 0,
  };

  const overLimitCategories: string[] = [];
  if (profiles.isOver) overLimitCategories.push('profiles');
  if (documents.isOver) overLimitCategories.push('documents');
  if (imaging.isOver) overLimitCategories.push('imaging');
  if (voiceNotes.isOver) overLimitCategories.push('voiceNotes');
  if (medications.isOver) overLimitCategories.push('medications');
  if (caseStudies.isOver) overLimitCategories.push('caseStudies');
  if (shares.isOver) overLimitCategories.push('shares');
  if (storage.isOver) overLimitCategories.push('storage');

  return {
    isOverAnyLimit: overLimitCategories.length > 0,
    profiles,
    documents,
    imaging,
    voiceNotes,
    medications,
    caseStudies,
    shares,
    storage,
    overLimitCategories,
  };
}

/**
 * Check if a specific profile is restricted (read-only) due to being over the profile limit.
 *
 * A profile is restricted when:
 * - User is over their profile limit
 * - AND the profile is not the "self" profile (owner always works)
 * - AND the profile is not among the first N allowed profiles (sorted by creation date, owner first)
 */
export function isProfileRestricted(
  profileId: string,
  allProfiles: Array<{ id: string; relationship: string; created_at: string }>,
  maxProfiles: number,
): boolean {
  if (allProfiles.length <= maxProfiles) {
    return false;
  }

  // Sort: owner ('self') first, then by creation date ascending
  const sorted = [...allProfiles].sort((a, b) => {
    if (a.relationship === 'self') return -1;
    if (b.relationship === 'self') return 1;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  // First N profiles are allowed, rest are restricted
  const allowedIds = new Set(sorted.slice(0, maxProfiles).map((p) => p.id));
  return !allowedIds.has(profileId);
}

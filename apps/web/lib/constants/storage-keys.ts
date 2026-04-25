/**
 * Centralized localStorage keys for the application.
 * All localStorage keys should be defined here for consistency and easy maintenance.
 */

// Prefix for all Halaty localStorage keys
const PREFIX = "halaty" as const;

// ============================================================================
// View Mode Keys - Track user's preferred view (grid/table/list)
// ============================================================================
export const STORAGE_KEYS = {
  // View modes
  DOCUMENTS_VIEW_MODE: `${PREFIX}:documents:view-mode`,
  IMAGING_VIEW_MODE: `${PREFIX}:imaging:view-mode`,
  MEDICATIONS_VIEW_MODE: `${PREFIX}:medications:view-mode`,
  FAMILY_VIEW_MODE: `${PREFIX}:family:view-mode`,
  CASE_STUDIES_VIEW_MODE: `${PREFIX}:case-studies:view-mode`,
  SHARES_VIEW_MODE: `${PREFIX}:shares:view-mode`,
  VOICE_NOTES_VIEW_MODE: `${PREFIX}:voice-notes:view-mode`,

  // Column settings for data tables
  DOCUMENTS_COLUMN_SETTINGS: `${PREFIX}:documents:column-settings`,
  IMAGING_COLUMN_SETTINGS: `${PREFIX}:imaging:column-settings`,
  CASE_STUDIES_COLUMN_SETTINGS: `${PREFIX}:case-studies:column-settings`,
  SHARES_COLUMN_SETTINGS: `${PREFIX}:shares:column-settings`,

  // Application preferences
  THEME: `${PREFIX}-theme`,
  LOCALE: `${PREFIX}-locale`,
  RECENT_SEARCHES: `${PREFIX}-recent-searches`,

  // Banners
  OVER_LIMIT_BANNER_DISMISSED: `${PREFIX}:over-limit-banner-dismissed`,

  // Onboarding
  TOUR_COMPLETED: `${PREFIX}:tour-completed`,
  /**
   * Set on sessionStorage (NOT localStorage) when the user clicks "Take a Tour"
   * after already completing it. The dashboard-tour reader consumes + clears
   * this on mount to force-show the welcome dialog regardless of the server's
   * `onboarding_completed_at`. Session-scoped so a tab close doesn't replay.
   */
  TOUR_REPLAY_REQUEST: `${PREFIX}:tour-replay-request`,
} as const;

// Type for storage keys
export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

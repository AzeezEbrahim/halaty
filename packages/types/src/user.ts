import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Enum Types
// =============================================================================

export type UserStatus = Database['public']['Enums']['user_status'];
export type AppLanguage = Database['public']['Enums']['app_language'];
export type AppTheme = Database['public']['Enums']['app_theme'];

// =============================================================================
// Database Row Types
// =============================================================================

type UsersTable = Database['public']['Tables']['users'];

/** Full user row from database */
export type User = UsersTable['Row'];

/** Fields for inserting a new user */
export type UserInsert = UsersTable['Insert'];

/** Fields for updating an existing user */
export type UserUpdate = UsersTable['Update'];

// =============================================================================
// Domain Types
// =============================================================================

/** User with loaded active profile (for API responses) */
export interface UserWithActiveProfile extends User {
  activeProfile: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    avatarColor: string | null;
  } | null;
}

/** User preferences subset */
export interface UserPreferences {
  preferredLanguage: AppLanguage;
  preferredTheme: AppTheme;
}

/** Account status change info */
export interface UserStatusChange {
  previousStatus: UserStatus;
  newStatus: UserStatus;
  changedAt: Date;
  reason?: string;
}

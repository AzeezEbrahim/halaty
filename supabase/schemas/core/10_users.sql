-- ==========================================================================
-- FILE: 10_users.sql
-- SCHEMA: core
-- DESCRIPTION: User accounts and health profiles
--
-- TABLES: users, profiles
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - Each user has exactly one "owner" profile (self)
--   - Family plan users can have additional family_member profiles
--   - active_profile_id FK is in 29_foreign_keys.sql (circular ref)
-- ==========================================================================

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    external_auth_id uuid NOT NULL,
    email text NOT NULL,
    phone text,
    status public.user_status DEFAULT 'active'::public.user_status NOT NULL,
    active_profile_id uuid,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    email_2fa_enabled boolean DEFAULT false NOT NULL,
    two_factor_pending boolean DEFAULT false NOT NULL,
    onboarding_completed_at timestamptz,
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_email_key UNIQUE (email),
    CONSTRAINT users_external_auth_id_key UNIQUE (external_auth_id)
);
COMMENT ON TABLE public.users IS 'Account holders who authenticate with the system';
COMMENT ON COLUMN public.users.external_auth_id IS 'Maps to auth provider user ID (e.g., Supabase auth.users.id)';
COMMENT ON COLUMN public.users.active_profile_id IS 'Currently selected profile for the user session';
COMMENT ON COLUMN public.users.two_factor_pending IS 'TRUE when the current session has authenticated with a password but has NOT yet passed the email 2FA challenge. Server-side source of truth for 2FA enforcement (the halaty-2fa-pending cookie is UX only). Set on sign-in, cleared on successful code verification. Service-role-only writable.';
COMMENT ON COLUMN public.users.onboarding_completed_at IS 'When the user dismissed/completed the dashboard tour. NULL means new user — show tour on next sign-in (any device). Non-null means do not show tour again.';

CREATE INDEX idx_users_email ON public.users USING btree (email);
CREATE INDEX idx_users_external_auth_id ON public.users USING btree (external_auth_id);
CREATE INDEX idx_users_status ON public.users USING btree (status) WHERE (status <> 'deleted'::public.user_status);

-- ---------------------------------------------------------------------------

CREATE TABLE public.profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    profile_type public.profile_type NOT NULL,
    relationship public.relationship NOT NULL,
    first_name text NOT NULL,
    last_name text DEFAULT ''::text NOT NULL,
    date_of_birth date,
    gender public.gender,
    avatar_url text,
    avatar_color text,
    height_cm numeric(5,2),
    weight_kg numeric(5,2),
    blood_type text,
    allergies text[] DEFAULT '{}'::text[] NOT NULL,
    chronic_conditions text[] DEFAULT '{}'::text[] NOT NULL,
    important_notes text DEFAULT ''::text NOT NULL,
    is_smoker boolean DEFAULT false NOT NULL,
    is_nicotine_user boolean DEFAULT false NOT NULL,
    family_chronic_diseases text[] DEFAULT '{}'::text[] NOT NULL,
    display_order integer DEFAULT 1 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT profiles_pkey PRIMARY KEY (id),
    CONSTRAINT profiles_user_name_unique UNIQUE (user_id, first_name, last_name),
    CONSTRAINT profiles_blood_type_valid CHECK (blood_type IS NULL OR blood_type ~ '^(A|B|AB|O)[+-]$'),
    CONSTRAINT profiles_display_order_positive CHECK (display_order > 0),
    CONSTRAINT profiles_height_valid CHECK (height_cm IS NULL OR (height_cm >= 0 AND height_cm <= 300)),
    CONSTRAINT profiles_weight_valid CHECK (weight_kg IS NULL OR (weight_kg >= 0 AND weight_kg <= 500))
);
COMMENT ON TABLE public.profiles IS 'Health record container for an individual (owner or family member)';
COMMENT ON COLUMN public.profiles.profile_type IS 'owner = the account holder, family_member = dependent';
COMMENT ON COLUMN public.profiles.relationship IS 'Relationship to the account owner';
COMMENT ON COLUMN public.profiles.display_order IS 'Sort order in profile list (1-based)';

CREATE INDEX idx_profiles_user_id ON public.profiles USING btree (user_id);
CREATE UNIQUE INDEX idx_profiles_one_owner_per_user ON public.profiles USING btree (user_id) WHERE (profile_type = 'owner'::public.profile_type);

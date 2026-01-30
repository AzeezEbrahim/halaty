-- =============================================================================
-- Seed Data for Development
-- =============================================================================
-- This file creates test data for local development.
-- Run with: pnpm db:reset (automatically executes after migrations)
--
-- Note: In production, users are created via Supabase Auth trigger.
-- This seed data bypasses auth for testing purposes.

-- =============================================================================
-- Test User (simulating auth.users entry)
-- =============================================================================
-- In local development, we manually create auth.users entries for testing

INSERT INTO auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    confirmation_token,
    recovery_token
)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'test@halaty.local',
    crypt('testpassword123', gen_salt('bf')),
    now(),
    now(),
    now(),
    '',
    ''
)
ON CONFLICT (id) DO NOTHING;

-- The auth trigger should create the user record, but let's ensure it exists
-- Note: handle_new_user trigger fires automatically on auth.users insert

-- =============================================================================
-- Verify Seed Data
-- =============================================================================
-- After running seed, you should see:
-- - 1 user in public.users
-- - 1 owner profile in public.profiles
-- - 1 free subscription in public.subscriptions
-- - 1 AI credits record in public.ai_credits
-- - 1 storage_usage record in public.storage_usage

-- =============================================================================
-- Additional Test Data (Optional)
-- =============================================================================
-- Uncomment below to add sample documents, medications, etc.

/*
-- Sample document (requires profile_id from above)
INSERT INTO public.documents (
    id,
    profile_id,
    title,
    file_path,
    file_name,
    file_size_bytes,
    file_format,
    document_date,
    hospital_name,
    tags
)
SELECT
    '00000000-0000-0000-0000-000000000010',
    p.id,
    'Blood Test Results - January 2026',
    'test-user/profile-1/doc-1.pdf',
    'blood_test_2026_01.pdf',
    1048576, -- 1MB
    'pdf',
    '2026-01-15',
    'City Hospital',
    ARRAY['blood test', 'routine', '2026']
FROM public.profiles p
JOIN public.users u ON p.user_id = u.id
WHERE u.email = 'test@halaty.local'
LIMIT 1
ON CONFLICT DO NOTHING;

-- Sample medication
INSERT INTO public.medications (
    id,
    profile_id,
    name,
    dosage,
    frequency,
    instructions,
    start_date,
    is_active,
    prescribed_by
)
SELECT
    '00000000-0000-0000-0000-000000000020',
    p.id,
    'Vitamin D3',
    '2000 IU',
    'Once daily',
    'Take with food',
    '2026-01-01',
    true,
    'Dr. Smith'
FROM public.profiles p
JOIN public.users u ON p.user_id = u.id
WHERE u.email = 'test@halaty.local'
LIMIT 1
ON CONFLICT DO NOTHING;
*/

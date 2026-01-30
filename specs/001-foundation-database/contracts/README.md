# API Contracts: Foundation & Complete Database Design

**Feature**: 001-foundation-database | **Date**: 2026-01-30

## Note

PRD-1 (Foundation & Database) does not define API endpoints. This feature establishes:

- Database schema and migrations
- Shared packages (`@workspace/supabase`, `@workspace/types`)
- Storage bucket configuration
- Environment configuration
- Development workflow documentation

## API Contracts Location

API endpoint contracts will be defined in **PRD-2 (Backend API)**:

- REST endpoints via Supabase Edge Functions
- Authentication flows
- File upload endpoints
- AI processing endpoints

## Database Access Patterns

For PRD-2 reference, here are the primary data access patterns this schema supports:

### User & Profile

```typescript
// Get current user with active profile
const { data: user } = await supabase
  .from('users')
  .select('*, profiles(*)')
  .eq('external_auth_id', auth.uid())
  .single();

// Switch active profile
await supabase
  .from('users')
  .update({ active_profile_id: profileId })
  .eq('id', userId);
```

### Documents

```typescript
// List documents for profile
const { data: docs } = await supabase
  .from('documents')
  .select('*')
  .eq('profile_id', profileId)
  .order('document_date', { ascending: false });

// Get document with extracted data
const { data: doc } = await supabase
  .from('documents')
  .select('*, lab_results(*), vital_signs(*)')
  .eq('id', documentId)
  .single();
```

### Case Studies & Shares

```typescript
// Create case study with items
const { data: caseStudy } = await supabase
  .from('case_studies')
  .insert({ profile_id, title, patient_display_name })
  .select()
  .single();

// Add items to case study
await supabase
  .from('case_study_items')
  .insert(items.map((item, i) => ({
    case_study_id: caseStudy.id,
    document_id: item.documentId,
    display_order: i + 1
  })));

// Create share
const { data: share } = await supabase
  .from('shares')
  .insert({
    case_study_id: caseStudy.id,
    share_token: generateToken(),
    short_code: generateShortCode(),
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
  })
  .select()
  .single();
```

### Storage Operations

```typescript
// Upload document
const path = `documents/${userId}/${profileId}/${documentId}.pdf`;
const { data, error } = await supabase.storage
  .from('documents')
  .upload(path, file);

// Get signed URL for download
const { data: { signedUrl } } = await supabase.storage
  .from('documents')
  .createSignedUrl(path, 3600); // 1 hour
```

## See Also

- `data-model.md` - Full entity definitions
- `packages/supabase/README.md` - Client usage
- `packages/types/README.md` - Type definitions

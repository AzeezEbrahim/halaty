# Feature Specification: Foundation & Complete Database Design

**Feature Branch**: `001-foundation-database`
**Created**: 2026-01-30
**Status**: Draft
**Input**: PRD-1 - Foundation & Database: Packages, configs, env files, complete DB schema, migrations

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Developer Project Setup (Priority: P1)

A new developer joins the Halaty project and needs to set up their local development environment. They clone the repository, configure their environment variables, and start the local database to begin development work.

**Why this priority**: Without a working local development environment, no other development work can proceed. This is the critical foundation that enables all subsequent features.

**Independent Test**: Can be fully tested by having a new developer clone the repository, follow setup instructions, and verify they can connect to the local database and run the application.

**Acceptance Scenarios**:

1. **Given** a freshly cloned repository, **When** a developer copies `.env.example` to `.env` and fills in local values, **Then** all required environment variables are documented and the application can start without missing configuration errors.

2. **Given** a configured environment, **When** a developer runs the database start command, **Then** the local database starts successfully within 60 seconds with all required services available.

3. **Given** a running local database, **When** a developer runs the migration command, **Then** all database tables, enums, and constraints are created successfully without errors.

4. **Given** completed migrations, **When** a developer runs the type generation command, **Then** typed database definitions are generated and available for use in application code.

---

### User Story 2 - Shared Package Consumption (Priority: P2)

A frontend or backend developer needs to use shared database types and Supabase clients in their application code. They import from the centralized packages and get full type safety and consistent configurations.

**Why this priority**: Shared packages enable consistent code patterns across the monorepo and prevent duplication. This depends on User Story 1 being complete.

**Independent Test**: Can be tested by creating a simple component or function that imports types and clients from shared packages and successfully compiles without type errors.

**Acceptance Scenarios**:

1. **Given** the shared Supabase package exists, **When** an application imports the browser client, **Then** it receives a properly configured client with correct environment variable bindings.

2. **Given** the shared Supabase package exists, **When** an application imports the server client, **Then** it receives a client suitable for server-side rendering with proper authentication handling.

3. **Given** the shared types package exists, **When** an application imports entity types, **Then** it receives fully typed interfaces matching the database schema with validation schemas included.

4. **Given** generated database types, **When** the types package is built, **Then** all exported types are compatible with the auto-generated database definitions.

---

### User Story 3 - Database Schema Verification (Priority: P3)

A developer needs to verify that the database schema correctly represents the health records domain model, including proper relationships, constraints, and data integrity rules.

**Why this priority**: Schema correctness is critical for data integrity but can be verified after the basic setup is working. Issues found here don't block development but must be resolved before production.

**Independent Test**: Can be tested by running schema validation queries and attempting to insert sample data that exercises all relationships and constraints.

**Acceptance Scenarios**:

1. **Given** the users and profiles tables exist, **When** a user record is created, **Then** an owner profile can be associated with it and the relationship is enforced by foreign key constraints.

2. **Given** document and imaging tables exist, **When** records are created for a profile, **Then** proper cascade behaviors are enforced (records cannot exist without a valid profile).

3. **Given** subscription and AI credit tables exist, **When** a subscription is created for a user, **Then** the tier limits and credit allocations are properly tracked and constrained.

4. **Given** audit logging is configured, **When** any data modification occurs, **Then** the change is recorded with timestamp, user context, and before/after values.

---

### User Story 4 - Storage Bucket Configuration (Priority: P4)

A developer or the system needs to store and retrieve files (avatars, documents, medical images) with appropriate access controls and organization.

**Why this priority**: File storage is needed for the application to function but depends on the database schema being in place first. Storage policies depend on user/profile relationships.

**Independent Test**: Can be tested by uploading test files to each bucket type and verifying access controls work correctly.

**Acceptance Scenarios**:

1. **Given** storage buckets are configured, **When** an avatar is uploaded, **Then** it is stored in the public avatars bucket with the correct path pattern.

2. **Given** storage buckets are configured, **When** a private document is uploaded, **Then** it is stored in the private documents bucket and only accessible to authorized users.

3. **Given** file size limits are configured, **When** a file exceeding the limit is uploaded, **Then** the upload is rejected with a clear error message.

4. **Given** storage policies exist, **When** a user attempts to access another user's files, **Then** the access is denied by the storage policy.

---

### Edge Cases

- What happens when the database service fails to start due to port conflicts?
- How does the system handle migration failures mid-execution?
- What happens when environment variables are missing or malformed?
- How does the system behave when the types package is imported before types are generated?
- What happens when storage upload fails due to network issues?
- How does the system handle concurrent migrations from multiple developers?

## Requirements *(mandatory)*

### Functional Requirements

#### Environment Configuration
- **FR-001**: System MUST provide a documented `.env.example` file at the repository root with all required environment variables
- **FR-002**: System MUST provide app-specific `.env.example` files where apps have unique configuration needs
- **FR-003**: Environment variables MUST be grouped by service with descriptive comments
- **FR-004**: System MUST fail fast with clear error messages when required environment variables are missing

#### Shared Packages
- **FR-005**: System MUST provide a centralized Supabase client package (`packages/supabase`) with browser and server clients
- **FR-006**: System MUST provide a centralized types package (`packages/types`) with all domain entity types
- **FR-007**: Shared packages MUST be importable by all apps in the monorepo without circular dependencies
- **FR-008**: Types package MUST include validation schemas for all entities that require user input validation

#### Database Schema
- **FR-009**: Database MUST support user accounts with profile management (one owner profile, multiple family member profiles per user)
- **FR-010**: Database MUST support document storage with metadata (title, dates, tags, processing status)
- **FR-011**: Database MUST support medical imaging studies with DICOM-compatible metadata (study/series/instance hierarchy)
- **FR-012**: Database MUST support extracted health data (lab results, vital signs) with reference ranges and abnormal flags
- **FR-013**: Database MUST support case study creation with selective inclusion of documents and images
- **FR-014**: Database MUST support secure sharing with expiration, password protection, and access logging
- **FR-015**: Database MUST support medication tracking with active/inactive status and prescriber information
- **FR-016**: Database MUST support subscription tiers with resource limits (profiles, records, storage, AI credits)
- **FR-017**: Database MUST support notification delivery with types, priorities, and read status
- **FR-018**: Database MUST support background job tracking for async processing workflows
- **FR-019**: Database MUST maintain audit logs for all data modifications with before/after values

#### Migration Architecture
- **FR-020**: Migrations MUST be split into portable core layer (pure PostgreSQL) and Supabase-specific overlay layer
- **FR-021**: Core migrations MUST NOT reference Supabase-specific features (auth schema, RLS, storage)
- **FR-022**: Overlay migrations MUST implement Row Level Security policies for multi-tenant data isolation
- **FR-023**: Overlay migrations MUST configure storage buckets with appropriate access policies
- **FR-024**: Overlay migrations MUST implement auth hooks for automatic user/profile creation on signup

#### Storage Configuration
- **FR-025**: System MUST provide a public avatars bucket with 5MB file size limit
- **FR-026**: System MUST provide a private documents bucket with 50MB file size limit
- **FR-027**: System MUST provide a private imaging bucket with 500MB per study size limit
- **FR-028**: System MUST provide a private medications bucket with 10MB file size limit
- **FR-029**: System MUST provide a private thumbnails bucket with 1MB file size limit
- **FR-030**: Storage paths MUST follow consistent patterns including user and profile identifiers

#### Development Workflow
- **FR-031**: System MUST provide npm scripts for starting, stopping, and resetting the local database
- **FR-032**: System MUST provide npm scripts for generating database types
- **FR-033**: Database tasks MUST be integrated with the monorepo build system (Turborepo)
- **FR-034**: System MUST provide seed data for development and testing purposes

#### Documentation Requirements
- **FR-035**: `packages/supabase/` MUST include a README documenting: creating new migrations, applying migrations to local dev, rolling back migrations, type generation workflow, and troubleshooting common issues
- **FR-036**: `packages/types/` MUST include a README documenting: type structure, how types are generated, how to extend types manually, and validation schema usage
- **FR-037**: `supabase/migrations/` MUST include a README documenting: dual-layer architecture (core vs overlay), migration naming conventions, execution order, and how to add new tables/columns
- **FR-038**: Root-level documentation MUST include a quick-start guide covering the complete local development setup from clone to running application
- **FR-039**: Each package README MUST include a "For PRD-2 (Backend)" section explaining how backend developers should interact with that package
- **FR-040**: Documentation MUST include command examples with expected output for all database operations

### Key Entities

- **User**: Account holder who authenticates with the system. Has preferences (language, theme), status, and one active profile at a time. Owns multiple profiles.

- **Profile**: Health record container for an individual (owner or family member). Contains personal information (name, DOB, gender), health baseline (height, weight, blood type), and medical notes (allergies, conditions). All health records belong to a profile.

- **Document**: Uploaded file (PDF, JPG, PNG) containing health information. Has metadata (title, dates, source), processing status, and AI-extracted content (OCR text, summary).

- **Imaging Study**: DICOM medical imaging study containing multiple series and instances. Tracks modality, body part, and study metadata with hierarchical organization.

- **Lab Result**: Extracted test result from a document with value, unit, reference range, and abnormality indicators. Links back to source document.

- **Vital Sign**: Health measurement (blood pressure, heart rate, etc.) with value, unit, and measurement context.

- **Case Study**: Curated collection of documents and images for sharing with healthcare providers. Contains patient display name and clinical context.

- **Share**: Access grant for a case study with token, optional password, expiration, and access logging.

- **Medication**: Tracked medication with dosage, frequency, active status, and prescriber information.

- **Subscription**: User's subscription tier defining resource limits and feature access.

- **AI Credit**: Tracked credits for AI-powered features with monthly allocation and transaction history.

- **Notification**: System message to user with type, priority, and read status.

- **Processing Job**: Background task tracking for async operations (OCR, AI analysis) with progress and result.

- **Audit Log**: Record of data changes with action, entity, before/after values, and context.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: New developers can complete local environment setup and run migrations successfully within 15 minutes following documentation
- **SC-002**: All 20+ database tables are created with correct relationships and constraints verified by schema inspection
- **SC-003**: Type generation produces typed interfaces for 100% of database tables with zero manual intervention
- **SC-004**: Shared packages can be imported and used in application code with zero type errors during compilation
- **SC-005**: Storage buckets accept and reject files correctly based on configured size limits (100% accuracy)
- **SC-006**: Row Level Security policies correctly isolate user data (verified by attempting cross-user access)
- **SC-007**: Database reset and re-migration completes successfully without manual cleanup steps
- **SC-008**: Monorepo build succeeds with all packages compiling without errors after type generation
- **SC-009**: A developer unfamiliar with the codebase can execute any documented database operation by following README instructions without external help
- **SC-010**: PRD-2 handoff sections in each package README provide sufficient context for backend developers to begin work without requiring PRD-1 developer consultation

## Clarifications

### Session 2026-01-30

- Q: What documentation scope is required for migration workflows and codebase navigation? → A: Comprehensive README documentation for every important folder/package in the codebase, covering operations, commands, troubleshooting, and handoff context for subsequent PRDs.

## Assumptions

- Supabase CLI is installed locally on developer machines (version 1.x or higher)
- Docker is available for running the local Supabase stack
- pnpm is the package manager for the monorepo
- PostgreSQL 15+ features are available in the Supabase local instance
- Developers have basic familiarity with environment variable configuration

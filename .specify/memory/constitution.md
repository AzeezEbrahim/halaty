<!--
==============================================================================
SYNC IMPACT REPORT
==============================================================================
Version Change: 1.0.0 → 1.1.0 (New principle added)
Modified Principles: None
Added Sections:
  - VIII. Simplicity First (NON-NEGOTIABLE) - Solo project, no over-engineering
Removed Sections: None
Templates Requiring Updates:
  - .specify/templates/plan-template.md: ✅ Compatible
  - .specify/templates/spec-template.md: ✅ Compatible
  - .specify/templates/tasks-template.md: ✅ Compatible
  - .specify/templates/checklist-template.md: ✅ Compatible
  - .specify/templates/agent-file-template.md: ✅ Compatible
Follow-up TODOs: None
==============================================================================
-->

# Halaty Constitution

## Core Principles

### I. Real Data First (NON-NEGOTIABLE)

All implementations MUST use real, dynamic data from actual sources. This principle ensures
production-ready code from the start.

**Rules:**
- NO mockup data, static values, or hardcoded content in any deliverable code
- NO placeholder images, lorem ipsum, or sample variables that simulate real behavior
- All data MUST flow from actual database queries, API responses, or user input
- Test data MUST be created via seed files or test fixtures, never inline hardcoded values
- Environment-specific configuration MUST use environment variables, never hardcoded strings

**Rationale:** Hardcoded values create technical debt, mask integration issues, and require
rework before production deployment. Real data integration from day one surfaces problems early.

### II. Skills-Driven Development (NON-NEGOTIABLE)

All technical work MUST leverage available skills/agents for specialized domains. This ensures
best practices, consistency, and expertise across the codebase.

**Rules:**
- Database schema design MUST use database/Supabase skills for guidance
- Turborepo configuration MUST use turborepo skills for monorepo best practices
- Backend development MUST use backend/API skills for patterns and security
- Browser/frontend work MUST use frontend/React/Next.js skills
- Supabase CLI operations MUST use Supabase-specific skills for correct commands
- When in doubt about a domain, search for and apply relevant skills BEFORE implementation

**Rationale:** Skills encode accumulated best practices and prevent common mistakes. Direct
implementation without skill consultation leads to inconsistent patterns and missed optimizations.

### III. Thorough Implementation (NON-NEGOTIABLE)

Every implementation MUST be complete, production-ready, and fully functional. Shortcuts and
placeholder implementations are prohibited.

**Rules:**
- NO "TODO: implement later" comments that skip essential functionality
- NO partial implementations that require follow-up to be usable
- Error handling MUST be comprehensive, not stubbed or ignored
- Edge cases MUST be handled, not deferred
- Validation MUST be complete, not minimal
- NO lazy patterns like `any` types, catch-all error handlers, or empty implementations

**Rationale:** Lazy implementations accumulate as technical debt and create fragile systems.
Complete implementations the first time reduce total effort and increase reliability.

### IV. Environment Configuration Standards

All sensitive configuration and API keys MUST follow secure, documented patterns.

**Rules:**
- Every API key, secret, or sensitive value MUST be in environment variables
- A `.env.example` file MUST exist at the appropriate level (root and/or app-specific)
- `.env.example` MUST document every required variable with placeholder format
- Real secrets MUST NEVER be committed to version control
- Default values in `.env.example` MUST be clearly marked as placeholders
- Format: `VARIABLE_NAME=your-value-here` or `VARIABLE_NAME=` for required empty values

**Rationale:** Proper environment configuration prevents security breaches, enables easy
onboarding, and supports multiple deployment environments.

### V. Incremental Development with Commits

Work MUST proceed in small, atomic steps with frequent commits. This ensures reviewable
progress and safe rollback points.

**Rules:**
- Features MUST be divided into discrete, independently committable tasks
- Each commit MUST represent a single logical change that passes all checks
- Commit messages MUST clearly describe what changed and why
- NO massive commits that combine multiple unrelated changes
- Commits MUST happen after completing each task, feature, or logical unit
- Work MUST be verifiable at each step before proceeding to the next

**Rationale:** Small commits create clear history, enable easy code review, provide rollback
safety, and make debugging straightforward through bisection.

### VI. Task Decomposition

Complex work MUST be broken into smaller, manageable tasks. This enables parallel work,
clear progress tracking, and reduces cognitive load.

**Rules:**
- NO "implement entire feature" tasks - break into specific components
- Each task MUST be completable in a focused work session
- Tasks MUST have clear acceptance criteria and definition of done
- Dependencies between tasks MUST be explicitly identified
- Parallel-safe tasks MUST be marked as such for concurrent execution
- Task granularity: prefer many small tasks over few large ones

**Rationale:** Small tasks are easier to estimate, review, and complete. They provide clear
progress indicators and reduce the risk of stuck work.

### VII. Context Refresh Protocol

Before starting or resuming work, the current state MUST be understood through systematic
file and documentation review.

**Rules:**
- After every conversation compaction, MUST read project tree structure
- After every conversation compaction, MUST read current PRD/specification
- Before modifying files, MUST read their current state
- MUST understand existing patterns before adding new code
- MUST check for recent changes that might affect planned work
- When unsure of project state, refresh context before proceeding

**Rationale:** Stale context leads to conflicts, duplicate implementations, and inconsistent
patterns. Fresh context ensures coherent contributions.

### VIII. Simplicity First (NON-NEGOTIABLE)

This is a solo developer project. Keep everything simple and functional. Do not over-engineer.

**Rules:**
- NO enterprise-level patterns for a solo project (complex CI/CD, extensive monitoring, etc.)
- NO unnecessary abstractions - write direct, readable code
- Skip infrastructure questions that don't impact core functionality
- Prioritize "does it work?" over "is it perfectly architected?"
- When in doubt, choose the simpler solution
- Focus on shipping a functional app, not building a framework

**Rationale:** Over-engineering kills solo projects. Time spent on unnecessary complexity is
time not spent on features users care about. A working simple app beats an unfinished complex one.

## Development Workflow

**Process for all development work:**

1. **Context Gathering**: Read file tree and active PRD
2. **Task Identification**: Break work into small, specific tasks
3. **Skill Consultation**: Load relevant skills for the domain
4. **Implementation**: Complete each task thoroughly with real data
5. **Verification**: Confirm task completion meets acceptance criteria
6. **Commit**: Create atomic commit with clear message
7. **Repeat**: Move to next task

**Gates:**
- NO proceeding to implementation without skill consultation for specialized domains
- NO commits without passing linting and type checks
- NO task marked complete without verification

## Configuration Standards

**Required `.env.example` structure:**
- Group variables by service/purpose with comments
- Document which variables are required vs optional
- Provide format hints for complex values
- Keep synchronized with actual `.env` requirements

**Example format:**
```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# API Keys (required)
OPENAI_API_KEY=sk-your-key-here
```

## Governance

This Constitution supersedes all ad-hoc practices and informal conventions. Amendments require:

1. Documentation of the proposed change and rationale
2. Review of impact on existing code and workflows
3. Update to this document with version increment
4. Propagation to all dependent templates and documentation

**Compliance:**
- All code reviews MUST verify adherence to these principles
- Non-compliance MUST be flagged and corrected before merge
- Exceptions require explicit documentation and justification

**Version Policy:**
- MAJOR: Principle removal or fundamental redefinition
- MINOR: New principle addition or material guidance expansion
- PATCH: Clarifications, typos, non-semantic refinements

**Version**: 1.1.0 | **Ratified**: 2026-01-30 | **Last Amended**: 2026-01-30

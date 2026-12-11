# Jira/Confluence Automation Constitution

## Core Principles

### I. Spec-First Development
Every feature starts with a specification (`/speckit.specify`) and a plan (`/speckit.plan`) before any code is written. Specs describe user needs and acceptance criteria, not implementation. Code that contradicts the spec is a bug in the code or an outdated spec; fix whichever is wrong in the same change.

### II. Test-First, Verifiable Work (NON-NEGOTIABLE)
- Tests are written before or alongside implementation, and a task is not done until its tests pass.
- Backend: unit tests for services and integration tests for API routes and database access, run against a real PostgreSQL 15 container, not mocks of the database layer.
- Frontend: component tests for logic-bearing components and tests for API-client behavior.
- Calls to Jira and Confluence are mocked or recorded in tests. Automated tests never hit real Atlassian instances.

### III. Layered Architecture and Clear Boundaries
- Frontend (React) talks only to the backend REST API. It never calls Jira, Confluence or the database directly.
- Backend routes handle HTTP concerns only. Business logic lives in services, and external access lives behind client modules (`jiraClient`, `confluenceClient`) and repositories.
- Integrations with Jira and Confluence are isolated behind interfaces so they can be replaced or stubbed.

### IV. Security and Secrets
- No secrets, tokens or credentials in source control. App configuration and secrets come from environment variables, with a committed `.env.example` containing placeholders only.
- The only secret data persisted in the database is each user's Atlassian OAuth tokens, encrypted at rest (AES-256-GCM) with a key supplied through an environment variable.
- Atlassian API tokens and OAuth credentials stay server-side and are never exposed to the browser or written to logs.
- All external input is validated at the API boundary. Database access uses parameterized queries only.
- Dependencies are kept current, and known-vulnerable packages are fixed before release.

### V. Reliable Automation
- Automation actions that write to Jira or Confluence must be idempotent or protected against duplicates, and must be safe to retry.
- Failures (authentication, validation, rate limits, network) are surfaced with actionable errors. The system never reports success for a failed operation.
- Respect Atlassian API rate limits with backoff and retries. Long-running work records its status in the database.

### VI. Simplicity
Start with the simplest design that meets the spec. Do not add abstractions, libraries or services for hypothetical needs (YAGNI). New dependencies require a stated justification in the plan.

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, TypeScript (strict) with consistent linting |
| Backend | Node.js (Active LTS line, pinned in `.nvmrc`), Express, TypeScript (strict) |
| Database | PostgreSQL 15, run via Docker / Docker Compose |
| Integrations | Jira and Confluence REST APIs |

Constraints:
- Local development and CI run PostgreSQL through Docker Compose, with the major version pinned to 15. Production may use any PostgreSQL 15 instance.
- Schema changes are made only through versioned, reversible migrations. Never edit the database by hand.
- API contracts (routes, request/response shapes, error format) are documented in the plan and kept in sync with the code.
- Use a single package manager per project and commit its lockfile.

## Development Workflow and Quality Gates

- Work follows the Spec Kit sequence: constitution, specify, (clarify), plan, tasks, (analyze), implement.
- Linting, formatting and the full test suite must pass before merge. Do not merge with failing or skipped tests.
- Changes are small and focused, made on feature branches, and reviewed via pull request. Each change is linked to its spec and GitHub issue.
- Backend errors use a consistent JSON error shape. Logs are structured and contain no secrets or personal data.
- Accessibility basics (semantic HTML, keyboard navigation, labels) apply to all frontend work.
- Documentation (README, `.env.example`, API docs) is updated in the same change as the behavior it describes.

## Governance

This constitution overrides other practices. Plans and implementations must be checked against it, and any deviation must be justified in the plan's complexity/exceptions section. Amendments require a written rationale, a version bump and an update to any affected specs or templates.

**Version**: 1.1.0 | **Ratified**: 2026-12-11 | **Last Amended**: 2026-12-11

Amendment 1.1.0: allow encrypted per-user OAuth tokens in the database (principle IV); require TypeScript; clarify the Node.js LTS wording and that production PostgreSQL need not run in Docker. Rationale: the specification chose per-user Atlassian OAuth, whose refresh tokens must be stored server-side.

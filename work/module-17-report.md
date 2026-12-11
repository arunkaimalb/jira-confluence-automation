# Module 17 Completion Report

## Specification Contents
# Specification: Jira/Confluence Automation

> Project-level specification, v1.1.0. It follows the [constitution](./constitution.md) (v1.1.0); where the two disagree, the constitution wins. Review findings that shaped this version are in [clarify.md](./clarify.md); §14 maps each finding to the section that resolves it.

## 0. Status and Decisions

### 0.1 Decisions taken (from the review)

| # | Decision | Resolves |
|---|----------|----------|
| D1 | Users sign in with Atlassian OAuth 2.0 (3LO). There is no separate app login or local account. | B2 |
| D2 | Every Jira/Confluence call runs as the signed-in user via their OAuth token, never a shared service account. | B3, C5 |
| D3 | App-level configuration and secrets come from environment variables only. The only secret data stored in the database is each user's OAuth tokens, encrypted at rest with a key from the environment. | A1 |
| D4 | Automation runs execute through a Postgres-backed queue (`pg-boss`) in a separate worker process. | B4 |
| D5 | The weekly status report is triggered manually in v1. Scheduling is a later feature (§13). | B5 |
| D6 | Artifacts stay under `spec/` and `spec/features/`, not Spec Kit's default `.specify/` and `specs/` (§9.3). | A3 |
| D7 | The app complements the existing script and agent workflow (§1.5). | A10 |
| D8 | **Interim, temporary:** the first Jira slice (FR-2) authenticates with a Jira API token from the environment instead of per-user OAuth, and runs synchronously instead of through the queue. See §0.3. | Prototype review |

### 0.3 Interim deviations in the current prototype

The Jira issue-creation slice was built before Phases 2 and 3, so it departs from decisions D1, D2 and D4. These items are removed when OAuth sign-in and the run engine land.

| Deviation | Spec says | Prototype does | Risk and mitigation |
|-----------|-----------|----------------|---------------------|
| Credential | Per-user OAuth (D1, D2) | One Jira API token from `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` | Every caller acts as the token's owner. Use only on a trusted local machine. |
| Sign-in | Every route needs a session | No authentication | Anyone who can reach the API can create issues. Mitigations: the endpoint needs `Idempotency-Key` and `X-Requested-With`, JSON bodies force a CORS preflight that the origin allowlist rejects, and the rate limit applies. Do not expose it. |
| Execution | `202` plus a queued run (D4) | Synchronous: `201` when created, `200` when an earlier request with the same key is found | No retries or backoff inside the call; a slow Jira holds the request up to 30 s |
| Duplicates | Run-id label plus run table (§4.4) | `Idempotency-Key` becomes a `jca-<uuid>` label that is searched before creating | Jira's search index can lag a few seconds, so an immediate retry after success may still duplicate |
| Pickers | Project and issue-type choices from the API (FR-2.3) | Free-text project key and issue type | Wrong values are reported by Jira as `UPSTREAM_REJECTED` |
| Run history | Every run is stored (FR-7) | Not stored | No audit trail |

### 0.2 Assumptions (not yet confirmed; change them if wrong)

- A single Atlassian Cloud site per deployment, about 50 users and 500 runs per day.
- Two roles only: `user` and `admin` (§4.2).
- English-only UI.
- Package versions in §3 come from my own knowledge, not a live registry check. Verify each with `npm view <pkg> version` when scaffolding.

## 1. Project Overview

### 1.1 Name
**Jira/Confluence Automation** (repository `jira-confluence-automation`, npm scope `@jca`).

### 1.2 Purpose
A web application and API that automates repetitive Jira and Confluence work so users do not do it by hand in the Atlassian UIs. v1 delivers:

1. Create Jira issues, singly or in bulk from CSV (GitHub issue #1).
2. Update fields on existing Jira issues.
3. Generate the weekly status report from Jira data and notes, and publish it to Confluence.
4. Export Jira issues and sprints to CSV or JSON.
5. Record every automation run in PostgreSQL, with history and safe retry.

### 1.3 Target Users

| User | Needs |
|------|-------|
| Project/delivery managers | Weekly status reports and bulk issue creation without copy and paste |
| Team leads and engineers | Repeatable automations and their own run history |
| Admins (a small set of maintainers) | See all runs, diagnose failures, retry runs, clear stale connections |

### 1.4 Scope

In scope for v1: features 1 to 5 above, Atlassian Cloud only (Jira Cloud REST API v3, Jira Software Agile API for sprints, Confluence Cloud REST API v2).

Out of scope for v1: scheduled runs, issue transitions and workflow changes, comments and attachments, custom-field support, webhooks and Jira-to-app sync, multi-site or multi-tenant use, notifications, mobile, Data Center/Server, user and permission management in Atlassian, replacing the Atlassian UIs.

### 1.5 Relationship to existing assets
- `project-jira-automation/`, `instructions/create-status-report.agent.md` and the related skills stay untouched. They are the manual, AI-assisted workflow. The app does not import from them.
- The app's report uses the same structure as that instruction (Accomplishments, Blockers, Next Week; bullets only; at most 20 lines) so output is consistent.
- All new application code goes under `apps/` and `packages/`. New automation scripts go in the app, not in `project-jira-automation/scripts`.

### 1.6 Success criteria (measurable)

| # | Criterion |
|---|-----------|
| S1 | A signed-in user creates a Jira issue from the UI and sees its key and browse URL within 15 seconds in 95% of runs when Jira responds normally. |
| S2 | Every failure shows an error code and message from §4.6 and the run is recorded as `failed`. No failed operation is ever shown as success (verified by tests for each error class). |
| S3 | A status report is generated and published to Confluence with a single user action (one form submit). |
| S4 | Retrying a failed or partially failed run never creates a duplicate Jira issue or Confluence page (verified by integration tests that fail after the remote write). |
| S5 | A user can view their runs (admins can view all), with status, timestamps, inputs and outputs. |

## 2. Functional Requirements

Priorities: **P1** must have for v1, **P2** should have. Each feature gets its own folder in `spec/features/` with a full `spec.md` before implementation; the requirements below are the project-level baseline.

### FR-1 Sign in with Atlassian (P1)
*As a user, I sign in with my Atlassian account so that the app acts with my own Jira and Confluence permissions.*
- FR-1.1 The sign-in flow is Atlassian OAuth 2.0 (3LO) authorization code flow with a validated `state` parameter and the `offline_access` scope.
- FR-1.2 After sign-in the app resolves the configured site (`ATLASSIAN_SITE_URL`) to its cloud id. If the user has no access to that site, sign-in fails with `ATLASSIAN_SITE_ACCESS_DENIED`.
- FR-1.3 A user record is created or updated on first sign-in, keyed by Atlassian `account_id`.
- FR-1.4 Sign-out ends the session only. Stored tokens remain so queued runs can finish. "Disconnect Atlassian" deletes the stored tokens, and queued runs for that user then fail with `ATLASSIAN_REAUTH_REQUIRED`.
- FR-1.5 When a user's refresh token is invalid or expired, the API returns `ATLASSIAN_REAUTH_REQUIRED` and the UI prompts to reconnect. This must not sign the user out of the app.

### FR-2 Create a Jira issue (P1, GitHub issue #1)
*As a user, I create a Jira issue from a form and get its key and URL.*
- FR-2.1 Inputs: `projectKey` (required), `issueType` (name or id, required), `summary` (required, max 255 chars), `description` (optional, plain text, max 32,000 chars), `labels` (optional, each max 255 chars, no spaces), `priority` (optional, name or id), `assigneeAccountId` (optional), `parentKey` (optional, for sub-tasks).
- FR-2.2 Plain-text descriptions are converted to Atlassian Document Format (paragraphs split on blank lines; bullet lines starting with `- ` become lists). No other formatting in v1.
- FR-2.3 The UI loads project and issue-type choices from the API (`GET /api/v1/jira/projects`, `GET /api/v1/jira/projects/:key/issue-types`).
- FR-2.4 On success the run output contains `issueKey` and `browseUrl`, shown in the UI.
- FR-2.5 Jira validation failures (missing required custom fields, invalid values, no permission) are surfaced with Jira's messages in `details` and the run is `failed`.
- FR-2.6 Acceptance: given valid input and a successful Jira response, the run ends `succeeded` with a key and URL; given a Jira `400`, the run ends `failed` with code `UPSTREAM_REJECTED`; given a revoked token, code `ATLASSIAN_REAUTH_REQUIRED`.

### FR-3 Bulk create from CSV (P2)
- FR-3.1 Upload a CSV (max 1 MB, max 200 rows) with columns `projectKey,issueType,summary,description,labels,priority,assigneeAccountId` (`labels` separated by `;`).
- FR-3.2 The whole file is validated before any issue is created. Any invalid row rejects the upload with per-row errors (row number, column, message).
- FR-3.3 Rows run as items of one run. The run is `succeeded` if all items succeed, `partially_failed` if some do, and `failed` if none do. The result lists each row's key or error.
- FR-3.4 Retrying a run retries only failed items.

### FR-4 Update a Jira issue (P1)
- FR-4.1 Inputs: `issueKey` plus any of `summary`, `description`, `labels` (replace), `priority`, `assigneeAccountId`. At least one field is required.
- FR-4.2 Updates are naturally idempotent (setting a field to the same value). Transitions are out of scope.

### FR-5 Weekly status report to Confluence (P1)
- FR-5.1 Inputs: `projectKeys` (1 to 5), `weekStart` (date, default: Monday of the previous full week in the request's IANA `timeZone`, fallback `APP_DEFAULT_TIME_ZONE`), `jql` (optional extra filter, validated and combined with `AND`), `notes` (plain text or bullet lines, max 20,000 chars), `confluenceSpaceId`, `parentPageId`, `title` (default `Weekly Status - {projectKeys} - {weekStart:YYYY-MM-DD}`), `onExisting` (`fail` default, or `update`).
- FR-5.2 Data and sections: **Accomplishments** are issues resolved during the week. **Blockers** are issues labelled `blocked` or flagged as impediment in the project; the section reads `- None` when empty. **Next Week** is built from the user's notes.
- FR-5.3 Format: bullets only, no tables or numbered lists, at most 20 lines including headings, ticket keys included, matching the structure of `instructions/create-status-report.agent.md`. When the content exceeds 20 lines the run fails with `REPORT_TOO_LONG` and does not publish.
- FR-5.4 The app builds Confluence storage format directly from structured data. User notes are HTML-escaped and converted to list items only. Raw HTML or Markdown from users is never passed through.
- FR-5.5 If a page with the same title exists under the parent: with `onExisting=fail` the run fails with `CONFLICT`; with `update` the page is updated with a new version, unless the page was not created or last updated by this app, in which case the run fails with `CONFLICT`.
- FR-5.6 Output contains the page id and URL.

### FR-6 Export Jira data (P2)
- FR-6.1 Source is one of: a JQL query, a saved filter id, or a sprint id.
- FR-6.2 Formats: CSV or JSON. Fields are chosen from an allowlist (`key, summary, status, assignee, reporter, priority, issuetype, labels, created, updated, resolutiondate, sprint`). Default is all allowlisted fields.
- FR-6.3 Maximum `EXPORT_MAX_ISSUES` (default 10,000). A larger result fails with `EXPORT_TOO_LARGE` and the user narrows the query.
- FR-6.4 The result is stored as a run artifact (max 25 MB) and available for download for 7 days, then deleted.

### FR-7 Run history and retry (P1)
- FR-7.1 Users list and view their own runs; admins see all. Filters: type, status, date range. Default page size 25 (max 100).
- FR-7.2 A run shows status, timestamps, attempt count, redacted inputs, outputs and error.
- FR-7.3 Only `failed` and `partially_failed` runs can be retried, by their owner or an admin. A retry reuses the run's idempotency key (§4.4).
- FR-7.4 Queued runs can be cancelled by the owner. Running runs cannot be cancelled in v1.

### FR-8 Admin (P2)
- FR-8.1 Admins are the Atlassian `account_id`s listed in `ADMIN_ATLASSIAN_ACCOUNT_IDS`. There is no role management UI.
- FR-8.2 Admins can view all runs and retry any run, but still execute with the run owner's stored tokens, so a retry fails with `ATLASSIAN_REAUTH_REQUIRED` if the owner's connection is invalid.

## 3. Technology Stack

Versions are the major (and where noted minor) line. The lockfile fixes exact versions. **Verify every line below when scaffolding**; see §0.2.

| Layer | Technology | Version |
|-------|-----------|---------|
| Runtime | Node.js | 24.x (Active LTS at the time of writing; `.nvmrc` and `engines`). Re-evaluate each October. |
| Package manager | npm (workspaces, one root lockfile) | bundled with Node 24 |
| Module system | ESM (`"type": "module"`) in all packages | n/a |
| Frontend | React | 18.3.x |
| Frontend build | Vite + `@vitejs/plugin-react` | Vite 8.x, plugin-react 6.x (the current Vitest and plugin-react require Vite 8) |
| Routing | React Router (library mode) | 7.x |
| Data fetching | TanStack Query | 5.x |
| Styling | CSS Modules (no UI framework) | n/a |
| Language | TypeScript (`strict`) for web, api and shared | 5.x |
| Backend | Express | 5.x |
| Backend dev/build | `tsx` for dev, `tsc` for build | tsx 4.x |
| Database | PostgreSQL | 15.x |
| DB access | `pg` (parameterized queries, no ORM) | 8.x |
| Migrations | `node-pg-migrate` | 7.x |
| Job queue | `pg-boss` (uses the same PostgreSQL) | verify the line that supports Node 24 |
| Validation | `zod` | verify current major (4.x expected) |
| Logging | `pino` | 10.x |
| Security middleware | `helmet`, `express-rate-limit` | helmet 9.x, express-rate-limit 8.x |
| Tests | Vitest, Supertest, React Testing Library, MSW | Vitest 5.x, MSW 2.x, RTL 16.x |
| Lint / format | ESLint (flat config) + `typescript-eslint`, `eslint-plugin-import-x`, Prettier | ESLint 10.x, Prettier 3.x |
| Commit lint | `commitlint` (Conventional Commits) | current |
| Containers | Docker Engine + Docker Compose | Compose v2 or later (v5.8 in use) |
| Integrations | Jira Cloud REST API v3, Jira Software (Agile) REST API, Confluence Cloud REST API v2 | n/a |

Dependency justifications (principle VI): `pg-boss` provides durable retry and scheduling on the database we already run (D4). `zod` validates input at every boundary. `pino` gives structured logs. `helmet` and `express-rate-limit` implement the security baseline (§7). `msw` mocks Atlassian in tests. `TanStack Query` handles run polling and caching. All other additions need a one-line justification in the feature plan.

Rules:
- TypeScript everywhere (the constitution now requires it).
- PostgreSQL runs through Docker Compose for local development and CI. Production uses any PostgreSQL 15 instance, with hosting still open (§13). `docker-compose.yml` pins a specific `postgres:15.x` tag chosen at scaffold time, and Dependabot proposes bumps.
- Atlassian clients use the built-in `fetch`; do not add `axios` or similar.

## 4. Architecture

### 4.1 Components

```text
Browser (React SPA)
   │  HTTPS, cookie session, JSON
   ▼
API process (Express)  ── enqueue ──►  PostgreSQL 15  ◄── poll/lock ──  Worker process (pg-boss)
   │  OAuth callback, reads/writes          app tables + pgboss schema            │
   └────────────────────────────────────────────────────────────────────────────┘
                                   Jira / Confluence Cloud (OAuth, per-user)
```

- The **API** authenticates users, validates input, creates a run row and enqueues a job, then returns `202`. It also serves read endpoints and the OAuth callback.
- The **worker** (`apps/api/src/worker.ts`, same package, second entry point) executes jobs by calling the Atlassian clients with the run owner's tokens, then updates the run.
- The React app only calls the API (constitution III).

### 4.2 Authentication, sessions and roles
- Session: server-side session row in PostgreSQL; the browser holds only an opaque session id in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie. Session lifetime 8 hours, sliding.
- Roles: `user` (default) and `admin` (listed in `ADMIN_ATLASSIAN_ACCOUNT_IDS`). Authorization is checked in middleware and again in services.
- Because every Atlassian call uses the user's own token, Jira and Confluence permissions are enforced by Atlassian. The app adds no extra project-level permission model.
- Atlassian tokens: access token (about 1 hour) and rotating refresh token are encrypted with AES-256-GCM using `TOKEN_ENCRYPTION_KEY`, with a key id stored per row to allow key rotation. Refresh is serialized per user (advisory lock) so a rotating refresh token is never used twice.
- Tokens are never sent to the browser or logged (constitution IV).

### 4.3 Run lifecycle

Statuses: `queued`, `running`, `succeeded`, `failed`, `partially_failed`, `canceled`.

```text
queued → running → succeeded
                 → failed            (retryable by user/admin)
                 → partially_failed  (bulk only; retryable)
queued → canceled
failed / partially_failed → queued   (retry; attempt_count + 1)
```

- Automatic retries inside a job: up to 5 attempts with exponential backoff (2 s base, factor 2, full jitter, max 60 s). The worker honors `Retry-After` on `429`/`503`.
- Retryable errors: network errors, timeouts (30 s per Atlassian call), `429`, `502`, `503`, `504`. Non-retryable: `400`, `401` after one token refresh, `403`, `404`, `409`, `422`.
- Worker concurrency: `WORKER_CONCURRENCY` (default 5). Only one active run per `(user_id, type, idempotency_key)`.
- A run that stays `running` longer than 15 minutes is marked `failed` with `RUN_TIMED_OUT` by a worker sweep.

### 4.4 Idempotency and duplicate protection

| Operation | Strategy |
|-----------|----------|
| All runs | `POST` endpoints require an `Idempotency-Key` header (UUID). A unique index on `(user_id, type, idempotency_key)` makes a repeated request return the existing run. |
| Jira create issue | Before creating, the worker searches Jira for an issue carrying the label `jca-<runId>[-<itemPosition>]`. If found, the run records that issue as the result. Otherwise it creates the issue with that label, then stores the key in the run **before** marking success. Because Jira search can lag by a few seconds, a retry waits at least 10 s after the previous attempt before the pre-check. |
| Jira update issue | Idempotent by nature. |
| Confluence publish | The page gets a content property `jca.runId`. Before creating, the worker looks up the title under the parent. If a page exists and its `jca.runId` matches, treat as success. If it exists with a different or no run id, apply `onExisting` (FR-5.5). |
| Export | Read-only. A retry creates a fresh artifact and replaces the previous one. |

Partial-failure rule: if Atlassian succeeded but the database write failed, the retry detects the remote result through the label or property above and records it. This is covered by an integration test (S4).

### 4.5 Atlassian access
- `clients/jiraClient.ts` and `clients/confluenceClient.ts` are the only modules that call Atlassian, behind interfaces so tests and future replacements can stub them (constitution III).
- Base URLs use the cloud id: `https://api.atlassian.com/ex/jira/{cloudId}/...` and `https://api.atlassian.com/ex/confluence/{cloudId}/...`.
- Scopes are finalized in the first plan. Minimum set: `offline_access`, `read:me`, Jira read/write for issues and projects, Jira Software read for sprints, Confluence read/write for pages and spaces.
- Every response is parsed with zod before use. Unparseable responses become `UPSTREAM_INVALID_RESPONSE`.

### 4.6 Error model

All API errors use `{ "error": { "code": "STRING", "message": "STRING", "details": {}, "requestId": "STRING" } }`. The frontend decides what to do from `code`, never from the HTTP status alone. Only `UNAUTHENTICATED` signs the user out.

| Code | HTTP | Meaning |
|------|------|---------|
| `VALIDATION_ERROR` | 400 | Input failed validation. `details.fields` lists `{path, message}`. A request body over the 1 MB limit also uses this code with HTTP **413**. |
| `UNAUTHENTICATED` | 401 | No valid app session. |
| `FORBIDDEN` | 403 | The user may not do this in the app (for example, viewing another user's run). |
| `NOT_FOUND` | 404 | Resource not found in the app. |
| `CONFLICT` | 409 | State conflict, such as a retry of a non-failed run or an existing Confluence page. |
| `ATLASSIAN_SITE_ACCESS_DENIED` | 403 | The user has no access to the configured site. |
| `ATLASSIAN_REAUTH_REQUIRED` | 424 | Stored Atlassian tokens are missing, revoked or expired. The UI prompts to reconnect. |
| `UPSTREAM_REJECTED` | 422 | Jira or Confluence rejected the request (validation, permission, not found). `details.upstream` carries their messages. |
| `UPSTREAM_RATE_LIMITED` | 503 | Atlassian rate limit persisted after retries. `details.retryAfterSeconds` is set. |
| `UPSTREAM_UNAVAILABLE` | 502 | Atlassian returned a 5xx or the network failed. |
| `UPSTREAM_TIMEOUT` | 504 | An Atlassian call exceeded 30 s. |
| `UPSTREAM_INVALID_RESPONSE` | 502 | Response did not match the expected schema. |
| `REPORT_TOO_LONG` / `EXPORT_TOO_LARGE` | 422 | Output limits from FR-5.3 and FR-6.3. |
| `RUN_TIMED_OUT` | n/a | Recorded on a run only. |
| `RATE_LIMITED` | 429 | This API's own rate limit. |
| `INTERNAL_ERROR` | 500 | Unexpected error. The message is generic and the detail is in the logs. |

For runs, the same `code`/`message`/`details` are stored on the run row, since the run, not the HTTP call, is what fails.

## 5. Data Model

Conventions: UUID primary keys (`gen_random_uuid()`), `timestamptz` for all times (UTC), `text` plus `CHECK` constraints instead of PostgreSQL enums, no soft deletes. The `pgboss` schema is created and managed by `pg-boss`, not by our migrations.

| Table | Key columns |
|-------|-------------|
| `users` | `id`, `atlassian_account_id` (unique), `display_name`, `role_cache`, `created_at`, `last_login_at`. No email is stored. |
| `atlassian_connections` | `id`, `user_id` (unique FK), `access_token_enc`, `refresh_token_enc`, `key_id`, `expires_at`, `scopes`, `updated_at` |
| `sessions` | `id` (opaque random), `user_id`, `created_at`, `expires_at` |
| `automation_runs` | `id`, `user_id`, `type` (`jira_issue_create`, `jira_issue_update`, `jira_issue_bulk_create`, `status_report`, `export`), `status`, `idempotency_key`, `input` (jsonb, descriptions and notes truncated to 2,000 chars in storage view), `output` (jsonb), `error_code`, `error_message`, `error_details` (jsonb), `attempt_count`, `retry_of`, `created_at`, `started_at`, `finished_at` |
| `automation_run_items` | `id`, `run_id`, `position`, `status`, `input`, `output`, `error_code`, `error_message` (bulk create only) |
| `automation_run_artifacts` | `id`, `run_id`, `filename`, `content_type`, `content` (bytea, max 25 MB), `expires_at` |

Constraints and indexes:
- `automation_runs_user_id_type_idempotency_key_key` unique on `(user_id, type, idempotency_key)`.
- `idx_automation_runs_user_id_created_at`, `idx_automation_runs_status`.
- Foreign keys use `ON DELETE CASCADE` from run to items and artifacts.

Retention and privacy: runs, items and artifacts are deleted after `RUN_RETENTION_DAYS` (default 180) by a daily worker job. Artifacts expire after 7 days. Run `input`/`output` may contain Jira content, so they are only readable by the owner and admins. They are never written to logs.

## 6. API Surface

Base path `/api/v1`. All routes except `/auth/*`, `/healthz` and `/readyz` require a session. List endpoints use `limit` (default 25, max 100) and an opaque `cursor`. JSON fields are `camelCase`. The contract is defined by the zod schemas in `packages/shared` and exported to OpenAPI (`docs/openapi.yaml`, generated in CI; a stale file fails the build).

| Method and path | Purpose | Notes |
|-----------------|---------|-------|
| `GET /auth/login` | Start OAuth flow | Redirects to Atlassian |
| `GET /auth/callback` | OAuth callback | Validates `state`, creates session |
| `POST /auth/logout` | End session | Keeps tokens (FR-1.4) |
| `DELETE /auth/connection` | Disconnect Atlassian | Deletes stored tokens |
| `GET /me` | Current user and role | |
| `GET /jira/projects` | Projects the user can create issues in | |
| `GET /jira/projects/:key/issue-types` | Issue types for a project | |
| `POST /jira-issues` | Create issue run | `202`, `Idempotency-Key` required. **Interim:** synchronous, `201` or `200` (see §0.3), plus `X-Requested-With: jca` |
| `PATCH /jira-issues/:key` | Update issue run | `202`, `Idempotency-Key` required |
| `POST /jira-issue-batches` | Bulk create (CSV upload) | `202`, `multipart/form-data` |
| `POST /status-reports` | Generate and publish report | `202` |
| `POST /exports` | Start export | `202` |
| `GET /runs`, `GET /runs/:id` | List and view runs | Owner or admin |
| `POST /runs/:id/retries` | Retry a run | `409` unless `failed` or `partially_failed` |
| `POST /runs/:id/cancellation` | Cancel a queued run | |
| `GET /runs/:id/artifact` | Download export file | |
| `GET /healthz`, `GET /readyz` | Liveness, readiness (database and queue) | No auth |

The UI polls `GET /runs/:id` every 2 s while a run is `queued` or `running`.

## 7. Non-Functional Requirements and Security Baseline

### 7.1 Non-functional

| Area | Requirement |
|------|-------------|
| Scale | About 50 users, 500 runs per day (assumption) |
| Performance | Non-run API endpoints: p95 under 300 ms excluding Atlassian time. Enqueue (`202`) under 500 ms. |
| Availability | Best effort, business hours. No multi-region requirements. |
| Browsers | Latest two versions of Chrome, Edge, Firefox and Safari |
| Accessibility | WCAG 2.1 AA target for all new screens (semantic HTML, keyboard navigation, labels, contrast) |
| Localization | English only. Times stored in UTC and shown in the browser time zone. |
| Backup | Daily PostgreSQL backups, 14-day retention, with a tested restore (depends on hosting, §13) |
| Observability | `X-Request-Id` per request (generated if absent) in logs and error bodies. Run id and attempt on every worker log line. `/healthz` and `/readyz`. Metrics and tracing out of scope for v1. |

### 7.2 Security baseline
- Cookies: `HttpOnly`, `Secure`, `SameSite=Lax`. State-changing requests also need a custom header (`X-Requested-With: jca`) and a matching `Origin`.
- CORS: only `CORS_ALLOWED_ORIGINS`. `helmet` defaults plus a CSP of `default-src 'self'`.
- Request body limit 1 MB (CSV uploads included).
- Rate limits: 100 requests per minute per user, 10 per minute per IP on `/auth/*`. Until sessions exist (Phase 2) the general limit is keyed by client IP, and `/healthz` and `/readyz` are exempt. The `/auth/*` limit arrives with those routes.
- The frontend renders all Jira and Confluence text as plain text. `dangerouslySetInnerHTML` is forbidden (ESLint rule).
- Validation uses zod at every boundary: request bodies, query strings, environment variables, CSV rows, Atlassian responses.
- SQL is parameterized only. JQL supplied by users is passed as a parameter to Jira's API, never concatenated with other query text.
- Secrets: never committed. `.env` is git-ignored, and GitHub secret scanning with push protection is enabled.
- Dependencies: Dependabot weekly; `npm audit --omit=dev --audit-level=high` runs in CI and fails the build.

## 8. Configuration and Environments

Environments: `local` (Docker Compose), `ci`, `production`. A staging environment is optional and follows the production configuration.

Required environment variables (all validated by zod at startup; `.env.example` lists these with placeholders only):

| Variable | Purpose |
|----------|---------|
| `NODE_ENV`, `PORT`, `LOG_LEVEL` | Runtime basics |
| `APP_BASE_URL`, `CORS_ALLOWED_ORIGINS` | URLs for redirects and CORS |
| `DATABASE_URL` | PostgreSQL connection string |
| `POSTGRES_PASSWORD`, `POSTGRES_PORT` (5433) | Used by Docker Compose for the local database container. Compose refuses to start without the password. |
| `SESSION_SECRET` | Session id and cookie signing |
| `TOKEN_ENCRYPTION_KEY`, `TOKEN_ENCRYPTION_KEY_ID` | AES-256-GCM key (32 bytes, base64) and its id |
| `ATLASSIAN_CLIENT_ID`, `ATLASSIAN_CLIENT_SECRET`, `ATLASSIAN_REDIRECT_URI` | OAuth 2.0 (3LO) app credentials |
| `ATLASSIAN_SITE_URL` | The one Atlassian Cloud site |
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` | **Interim** (§0.3). Optional, but all three or none. Without them the issue endpoint answers 503. |
| `ADMIN_ATLASSIAN_ACCOUNT_IDS` | Comma-separated admin account ids |
| `APP_DEFAULT_TIME_ZONE` | IANA zone for report weeks |
| `RUN_RETENTION_DAYS` (180), `WORKER_CONCURRENCY` (5), `EXPORT_MAX_ISSUES` (10000), `RATE_LIMIT_PER_MINUTE` (100) | Tunables with defaults |

## 9. Folder Structure Conventions

npm workspaces monorepo. Existing top-level folders (`instructions/`, `tools/`, `project-jira-automation/`, `.github/`) stay as they are and are not part of the workspaces.

### 9.1 Tree

```text
jira-confluence-automation/
├── spec/
│   ├── constitution.md
│   ├── specification.md
│   ├── clarify.md
│   └── features/
│       └── 001-jira-issue-creation/    # spec.md, plan.md, tasks.md (NNN = GitHub issue number)
├── apps/
│   ├── web/                            # @jca/web: React 18 + Vite
│   │   ├── src/
│   │   │   ├── features/               # one folder per feature
│   │   │   │   └── <feature>/          # components/, hooks/, api.ts, types.ts, index.ts (public entry)
│   │   │   ├── components/             # shared UI used by 2+ features
│   │   │   ├── pages/                  # route-level components
│   │   │   ├── hooks/                  # shared hooks
│   │   │   ├── api/                    # base fetch client, error handling, query client
│   │   │   ├── lib/                    # pure helpers
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── index.html
│   │   └── vite.config.ts
│   └── api/                            # @jca/api: Express API and worker
│       ├── src/
│       │   ├── routes/                 # HTTP only: parse, validate, call a service, respond
│       │   ├── services/               # business logic
│       │   ├── jobs/                   # pg-boss job handlers (call services)
│       │   ├── clients/                # jiraClient, confluenceClient, atlassianAuthClient
│       │   ├── repositories/           # all SQL lives here
│       │   ├── middleware/             # session, auth, rate limit, request id, error handler
│       │   ├── crypto/                 # token encryption
│       │   ├── config/                 # env loading and validation
│       │   ├── db/                     # connection pool
│       │   ├── app.ts                  # builds the Express app (no listen)
│       │   ├── server.ts               # API entry point
│       │   └── worker.ts               # worker entry point
│       ├── migrations/
│       └── tests/
│           ├── unit/
│           ├── integration/
│           └── fixtures/               # scrubbed Atlassian responses
├── packages/
│   └── shared/                         # @jca/shared: zod schemas, DTO types, error codes
├── docs/
│   └── openapi.yaml                    # generated
├── docker/                             # Dockerfiles
├── docker-compose.yml                  # postgres:15.x, plus api and worker for dev
├── .env.example
├── .nvmrc
├── package.json
└── package-lock.json
```

### 9.2 Rules
- **Dependency direction:** `routes` → `services` → `clients` and `repositories`. `jobs` call `services`. `clients` and `repositories` never import from higher layers. `middleware`, `config`, `crypto` and `db` are leaf modules usable by any layer.
- **Schema ownership:** request/response schemas and error codes live only in `packages/shared`. The API imports them, and there is no `schemas/` folder in the API. The web app imports types from `@jca/shared` and never from `@jca/api`.
- **Frontend:** group by feature first. Move code to `components/`, `hooks/` or `lib/` only when two or more features use it. A feature's `index.ts` is the only barrel file allowed.
- **Tests:** frontend tests sit next to the code (`Foo.test.tsx`, the usual Vite/RTL practice). Backend tests live under `tests/`, mirroring `src/`, because integration tests need database setup.
- **Migrations:** SQL files named `<timestamp>_<description>.sql` with up and down sections in the format that `node-pg-migrate` supports. Verify the exact marker syntax at scaffold time and follow the tool if it differs. One change per file. `docker/` holds no database init scripts beyond creating the database and role.
- **Imports across packages:** `@jca/shared` is the npm scope `@jca` plus package `shared`, wired through workspaces and `tsconfig` `paths`.

### 9.3 Spec Kit layout note
Spec Kit's default tooling reads `.specify/memory/constitution.md` and writes feature specs to `specs/NNN-feature/`. This project keeps them in `spec/` and `spec/features/NNN-feature/` instead (D6). `/speckit.*` commands will not find these files automatically. When using them, point the agent at the `spec/` paths, or copy the constitution to `.specify/memory/constitution.md`.

## 10. Coding Standards

### 10.1 Naming

| Item | Convention | Example |
|------|-----------|---------|
| Folders | `kebab-case` | `issue-creation/` |
| React component files | `PascalCase.tsx` | `IssueForm.tsx` |
| Hook files | `camelCase.ts` with `use` prefix | `useCreateIssue.ts` |
| Other TypeScript files | `camelCase.ts` | `jiraClient.ts`, `issueService.ts` |
| Test files | same name plus `.test.ts(x)` | `issueService.test.ts` |
| Components, classes, types, interfaces | `PascalCase` (no `I` prefix) | `IssueForm`, `JiraIssue` |
| Variables, functions | `camelCase` | `createIssue` |
| Constants, env var names | `UPPER_SNAKE_CASE` | `JIRA_BASE_URL` |
| Booleans | `is`/`has`/`can` prefix | `isLoading` |
| Zod schemas and inferred types | schema `camelCase` ending in `Schema`, type `PascalCase` with the same stem | `issueCreateSchema`, `IssueCreate` (`z.infer<typeof issueCreateSchema>`) |
| Error codes | `UPPER_SNAKE_CASE` | `ATLASSIAN_REAUTH_REQUIRED` |
| REST routes | plural `kebab-case` nouns, versioned | `POST /api/v1/jira-issues` |
| JSON fields | `camelCase` | `issueKey` |
| DB tables and columns | `snake_case`, tables plural | `automation_runs`, `created_at` |
| Primary and foreign keys | `id` and `<table_singular>_id` | `user_id` |
| Timestamps | `<verb>_at`, `timestamptz` | `finished_at` |
| Indexes | `idx_<table>_<cols>` | `idx_automation_runs_status` |
| Constraints | `<table>_<cols>_<suffix>`; suffix `pkey`, `fkey`, `key` (unique) or `check` | `automation_runs_status_check` |
| Feature folders in `spec/features/` | `NNN-short-name`, NNN = zero-padded GitHub issue number | `001-jira-issue-creation` |
| Git branches | same as the feature folder | `001-jira-issue-creation` |

### 10.2 File organization
- One React component per file, named like its export. Use named exports. Default exports only where a tool requires them (for example, config files).
- Files stay under 300 lines as guidance. ESLint `max-lines` fails the build at 400 (blank lines and comments excluded). Split a file earlier if it has more than one responsibility.
- Import order enforced by ESLint: Node and third-party, then `@jca/*`, then path aliases, then relative, then styles.
- No SQL outside `repositories/`, no HTTP concerns outside `routes/` and `middleware/`, no Atlassian calls outside `clients/`. Each external system has one client and each table one repository.

### 10.3 Code style
- TypeScript `strict`, no `any` (use `unknown` and narrow). ESM only, with `.js` extensions in relative imports where the compiler requires them.
- Prettier: 2 spaces, single quotes, semicolons, trailing commas, 100 columns. ESLint runs with zero warnings.
- `async`/`await` and `const` by default. Floating promises are an ESLint error.
- Validate external data with zod at the boundary (§7.2).
- Parameterized SQL only.

### 10.4 Errors and logging
- Errors follow §4.6. Atlassian failures are wrapped in typed errors carrying a code from the table. Never swallow errors or report success on failure.
- Logs are structured JSON via `pino`, with `requestId`, `runId` and `userId` fields where available. They never contain tokens, secrets, Jira issue content or personal data. `pino` redaction paths cover `authorization`, `cookie`, `*.token`, and run `input`/`output`.

### 10.5 Commits and branches
- Squash-merge into `main`. The pull request title must follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`), checked in CI with `commitlint`.
- Each pull request links its spec folder and GitHub issue.

## 11. Testing and CI/CD

### 11.1 Testing
- **Unit:** services and pure helpers, with repositories and clients faked. Frontend: component tests for logic-bearing components and the API client.
- **Integration:** API routes and repositories against a real PostgreSQL 15 container (constitution II). Migrations run once in a global setup against a dedicated `jca_test` database. Tables are truncated between tests. The pg-boss schema is created in the same database.
- **Atlassian:** all tests mock it with MSW using scrubbed fixtures in `tests/fixtures/`. Fixtures must never contain real tokens, account ids, emails or customer content.
- **Required scenarios:** each error class in §4.6; token refresh and rotation; the idempotency cases in §4.4, including "Atlassian succeeded, database write failed" (S4); bulk partial failure and retry of failed items only; report over 20 lines (`REPORT_TOO_LONG`).
- **Manual smoke test:** `npm run smoke:atlassian` runs a short script against a sandbox Atlassian site. It is run by a developer before release and is not part of CI.
- **Coverage:** services at least 80% lines, reported in CI. Other packages report only.
- **End-to-end:** a minimal Playwright test of sign-in redirect, issue creation and run history against mocked Atlassian is a P2 item.

### 11.2 CI/CD
- GitHub Actions on every pull request: install, lint, typecheck, unit tests, integration tests (PostgreSQL 15 service container), build, `npm audit`, `commitlint`, OpenAPI freshness check.
- All of the above are required status checks on `main`. No merge with failing or skipped tests (constitution).
- Branch protection on `main`: pull request required, required checks, no force pushes. One approving review is required once a second contributor joins; until then the author merges after checks pass.
- Dependabot weekly for npm, Docker and GitHub Actions. GitHub secret scanning and push protection are enabled.
- The deployment pipeline is defined in the first plan after hosting is chosen (§13).

## 12. Repository Hygiene (before any app code is committed)
- The repository is public. Extend `.gitignore` to cover at least `.env`, `.env.*` (except `.env.example`), `node_modules/`, `dist/`, `coverage/`, `*.log` and local database volumes. Today `.gitignore` contains only `.DS_Store`.
- Reconcile [backlog.md](../backlog.md) with FR-1 to FR-8, with one GitHub issue per feature.

## 13. Open Questions

1. Hosting and deployment target (affects Dockerfiles, CI deploy job, managed PostgreSQL and backups).
2. Exact OAuth scope list. Decide in the first plan after trying the Atlassian developer console.
3. Whether scheduled weekly reports (post-v1) run with the creator's stored tokens or need a dedicated service account, because per-user tokens expire after inactivity.
4. Whether `blocked` should be a label, a flag or a status category for the Blockers section (FR-5.2).
5. Whether the user count and run volume in §0.2 are right.
6. Whether the app should eventually replace `project-jira-automation/` (§1.5).

## 14. Traceability to the Review (clarify.md)

| Review items | Resolved in |
|--------------|-------------|
| A1, C5 | D2, D3, §4.2, §8 |
| A2, C3, B13 | §4.3, §4.4 |
| A3, A4, A6 to A9 | D6, §3, §9.3, §10.1 (constitution amended to 1.1.0 for A6, A7) |
| A5 | §0 and §2 now carry requirements; tech details are labelled as project baseline |
| A10 | §1.5 |
| D1, D2 (process) | §11.2, §12 |
| D3, D4 (process) | not addressed |
| A11 to A13 | §9.1, §9.2, §3 |
| B1, B7, B8, B12 | §1.6, §2 |
| B2, B3 | D1, D2, FR-1, §4.2 |
| B4 | D4, §4.1, §4.3 |
| B5, B6 | FR-2.2, FR-5, D5 |
| B9, B10 | §5 |
| B11, C15 | §7.1 |
| B14 | §1.4 |
| C1 | §7.2 |
| C2 | §12 |
| C4 | §4.6 |
| C6, C12, C13 | §11 |
| C7 | §0.2, §3 (flagged for verification, not resolved) |
| C8, C9, C10, C11 | §3, §9.2 |
| C14 | §8 |
| C16, C17 | §5, §6, §10.1 |
| C18 | §10.2, §10.5 |

**Version**: 1.1.0 | **Created**: 2026-12-11 | **Updated**: 2026-12-11 | **Based on**: [constitution.md](./constitution.md) v1.1.0

## Commit History
```text
ef55126 docs: record interim Jira credential deviation and update checklist
8d161cf feat(web): add Jira issue creation form
454904e feat(api): add idempotent Jira issue creation endpoint
0f6a0c8 feat(api): add Jira client with API-token auth and typed errors
1d3024d feat(api): convert plain text descriptions to Atlassian Document Format
703011d feat(shared): add Jira issue creation schemas
71c13a7 docs: add module 17 completion report
86d768e feat: complete prototype per specification
d65964c Initial commit
```

## Commit Count
9

## Project Files
```text
.env.example
.github/copilot-instructions.md
.github/dependabot.yml
.github/skills/to-calculate-compound-interest/SKILL.md
.github/skills/to-create-status-report/SKILL.md
.github/skills/to-creating-instructions/SKILL.md
.github/workflows/ci.yml
.gitignore
.nvmrc
.prettierignore
.prettierrc.json
.vscode/mcp.json
.vscode/settings.json
apps/api/package.json
apps/api/src/app.ts
apps/api/src/clients/jiraClient.ts
apps/api/src/config/index.ts
apps/api/src/db/index.ts
apps/api/src/errors.ts
apps/api/src/logger.ts
apps/api/src/middleware/http.ts
apps/api/src/middleware/rateLimit.ts
apps/api/src/middleware/requireCustomHeader.ts
apps/api/src/middleware/validate.ts
apps/api/src/repositories/healthRepository.ts
apps/api/src/routes/health.ts
apps/api/src/routes/jiraIssues.ts
apps/api/src/server.ts
apps/api/src/services/adf.ts
apps/api/src/services/healthService.ts
apps/api/src/services/jiraIssueService.ts
apps/api/tests/integration/app.test.ts
apps/api/tests/integration/jiraIssues.test.ts
apps/api/tests/integration/rateLimit.test.ts
apps/api/tests/unit/adf.test.ts
apps/api/tests/unit/config.test.ts
apps/api/tests/unit/errorHandler.test.ts
apps/api/tests/unit/jiraClient.test.ts
apps/api/tests/unit/jiraIssueService.test.ts
apps/api/tests/unit/logger.test.ts
apps/api/tsconfig.json
apps/api/vitest.config.ts
apps/web/index.html
apps/web/package.json
apps/web/src/App.test.tsx
apps/web/src/App.tsx
apps/web/src/api/apiClient.ts
apps/web/src/api/client.test.ts
apps/web/src/api/client.ts
apps/web/src/api/health.ts
apps/web/src/components/Layout.module.css
apps/web/src/components/Layout.tsx
apps/web/src/components/StatusCard.module.css
apps/web/src/components/StatusCard.tsx
apps/web/src/css-modules.d.ts
apps/web/src/features/jira-issues/IssueForm.module.css
apps/web/src/features/jira-issues/IssueForm.test.tsx
apps/web/src/features/jira-issues/IssueForm.tsx
apps/web/src/features/jira-issues/api.ts
apps/web/src/features/jira-issues/index.ts
apps/web/src/index.css
apps/web/src/main.tsx
apps/web/src/pages/CreateIssuePage.tsx
apps/web/src/pages/NotFoundPage.tsx
apps/web/src/pages/StatusPage.module.css
apps/web/src/pages/StatusPage.test.tsx
apps/web/src/pages/StatusPage.tsx
apps/web/tsconfig.json
apps/web/vite.config.ts
apps/web/vitest.config.ts
backlog.md
commitlint.config.js
docker-compose.yml
docker/postgres/init/01-create-test-db.sql
echo-mcp/mcp-echo.sh
eslint.config.js
instructions/calculate-compound-interest.agent.md
instructions/create-status-report.agent.md
instructions/creating-instructions/SKILL.md
instructions/creating-instructions/contract/main-rules.md
instructions/creating-instructions/contract/sub-skill.md
instructions/creating-instructions/contract/unix-philosophy.md
instructions/creating-instructions/scripts/write-entrypoints/SKILL.md
instructions/creating-instructions/scripts/write-entrypoints/scripts/tool.py
instructions/main.agent.md
package-lock.json
package.json
packages/shared/package.json
packages/shared/src/errors.ts
packages/shared/src/index.ts
packages/shared/src/jiraIssue.ts
packages/shared/tests/errors.test.ts
packages/shared/tests/jiraIssue.test.ts
packages/shared/tsconfig.json
project-jira-automation/README.md
spec/analyze.md
spec/checklist.md
spec/clarify.md
spec/constitution.md
spec/plan.md
spec/specification.md
spec/tasks.md
tools/check_walkthroughs.py
tools/compound_interest.py
tsconfig.base.json
work/module-14-report.md
work/module-15-report.md
work/module-17-report.md
work/test-modules/module-01/walkthrough.md
work/test-modules/module-02/walkthrough.md
work/test-modules/module-03/walkthrough.md
work/test-modules/module-04/walkthrough.md
```

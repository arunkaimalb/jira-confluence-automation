# Implementation Plan: Jira/Confluence Automation

> Plan v1.0.0, based on [specification.md](./specification.md) v1.1.0 and [constitution.md](./constitution.md) v1.1.0. Section references like §4.4 point to the specification.

## 1. Summary

Build the app as vertical slices on a shared foundation. The first slice, Jira issue creation (GitHub issue #1), goes end to end through sign-in, the run engine and the UI, because it proves every layer. Later features reuse that engine, so they are mostly new clients, services and forms.

**Estimates** assume one full-time developer and are rough, to be reviewed after Phase 2: about 9 to 11 weeks to the v1 release (M7). Effort sizes: S = up to 1 day, M = 2 to 3 days, L = 4 to 5 days.

## 2. Constitution Check

| Principle | How the plan satisfies it |
|-----------|---------------------------|
| I Spec-first | Each feature gets `spec/features/NNN-name/spec.md`, `plan.md`, `tasks.md` before code (§5). |
| II Test-first | Every task lists its tests, and the exit criteria of each phase require them to pass. Integration tests use real PostgreSQL 15 (Phase 1 builds the harness). |
| III Layered architecture | Phase 1 sets lint rules that enforce the dependency direction. Atlassian calls exist only in `clients/`. |
| IV Security and secrets | Repo hygiene is Phase 0. Token encryption and the security baseline land in Phases 1 and 2, before any feature. |
| V Reliable automation | The run engine, retries and idempotency (Phase 3) precede every feature that writes to Atlassian. |
| VI Simplicity | No dependency is added before the phase that needs it. Each addition is justified in that phase's `plan.md`. |

No deviations are planned.

## 3. Phases and Milestones

```text
P0 Setup ─► P1 Foundation ─► P2 Auth ─► P3 Run engine ─► P4 Issue creation (MVP)
                                                               │
                              ┌────────────────────────────────┼───────────────┐
                              ▼                                ▼               ▼
                        P5 Update + bulk                P6 Status report   P7 Export + admin
                              └────────────────────────────────┴───────────────┘
                                                               ▼
                                                         P8 Hardening and release
```

P5, P6 and P7 depend only on P4 and can be reordered, or run in parallel by more than one developer. A solo developer should do them in the order shown, because P6 is the highest-value feature.

| Milestone | Reached at end of | Demonstrates |
|-----------|-------------------|--------------|
| **M0** Ready to build | P0 | Repo safe to receive code; decisions and issues in place |
| **M1** Walking skeleton | P1 | Empty app builds, tests and runs in CI with PostgreSQL 15 |
| **M2** Signed-in user | P2 | User signs in with Atlassian; tokens stored encrypted |
| **M3** Run engine | P3 | A test job runs through queue, retries and records history |
| **M4** MVP | P4 | Create a Jira issue from the UI with run history (issue #1 done) |
| **M5** Core write features | P5 and P6 | Update, bulk create and weekly report publishing |
| **M6** Feature complete | P7 | Export and admin views |
| **M7** v1 release | P8 | Hardened, documented, deployed |

### Phase 0: Setup and decisions (about 2 to 3 days) → M0

| # | Task | Size | Notes |
|---|------|------|-------|
| 0.1 | Extend `.gitignore` (`.env*` except `.env.example`, `node_modules/`, `dist/`, `coverage/`, `*.log`, DB volumes) | S | Spec §12. Repo is public, so do this first. |
| 0.2 | Enable GitHub secret scanning and push protection; configure branch protection on `main` (PR required, required checks added in P1) | S | §11.2 |
| 0.3 | Create GitHub issues for FR-1 to FR-8 and link them in [backlog.md](../backlog.md); issue #1 stays FR-2 | S | Feature folders use zero-padded issue numbers |
| 0.4 | Verify every version in §3 with `npm view`, and update the spec | S | Spec §0.2 |
| 0.5 | Register an Atlassian OAuth 2.0 (3LO) app in the developer console on a sandbox site; record the final scope list | M | Resolves open question 2 |
| 0.6 | Decide hosting (open question 1), or defer it with a note that P8 depends on it | S | |
| 0.7 | Resolve spec open questions 3 to 6 or record them as deferred | S | |

**Exit criteria:** `.gitignore` committed; secret scanning on; issues exist; versions confirmed; OAuth app registered on a sandbox site.

### Phase 1: Foundation (about 1 week) → M1

Feature folder: `spec/features/000-foundation/` (no issue; written by hand).

| # | Task | Size | Tests / checks |
|---|------|------|----------------|
| 1.1 | npm workspaces: `apps/web`, `apps/api`, `packages/shared`; `.nvmrc`; `engines`; TypeScript strict configs and path aliases (`@jca/*`) | M | `npm run typecheck` passes |
| 1.2 | ESLint flat config (import order, layer boundaries, `max-lines`, no floating promises, `dangerouslySetInnerHTML` ban), Prettier, `commitlint` | M | Lint fails on a deliberate layering violation |
| 1.3 | `docker-compose.yml` with pinned `postgres:15.x`; `.env.example`; zod-validated `config/` for the variables in §8 | M | Unit test: missing or invalid variable fails startup |
| 1.4 | `db/` pool, `node-pg-migrate` setup, first migration, `npm run migrate` up and down | M | Integration test: migrate up/down round trip |
| 1.5 | Express app skeleton: `app.ts`/`server.ts`, request id, `pino` logging with redaction, error handler using the §4.6 shape, `helmet`, CORS, body limit, rate limit, `/healthz` and `/readyz` | L | Route tests for error shape, redaction, health |
| 1.6 | `packages/shared`: error codes, error schema, base DTO conventions | S | Unit tests |
| 1.7 | Test harness: Vitest config per package, Supertest, MSW, global DB setup (`jca_test`, migrate once, truncate between tests) | M | A sample integration test passes locally |
| 1.8 | React skeleton: Vite app, router, TanStack Query client, API client with error mapping on `code`, base layout | M | Component test for error mapping |
| 1.9 | GitHub Actions: install, lint, typecheck, unit, integration (PostgreSQL 15 service), build, `npm audit`, `commitlint`; mark checks required | M | Green pipeline on a PR |
| 1.10 | Dependabot config (npm, Docker, Actions) | S | |

**Exit criteria (M1):** a fresh clone runs `docker compose up -d`, `npm ci`, `npm run migrate`, `npm test` and `npm run dev` successfully; CI is green and required on `main`.

### Phase 2: Authentication (about 1 week) → M2

Feature folder: `spec/features/002-atlassian-sign-in/` (FR-1).

| # | Task | Size | Tests |
|---|------|------|-------|
| 2.1 | Migrations: `users`, `atlassian_connections`, `sessions` | S | Migration round trip |
| 2.2 | `crypto/`: AES-256-GCM encrypt/decrypt with key id and rotation support | M | Unit: round trip, tamper detection, wrong key, rotation |
| 2.3 | `atlassianAuthClient`: authorize URL with `state`, code exchange, refresh, accessible-resources lookup to resolve the cloud id for `ATLASSIAN_SITE_URL` | M | MSW: success, bad state, no access (`ATLASSIAN_SITE_ACCESS_DENIED`) |
| 2.4 | Token service: store tokens, refresh with a per-user advisory lock so rotating refresh tokens are used once, mark `ATLASSIAN_REAUTH_REQUIRED` on failure | L | Integration: concurrent refresh uses the token once; revoked token path |
| 2.5 | Session middleware (opaque id cookie, sliding 8 h), auth and admin guards, CSRF header and `Origin` check | M | Route tests for each guard and for missing header |
| 2.6 | Routes: `/auth/login`, `/auth/callback`, `/auth/logout`, `DELETE /auth/connection`, `/me` | M | Integration against MSW Atlassian |
| 2.7 | Web: sign-in page, session bootstrap via `/me`, reconnect prompt for `ATLASSIAN_REAUTH_REQUIRED`, sign-out and disconnect | M | Component tests; reauth does not sign the user out (FR-1.5) |

**Exit criteria (M2):** manual sign-in works against the sandbox Atlassian site; tokens in the database are ciphertext; logs contain no tokens (checked by a redaction test).

### Phase 3: Run engine (about 1 to 1.5 weeks) → M3

Feature folder: `spec/features/003-run-engine/` (FR-7 backend, §4.3, §4.4).

| # | Task | Size | Tests |
|---|------|------|-------|
| 3.1 | Migrations: `automation_runs`, `automation_run_items`, `automation_run_artifacts`, unique idempotency index | S | Round trip |
| 3.2 | `pg-boss` setup in `server.ts` (enqueue only) and `worker.ts` (processing); graceful shutdown | M | Integration: job runs in worker |
| 3.3 | Run repository and service: create-or-return-existing by `Idempotency-Key`, status transitions, attempt count | M | Unit and integration for each transition |
| 3.4 | Job runner wrapper: loads the owner's tokens, applies retry policy (5 attempts, backoff with jitter, `Retry-After`), classifies errors by the §4.6 table | L | Table-driven tests for every error class; fake timers |
| 3.5 | Sweeps: stuck `running` runs to `RUN_TIMED_OUT` after 15 min; daily retention and artifact expiry | M | Integration with controlled clock |
| 3.6 | Routes: `GET /runs`, `GET /runs/:id`, `POST /runs/:id/retries`, `POST /runs/:id/cancellation`, with owner/admin rules, cursor pagination | M | Authorization matrix tests |
| 3.7 | Web: run history list and detail pages, polling every 2 s while active, retry and cancel buttons | M | Component tests |
| 3.8 | A temporary `noop` run type used only in tests to exercise the engine end to end | S | Removed or kept test-only |

**Exit criteria (M3):** integration tests show queued → running → succeeded/failed, automatic retries, manual retry, cancel, timeout sweep and the repeated-`Idempotency-Key` behavior, all against PostgreSQL 15.

### Phase 4: Jira issue creation, the MVP (about 1 week) → M4

Feature folder: `spec/features/001-jira-issue-creation/` (FR-2, GitHub issue #1).

| # | Task | Size | Tests |
|---|------|------|-------|
| 4.1 | Write `spec.md`, `plan.md`, `tasks.md` for this feature with the acceptance checks in FR-2.6 | S | n/a |
| 4.2 | `jiraClient`: projects, issue types, create issue, search by label; zod-parsed responses | L | MSW fixtures for each call and error status |
| 4.3 | Plain text to ADF converter (paragraphs, `- ` lists) | S | Unit: edge cases (empty, only blanks, long text) |
| 4.4 | Shared schemas for the create-issue request and run output | S | Unit |
| 4.5 | Service and job handler: pre-check label `jca-<runId>`, create with label, persist key before success (§4.4) | L | Integration, including "Jira succeeded, DB write failed, retry finds existing issue" (S4) |
| 4.6 | Routes: `POST /jira-issues`, `GET /jira/projects`, `GET /jira/projects/:key/issue-types` | M | Route tests, validation limits from FR-2.1 |
| 4.7 | Web: issue creation form with project and issue-type pickers, validation, result view with key and URL, error display by `code` | L | Component tests; form errors, `UPSTREAM_REJECTED` details |
| 4.8 | Manual smoke test on the sandbox site; add `npm run smoke:atlassian` with the create-issue case | S | Smoke passes |

**Exit criteria (M4):** issue #1 acceptance criteria are met and checked off; S1, S2 and S4 verified for this feature; the issue is closed by the merge. **Release candidate:** the app is usable internally from here.

### Phase 5: Update issue and bulk create (about 1 week) → M5 (part 1)

Feature folders: `spec/features/NNN-jira-issue-update/` and `NNN-jira-bulk-create/` (FR-4, FR-3).

| # | Task | Size | Tests |
|---|------|------|-------|
| 5.1 | `jiraClient.updateIssue`; update service, route `PATCH /jira-issues/:key`, form | M | Idempotent repeat; at least one field required |
| 5.2 | CSV parsing and whole-file validation (limits: 1 MB, 200 rows; per-row error report) | M | Unit: bad headers, bad rows, limits, `;` label split |
| 5.3 | Bulk job: items table, per-item label `jca-<runId>-<position>`, status rules (`succeeded`, `partially_failed`, `failed`) | L | Integration: partial failure; retry only failed items |
| 5.4 | Route `POST /jira-issue-batches` (multipart); web upload page with per-row results | M | Route and component tests |

**Exit criteria:** FR-3 and FR-4 acceptance checks pass; retry of a bulk run creates no duplicates.

### Phase 6: Weekly status report (about 1.5 weeks) → M5 (part 2)

Feature folder: `spec/features/NNN-weekly-status-report/` (FR-5). Resolve open question 4 (what marks a blocker) first.

| # | Task | Size | Tests |
|---|------|------|-------|
| 6.1 | `jiraClient.searchIssues` (resolved in week, blockers); week-boundary logic with IANA time zones | M | Unit: DST edges, default previous week |
| 6.2 | Report builder: sections, bullets only, ticket keys, 20-line limit with `REPORT_TOO_LONG`, notes escaping | L | Unit and snapshot tests; HTML injection attempts in notes |
| 6.3 | `confluenceClient`: lookup page by title under parent, create, update with version, content property `jca.runId` | L | MSW fixtures; version conflict |
| 6.4 | Publish job with `onExisting` rules (FR-5.5) and run-id property check (§4.4) | L | Integration: existing page with other owner, same run retry, update path |
| 6.5 | Route `POST /status-reports`; web form (projects, week, notes, space and parent page pickers, `onExisting`) and result view | L | Component tests |
| 6.6 | Extend `smoke:atlassian` with a report publish to a scratch space | S | Smoke passes |

**Exit criteria (M5):** S3 and S4 verified for reports; a published page on the sandbox site matches the format of `instructions/create-status-report.agent.md`.

### Phase 7: Export and admin (about 1 week) → M6

Feature folders: `spec/features/NNN-jira-export/` and `NNN-admin/` (FR-6, FR-8).

| # | Task | Size | Tests |
|---|------|------|-------|
| 7.1 | `jiraClient` search pagination, saved filter and Agile sprint lookups | L | MSW: multi-page, large result |
| 7.2 | Export service: field allowlist, CSV (escaping, formula-injection guard) and JSON writers, `EXPORT_TOO_LARGE`, artifact storage | L | Unit: CSV edge cases; integration: size limits |
| 7.3 | Routes `POST /exports`, `GET /runs/:id/artifact`; web export form and download | M | Route and component tests |
| 7.4 | Admin: `ADMIN_ATLASSIAN_ACCOUNT_IDS` role, all-runs view, retry with the owner's tokens | M | Authorization matrix updated |

**Exit criteria (M6):** all FR-1 to FR-8 acceptance checks pass; S5 verified for admins and users.

### Phase 8: Hardening and release (about 1 to 1.5 weeks) → M7

| # | Task | Size | Notes |
|---|------|------|-------|
| 8.1 | Security review against §7.2 (cookies, CSRF, CORS, CSP, rate limits, XSS from Jira text, token handling, log redaction); fix findings | L | Run the `security-review` workflow on the codebase |
| 8.2 | Generate `docs/openapi.yaml` from the shared schemas and add the CI freshness check | M | Constitution: API docs in sync |
| 8.3 | End-to-end tests (Playwright, mocked Atlassian): sign in, create issue, run history, report | L | P2 in the spec; do it if time allows, else record as follow-up |
| 8.4 | Performance check against §7.1 targets with seeded data (non-run endpoints p95 under 300 ms) | M | |
| 8.5 | Accessibility pass (keyboard, labels, contrast) with an automated scan | M | WCAG 2.1 AA target |
| 8.6 | Production Dockerfiles, deployment pipeline, backups and a tested restore (depends on hosting, task 0.6) | L | Biggest schedule risk if hosting is undecided |
| 8.7 | README (setup, env vars, OAuth app setup, run commands), operations notes (reconnect flow, key rotation, retention) | M | Constitution: docs with behavior |
| 8.8 | Release: version tag, changelog, final `smoke:atlassian` on production-like config | S | |

**Exit criteria (M7):** all required CI checks green; security findings fixed or accepted in writing; backup restore tested; README lets a new developer run the app in under 30 minutes.

## 4. Critical Path and Dependencies

`P0 → P1 → P2 → P3 → P4` is strictly sequential. After M4, P5, P6 and P7 are independent. Specific dependencies:

| Task | Depends on |
|------|------------|
| 2.3, 4.8, 6.6 | 0.5 (OAuth app and sandbox site) |
| 4.5, 5.3, 6.4 | 3.4 (job runner and retry policy) |
| 6.2 | Open question 4 resolved |
| 8.6 | 0.6 (hosting decision) |
| All feature tasks | 1.7 (test harness) and 1.9 (CI) |

## 5. Per-Feature Spec Kit Workflow

For each feature folder under `spec/features/NNN-name/`, where NNN is the zero-padded GitHub issue number and the branch has the same name:

1. `spec.md`: user stories, acceptance criteria and edge cases, taken from the matching FR in the specification.
2. `plan.md`: design, new dependencies with justification, and a constitution check.
3. `tasks.md`: the table rows above, expanded; each task names its tests.
4. Implement in small commits on the branch. Open a pull request titled in Conventional Commits style that links the issue and the spec folder.
5. Merge (squash) only with every required check green.

Note: Spec Kit commands default to `.specify/` and `specs/`, so point them at `spec/` (spec §9.3).

## 6. Risks and Mitigations

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|-----------|--------|------------|
| R1 | Atlassian OAuth details differ from assumptions (scopes, rotating refresh tokens, cloud id lookup) | Medium | High | Register the app and run the OAuth flow by hand in P0 (0.5) before building P2 |
| R2 | Refresh-token rotation race causes lost connections | Medium | High | Per-user advisory lock and a concurrency test in task 2.4 |
| R3 | Jira search lags after create, so the duplicate pre-check misses a just-created issue | Medium | Medium | Wait at least 10 s before the pre-check on retry (§4.4); keep the key stored before success; test with delayed MSW responses |
| R4 | Package versions in the spec are wrong or incompatible (Vitest/Vite, `zod`, `pg-boss`) | Medium | Low to medium | Verify in 0.4; adjust the spec before scaffolding |
| R5 | Hosting is undecided, blocking deployment and backups | High | Medium | Decide in P0 or schedule a decision before P7; keep Docker images portable |
| R6 | Confluence storage format or API v2 gaps (page properties, parent lookups) | Medium | Medium | Spike the three calls in 6.3 before building the builder; fall back to the v1 API for the missing endpoint |
| R7 | Required custom fields vary by Jira project, so creation fails often | Medium | Medium | Surface Jira's messages (`UPSTREAM_REJECTED`); custom fields are out of scope for v1 and tracked as a follow-up |
| R8 | Estimates are optimistic for one developer | Medium | Medium | Re-estimate after M2; cut P2 items (FR-3, FR-6, FR-8, E2E) first |
| R9 | Public repo exposes secrets or fixtures with real data | Low | High | Task 0.1 and 0.2; scrub fixtures; never commit `.env` |

## 7. Scope Control

If time runs short, cut in this order (lowest value first): end-to-end tests (8.3), admin (FR-8), export (FR-6), bulk create (FR-3). FR-1, FR-2, FR-4, FR-5 and FR-7 are required for v1.

## 8. Definition of Done (every task)

- Tests written and passing, including the error cases listed for the task.
- Lint, typecheck and the full suite green in CI; no skipped tests.
- Documentation, `.env.example` and the OpenAPI file updated where behavior changed.
- No secrets or personal data in code, fixtures or logs.
- Pull request linked to its issue and spec folder.

## 9. Requirements Traceability

| Requirement | Phase | Milestone |
|-------------|-------|-----------|
| FR-1 Sign in with Atlassian | P2 | M2 |
| FR-7 Run history and retry | P3 (backend, UI), P7 (admin view) | M3, M6 |
| FR-2 Create a Jira issue | P4 | M4 |
| FR-4 Update a Jira issue | P5 | M5 |
| FR-3 Bulk create from CSV | P5 | M5 |
| FR-5 Weekly status report | P6 | M5 |
| FR-6 Export Jira data | P7 | M6 |
| FR-8 Admin | P7 | M6 |
| §7 Non-functional and security | P1 (baseline), P8 (verification) | M1, M7 |
| §8 Configuration | P1 | M1 |

**Version**: 1.0.0 | **Created**: 2026-12-11 | **Based on**: [specification.md](./specification.md) v1.1.0

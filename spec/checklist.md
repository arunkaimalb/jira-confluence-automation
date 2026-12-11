# Implementation Checklist

Comparison of [specification.md](./specification.md) v1.1.0 with the code in the repository on **2026-12-11**. For every requirement: **is it implemented?** and **does it work?**

**Scope of the code today:** the foundation slice (API skeleton, error handling, rate limiting, security headers, config, shared error schema, status page, typed API client, PostgreSQL 15 Docker Compose, ESLint, Prettier, commitlint, CI, Dependabot) **plus one interim product feature**: Jira issue creation (FR-2) with an API-token credential, run synchronously, and tested against mocked Jira responses (spec §0.3). It was built as five incremental commits (shared schemas, ADF converter, Jira client, endpoint, web form). Nothing else from FR-1 to FR-8 exists yet. The prototype has never contacted a real Jira site.

**Status of this document:** first written as a gap list, then every unchecked item was triaged (see "Triage of every unchecked item" at the end). Real gaps in the foundation slice were implemented and re-verified; the rows below show the current state.

## Legend

| Implemented | Meaning |
|-------------|---------|
| **Yes** | Built as specified |
| **Partial** | Some of it is built, or built without the full specified behavior |
| **Deviates** | Built, but differently from what the spec says |
| **No** | Not built |
| **N/A** | Nothing to apply it to yet (the thing it governs does not exist) |
| **Unknown** | Cannot be checked from the repository (for example a GitHub setting) |

| Works | Meaning |
|-------|---------|
| **Verified** | Checked by an automated test, a command or a browser run in this review (evidence in Notes) |
| **Untested** | Exists but no test or run demonstrated it |
| **n/a** | Not built, so there is nothing to run |

## How this was checked

- `npm run lint` (zero warnings), `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build` and `npm audit --omit=dev --audit-level=high`, run in the same order as the CI workflow against the Docker database. All pass: **35 tests** (23 API, 9 web, 3 shared).
- ESLint rules proven by planting deliberate violations in temporary files (since deleted): route importing a repository, web importing `@jca/api`, `dangerouslySetInnerHTML`, `any`, a floating promise and a misordered import were all rejected.
- `commitlint` accepts `feat(api): add rate limiting` and rejects `added some stuff`. `actionlint` reports no problems for `ci.yml`.
- Installed versions from `npm ls`; Node v24.24.0, npm 11.21.3.
- Server started with no `DATABASE_URL` and with `PORT=abc`: both exit code 1 with a message naming the variable and no values.
- Live run of the full stack (`docker-compose up`, API, Vite frontend) with a browser walkthrough: up state, database outage, recovery, API outage, 404 page. Rate limiting checked live (98 × 404, then 429; health stays 200).
- Earlier probes (since removed): CSP header content, in-process latency (p95 under 1 ms for the health routes).

## Summary

**231 requirements checked.** Of these, 124 are built in some form (95 Yes, 29 Partial), 96 are not built, and 11 cannot be judged yet (8 N/A, 3 Unknown). Of the 124 built, 114 were verified working, 8 are untested (CI and Dependabot only run on GitHub; the Jira client has never talked to a real Jira site), and 2 have nothing to run. **No built requirement failed a check.** (The previous version had 230 rows; one row, the interim `JIRA_*` variables, was added, and the Jira issue-creation slice moved six FR-2 rows and several others forward.)

| Status | Count | Share |
|--------|-------|-------|
| Yes | 95 | 41% |
| Partial | 29 | 13% |
| Deviates | 0 | 0% |
| No | 96 | 42% |
| N/A | 8 | 3% |
| Unknown | 3 | 1% |

| Section | Yes | Partial | Deviates | No | N/A | Unknown |
|---------|-----|---------|----------|----|-----|---------|
| §0 Decisions | 1 | 2 | 0 | 4 | 0 | 0 |
| §1 Overview | 2 | 2 | 0 | 4 | 0 | 0 |
| §2 Functional requirements (FR-1 to FR-8) | 5 | 0 | 0 | 28 | 0 | 0 |
| §3 Technology stack | 26 | 2 | 0 | 3 | 0 | 0 |
| §4 Architecture | 8 | 5 | 0 | 14 | 0 | 0 |
| §5 Data model | 0 | 0 | 0 | 7 | 1 | 0 |
| §6 API surface | 2 | 1 | 0 | 12 | 0 | 0 |
| §7 Non-functional and security | 12 | 5 | 0 | 2 | 3 | 1 |
| §8 Configuration | 6 | 2 | 0 | 7 | 0 | 0 |
| §9 Folder structure | 11 | 5 | 0 | 7 | 0 | 0 |
| §10 Coding standards | 19 | 3 | 0 | 1 | 4 | 0 |
| §11 Testing and CI/CD | 2 | 2 | 0 | 6 | 0 | 2 |
| §12 Repository hygiene | 1 | 0 | 0 | 1 | 0 | 0 |

The foundation slice is complete and enforced by tooling, and one product feature (Jira issue creation, FR-2) now exists as an interim prototype (spec §0.3): API-token credential, synchronous, tested with mocked Jira. The rest of the product (FR-1, FR-3 to FR-8, the data model and the Confluence integration) is not started; those rows are marked out of scope for this slice in the triage below.

---

## §0 Decisions

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 0-D1 | Sign in with Atlassian OAuth only | No | n/a | No auth code |
| 0-D2 | All Atlassian calls run as the signed-in user | No | n/a | No Atlassian clients |
| 0-D3 | App config from env only; user tokens encrypted in DB | Partial | Verified | Config is env-only and zod-validated (§8). Token encryption not built. |
| 0-D4 | Runs execute via `pg-boss` in a separate worker | No | n/a | No queue or worker |
| 0-D5 | Status report triggered manually in v1 | No | n/a | Feature not built |
| 0-D6 | Artifacts live under `spec/`, not Spec Kit defaults | Partial | n/a | `spec/` holds the documents; `spec/features/` does not exist yet |
| 0-D7 | Existing scripts and agent workflow stay untouched | Yes | Verified | No existing file under `project-jira-automation/`, `instructions/` or `tools/` was modified. The only addition is `tools/check_walkthroughs.py` from the Module 15 exercise. |

## §1 Overview

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 1.5-a | New application code goes under `apps/` and `packages/` | Yes | Verified | `apps/api`, `apps/web`, `packages/shared` |
| 1.5-b | App does not import from `project-jira-automation/` | Yes | Verified | No such imports |
| 1.5-c | Report uses the structure of `create-status-report.agent.md` | No | n/a | No report |
| 1.6-S1 | Create a Jira issue in 15 s in 95% of runs | Partial | Untested | Built end to end and tested against mocked Jira responses. Never run against a real Jira site, so the 15 s target is unmeasured. |
| 1.6-S2 | Failures show an error code and are never shown as success | Partial | Verified | The error shape and the health failure display work (503 shown as "Unavailable"). Atlassian failures do not exist yet. |
| 1.6-S3 | Report published in one user action | No | n/a | |
| 1.6-S4 | Retry never creates duplicates | No | n/a | |
| 1.6-S5 | Users see their runs; admins see all | No | n/a | |

## §2 Functional requirements

All of FR-1 to FR-8 are **not started**: there is no OAuth, Jira or Confluence client, run engine, queue, or any of their UI.

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| FR-1.1 | Atlassian OAuth 2.0 (3LO) flow with `state` and `offline_access` | No | n/a | |
| FR-1.2 | Resolve the configured site to a cloud id; deny without access | No | n/a | |
| FR-1.3 | Create or update the user on first sign-in | No | n/a | No `users` table |
| FR-1.4 | Sign-out ends the session only; disconnect deletes tokens | No | n/a | |
| FR-1.5 | Invalid refresh token returns `ATLASSIAN_REAUTH_REQUIRED` without signing out | No | n/a | Code exists in the shared list but is never emitted |
| FR-2.1 | Create-issue inputs and limits | Yes | Verified | Shared zod schema enforces every FR-2.1 limit (17 shared tests); the API (field-level errors) and the form both validate with it. The `jca-` label prefix is reserved. |
| FR-2.2 | Plain text to ADF conversion | Yes | Verified | `services/adf.ts`, 11 tests (paragraphs, bullets, hard breaks, literal HTML/Markdown, empty input) |
| FR-2.3 | UI loads project and issue-type choices from the API | No | n/a | Deferred: needs the project and issue-type metadata endpoints. The form uses free-text project key and issue type. |
| FR-2.4 | Success shows `issueKey` and `browseUrl` | Yes | Verified | Form shows the key as a link (component tests); the API returns both. Verified against mocked Jira only. |
| FR-2.5 | Jira validation failures surfaced in `details` | Yes | Verified | Jira's `errorMessages` and `errors` reach `details.upstream` and are listed in the form (client, API and form tests) |
| FR-2.6 | Acceptance scenarios for create-issue | Yes | Verified | Success, Jira 400 → `UPSTREAM_REJECTED`, rejected credentials → `ATLASSIAN_REAUTH_REQUIRED`, all passing with mocked Jira. Not run against a real site. |
| FR-3.1 | CSV upload (max 1 MB, 200 rows) | No | n/a | |
| FR-3.2 | Whole-file validation with per-row errors | No | n/a | |
| FR-3.3 | Rows run as items; `succeeded`/`partially_failed`/`failed` | No | n/a | |
| FR-3.4 | Retry only failed items | No | n/a | |
| FR-4.1 | Update issue fields (at least one required) | No | n/a | |
| FR-4.2 | Updates are idempotent | No | n/a | |
| FR-5.1 | Report inputs and default week | No | n/a | |
| FR-5.2 | Report sections from Jira data and notes | No | n/a | |
| FR-5.3 | Bullets only, max 20 lines, `REPORT_TOO_LONG` | No | n/a | Code exists in the shared list only |
| FR-5.4 | Confluence storage format; notes escaped | No | n/a | |
| FR-5.5 | `onExisting` page handling | No | n/a | |
| FR-5.6 | Output contains page id and URL | No | n/a | |
| FR-6.1 | Export from JQL, filter or sprint | No | n/a | |
| FR-6.2 | CSV or JSON, field allowlist | No | n/a | |
| FR-6.3 | `EXPORT_MAX_ISSUES` and `EXPORT_TOO_LARGE` | No | n/a | |
| FR-6.4 | Artifact stored 7 days | No | n/a | |
| FR-7.1 | List and view runs with filters and pagination | No | n/a | |
| FR-7.2 | Run shows status, timestamps, inputs, outputs, error | No | n/a | |
| FR-7.3 | Retry only failed or partially failed runs | No | n/a | |
| FR-7.4 | Cancel queued runs | No | n/a | |
| FR-8.1 | Admins from `ADMIN_ATLASSIAN_ACCOUNT_IDS` | No | n/a | |
| FR-8.2 | Admin retry runs with the owner's tokens | No | n/a | |

## §3 Technology stack

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 3-01 | Node.js 24.x LTS, `.nvmrc` and `engines` | Yes | Verified | v24.24.0; `.nvmrc` = 24; root `engines.node` ">=24" |
| 3-02 | npm workspaces, one root lockfile | Yes | Verified | `apps/*`, `packages/*`; single `package-lock.json` |
| 3-03 | ESM in all packages | Yes | Verified | `"type": "module"` in all four `package.json` |
| 3-04 | React 18.3.x | Yes | Verified | 18.3.1; page renders in browser |
| 3-05 | Vite 8.x (spec updated from 6.x) | Yes | Verified | Vite 8.4.2; dev server and production build work. Spec §3 now says 8.x. |
| 3-06 | TypeScript 5.x, strict | Yes | Verified | 5.9.3; typecheck clean; also `noUncheckedIndexedAccess` |
| 3-07 | React Router 7.x | Yes | Verified | `react-router-dom` 7.18.7; routing renders |
| 3-08 | TanStack Query 5.x | Yes | Verified | 5.108.7; polling works |
| 3-09 | CSS Modules, no UI framework | Yes | Verified | `*.module.css`, plus one global `index.css` |
| 3-10 | Express 5.x | Yes | Verified | 5.3.0 |
| 3-11 | `tsx` for dev, `tsc` for build | Partial | Verified | `tsx` runs the API. The web build (`tsc` + Vite) succeeds. The API has no `build` script. |
| 3-12 | PostgreSQL 15.x in Docker | Yes | Verified | `postgres:15.20`, healthy |
| 3-13 | `pg` 8.x, parameterized, no ORM | Yes | Verified | 8.23.1; only `select 1` so far |
| 3-14 | `node-pg-migrate` 7.x | No | n/a | Not installed, no migrations |
| 3-15 | `pg-boss` | No | n/a | |
| 3-16 | `zod` (4.x expected) | Yes | Verified | 4.6.7; env and error schemas |
| 3-17 | `pino` 10.x (spec updated from 9.x) | Yes | Verified | 10.4.0; spec §3 updated |
| 3-18 | `helmet` | Yes | Verified | 9.0.0; headers verified in tests |
| 3-19 | `express-rate-limit` | Yes | Verified | 8.7.6; limiter tested (429 in tests and in a live run) |
| 3-20 | Vitest 5.x (spec updated from 3.x) | Yes | Verified | 5.1.2; spec §3 updated |
| 3-21 | Supertest | Yes | Verified | 7.3.2, used in API tests |
| 3-22 | React Testing Library 16.x | Yes | Verified | 16.3.3, 3 web tests pass |
| 3-23 | MSW 2.x | No | n/a | |
| 3-24 | ESLint flat config + `typescript-eslint` (10.x; spec updated from 9.x) | Yes | Verified | `eslint.config.js`; `npm run lint` passes with zero warnings; planted violations were rejected |
| 3-25 | Prettier 3.x | Yes | Verified | `.prettierrc.json`; code reformatted; `format:check` passes |
| 3-26 | `commitlint` | Yes | Verified | `commitlint.config.js`; accepts `feat(api): add rate limiting`, rejects `added some stuff` |
| 3-27 | Docker Compose v2 | Yes | Verified | `docker-compose` 5.8.1 (standalone) |
| 3-28 | Jira, Jira Software and Confluence REST APIs | Partial | Untested | Jira Cloud API v3 client built and tested with mocked responses. The endpoints (`/rest/api/3/issue`, `/rest/api/3/search/jql`) were not checked against a live site. Agile and Confluence APIs are not used yet. |
| 3-29 | TypeScript everywhere | Yes | Verified | No `.js` source |
| 3-30 | Postgres via Compose locally with a pinned 15.x tag | Yes | Verified | `postgres:15.20` |
| 3-31 | Use built-in `fetch`; no `axios` | Yes | Verified | `fetch` in the web health client; no `axios` anywhere |

## §4 Architecture

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 4.1-a | API process (Express) | Partial | Verified | Serves health routes; no auth, enqueue or other endpoints |
| 4.1-b | Worker process (`worker.ts`) | No | n/a | |
| 4.1-c | The React app only calls the API | Yes | Verified | Status page calls `/healthz` and `/readyz` through the dev proxy |
| 4.2-a | Server-side sessions; HttpOnly, Secure, SameSite=Lax cookie; 8 h sliding | No | n/a | |
| 4.2-b | Roles `user` and `admin`; checks in middleware and services | No | n/a | |
| 4.2-c | Tokens encrypted with AES-256-GCM and key id | No | n/a | |
| 4.2-d | Per-user advisory lock on token refresh | No | n/a | |
| 4.3-a | Run statuses and lifecycle | No | n/a | |
| 4.3-b | Automatic retries: 5 attempts, backoff, `Retry-After` | No | n/a | |
| 4.3-c | Retryable vs non-retryable error classes | No | n/a | |
| 4.3-d | Worker concurrency; one active run per key | No | n/a | |
| 4.3-e | Stuck-run sweep after 15 minutes | No | n/a | |
| 4.4-a | `Idempotency-Key` header and unique index | Partial | Verified | The header is required and validated as a UUID on `POST /jira-issues`. No run table or unique index (no database tables yet). |
| 4.4-b | Jira label pre-check before create | Yes | Verified | Searches for the `jca-<key>` label first and returns the earlier issue (200); tested. The prototype labels with the Idempotency-Key, not a run id (spec §0.3). |
| 4.4-c | Confluence `jca.runId` property | No | n/a | |
| 4.4-d | Partial-failure recovery rule | No | n/a | |
| 4.5-a | `jiraClient` and `confluenceClient` behind interfaces | Partial | Verified | `jiraClient` behind the `JiraClient` interface (faked in service and route tests). No Confluence client. |
| 4.5-b | Cloud-id base URLs | No | n/a | |
| 4.5-c | Atlassian responses parsed with zod | Partial | Verified | Jira responses parsed with zod; an unexpected body becomes `UPSTREAM_INVALID_RESPONSE` (tested). No Confluence responses yet. |
| 4.6-a | Error body `{error:{code,message,details,requestId}}` | Yes | Verified | Tests for 404, 400, 413; the 500 path checked with a probe; `curl` output matches |
| 4.6-b | The shared error code list | Yes | Verified | All 17 codes in `@jca/shared` with a zod schema; 3 unit tests |
| 4.6-c | HTTP status per code | Yes | Verified | `STATUS_BY_CODE` matches the spec table (code review). Only `NOT_FOUND`, `VALIDATION_ERROR` and `INTERNAL_ERROR` are emitted today. |
| 4.6-d | `VALIDATION_ERROR` carries `details.fields` | Yes | Verified | `{path, message}` per problem, including the `Idempotency-Key` header (tests; live `curl`) |
| 4.6-e | Oversized body → `VALIDATION_ERROR` | Yes | Verified | Returns 413 with `VALIDATION_ERROR`. Spec §4.6 updated to state this (the code was right; the table was incomplete). |
| 4.6-f | Unexpected error → `INTERNAL_ERROR` 500 with a generic message | Yes | Verified | Permanent test `tests/unit/errorHandler.test.ts`: generic message, internal text not leaked |
| 4.6-g | Frontend acts on `code`; only `UNAUTHENTICATED` signs out | Partial | Verified | `apps/web/src/api/client.ts` parses the shared error shape and calls `onUnauthenticated` only for `UNAUTHENTICATED` (5 tests). No page uses it yet, and the sign-out flow arrives with Phase 2. |
| 4.6-h | Run rows store the same code, message and details | No | n/a | |

## §5 Data model

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 5-01 | Tables `users`, `atlassian_connections`, `sessions` | No | n/a | No migrations folder |
| 5-02 | Tables `automation_runs`, `automation_run_items`, `automation_run_artifacts` | No | n/a | |
| 5-03 | UUID keys, `timestamptz`, `text` + `CHECK` conventions | N/A | n/a | No tables yet |
| 5-04 | Unique idempotency index and listed indexes | No | n/a | |
| 5-05 | Cascade delete from run to items and artifacts | No | n/a | |
| 5-06 | Retention: delete runs after `RUN_RETENTION_DAYS`; artifacts after 7 days | No | n/a | |
| 5-07 | Run input/output readable only by owner and admins; never logged | No | n/a | |
| 5-08 | `pgboss` schema managed by `pg-boss` | No | n/a | |

## §6 API surface

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 6-01 | `GET /healthz` | Yes | Verified | 200 `{"status":"ok"}`, works with the database down (tests + `curl`) |
| 6-02 | `GET /readyz` | Yes | Verified | 200 with DB up; 503 with DB down; recovers after restart (tests + `curl` + UI) |
| 6-03 | `GET /auth/login`, `GET /auth/callback`, `POST /auth/logout`, `DELETE /auth/connection` | No | n/a | |
| 6-04 | `GET /me` | No | n/a | |
| 6-05 | `GET /jira/projects`, `GET /jira/projects/:key/issue-types` | No | n/a | |
| 6-06 | `POST /jira-issues`, `PATCH /jira-issues/:key` | Partial | Verified | `POST /api/v1/jira-issues` only, and synchronous (`201`/`200`) rather than `202` + run (spec §0.3). No `PATCH`. |
| 6-07 | `POST /jira-issue-batches` | No | n/a | |
| 6-08 | `POST /status-reports` | No | n/a | |
| 6-09 | `POST /exports`, `GET /runs/:id/artifact` | No | n/a | |
| 6-10 | `GET /runs`, `GET /runs/:id`, `POST /runs/:id/retries`, `POST /runs/:id/cancellation` | No | n/a | |
| 6-11 | Base path `/api/v1` | No | n/a | Health routes are at the root as listed; no versioned routes exist |
| 6-12 | `limit` and `cursor` pagination | No | n/a | |
| 6-13 | `Idempotency-Key` on POST routes | No | n/a | |
| 6-14 | OpenAPI file generated and checked in CI | No | n/a | No `docs/openapi.yaml` |
| 6-15 | UI polls a run every 2 s while active | No | n/a | Status page polls health every 5 s (not this requirement) |

## §7 Non-functional requirements and security

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 7.1-a | Non-run endpoints p95 under 300 ms | Yes | Verified | In-process p95: `/healthz` 0.4 ms, `/readyz` 0.5 ms (300 requests each). Only the two health endpoints exist, so this says little yet. |
| 7.1-b | Enqueue under 500 ms | N/A | n/a | No queue |
| 7.1-c | Latest two versions of Chrome, Edge, Firefox, Safari | Partial | Untested | Page checked only in the integrated browser |
| 7.1-d | WCAG 2.1 AA for new screens | Partial | Untested | Semantic landmarks, labelled nav, `role="status"`, `aria-live`, focus outline. No automated scan; badge contrast not measured. |
| 7.1-e | English only; times shown in browser time zone | Yes | Verified | "Last checked" uses the browser's local time |
| 7.1-f | Daily backups, 14 days, tested restore | No | n/a | |
| 7.1-g | `X-Request-Id` in logs and error bodies | Yes | Verified | Generated, echoed if valid, replaced if invalid; present in logs and error bodies (tests) |
| 7.1-h | Run id and attempt on every worker log line | N/A | n/a | No worker |
| 7.1-i | `/healthz` and `/readyz` | Yes | Verified | See 6-01 and 6-02 |
| 7.2-a | Cookies HttpOnly, Secure, SameSite=Lax | No | n/a | No cookies |
| 7.2-b | `X-Requested-With: jca` header and `Origin` check on state-changing requests | Partial | Verified | The header is required on state-changing `/api/v1` requests (tests; live `curl` returns 403 without it). No `Origin` check yet. |
| 7.2-c | CORS only for `CORS_ALLOWED_ORIGINS` | Yes | Verified | Allowed origin gets the header; `evil.test` does not (tests + `curl`) |
| 7.2-d | `helmet` defaults plus CSP `default-src 'self'` | Yes | Verified | Header contains `default-src 'self'` among helmet's other default directives |
| 7.2-e | Request body limit 1 MB | Yes | Verified | 1.1 MB body rejected with 413 |
| 7.2-f | Rate limits: 100/min per user, 10/min per IP on `/auth/*` | Partial | Verified | General limit of 100/min per IP (`RATE_LIMIT_PER_MINUTE`), health probes exempt, 429 `RATE_LIMITED` with `Retry-After` (2 tests; live run: 98 × 404, then 429). Per-user keying and the 10/min `/auth/*` limit wait for sessions and auth routes. |
| 7.2-g | Render Jira text as plain text; ban `dangerouslySetInnerHTML` (ESLint) | Yes | Verified | ESLint `no-restricted-syntax` rejects it (confirmed with a planted violation); not used anywhere |
| 7.2-h | zod validation at every boundary | Partial | Verified | Environment, request bodies, the Idempotency-Key header and Jira responses are validated (tests). No CSV or Confluence input yet. |
| 7.2-i | Parameterized SQL only | Yes | Verified | Only the constant `select 1`; nothing to parameterize yet |
| 7.2-j | JQL passed as a parameter | N/A | n/a | |
| 7.2-k | `.env` git-ignored | Yes | Verified | `git check-ignore -v .env` matches rule on line 4; `.env.example` stays trackable |
| 7.2-l | GitHub secret scanning and push protection on | Unknown | n/a | Repository setting; not verifiable here (task T0.2 not done) |
| 7.2-m | Dependabot weekly | Yes | Untested | `.github/dependabot.yml` (npm, docker-compose, github-actions). Only runs once pushed to GitHub. |
| 7.2-n | `npm audit` in CI, fails on high | Yes | Untested | Step in `ci.yml`; run by hand: 0 vulnerabilities. The workflow has not run on GitHub. |

## §8 Configuration and environments

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 8-01 | `NODE_ENV`, `PORT`, `LOG_LEVEL` | Yes | Verified | Defaults and validation tested |
| 8-02 | `DATABASE_URL` | Yes | Verified | Required; must be a `postgres://` or `postgresql://` URL |
| 8-03 | `CORS_ALLOWED_ORIGINS` | Yes | Verified | Comma list parsed (test) |
| 8-04 | `APP_BASE_URL` | No | n/a | |
| 8-05 | `SESSION_SECRET` | No | n/a | |
| 8-06 | `TOKEN_ENCRYPTION_KEY`, `TOKEN_ENCRYPTION_KEY_ID` | No | n/a | |
| 8-07 | `ATLASSIAN_CLIENT_ID`, `_CLIENT_SECRET`, `_REDIRECT_URI`, `_SITE_URL` | No | n/a | |
| 8-08 | `ADMIN_ATLASSIAN_ACCOUNT_IDS` | No | n/a | |
| 8-09 | `APP_DEFAULT_TIME_ZONE` | No | n/a | |
| 8-10 | `RUN_RETENTION_DAYS`, `WORKER_CONCURRENCY`, `EXPORT_MAX_ISSUES` | No | n/a | |
| 8-11 | All variables validated by zod at startup | Partial | Verified | Implemented for the variables that exist. Server exits 1 naming the variable, never the value (tested with no `DATABASE_URL` and `PORT=abc`). |
| 8-12 | `.env.example` with placeholders only | Yes | Verified | Placeholder values. Includes `POSTGRES_PASSWORD` and `POSTGRES_PORT`, which are not in the spec's table (used by Compose). |
| 8-13 | Environments `local`, `ci`, `production` | Partial | Verified | Local works; `ci.yml` defines the CI environment (not run on GitHub); production is Phase 8 |
| 8-14 | `RATE_LIMIT_PER_MINUTE` (added to the spec) | Yes | Verified | Default 100, validated by zod; in `.env.example` and spec §8 |
| 8-15 | `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` (interim, added to the spec) | Yes | Verified | Optional but all-or-none; https URL required; trailing slash stripped; blank values treated as unset; the token never appears in errors (4 tests). Commented placeholders in `.env.example`. |

## §9 Folder structure

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 9-01 | `spec/` with constitution, specification, clarify | Yes | n/a | Also plan, tasks, analyze, checklist |
| 9-02 | `spec/features/NNN-name/` per feature | No | n/a | Folder does not exist |
| 9-03 | `apps/web`: `components/`, `pages/`, `api/` | Yes | Verified | |
| 9-04 | `apps/web`: `features/`, `hooks/`, `lib/` | No | n/a | Not created yet |
| 9-05 | `apps/web`: `App.tsx`, `main.tsx`, `index.html`, `vite.config.ts` | Yes | Verified | |
| 9-06 | `apps/api`: `routes/`, `config/`, `db/`, `app.ts`, `server.ts` | Yes | Verified | |
| 9-07 | `apps/api`: `middleware/` (session, auth, rate limit, request id, error handler) | Partial | Verified | Request id, request logger, not-found and error handler (`http.ts`) plus the rate limiter (`rateLimit.ts`). No session or auth. |
| 9-08 | `apps/api`: `services/`, `jobs/`, `clients/`, `repositories/`, `crypto/` | Partial | Verified | `services/` and `repositories/` exist (health). No `jobs/`, `clients/` or `crypto/`. |
| 9-09 | `apps/api`: `worker.ts` | No | n/a | |
| 9-10 | `apps/api/migrations/` | No | n/a | |
| 9-11 | `apps/api/tests/unit`, `integration`, `fixtures` | Partial | Verified | `tests/unit` and `tests/integration` exist, with `test:unit` and `test:integration` scripts. `fixtures/` not created (no Atlassian fixtures yet). |
| 9-12 | `packages/shared` | Yes | Verified | Error codes and schema |
| 9-13 | `docs/openapi.yaml` | No | n/a | |
| 9-14 | `docker/` with only database and role creation scripts | Yes | Verified | `01-create-test-db.sql` creates `jca_test`; ran on first container start |
| 9-15 | `docker-compose.yml` with `postgres:15.x` plus api and worker for dev | Partial | Verified | PostgreSQL only; API and worker are not in Compose |
| 9-16 | `.env.example`, `.nvmrc`, `package.json`, `package-lock.json` | Yes | Verified | |
| 9-17 | Dependency direction `routes` → `services` → `clients`/`repositories` | Yes | Verified | Enforced by ESLint `no-restricted-imports`; a route importing a repository was rejected. The health route follows it (`routes` → `healthService` → `healthRepository`). |
| 9-18 | Schemas only in `packages/shared`; no `schemas/` in the API | Yes | Verified | |
| 9-19 | Web imports types from `@jca/shared` | Yes | Verified | `api/client.ts` imports the error schema and types; typecheck and tests pass |
| 9-20 | Frontend grouped by feature first | No | n/a | Only `pages/` and `components/` exist |
| 9-21 | Frontend tests next to the code (`Foo.test.tsx`) | Yes | Verified | Moved: `StatusPage.test.tsx`, `App.test.tsx`, `client.test.ts` sit beside their code |
| 9-22 | Migrations: `<timestamp>_<description>.sql`, up and down | No | n/a | |
| 9-23 | `@jca/shared` wired through workspaces and `tsconfig` `paths` | Partial | Verified | Workspaces plus package `exports` pointing at the TS source; no `paths`. Typecheck, tests and dev server all resolve it. |

## §10 Coding standards

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 10.1-a | Folders `kebab-case` | Yes | Verified | File listing |
| 10.1-b | React component files `PascalCase.tsx` | Yes | Verified | `StatusCard.tsx`, `Layout.tsx`, `StatusPage.tsx`, `App.tsx` |
| 10.1-c | Hook files `useX.ts` | N/A | n/a | No hooks yet |
| 10.1-d | Other TS files `camelCase.ts` | Yes | Verified | `health.ts`, `http.ts`, `errors.ts` |
| 10.1-e | Test files `.test.ts(x)` | Yes | Verified | |
| 10.1-f | `PascalCase` types and components, no `I` prefix | Yes | Verified | |
| 10.1-g | `camelCase` variables; `UPPER_SNAKE_CASE` constants | Yes | Verified | `STATUS_BY_CODE`, `ERROR_CODES`, `REFRESH_MS` |
| 10.1-h | Booleans prefixed `is`/`has`/`can` | Yes | Verified | Renamed to `isDatabaseUp`, `isRefreshing`, `isMissing`, `isApiDown`. (`known` was not a boolean; it is now `knownError`.) |
| 10.1-i | Zod schemas `xSchema` with `PascalCase` inferred type | Yes | Verified | `errorResponseSchema` / `ErrorResponse` |
| 10.1-j | Error codes `UPPER_SNAKE_CASE` | Yes | Verified | |
| 10.1-k | JSON fields `camelCase` | Yes | Verified | `requestId`, `checks.database` |
| 10.1-l | REST route, database, key and constraint naming; feature and branch naming | N/A | n/a | No such objects yet; all work is uncommitted on `main` |
| 10.2-a | One component per file; named exports | Yes | Verified | Default exports only in `vite.config.ts` and `vitest.config.ts` (tool requirement) |
| 10.2-b | Files under 300 lines; ESLint `max-lines` at 400 | Yes | Verified | ESLint `max-lines` configured (400, blanks and comments excluded); largest source file is about 85 lines |
| 10.2-c | Import order enforced by ESLint | Yes | Verified | `import-x/order`; a misordered import was rejected |
| 10.2-d | No SQL outside `repositories/` | Yes | Verified | `select 1` moved to `repositories/healthRepository.ts` |
| 10.2-e | No Atlassian calls outside `clients/` | N/A | n/a | |
| 10.3-a | TypeScript `strict`, no `any` | Yes | Verified | Typecheck clean; `grep` finds no `any` |
| 10.3-b | ESM with `.js` extensions in relative imports | Yes | Verified | |
| 10.3-c | Prettier: 2 spaces, single quotes, semicolons, trailing commas, 100 columns | Yes | Verified | `.prettierrc.json`; all code reformatted; `npm run format:check` passes (Prettier does not wrap long comments) |
| 10.3-d | ESLint with zero warnings in CI | Yes | Verified | `eslint --max-warnings 0` passes locally. The CI job itself has not run on GitHub. |
| 10.3-e | `async`/`await`, `const`; floating promises are an ESLint error | Yes | Verified | `no-floating-promises` rejected a planted violation |
| 10.4-a | Typed Atlassian errors | No | n/a | |
| 10.4-b | Structured JSON logs with `requestId`, `runId`, `userId` | Partial | Verified | JSON via `pino` with `requestId`; no run or user ids yet |
| 10.4-c | Redaction of `authorization`, `cookie`, `*.token`, and run input/output | Partial | Verified | The first three are redacted (unit test). `*.token` matches one level only. Request logger logs no headers or bodies. Run input/output redaction not applicable yet. |
| 10.5-a | Squash-merge; PR titles checked by `commitlint` | Partial | Verified | `commitlint` works locally and the CI `commitlint` job checks PR titles (actionlint-clean, not run on GitHub). Squash-merge is a GitHub repository setting and is not set. |
| 10.5-b | PRs link the spec folder and issue | N/A | n/a | |

## §11 Testing and CI/CD

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 11.1-a | Unit tests for services and helpers; frontend component tests | Partial | Verified | Config, logger, shared schema, `StatusPage`; there are no services yet |
| 11.1-b | Integration tests against real PostgreSQL 15 | Partial | Verified | `/readyz` tests use a real PostgreSQL 15 (Homebrew and the Docker container). No repositories to test. |
| 11.1-c | Global DB setup (`jca_test`, migrate once, truncate between tests) | No | n/a | No migrations or helper; the `jca_test` database exists |
| 11.1-d | MSW with scrubbed fixtures | No | n/a | |
| 11.1-e | Required scenarios (error classes, token refresh, idempotency, bulk, report limit) | No | n/a | |
| 11.1-f | `npm run smoke:atlassian` | No | n/a | |
| 11.1-g | Services coverage at least 80% | No | n/a | No coverage reporting |
| 11.1-h | Playwright end-to-end test (P2) | No | n/a | |
| 11.2-a | GitHub Actions: install, lint, typecheck, test, integration, build, audit, commitlint | Yes | Untested | `.github/workflows/ci.yml` with a PostgreSQL 15 service. `actionlint` reports no problems, and every step passed when run locally. It has not run on GitHub. |
| 11.2-b | Required status checks and branch protection on `main` | Unknown | n/a | GitHub setting; not done |
| 11.2-c | Dependabot weekly | Yes | Untested | `.github/dependabot.yml`; runs only once pushed |
| 11.2-d | Secret scanning and push protection | Unknown | n/a | |

## §12 Repository hygiene

| ID | Requirement | Implemented | Works | Notes |
|----|-------------|-------------|-------|-------|
| 12-a | `.gitignore` covers `.env`, `.env.*` (not `.env.example`), `node_modules/`, `dist/`, `coverage/`, `*.log`, DB volumes | Yes | Verified | `git check-ignore` confirmed each pattern with temporary files. **Uncommitted** (shows as modified), so it is not on `main` yet. |
| 12-b | Reconcile `backlog.md` with FR-1 to FR-8 | No | n/a | `backlog.md` unchanged since the Module 14 exercise |

---

## Triage of every unchecked item

Every row that was not "Yes" in the first version of this checklist was sorted into one of three groups: **A. real gap, implemented now**, **B. out of scope for this slice (marked, with where it lands)**, **C. nice-to-have**. Group D lists actions only you can take.

### A. Real gaps: implemented now

| IDs | What was done | Evidence |
|-----|---------------|----------|
| 3-19, 7.2-f | Rate limiting with `express-rate-limit` (`RATE_LIMIT_PER_MINUTE`, default 100 per IP; health probes exempt; 429 `RATE_LIMITED` in the shared error shape with `Retry-After`) | 2 tests; live run: 98 × 404 then 429 |
| 3-24, 10.2-b, 10.2-c, 10.3-e, 7.2-g, 9-17 | ESLint 10 flat config: layer boundaries, no floating promises, no `any`, `max-lines`, import order, `dangerouslySetInnerHTML` ban | Zero warnings; six planted violations rejected, then removed |
| 3-25, 10.3-c | Prettier config; all code reformatted | `format:check` passes |
| 3-26, 10.5-a | `commitlint` (Conventional Commits) | Good and bad messages tested |
| 11.2-a, 7.2-n, 10.3-d, 8-13 | `.github/workflows/ci.yml`: lint, format, typecheck, tests with a PostgreSQL 15 service, build, `npm audit`, PR-title commitlint | `actionlint` clean; same steps passed locally |
| 7.2-m, 11.2-c | `.github/dependabot.yml` for npm, docker-compose and GitHub Actions | File valid; runs once pushed |
| 4.6-f | Permanent tests for `INTERNAL_ERROR`, `AppError`, async handler errors, and a status for every error code | `tests/unit/errorHandler.test.ts` |
| 4.6-g, 9-19 | Typed API client in the web app: sends the CSRF header, parses the shared error shape, only `UNAUTHENTICATED` triggers sign-out | 5 tests |
| 9-11, 9-21 | Tests split into `tests/unit` and `tests/integration` (API) and moved next to the code (web) | Scripts `test:unit`, `test:integration` |
| 10.2-d, 9-08 | Readiness SQL moved out of `db/` into `repositories/healthRepository.ts` behind `services/healthService.ts` | Lint enforces the layers |
| 10.1-h | Boolean names fixed (`isDatabaseUp`, `isRefreshing`, `isMissing`, `isApiDown`) | Lint, tests |
| 3-05, 3-17, 3-20, 3-27, 4.6-e, 8-14 | Spec updated to match the verified reality: Vite 8, pino 10, Vitest 5, ESLint 10, Compose v2+, 413 for oversized bodies, `RATE_LIMIT_PER_MINUTE`, `POSTGRES_*` variables | `specification.md` §3, §4.6, §7.2, §8 |
| UI (found in the walkthrough) | With the API down, the Database card wrongly said "Unavailable". It now shows "Unknown: not checked, the API is not answering". A 404 page was also added for unknown URLs. | 2 new tests; screenshots |

### B. Out of scope for this slice (marked: not a defect, planned later)

| IDs | What | Lands in |
|-----|------|----------|
| FR-1.1 to FR-1.5, 0-D1, 0-D2, 0-D3 (token encryption part), 4.2-a to 4.2-d, 7.2-a, 7.2-b, 8-04 to 8-08, 6-03, 6-04, 9-07 (session and auth middleware), 10.4-a (auth part) | Atlassian sign-in, sessions, roles, token encryption and refresh, CSRF header and Origin checks, auth routes and their env vars | Phase 2 (tasks T2.1 to T2.7) |
| 0-D4, 4.1-b, 4.3-a to 4.3-e, 4.4-a, 7.1-b, 7.1-h, 9-09, 3-15, 5-02, 5-04 to 5-06, 8-10 (`WORKER_CONCURRENCY`, `RUN_RETENTION_DAYS`), FR-7.1 to FR-7.4, 1.6-S5, 6-10, 6-13, 6-15, 4.6-h | Queue, worker, run lifecycle, retries, idempotency keys, run history | Phase 3 (T3.1 to T3.8) |
| FR-2.3, 1.6-S4 (part), 4.4-d, 4.5-a to 4.5-c (Confluence part), 6-05, 11.1-f | Project and issue-type pickers (metadata endpoints), the run table and unique index behind idempotency, the partial-failure rule, a smoke test against a real Jira site | Phase 4 (T4.x), after OAuth (Phase 2) and the run engine (Phase 3) |
| FR-4.1, FR-4.2 | Update an issue | Phase 5 (T5.1) |
| FR-3.1 to FR-3.4, 6-07 | CSV bulk create | Phase 5 (T5.2 to T5.4) |
| FR-5.1 to FR-5.6, 0-D5, 1.5-c, 1.6-S3, 4.4-c, 6-08, 7.2-j, 8-09 | Weekly status report, Confluence client | Phase 6 (T6.x) |
| FR-6.1 to FR-6.4, FR-8.1, FR-8.2, 6-09, 8-10 (`EXPORT_MAX_ISSUES`) | Export and admin | Phase 7 (T7.x) |
| 5-01, 5-03, 5-07, 5-08, 3-14, 9-10, 9-22, 11.1-c | Database tables, migrations tooling (`node-pg-migrate`) and the test-database setup. Adding an empty migration now would break "no abstractions for hypothetical needs"; the tooling arrives with the first real table. | Phase 2 (T1.4, T2.1) |
| 3-23, 11.1-d, 11.1-e, 9-11 (`fixtures/`) | MSW and Atlassian fixtures, required test scenarios | Phase 2 and later, with each client |
| 4.6-d, 7.2-h, 8-11, 4.1-a, 1.6-S2, 10.4-b, 11.1-a, 11.1-b | Field-level validation errors, zod on request bodies, runId/userId in logs: grow as routes, services and repositories appear | Each feature's tasks |
| 0-D6, 9-02, 9-04, 9-20 | `spec/features/NNN-name/` folders and the web `features/`, `hooks/`, `lib/` folders: created with the first feature (no empty folders) | Task N1 and Phase 4 |
| 3-11, 9-15, 8-13 (production), 7.1-f, 9-13, 6-11, 6-12, 6-14, 11.1-h | API production `build` script (the shared package currently exports TypeScript source, so a plain `tsc` build cannot run on its own), Compose entries for the API and worker, production environment, backups, OpenAPI, versioned `/api/v1` routes, pagination, Playwright E2E | Phase 8 (T8.2, T8.3, T8.6) |
| 3-28, 6-03 to 6-10 | Remaining route table and Atlassian integrations | Phases 2 to 7 |
| 7.2-f (part) | Per-user rate-limit keying and the 10/min `/auth/*` limit | Phase 2. **Also decide Express `trust proxy` when hosting is chosen (T0.6/T8.6), or every user behind a proxy will share one limit.** |
| 10.1-c, 10.1-l, 10.2-e, 10.5-b, 5-03 | Rules about things that do not exist yet (hooks, DB objects, Atlassian calls, PRs) | Apply automatically when they do |

### C. Nice-to-have (polish; no requirement fails without these)

1. Check the status page in Firefox, Safari and Edge (7.1-c). Only the integrated Chromium browser was used.
2. Automated accessibility scan with axe and a measured contrast check of the badge colors (7.1-d; planned as T8.5).
3. `tsconfig` `paths` for `@jca/*` (9-23). It already resolves through workspaces; `paths` would only add editor convenience.
4. Deeper log-redaction paths such as `*.*.token`, with a test (10.4-c). Today `*.token` covers one level, and the request logger logs no headers or bodies.
5. Coverage reporting with an 80% threshold for services (11.1-g); meaningful once services exist.
6. Widen the Vite dev proxy from the two health paths to `/api` when real routes exist.
7. Poll in background tabs (`refetchIntervalInBackground`); today the status page pauses when its tab is hidden.
8. Approve the `esbuild` and `fsevents` install scripts (`npm install-scripts approve`) to silence the npm warning. Everything works without it.
9. Add the "Unknown" status and the 404 page to the spec as UI behavior.
10. Delete the stopped, empty Homebrew PostgreSQL 15 cluster created earlier, now that Docker is the database.

### D. Actions only you can take (cannot be done from the repository)

| IDs | Action |
|-----|--------|
| 7.2-l, 11.2-d | Turn on GitHub secret scanning and push protection (task T0.2) |
| 11.2-b | Protect `main`: require pull requests and the CI checks (`checks`, `commitlint`) |
| 10.5-a | Enable squash-merge only and use the PR title as the commit message |
| 12-b | Create the GitHub issues for FR-1 to FR-8 and update [backlog.md](../backlog.md) (task T0.3; the GitHub MCP tools available here are read-only) |
| 7.2-m, 11.2-a, 11.2-c | Push the branch so CI and Dependabot actually run (their "Works" is Untested until then) |
| 12-a, all | Commit the work. Everything, including `.gitignore`, is still uncommitted. |

---

## Remaining findings

1. **Everything built works.** No requirement that exists in code failed a check, and the stack was run end to end in a browser.
2. **The checklist walkthrough found one real UI bug** (the misleading "Database: Unavailable" when the API was down), now fixed and tested.
3. **Not started, by design:** all of FR-1 to FR-8, the data model, the run engine and the Atlassian integration (Phases 2 to 7 of the plan).
4. **Untested until pushed:** the CI workflow and Dependabot (validated and run step by step locally, but they only run on GitHub).

**Version**: 1.1.0 | **Updated**: 2026-12-11 | **Compared against**: specification.md v1.1.0 (with the §3, §4.6, §7.2 and §8 updates from this pass)

# Tasks: Jira/Confluence Automation

> Task breakdown of [plan.md](./plan.md) v1.0.0 (spec [specification.md](./specification.md) v1.1.0). Task numbers match the plan (task 4.5 here is task 4.5 there). Section references (§) point to the specification; FR numbers to its functional requirements.

## How to use this file

- **Size:** S = up to 1 day, M = 2 to 3 days, L = 4 to 5 days.
- **Depends on:** tasks that must be done first. Tasks in the same phase without a dependency between them can run in parallel.
- **Done when:** every acceptance criterion (AC) is met and the Definition of Done at the end of this file holds. Tick the box in the task header when finished.
- **Tests:** an AC that names a test means the test must exist, be automated and pass in CI.
- Feature work happens on a branch named `NNN-short-name` (zero-padded issue number), as in plan §5.

---

## Phase 0: Setup and decisions → M0

### [ ] T0.1 Extend `.gitignore`
**Size:** S | **Depends on:** none | **Refs:** §12, constitution IV
- [ ] `.gitignore` ignores `.env`, `.env.*` (but not `.env.example`), `node_modules/`, `dist/`, `coverage/`, `*.log` and local database volume folders, alongside the existing `.DS_Store`.
- [ ] `git check-ignore -v .env node_modules dist coverage` reports each path as ignored.
- [ ] `git check-ignore .env.example` reports nothing (the file is trackable).
- [ ] Merged to `main` before any application code.

### [ ] T0.2 Secret scanning and branch protection
**Size:** S | **Depends on:** none | **Refs:** §7.2, §11.2
- [ ] GitHub secret scanning and push protection are enabled on the repository.
- [ ] `main` requires a pull request, blocks force pushes and blocks deletion.
- [ ] A note in the PR or README records that required status checks are added in T1.9.
- [ ] A test push of a dummy known-pattern secret to a scratch branch is blocked (then the branch is deleted).

### [ ] T0.3 Create feature issues and update the backlog
**Size:** S | **Depends on:** none | **Refs:** plan §5, plan §9
- [ ] One GitHub issue exists for each of FR-1, FR-3, FR-4, FR-5, FR-6, FR-7 (run engine and history) and FR-8; issue #1 stays FR-2.
- [ ] Each issue title is imperative, the body links its FR and acceptance criteria, and labels or milestones match M2 to M6.
- [ ] [backlog.md](../backlog.md) lists every issue with its URL and the placeholder "not created yet" rows are gone.
- [ ] Feature folder names use the issue numbers (for example `spec/features/001-jira-issue-creation`).

### [ ] T0.4 Verify package versions
**Size:** S | **Depends on:** none | **Refs:** §0.2, §3, risk R4
- [ ] For every package in spec §3, the current version was checked with `npm view <pkg> version` and its Node 24 and Vite/Vitest compatibility confirmed from its documentation.
- [ ] Spec §3 is updated with confirmed versions, and the "verify" markers are removed or kept only where still unknown.
- [ ] The Node LTS line is confirmed and written to the spec and (later) `.nvmrc`.
- [ ] Any incompatibility found is recorded with the chosen workaround.

### [ ] T0.5 Register the Atlassian OAuth app and sandbox site
**Size:** M | **Depends on:** none | **Refs:** FR-1, §4.5, risk R1
- [ ] An OAuth 2.0 (3LO) app exists in the Atlassian developer console with a redirect URI for local development.
- [ ] A sandbox Atlassian Cloud site with Jira and Confluence is available for tests and smoke runs.
- [ ] The authorization flow was performed once by hand (curl or browser) and a refresh token rotation was observed.
- [ ] The final scope list is written into spec §4.5 and the cloud-id lookup response shape is recorded for fixtures.
- [ ] Client id and secret are stored only in the developer's local `.env` or a secret manager, never in the repository.

### [ ] T0.6 Decide hosting (or defer explicitly)
**Size:** S | **Depends on:** none | **Refs:** open question 1, risk R5
- [ ] The decision (target platform, managed PostgreSQL, backup method) is recorded in spec §13 and plan, or an explicit deferral with a date before Phase 7 is recorded.
- [ ] The decision states how the API and worker processes will run.

### [ ] T0.7 Resolve or defer remaining open questions
**Size:** S | **Depends on:** none | **Refs:** spec §13 items 3 to 6
- [ ] Each of open questions 3 to 6 is marked resolved, with the answer written into the spec, or deferred, with a named owner and a phase.
- [ ] The blocker rule for FR-5.2 (label, flag or status category) is decided before T6.2 starts.

**Phase 0 exit (M0):** T0.1 to T0.7 done.

---

## Phase 1: Foundation → M1

Feature folder: `spec/features/000-foundation/`.

### [ ] T1.1 Monorepo and TypeScript setup
**Size:** M | **Depends on:** T0.1, T0.4 | **Refs:** §3, §9
- [ ] Root `package.json` defines npm workspaces for `apps/web`, `apps/api` and `packages/shared`; packages are named `@jca/web`, `@jca/api`, `@jca/shared`.
- [ ] `.nvmrc` and `engines` match the confirmed Node line; a single root `package-lock.json` is committed.
- [ ] All packages use ESM and TypeScript `strict`; `@jca/shared` is importable from web and api through workspaces and `paths`.
- [ ] `npm run typecheck` passes for all packages from a clean install.

### [ ] T1.2 Linting, formatting and commit checks
**Size:** M | **Depends on:** T1.1 | **Refs:** §10.2, §10.3, §10.5
- [ ] ESLint flat config includes import order, no floating promises, no `any`, `max-lines` error at 400, and a rule banning `dangerouslySetInnerHTML`.
- [ ] Layer-boundary rules fail when `repositories/` imports `services/`, when `routes/` imports `clients/` or `repositories/` directly, or when `apps/web` imports `@jca/api`. A test fixture or documented manual check demonstrates each.
- [ ] Prettier is configured (2 spaces, single quotes, semicolons, trailing commas, 100 columns) and `npm run lint` fails on any warning.
- [ ] `commitlint` validates Conventional Commit titles via a script usable in CI.

### [ ] T1.3 Docker Compose, `.env.example` and config validation
**Size:** M | **Depends on:** T1.1 | **Refs:** §8, §3 rules
- [ ] `docker-compose.yml` runs a pinned `postgres:15.x` tag with a named volume and healthcheck, and creates the development and `jca_test` databases.
- [ ] `.env.example` lists every variable in spec §8 with placeholder values only.
- [ ] `apps/api/src/config/` parses the environment with zod at startup and exports a typed config object.
- [ ] Unit tests: a missing required variable, a malformed `TOKEN_ENCRYPTION_KEY` (not 32 bytes base64) and an invalid `PORT` each stop startup with a message naming the variable.
- [ ] No variable value is printed in the error output.

### [ ] T1.4 Database pool and migrations
**Size:** M | **Depends on:** T1.3 | **Refs:** §3, §9.2, §5 conventions
- [ ] `db/` exports a `pg` pool built from config, with a clean shutdown function.
- [ ] `npm run migrate` and `npm run migrate:down` work with `node-pg-migrate`, using the file format confirmed in T0.4.
- [ ] A first migration enabling any required extension or a trivial baseline exists, with up and down sections.
- [ ] Integration test: migrate up, down, up again on an empty database without error.

### [ ] T1.5 Express skeleton, middleware and health endpoints
**Size:** L | **Depends on:** T1.3, T1.4, T1.6 | **Refs:** §4.6, §7.2, §7.1
- [ ] `app.ts` builds the app without listening; `server.ts` starts it.
- [ ] Every response carries `X-Request-Id` (generated or taken from the request) and every error body includes `requestId`.
- [ ] The error handler returns the §4.6 JSON shape and maps unknown errors to `INTERNAL_ERROR` 500 with a generic message.
- [ ] `helmet`, CORS (`CORS_ALLOWED_ORIGINS` only), a 1 MB body limit and rate limits (100/min per user or IP, 10/min on `/auth/*`) are active. Tests cover a disallowed origin, an oversize body and a rate-limit `429` with code `RATE_LIMITED`.
- [ ] `pino` logs JSON with `requestId`; redaction covers `authorization`, `cookie` and `*.token`. A test proves a logged request with these fields shows `[Redacted]`.
- [ ] `GET /healthz` returns 200 without touching the database; `GET /readyz` returns 200 only when the database is reachable and 503 otherwise (tested by closing the pool).

### [ ] T1.6 Shared package: error codes and schemas
**Size:** S | **Depends on:** T1.1 | **Refs:** §4.6, §9.2
- [ ] `@jca/shared` exports the full error code list from spec §4.6, the error response zod schema and its inferred type, and the pagination parameter schema.
- [ ] Names follow §10.1 (`errorResponseSchema`, `ErrorResponse`).
- [ ] Unit tests validate a good error body and reject missing `code` or `message`.

### [ ] T1.7 Test harness
**Size:** M | **Depends on:** T1.4, T1.1 | **Refs:** §11.1, constitution II
- [ ] Vitest configs exist for `web`, `api` and `shared`; `npm test` runs all and `npm run test:integration` runs only integration tests.
- [ ] A global setup migrates the `jca_test` database once; tests truncate tables between cases through a shared helper.
- [ ] Supertest and MSW are configured, and a sample integration test calls a route and an MSW-mocked external call.
- [ ] Tests fail if an unmocked external HTTP request is attempted (MSW `onUnhandledRequest: 'error'`).
- [ ] `tests/fixtures/` exists with a README stating the scrubbing rules (no tokens, account ids, emails or real content).

### [ ] T1.8 React skeleton
**Size:** M | **Depends on:** T1.1, T1.6 | **Refs:** §3, §4.6, §10.2
- [ ] Vite app starts with `npm run dev -w @jca/web`; routing (React Router) and the TanStack Query client are set up with a base layout.
- [ ] `src/api/` contains a fetch client that sends the CSRF header, parses error bodies with the shared schema and exposes the `code`.
- [ ] Only `UNAUTHENTICATED` triggers a redirect to sign-in; component tests prove `ATLASSIAN_REAUTH_REQUIRED` and `VALIDATION_ERROR` do not.
- [ ] Folder layout matches spec §9.1 (`features/`, `components/`, `pages/`, `hooks/`, `api/`, `lib/`).

### [ ] T1.9 Continuous integration
**Size:** M | **Depends on:** T1.2, T1.7 | **Refs:** §11.2
- [ ] A GitHub Actions workflow runs on pull requests: install, lint, typecheck, unit tests, integration tests with a PostgreSQL 15 service, build, `npm audit --omit=dev --audit-level=high`, and `commitlint` on the PR title.
- [ ] A deliberately failing lint, test or audit result fails the workflow (verified once on a scratch branch).
- [ ] The jobs are set as required status checks on `main` (completing T0.2).
- [ ] Node version in CI is read from `.nvmrc`.

### [ ] T1.10 Dependabot
**Size:** S | **Depends on:** T1.1 | **Refs:** §7.2
- [ ] `.github/dependabot.yml` covers npm (root and workspaces), Docker and GitHub Actions on a weekly schedule.
- [ ] The first Dependabot run produces no configuration error.

**Phase 1 exit (M1):** on a fresh clone, `docker compose up -d`, `npm ci`, `npm run migrate`, `npm test` and `npm run dev` all succeed; CI is green and required on `main`.

---

## Phase 2: Authentication → M2

Feature folder: `spec/features/002-atlassian-sign-in/`. Covers FR-1.

### [ ] T2.1 Auth migrations
**Size:** S | **Depends on:** T1.4 | **Refs:** §5
- [ ] Migrations create `users`, `atlassian_connections` and `sessions` with the columns, uniqueness (`atlassian_account_id`, one connection per user) and `timestamptz` rules from spec §5, and `CHECK` constraints named per §10.1.
- [ ] No email column exists on `users`.
- [ ] Round-trip migration test passes.

### [ ] T2.2 Token encryption module
**Size:** M | **Depends on:** T1.3 | **Refs:** §4.2, constitution IV
- [ ] `crypto/` provides `encrypt` and `decrypt` using AES-256-GCM, a random nonce per call and the key from `TOKEN_ENCRYPTION_KEY`, returning ciphertext with its key id.
- [ ] Unit tests: round trip; a modified ciphertext or tag fails; decrypting with the wrong key fails; two encryptions of the same plaintext differ; a value encrypted with an older key id can still be decrypted when that key is configured (rotation).
- [ ] No test or log output prints key material or plaintext tokens.

### [ ] T2.3 Atlassian auth client
**Size:** M | **Depends on:** T0.5, T1.7 | **Refs:** FR-1.1, FR-1.2, §4.5
- [ ] The client builds the authorization URL with the confirmed scopes, `offline_access` and a random `state`.
- [ ] It exchanges the code for tokens, refreshes tokens, and resolves the cloud id for `ATLASSIAN_SITE_URL` from the accessible-resources response.
- [ ] MSW tests cover success, token endpoint `400`/`401`, and a user without access to the configured site (result `ATLASSIAN_SITE_ACCESS_DENIED`).
- [ ] All responses are zod-parsed; a malformed response yields `UPSTREAM_INVALID_RESPONSE`.

### [ ] T2.4 Token service with safe refresh
**Size:** L | **Depends on:** T2.1, T2.2, T2.3 | **Refs:** FR-1.4, FR-1.5, §4.2, risk R2
- [ ] `getValidAccessToken(userId)` returns a decrypted access token, refreshing when it expires within 60 seconds.
- [ ] Refresh runs under a per-user PostgreSQL advisory lock and stores the new (rotated) refresh token in the same transaction as the use.
- [ ] Integration test: ten concurrent calls for one user trigger exactly one refresh request.
- [ ] If refresh fails with an invalid or revoked token, the service throws an error with code `ATLASSIAN_REAUTH_REQUIRED` and does not delete the user's session.
- [ ] `disconnect(userId)` deletes the stored tokens; later calls throw `ATLASSIAN_REAUTH_REQUIRED`.

### [ ] T2.5 Sessions, guards and CSRF protection
**Size:** M | **Depends on:** T2.1, T1.5 | **Refs:** §4.2, §7.2
- [ ] The session cookie is `HttpOnly`, `Secure` (except on local HTTP), `SameSite=Lax`, holds only an opaque id, and slides within an 8 hour lifetime.
- [ ] Guards `requireAuth` and `requireAdmin` return `UNAUTHENTICATED` 401 and `FORBIDDEN` 403 respectively.
- [ ] State-changing requests without the `X-Requested-With: jca` header or with a mismatched `Origin` are rejected with `FORBIDDEN`.
- [ ] Route tests cover each guard, an expired session and a missing CSRF header.

### [ ] T2.6 Auth routes
**Size:** M | **Depends on:** T2.3, T2.4, T2.5 | **Refs:** FR-1.1 to FR-1.4, §6
- [ ] `GET /auth/login` redirects to Atlassian with a state value bound to the browser; `GET /auth/callback` rejects a missing or mismatched state with `VALIDATION_ERROR`.
- [ ] The first successful callback creates a user row (by `account_id`) and an encrypted connection; later callbacks update them.
- [ ] `POST /auth/logout` ends the session but keeps stored tokens; `DELETE /auth/connection` removes them; `GET /me` returns the user id, display name and role.
- [ ] Integration tests against MSW cover first sign-in, repeat sign-in, logout keeping tokens, disconnect, and the no-site-access case.
- [ ] Admin role in `/me` comes from `ADMIN_ATLASSIAN_ACCOUNT_IDS`.

### [ ] T2.7 Web sign-in flow
**Size:** M | **Depends on:** T1.8, T2.6 | **Refs:** FR-1.5, §2
- [ ] A sign-in page starts the login flow; the app loads `/me` on start and shows the user name and sign-out.
- [ ] On `ATLASSIAN_REAUTH_REQUIRED` the UI shows a "Reconnect Atlassian" prompt and keeps the user signed in (component test).
- [ ] A "Disconnect Atlassian" action calls the API and updates the UI.
- [ ] Interactive elements are keyboard reachable and labelled.

**Phase 2 exit (M2):** a manual sign-in works against the sandbox site; a database query shows only ciphertext in `atlassian_connections`; the log-redaction test passes.

---

## Phase 3: Run engine → M3

Feature folder: `spec/features/003-run-engine/`. Covers the backend and UI of FR-7 plus spec §4.3 and §4.4.

### [ ] T3.1 Run migrations
**Size:** S | **Depends on:** T1.4, T2.1 | **Refs:** §5
- [ ] Migrations create `automation_runs`, `automation_run_items` and `automation_run_artifacts` with the columns and `CHECK` constraints on `type` and `status` from spec §5.
- [ ] The unique index `automation_runs_user_id_type_idempotency_key_key` and the indexes `idx_automation_runs_user_id_created_at` and `idx_automation_runs_status` exist.
- [ ] Items and artifacts cascade-delete with their run (tested).

### [ ] T3.2 Queue setup and worker entry point
**Size:** M | **Depends on:** T1.4, T1.5 | **Refs:** D4, §4.1
- [ ] `pg-boss` starts in `server.ts` (enqueue only) and in `worker.ts` (processing) using the app's `DATABASE_URL`; the `pgboss` schema is not touched by our migrations.
- [ ] Both processes shut down gracefully on SIGTERM: in-flight jobs finish or are returned to the queue.
- [ ] Integration test: a job enqueued by the API process is executed by the worker handler.
- [ ] `docker-compose.yml` can start API and worker for development.

### [ ] T3.3 Run repository and service
**Size:** M | **Depends on:** T3.1 | **Refs:** §4.3, §4.4, §10.2
- [ ] SQL lives only in the run repository; the service enforces the allowed transitions from spec §4.3 and rejects others with `CONFLICT`.
- [ ] `createRun` requires an `Idempotency-Key`; a repeated key for the same user and type returns the existing run without enqueueing again (tested, including a race with two simultaneous requests).
- [ ] The retry operation increments `attempt_count` and sets `retry_of` or reuses the run per spec, keeping the same idempotency key.
- [ ] Unit and integration tests cover every legal and illegal transition.

### [ ] T3.4 Job runner and retry policy
**Size:** L | **Depends on:** T2.4, T3.2, T3.3 | **Refs:** §4.3, §4.6, risk R3
- [ ] The wrapper loads the run's owner tokens through the token service and passes an authenticated client to the handler.
- [ ] Retryable errors (network, timeout, 429, 502, 503, 504) are retried up to 5 attempts with exponential backoff (base 2 s, factor 2, full jitter, cap 60 s) and honor `Retry-After`; non-retryable errors (400, 401 after one refresh, 403, 404, 409, 422) fail immediately.
- [ ] Each Atlassian call has a 30 second timeout producing `UPSTREAM_TIMEOUT`.
- [ ] A table-driven test maps every upstream status or failure to the correct error code and retry decision from spec §4.6.
- [ ] Final failure stores `error_code`, `error_message` and `error_details` on the run; a final failure is never recorded as `succeeded` (test).
- [ ] Tests use fake timers, so they run in under 5 seconds.

### [ ] T3.5 Sweeps and retention
**Size:** M | **Depends on:** T3.3 | **Refs:** §4.3, §5
- [ ] A worker sweep marks runs `running` longer than 15 minutes as `failed` with `RUN_TIMED_OUT`.
- [ ] A daily job deletes runs older than `RUN_RETENTION_DAYS` and artifacts past `expires_at`.
- [ ] Integration tests with a controllable clock prove both jobs, and that fresh runs are untouched.

### [ ] T3.6 Run routes
**Size:** M | **Depends on:** T3.3, T2.5 | **Refs:** FR-7, §6
- [ ] `GET /runs` lists the caller's runs (all runs for admins) with filters `type`, `status`, date range, `limit` (default 25, max 100) and an opaque `cursor`.
- [ ] `GET /runs/:id` returns detail with truncated stored inputs; another user's run returns `FORBIDDEN` for a non-admin.
- [ ] `POST /runs/:id/retries` returns `CONFLICT` unless the run is `failed` or `partially_failed`, and is allowed for the owner or an admin.
- [ ] `POST /runs/:id/cancellation` works only for `queued` runs of the owner and returns `CONFLICT` otherwise.
- [ ] An authorization matrix test covers owner, other user and admin for each route.

### [ ] T3.7 Run history UI
**Size:** M | **Depends on:** T1.8, T3.6 | **Refs:** FR-7.1, FR-7.2, §6
- [ ] A list page with filters and pagination, and a detail page showing status, timestamps, attempt count, input, output and error.
- [ ] While a run is `queued` or `running` the detail page polls every 2 seconds and stops when it finishes.
- [ ] Retry and cancel buttons appear only when allowed and show errors by `code`.
- [ ] Component tests cover polling stop, button visibility and the error display.

### [ ] T3.8 Test-only run type
**Size:** S | **Depends on:** T3.4 | **Refs:** plan 3.8
- [ ] A `noop` handler (registered only in the test environment) can succeed, fail with a chosen error, or fail N times then succeed.
- [ ] It is not reachable in production config (test asserts the route/handler is not registered when `NODE_ENV=production`).

**Phase 3 exit (M3):** integration tests demonstrate queued, running, succeeded and failed transitions, automatic retries, manual retry, cancel, timeout sweep and repeated idempotency keys on PostgreSQL 15.

---

## Phase 4: Jira issue creation (MVP) → M4

Feature folder: `spec/features/001-jira-issue-creation/`. Covers FR-2 and GitHub issue #1.

### [ ] T4.1 Feature spec, plan and tasks
**Size:** S | **Depends on:** T3.3 | **Refs:** plan §5, FR-2
- [ ] `spec.md`, `plan.md` and `tasks.md` exist in the feature folder; the spec restates FR-2.1 to FR-2.6 as acceptance scenarios.
- [ ] The plan has a constitution check and lists any new dependency with justification.

### [ ] T4.2 Jira client
**Size:** L | **Depends on:** T2.3, T1.7 | **Refs:** §4.5, FR-2.3
- [ ] `jiraClient` (behind an interface) offers `listProjects`, `listIssueTypes(projectKey)`, `createIssue` and `searchByLabel`, using the cloud-id base URL and the built-in `fetch`.
- [ ] Every response is parsed with zod; Jira error bodies are captured into `details.upstream` without leaking the Authorization header.
- [ ] MSW fixtures (scrubbed) cover success and `400`, `401`, `403`, `404`, `429` with `Retry-After`, `503` and timeout for each method.
- [ ] No other module imports `fetch` for Atlassian URLs (lint or test).

### [ ] T4.3 Plain text to ADF converter
**Size:** S | **Depends on:** T1.1 | **Refs:** FR-2.2
- [ ] Blank-line-separated blocks become paragraphs; lines starting with `- ` become bullet list items; nothing else is interpreted.
- [ ] Unit tests: empty input, only whitespace, a single paragraph, mixed list and text, very long input (32,000 chars), text containing HTML or Markdown symbols (kept literal).

### [ ] T4.4 Shared schemas for issue creation
**Size:** S | **Depends on:** T1.6 | **Refs:** FR-2.1
- [ ] `issueCreateSchema` enforces required `projectKey`, `issueType`, `summary` (max 255), optional `description` (max 32,000), `labels` (each max 255, no spaces), `priority`, `assigneeAccountId`, `parentKey`.
- [ ] The run output schema holds `issueKey` and `browseUrl`.
- [ ] Unit tests for each limit, each required field and invalid labels.

### [ ] T4.5 Create-issue service and job
**Size:** L | **Depends on:** T3.4, T4.2, T4.3, T4.4 | **Refs:** FR-2.4 to FR-2.6, §4.4, S4
- [ ] The job first searches for a label `jca-<runId>`; if an issue is found it records that issue as the result and does not create another.
- [ ] Otherwise it creates the issue with the label, saves `issueKey` and `browseUrl` to the run **before** marking `succeeded`.
- [ ] On a retry after a previous attempt, the job waits at least 10 seconds before the pre-check (configurable for tests).
- [ ] Integration test (S4): Jira create succeeds, the database write fails, the retry finds the labelled issue and records it with no second issue created.
- [ ] A Jira `400` ends the run `failed` with `UPSTREAM_REJECTED` and Jira's messages in `details`; a revoked token ends it with `ATLASSIAN_REAUTH_REQUIRED`.

### [ ] T4.6 Issue creation and metadata routes
**Size:** M | **Depends on:** T3.3, T4.4, T4.5 | **Refs:** §6, FR-2.1, FR-2.3
- [ ] `POST /jira-issues` validates with the shared schema, requires `Idempotency-Key`, creates the run and returns `202` with the run id; a repeated key returns the same run.
- [ ] `GET /jira/projects` and `GET /jira/projects/:key/issue-types` return only what the user can access, mapping upstream errors per §4.6.
- [ ] Route tests: each validation limit gives `VALIDATION_ERROR` with `details.fields`, missing key gives `VALIDATION_ERROR`, unauthenticated gives `UNAUTHENTICATED`.

### [ ] T4.7 Issue creation UI
**Size:** L | **Depends on:** T3.7, T4.6 | **Refs:** FR-2, §7.2
- [ ] A form with project and issue-type pickers (loaded from the API), summary, description, labels, priority and assignee fields, with client-side validation matching the shared schema.
- [ ] Submitting generates an idempotency key, shows run progress, and on success shows the issue key and a link to its browse URL.
- [ ] Failures show the message by `code`; `UPSTREAM_REJECTED` lists Jira's messages; `ATLASSIAN_REAUTH_REQUIRED` shows the reconnect prompt.
- [ ] Jira text is rendered as plain text only; double-clicking submit does not create two runs.
- [ ] Component tests cover validation, success, rejection and reauth states.

### [ ] T4.8 Smoke test on the sandbox site
**Size:** S | **Depends on:** T4.7, T0.5 | **Refs:** §11.1
- [ ] `npm run smoke:atlassian` signs in with developer credentials from the environment, creates an issue in a scratch project and deletes it afterwards.
- [ ] The script is not run in CI and the README states how to run it.
- [ ] A recorded manual run shows a created issue key and URL in the app.

**Phase 4 exit (M4):** GitHub issue #1's acceptance criteria are all ticked; S1, S2 and S4 verified for issue creation; merged and issue closed.

---

## Phase 5: Update issue and bulk create → M5 (part 1)

Feature folders: `spec/features/NNN-jira-issue-update/` (FR-4) and `spec/features/NNN-jira-bulk-create/` (FR-3).

### [ ] T5.1 Update issue
**Size:** M | **Depends on:** T4.5 | **Refs:** FR-4
- [ ] `jiraClient.updateIssue` sets only the provided fields (`summary`, `description`, `labels` replace, `priority`, `assigneeAccountId`); the shared schema requires at least one field.
- [ ] `PATCH /jira-issues/:key` returns `202` with a run and requires `Idempotency-Key`; the form updates the issue and shows the result.
- [ ] Tests: repeating the same update gives the same end state with no error; a missing issue gives `UPSTREAM_REJECTED`; an empty body gives `VALIDATION_ERROR`.

### [ ] T5.2 CSV parsing and validation
**Size:** M | **Depends on:** T4.4 | **Refs:** FR-3.1, FR-3.2
- [ ] Parser accepts columns `projectKey,issueType,summary,description,labels,priority,assigneeAccountId` with labels split on `;`, and rejects files over 1 MB or 200 rows.
- [ ] A file with any invalid row is rejected as a whole with `VALIDATION_ERROR` listing `{row, column, message}` for every problem.
- [ ] Unit tests: wrong or missing headers, quoted commas and newlines, empty rows, limit boundaries (200 and 201 rows), invalid labels, a leading `=`, `+`, `-` or `@` in a value is accepted as text on input.

### [ ] T5.3 Bulk create job
**Size:** L | **Depends on:** T3.4, T4.5, T5.2 | **Refs:** FR-3.3, FR-3.4, §4.4
- [ ] Each row becomes an `automation_run_items` row; each item uses the label `jca-<runId>-<position>` for its duplicate pre-check.
- [ ] The run ends `succeeded` (all items), `partially_failed` (some) or `failed` (none); each item stores its issue key or error.
- [ ] Retrying a run processes only failed items and creates no duplicates (integration test where an item failed after the Jira write).
- [ ] A rate-limit response mid-batch is retried per policy without restarting finished items.

### [ ] T5.4 Bulk route and UI
**Size:** M | **Depends on:** T5.3, T3.7 | **Refs:** §6, FR-3
- [ ] `POST /jira-issue-batches` accepts `multipart/form-data`, enforces the 1 MB limit and returns `202`.
- [ ] The upload page shows validation errors per row before submission and, after completion, a per-row result table with keys or errors, plus a retry-failed action.
- [ ] Route and component tests cover oversize file, invalid rows, partial failure display and retry.

**Phase 5 exit:** FR-3 and FR-4 acceptance checks pass; retrying a bulk run produces no duplicates.

---

## Phase 6: Weekly status report → M5 (part 2)

Feature folder: `spec/features/NNN-weekly-status-report/`. Covers FR-5. Needs T0.7 (blocker definition).

### [ ] T6.1 Search and week logic
**Size:** M | **Depends on:** T4.2, T0.7 | **Refs:** FR-5.1, FR-5.2
- [ ] `jiraClient.searchIssues` runs a JQL query with pagination and parses the fields needed; user-supplied `jql` is combined with `AND` and passed as a parameter to Jira, never concatenated into other query text.
- [ ] `weekStart` defaults to the Monday of the previous full week in the request time zone (fallback `APP_DEFAULT_TIME_ZONE`) and the week window is `[Monday 00:00, next Monday 00:00)` in that zone.
- [ ] Unit tests: default week for each weekday, DST changeover weeks, an explicit `weekStart`, an invalid time zone (`VALIDATION_ERROR`).

### [ ] T6.2 Report builder
**Size:** L | **Depends on:** T6.1 | **Refs:** FR-5.2 to FR-5.4
- [ ] Builds the sections Accomplishments, Blockers and Next Week, in that order, using bullets only, with ticket keys; Blockers reads `- None` when empty.
- [ ] Output has at most 20 lines including headings; more than 20 fails the run with `REPORT_TOO_LONG` and nothing is published.
- [ ] Produces Confluence storage format directly; user notes are HTML-escaped and converted only to list items (tests with `<script>`, `<b>`, `&`, Markdown and very long lines).
- [ ] Snapshot tests for typical, empty and at-the-limit reports.

### [ ] T6.3 Confluence client
**Size:** L | **Depends on:** T2.3, T1.7 | **Refs:** §4.5, §4.4, risk R6
- [ ] `confluenceClient` (behind an interface) offers `findPageByTitle(spaceId, parentId, title)`, `createPage`, `updatePage` with version handling, and get/set of the content property `jca.runId`.
- [ ] A short spike result is recorded confirming that the v2 API supports these calls, with any v1 fallback documented in the feature plan.
- [ ] MSW fixtures cover success, `400`, `401`, `403`, `404`, version conflict (`409`), `429` and `5xx`.
- [ ] Responses are zod-parsed.

### [ ] T6.4 Publish job
**Size:** L | **Depends on:** T3.4, T6.2, T6.3 | **Refs:** FR-5.5, FR-5.6, §4.4, S4
- [ ] Looks up the page by title; a page whose `jca.runId` equals this run is treated as already published (retry safety).
- [ ] A page with a different or missing `jca.runId`: `onExisting=fail` gives `CONFLICT`; `update` updates it only if this app created or last updated it, otherwise `CONFLICT`.
- [ ] New pages are created with the property set; the page id and URL are saved to the run before it is marked `succeeded`.
- [ ] Integration tests: first publish; retry after "Confluence succeeded, database write failed" creates no second page; existing foreign page for both `onExisting` values; update path creates a new version.

### [ ] T6.5 Report route and UI
**Size:** L | **Depends on:** T6.4, T3.7 | **Refs:** §6, FR-5.1, S3
- [ ] `POST /status-reports` validates `projectKeys` (1 to 5), `weekStart`, `jql`, `notes` (max 20,000 chars), `confluenceSpaceId`, `parentPageId`, `title`, `onExisting` and returns `202`.
- [ ] The form lets the user pick projects, week, space and parent page, enter notes, and submit once; the result view links to the Confluence page.
- [ ] `REPORT_TOO_LONG` and `CONFLICT` messages explain what to change.
- [ ] Route and component tests cover validation and each error state.

### [ ] T6.6 Report smoke test
**Size:** S | **Depends on:** T6.5, T4.8 | **Refs:** §11.1
- [ ] `npm run smoke:atlassian` can publish a report to a scratch space and remove it afterwards.
- [ ] The published page's structure matches `instructions/create-status-report.agent.md` (three sections, bullets only, up to 20 lines).

**Phase 6 exit (M5):** S3 and S4 verified for reports; a page published to the sandbox space has the expected format.

---

## Phase 7: Export and admin → M6

Feature folders: `spec/features/NNN-jira-export/` (FR-6) and `spec/features/NNN-admin/` (FR-8).

### [ ] T7.1 Search pagination, filters and sprints
**Size:** L | **Depends on:** T6.1 | **Refs:** FR-6.1, FR-6.3
- [ ] The client pages through all results for a JQL query, a saved filter id (resolved to its JQL) and a sprint id (Agile API), stopping with `EXPORT_TOO_LARGE` when `EXPORT_MAX_ISSUES` would be exceeded.
- [ ] MSW tests: multi-page result, exactly at the limit, one over the limit, a missing filter or sprint (`UPSTREAM_REJECTED`).
- [ ] Sprint access uses the confirmed Agile scopes from T0.5.

### [ ] T7.2 Export writers and artifact storage
**Size:** L | **Depends on:** T7.1, T3.3 | **Refs:** FR-6.2, FR-6.4, §5
- [ ] Only allowlisted fields can be selected (`key, summary, status, assignee, reporter, priority, issuetype, labels, created, updated, resolutiondate, sprint`); other names give `VALIDATION_ERROR`.
- [ ] CSV output is RFC 4180 compliant and prefixes cells starting with `=`, `+`, `-` or `@` to prevent spreadsheet formula injection; JSON output is valid and stable in field order.
- [ ] The file is saved as a run artifact (max 25 MB, `expires_at` 7 days); a larger file fails with `EXPORT_TOO_LARGE`.
- [ ] A retry replaces the earlier artifact. Unit tests for CSV edge cases; integration tests for size limits and expiry.

### [ ] T7.3 Export routes and UI
**Size:** M | **Depends on:** T7.2, T3.7 | **Refs:** §6, FR-6
- [ ] `POST /exports` accepts a source (JQL, filter id or sprint id), fields and format and returns `202`.
- [ ] `GET /runs/:id/artifact` streams the file with the right content type and `Content-Disposition`, only for the owner or an admin, and returns `NOT_FOUND` after expiry.
- [ ] The UI offers an export form and a download link on the finished run.
- [ ] Route and component tests cover owner, other user, admin and expired artifact.

### [ ] T7.4 Admin features
**Size:** M | **Depends on:** T3.6, T2.6 | **Refs:** FR-8, FR-7.3
- [ ] Admins (from `ADMIN_ATLASSIAN_ACCOUNT_IDS`) see all runs, with an owner column, in the UI.
- [ ] An admin retry runs with the **owner's** tokens and fails with `ATLASSIAN_REAUTH_REQUIRED` if the owner's connection is invalid (test).
- [ ] Non-admins cannot see the admin view or others' runs; the authorization matrix test from T3.6 is extended and passes.

**Phase 7 exit (M6):** all FR-1 to FR-8 acceptance checks pass; S5 verified for users and admins.

---

## Phase 8: Hardening and release → M7

### [ ] T8.1 Security review and fixes
**Size:** L | **Depends on:** T7.4 | **Refs:** §7.2
- [ ] A review (including the `security-review` workflow) covers cookies, CSRF, CORS, CSP, rate limits, input validation, XSS from Jira text, token storage and rotation, log redaction, SQL and JQL handling, and dependency audit.
- [ ] Every high or critical finding is fixed with a regression test; any accepted risk is recorded in writing with a reason.
- [ ] `npm audit --omit=dev --audit-level=high` is clean.

### [ ] T8.2 OpenAPI generation and CI check
**Size:** M | **Depends on:** T7.3 | **Refs:** §6, constitution (API docs)
- [ ] `docs/openapi.yaml` is generated from the shared zod schemas and route table with an npm script.
- [ ] CI regenerates it and fails if the committed file differs.
- [ ] The file documents every route in spec §6, including error responses and the `Idempotency-Key` header.

### [ ] T8.3 End-to-end tests
**Size:** L | **Depends on:** T6.5 | **Refs:** §11.1 (P2)
- [ ] Playwright tests, with a mocked Atlassian, cover sign-in, issue creation, run history and a status report.
- [ ] The tests run in CI or, if not, a follow-up issue records why and when.

### [ ] T8.4 Performance check
**Size:** M | **Depends on:** T7.3 | **Refs:** §7.1
- [ ] With seeded data (for example 10,000 runs), non-run endpoints show p95 under 300 ms excluding Atlassian time and enqueue under 500 ms.
- [ ] Results and the method are recorded in the README or an `docs/` note; slow queries get indexes with a migration.

### [ ] T8.5 Accessibility pass
**Size:** M | **Depends on:** T7.3 | **Refs:** §7.1
- [ ] An automated scan (for example axe) of every screen reports no serious or critical issues.
- [ ] Keyboard-only use works for all forms and tables; every input has a visible label and error text is associated with its field.
- [ ] Contrast meets WCAG 2.1 AA.

### [ ] T8.6 Production build, deployment and backups
**Size:** L | **Depends on:** T0.6, T7.4 | **Refs:** §8, §7.1, risk R5
- [ ] Production Dockerfiles exist for the API and worker (and web assets), run as a non-root user and start with config validation.
- [ ] A deployment pipeline deploys a tagged build to the chosen host and runs migrations safely.
- [ ] Daily PostgreSQL backups with 14-day retention are configured, and a restore into a clean database was performed and verified.
- [ ] Production environment variables are set from a secret store; none are in the repository.

### [ ] T8.7 Documentation
**Size:** M | **Depends on:** T7.4 | **Refs:** constitution workflow
- [ ] The README covers prerequisites, setup, environment variables, OAuth app registration, run commands, tests, smoke test, and migrations.
- [ ] Operations notes cover reconnecting Atlassian, rotating `TOKEN_ENCRYPTION_KEY`, retention settings, and handling stuck runs.
- [ ] A new developer follows the README and has the app running in under 30 minutes (checked by someone other than the author, or recorded as a timed run).

### [ ] T8.8 Release
**Size:** S | **Depends on:** T8.1 to T8.7 | **Refs:** plan M7
- [ ] A version tag and changelog exist; all required CI checks are green on the release commit.
- [ ] A final `smoke:atlassian` run against production-like configuration passes.
- [ ] Backlog and issues are updated: finished features closed, deferred items (custom fields, scheduling, transitions) filed as follow-ups.

**Phase 8 exit (M7):** all tasks above done; security findings fixed or accepted in writing; backup restore verified.

---

## Definition of Done (applies to every task)

- [ ] Tests were written first or alongside, all listed ACs are covered, and error cases are included.
- [ ] Lint, typecheck and the full test suite pass in CI with no skipped tests.
- [ ] Documentation, `.env.example` and the OpenAPI file are updated where behavior changed.
- [ ] No secrets, tokens, personal data or real Jira content appear in code, fixtures or logs.
- [ ] The pull request has a Conventional Commit title, links its issue and spec folder, and is squash-merged after all required checks pass.

## Task Summary

| Phase | Tasks | Sizes (S/M/L) | Milestone |
|-------|-------|---------------|-----------|
| P0 Setup | T0.1 to T0.7 (7) | 6 / 1 / 0 | M0 |
| P1 Foundation | T1.1 to T1.10 (10) | 2 / 7 / 1 | M1 |
| P2 Authentication | T2.1 to T2.7 (7) | 1 / 5 / 1 | M2 |
| P3 Run engine | T3.1 to T3.8 (8) | 2 / 5 / 1 | M3 |
| P4 Issue creation | T4.1 to T4.8 (8) | 4 / 1 / 3 | M4 |
| P5 Update and bulk | T5.1 to T5.4 (4) | 0 / 3 / 1 | M5 |
| P6 Status report | T6.1 to T6.6 (6) | 1 / 1 / 4 | M5 |
| P7 Export and admin | T7.1 to T7.4 (4) | 0 / 2 / 2 | M6 |
| P8 Hardening | T8.1 to T8.8 (8) | 1 / 4 / 3 | M7 |
| **Total** | **62** | | |

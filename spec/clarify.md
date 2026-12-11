# Spec Review: Gaps, Contradictions and Unclear Requirements

**Reviewed:** [constitution.md](./constitution.md) v1.0.0 and [specification.md](./specification.md) v1.0.0
**Perspective:** senior developer, pre-implementation review
**Severity:** **High** = blocks planning or risks security/data integrity. **Medium** = will cause rework or inconsistent code. **Low** = polish.

Items marked *(unverified)* rely on my knowledge of third-party release status; check before acting. Each item ends with the decision or answer needed.

---

## A. Contradictions

| ID | Sev | Finding | Needed |
|----|-----|---------|--------|
| A1 | High | **Secrets handling.** Constitution IV says configuration comes from environment variables. The spec has "Internal maintainers ... configure Atlassian connections" (§1.3), which implies credentials entered in the UI and stored in the database. Both cannot hold. | Decide: env-only (single site, redeploy to change) or DB-stored credentials (then require encryption at rest, key management, and a constitution amendment). |
| A2 | High | **Idempotency vs. Jira/Confluence reality.** Constitution V and spec §1.4 require retries "without creating duplicates". Jira's create-issue API has no idempotency key, and Confluence rejects duplicate titles in a space. The spec gives no mechanism. | Define the dedupe strategy (see C3). |
| A3 | Med | **Spec Kit layout vs. our layout.** The spec keeps artifacts in `spec/` and `spec/features/001-*/`. Spec Kit tooling uses `.specify/memory/constitution.md` and `specs/NNN-feature/`, and its scripts create branches like `001-feature-name`. Constitution workflow says "follow the Spec Kit sequence". | Pick one: adopt Spec Kit's default paths, or document the non-standard layout and accept that `/speckit.*` commands will not find the files. |
| A4 | Med | **Branch naming conflict.** Spec §4.1 uses `<issue-number>-<short-description>`. Spec Kit uses `NNN-feature-name`, and `spec/features/001-*` numbering is unrelated to GitHub issue numbers (#1 is "Jira issue creation"). | Choose one scheme and define how the feature number maps to the issue number. |
| A5 | Med | **"Specs describe needs, not implementation"** (constitution I) vs. a spec that mostly contains stack, folder tree and code style. | Either rename this document to a project plan/standards file, or move the stack and structure to `plan.md` and keep `specification.md` for user stories and requirements. |
| A6 | Med | **TypeScript chosen without amending the constitution.** The constitution says "JavaScript/TypeScript"; the spec narrows it to TypeScript. The spec says the constitution wins, and governance requires a version bump for changes. | Amend the constitution to TypeScript, or note the narrowing as an approved deviation. |
| A7 | Med | **"Node.js (current LTS)" vs. pinned "22.x".** By the document date, 22.x is probably no longer the *current* LTS *(unverified)*. The constitution and spec disagree in intent. | State the exact Node line and the upgrade policy (for example "latest Active LTS, reviewed each October"). |
| A8 | Med | **Docker image pinning.** Spec §2 says patch versions are fixed by "the Docker image tag", but the image is `postgres:15`, a floating tag. The constitution says "pinned to 15", which allows this. | Pin to a minor or digest (for example `postgres:15.x`) or drop the claim. |
| A9 | Med | **"PostgreSQL runs only through Docker Compose"** (spec §2). That is fine for dev and CI but contradicts any managed or production database, and hosting is still open (§5). | Restrict the rule to local and CI. Say what production uses. |
| A10 | Med | **Existing folders "stay as they are"** (§3) vs. overlapping functionality. `project-jira-automation/` (scripts/, data/), the `create-status-report` instruction/skill and backlog items such as "Add Jira export script under project-jira-automation/scripts" already cover status reports and exports. The spec puts the same features in `apps/api`. | Say whether the app replaces, wraps or coexists with the script/agent workflow, and where new scripts go. |
| A11 | Low | **Barrel-file rule.** "No barrel files except at a feature's public entry point" conflicts loosely with the flat `features/<name>/` tree, which shows no `index.ts`. | Show the entry point in the tree or drop the exception. |
| A12 | Low | **Test placement differs** between apps (frontend co-located, backend in `tests/`). Allowed, but undocumented as intentional. | Add a one-line rationale or unify. |
| A13 | Low | **Import alias `@jca/shared`** appears in §4.2 but no package name, scope or `tsconfig` paths are defined, and "jca" is never expanded. | Define the npm scope and the alias map. |

## B. Gaps in the Requirements

| ID | Sev | Finding | Needed |
|----|-----|---------|--------|
| B1 | High | **No testable functional requirements.** §1.2 lists capabilities, but there are no user stories, priorities, acceptance criteria, edge cases or numbered requirements. Spec Kit's `spec.md` expects them, and the constitution's test-first rule needs them. | Write per-feature specs (start with issue #1) before `/speckit.plan`. |
| B2 | High | **Authentication and authorization are undefined.** Three roles are named but there are no permissions, login method or session design. Only "authenticated" is stated. | Define the identity provider, role model and per-role permissions. |
| B3 | High | **Whose Atlassian identity performs actions?** A shared service account lets any user create issues or pages in projects they could not access (confused-deputy risk) and attributes all changes to one bot. Per-user OAuth (3LO) fixes this but costs complexity. | Decide the model and its permission checks. This also settles the open question in §5. |
| B4 | High | **Job execution model is missing.** "Long-running work records its status" and "retry" need a runner: in-process, a Postgres-backed queue, or a separate worker. No job library, state machine (pending/running/succeeded/failed/retrying), concurrency control or cancellation is specified. | Choose the model, and justify any new dependency against principle VI. |
| B5 | High | **Weekly report: trigger and content undefined.** "Weekly" suggests a schedule, but the success criterion says "one action". "Notes" input has no source (free text, file, previous page?). Missing: which Jira data (JQL, projects, fields), week boundaries and timezone, report template, target Confluence space and parent page, create-vs-update-existing-page behavior. | Specify each, plus an example output. |
| B6 | High | **Document formats.** Jira v3 uses Atlassian Document Format for rich text, and Confluence uses storage format or ADF. Nothing says how user text or Markdown reports are converted. | Define the input format and the conversion approach. |
| B7 | Med | **Issue creation details.** Issue #1 says "required Jira project and issue fields" but there is no list: issue types, required/custom fields (they vary per project; `createmeta` is needed), assignee/labels/priority handling, and validation rules. "Update" and "bulk-create" (§1.3) have no input format (CSV? UI list?) or size limit. | Specify supported fields and bulk behavior. |
| B8 | Med | **Export scope.** "Sprints" need the Jira Software (Agile) API, which is not in the integrations row. "Filters" is ambiguous (saved filters or JQL). No pagination, size limits, sync-vs-async download, or column/field selection. | Define scope and API list. |
| B9 | Med | **Run history data model.** No schema for `automation_runs` (status, inputs, outputs, error, actor, timestamps, idempotency key), key types (UUID vs bigint), timestamp type, retention, or who can view whose runs. | Add a data model section. |
| B10 | Med | **Privacy of stored data.** Stored run inputs/outputs may contain personal or confidential Jira content, while the constitution forbids personal data in logs only. Retention, redaction and deletion are unspecified. | State what is stored, for how long, and who can read it. |
| B11 | Med | **No non-functional requirements.** Missing: expected users and run volume, latency targets, availability, supported browsers, accessibility level (the constitution says "basics" only), localization, timezones, backup/restore for PostgreSQL. | Add measurable targets, even rough ones. |
| B12 | Med | **Success criteria are not measurable.** "Actionable message" and "one action" have no thresholds or examples. | Add concrete acceptance checks. |
| B13 | Med | **Rate-limit and retry policy.** "Backoff and retries" has no max attempts, timeouts, handling of Atlassian `429`/`Retry-After`, or distinction between retryable and non-retryable errors. | Define the policy. |
| B14 | Low | **Out-of-scope list is thin.** Nothing on webhooks/Jira-to-app sync, multi-site/multi-tenant, notifications, or mobile. | List explicit non-goals. |

## C. Technical Gaps and Risks

| ID | Sev | Finding | Needed |
|----|-----|---------|--------|
| C1 | High | **Frontend and API security controls.** No mention of session vs. token storage, CSRF, CORS policy, security headers, request size limits, rate limiting of this API, or safe rendering of Jira content (HTML/ADF) to prevent XSS. | Add a security baseline to the plan. |
| C2 | High | **`.gitignore` contains only `.DS_Store`.** The repo is public (`private: false`). `.env`, `node_modules/`, `dist/`, coverage output and local DB volumes are not ignored, so a first `.env` commit would leak secrets, contrary to principle IV. | Add these entries and secret scanning (for example GitHub secret scanning/push protection) before any app code lands. |
| C3 | High | **Idempotency design.** Needed: client-supplied idempotency key stored in a unique column, a pre-check against Jira (search by a stored label or issue property) before create, and handling the "Jira succeeded but our DB write failed" partial failure. Same for Confluence page creation. | Document the strategy per integration. |
| C4 | Med | **Error mapping.** The error shape exists but the `code` taxonomy and HTTP status mapping do not. Passing an Atlassian `401` through as `401` would wrongly log users out of this app; upstream failures should likely map to `502`/`503`/`424`. `details` structure for validation errors is undefined. | Define the code list and mapping table. |
| C5 | Med | **Atlassian authentication** (API token vs. OAuth 3LO) is open, yet middleware, config and the Atlassian clients all depend on it. | Resolve before planning (ties to B3). |
| C6 | Med | **Testing against real Atlassian is forbidden**, so nothing validates that mocks match real API behavior. Recorded fixtures can also capture secrets/PII. | Add a contract-test or manual smoke-test strategy against a sandbox site, and fixture scrubbing rules. |
| C7 | Med | **Version compatibility is unverified.** I could not check live versions *(unverified)*. Specific doubts: Vitest 2.x with Vite 6 (Vitest 3 may be the supported pairing), `zod` 3.x (a newer major may now be current), React Router 6.x (newer major available), RTL 16 needs `@testing-library/dom` as a peer, and Express 5 behavior differences from 4 for middleware authors. | Verify each against current release notes and adjust. |
| C8 | Med | **Backend build/run tooling is unspecified.** No module system (ESM vs CJS), no dev runner (`tsx`, `ts-node`), no build step (`tsc`, `esbuild`), no TS path alias setup, which affects the `@jca/*` and "absolute `src` aliases" rules. | Specify the module system and toolchain. |
| C9 | Med | **Library choices are open** where conventions already assume them: logger for "structured JSON logs" (for example `pino`), HTTP client for Atlassian calls, frontend data fetching/state, styling/UI library, form handling, and an auth library. | Pick them, with one-line justifications per principle VI. |
| C10 | Med | **API contract ownership.** Zod schemas appear in both `apps/api/src/schemas/` and `packages/shared/`, and the web app has both `src/api/` and `features/*/api`. The constitution wants contracts documented in the plan and API docs kept current, but no format (OpenAPI?) or location is chosen. | Define one source of truth for schemas and the API documentation format. |
| C11 | Med | **Migrations tooling detail.** `<timestamp>_<description>.sql` with "up and down" does not match how `node-pg-migrate` lays out SQL migrations *(unverified)*. `docker/` "DB init scripts" may also conflict with "never edit the database by hand". | State the real file format and restrict init scripts to creating the DB/role. |
| C12 | Med | **Test database strategy.** Integration tests need a real PostgreSQL 15 but no rules exist for starting it (Compose vs. Testcontainers), isolation per test, seeding, or CI service config. | Document the approach. |
| C13 | Med | **CI/CD is not specified.** No CI system (a `.github/` folder exists, suggesting GitHub Actions), no required checks, coverage target, definition of "full test suite", e2e tests, dependency-update tooling (Dependabot/Renovate), `npm audit` policy or vulnerability SLA. | Define the pipeline and required status checks. |
| C14 | Low | **Environments and config.** No dev/staging/prod definition and no list of required environment variables for `.env.example`. | Enumerate them. |
| C15 | Low | **Observability.** Logging only. No health endpoints, metrics, tracing, or correlation IDs across UI, API and Atlassian calls. | Decide the minimum for v1. |
| C16 | Low | **Schema conventions incomplete.** Constraint suffix `_<type>` is undefined (`pkey`, `fkey`, `key`, `check`?). Primary key type, `timestamptz` usage and soft-delete policy are not stated. Naming for zod schemas vs. inferred types (`issueSchema`/`Issue`) is undefined. | Extend the naming table. |
| C17 | Low | **API surface undefined.** Only `POST /api/v1/jira-issues` is shown. Routes for runs, retries, reports and exports, pagination, filtering, versioning policy and idempotency headers are missing. | Draft a route table in the plan. |
| C18 | Low | **Vague, unenforceable rules.** "Roughly 300 lines", "small, focused commits" and "no personal data in logs" have no tooling. Conventional Commits has no commitlint check. | Add lint rules or accept them as guidance. |

## D. Process and Repository Gaps

| ID | Sev | Finding | Needed |
|----|-----|---------|--------|
| D1 | Med | **PR review requirement vs. reality.** The constitution requires pull-request review and passing checks, but the repo currently has a single commit on `main` and no stated branch protection or reviewer. | Say who reviews and enable branch protection. |
| D2 | Med | **Backlog vs. spec drift.** [backlog.md](../backlog.md) lists README, export script and Confluence script items that do not map to the spec's features, and only item 1 has an issue. | Reconcile the backlog with the spec and create issues for the rest. |
| D3 | Low | **Mixed repository contents.** The repo also holds training artifacts (`work/`, `echo-mcp/`, `tools/`, `instructions/`) alongside the planned `apps/` tree. The spec's tree shows only the app. | Decide whether the app lives in this repo as-is or in a clean one. |
| D4 | Low | **Amendment authority.** Governance requires a rationale and version bump but not who approves. Fine for a solo project, unclear otherwise. | Name the approver. |

---

## Suggested Order to Resolve

1. **Blockers for planning (High):** A1, A2, B1 to B6, C1 to C3.
2. **Before the first feature plan:** A3 to A10, B7 to B13, C4 to C13.
3. **Whenever convenient:** the Low items.

The questions already listed in specification.md §5 (user authentication, Atlassian authentication, hosting) map to B2, B3/C5 and C13/A9 respectively.

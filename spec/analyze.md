# Analysis: Tasks, Plan and Specification

**Inputs:** [tasks.md](./tasks.md) (62 tasks), [plan.md](./plan.md) v1.0.0, [specification.md](./specification.md) v1.1.0, [constitution.md](./constitution.md) v1.1.0, [clarify.md](./clarify.md).
**Date:** 2026-12-11. Items about third-party behavior are from my own knowledge and unverified.

## 1. Headline Findings

1. **The schedule is about three times too optimistic.** The plan says 9 to 11 weeks. The task sizes in tasks.md add up to 130 to 184 person-days (26 to 37 weeks at 5 days per week; midpoint about 32). Phase 1 alone is planned as "about 1 week" but its tasks sum to 19 to 28 days. Either the sizes or the plan is wrong (§5).
2. **The retry model is contradicted inside the spec.** §4.3 re-queues the same run, while §5 has a `retry_of` column that only makes sense for a new run. The unique idempotency index only works with the same-run model. Also unclear: who owns retries, the job wrapper or `pg-boss` (§4, X2 and X7).
3. **The weekly report has a design conflict.** FR-5.3 caps output at 20 lines and fails with `REPORT_TOO_LONG`, but FR-5.2 lists every resolved issue. A busy project will fail routinely. A truncation or grouping rule is missing (X3).
4. **Spec-first is not enforced by the tasks.** Only the issue-creation feature has a "write the spec" task (T4.1), and it wrongly depends on code (T3.3). Six other features have none (X6, G6).
5. **The UI needs endpoints nobody has planned.** Pickers for assignee, priority, Confluence space and parent page, and saved filters and sprints have no client method, route or task (G1).
6. **Several dependencies are missing from spec §3** (CSV parser, multipart upload, time zones, OpenAPI generator, Playwright), which breaks principle VI (G2).
7. **The best first moves are cheap and safe:** T0.1, T0.2, T0.4, T1.1, T1.6 and an early CI shell. T0.5 (OAuth app) is riskier but has external lead time, so start it on day one in parallel.

## 2. Scales

| Term | Low | Medium | High |
|------|-----|--------|------|
| **Complexity** | One concern, well-known pattern | Several concerns, some design needed | Concurrency, security-critical, or external behavior to discover |
| **Risk** | Easy to rework or reverse | Rework costs days, or an external unknown | Wrong choice breaks later phases, security, or data integrity |
| **Gain** | Nice to have | Needed for a feature | Unblocks many tasks or removes a major risk |

## 3. Per-Task Assessment

"Deps (as written)" comes from tasks.md. "Fix" lists dependency or content corrections found in this analysis. Wave numbers refer to §6.

### Phase 0: Setup

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T0.1 `.gitignore` | Low | Low | High | Ignore patterns could hide intended files | none | Do first. Commit directly to `main` before T0.2 turns on required PRs. | 0 |
| T0.2 Secret scanning, branch protection | Low | Low | High | Protection may lock out a solo owner; required checks only exist after T1.9 | none | Do right after T0.1; add required checks in T1.9 | 0 |
| T0.3 Issues and backlog | Low | Low | Medium | Issue numbers drive feature folder names (X4) | none | Create issues in a fixed order (see X4) | 0 |
| T0.4 Verify versions | Low | Low | High | Wrong versions cascade into T1.1 to T1.7 | none | Also update spec §3 dependency list (G2) | 0 |
| T0.5 OAuth app and sandbox | Medium | High | High | Scope list is hard to change later (every user must re-consent, G9); rotating refresh tokens; free sandbox limits | none | Start day one in parallel; add the Confluence spike (N2) | 0 |
| T0.6 Hosting decision | Low | Medium | High | Drags on; blocks T8.6 | none | Time-box; also decide how the SPA is served (G3) | 0 |
| T0.7 Remaining open questions | Low | Low | Medium | Blocker definition blocks T6.2 | none | Add decisions N3 (X2, X3, X7, X8) | 0 |

### Phase 1: Foundation

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T1.1 Monorepo and TypeScript | Medium | Low | High | ESM plus workspaces plus `paths` setup gotchas | T0.1, T0.4 | none | 1 |
| T1.2 Lint, format, commitlint | Medium | Medium | High | Layer-boundary rules are fiddly; over-strict rules slow everything | T1.1 | none | 1 |
| T1.3 Compose, `.env.example`, config | Medium | Low | High | Test DB creation in the container init | T1.1 | none | 1 |
| T1.4 DB pool, migrations | Medium | Low | High | `node-pg-migrate` SQL format differs from spec text (C11 in clarify) | T1.3 | none | 1 |
| T1.5 Express skeleton | Medium | Medium | High | Many concerns in one task; "per user" rate limit impossible before sessions (X9) | T1.3, T1.4, T1.6 | **Add T1.7** (its tests need the harness); use IP-only limit until T2.5 | 1 |
| T1.6 Shared errors and schemas | Low | Low | High | Error list will grow | T1.1 | Pure logic; can be done any time after T1.1 | 1 |
| T1.7 Test harness | Medium | Medium | High | Mistakes here cost every later task (isolation, `pgboss` tables in truncation, G8) | T1.4, T1.1 | none | 1 |
| T1.8 React skeleton | Medium | Low | Medium | Dev proxy and cookie origin choices (G3) | T1.1, T1.6 | none | 1 |
| T1.9 CI | Medium | Low | High | Integration job needs PostgreSQL service; slow to fix later | T1.2, T1.7 | **Split:** a CI shell (lint, typecheck) right after T1.2; full CI after T1.8 (build job needs it) | 1 |
| T1.10 Dependabot | Low | Low | Medium | Noise | T1.1 | none | 1 |

### Phase 2: Authentication

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T2.1 Auth migrations | Low | Low | Medium | none | T1.4 | none | 2 |
| T2.2 Token encryption | Medium | Medium | High | Crypto misuse; no re-encrypt path for key rotation (G15) | T1.3 | Use `node:crypto`; pure logic, can be pulled forward | 2 |
| T2.3 Atlassian auth client | Medium | High | High | OAuth details unverified; response shapes | T0.5, T1.7 | none | 2 |
| T2.4 Token service, safe refresh | High | High | High | Rotating refresh token race; advisory lock and transaction design | T2.1, T2.2, T2.3 | none | 2 |
| T2.5 Sessions, guards, CSRF | Medium | Medium | High | Cookie flags on local HTTP; CSRF header vs dev proxy | T2.1, T1.5 | none | 2 |
| T2.6 Auth routes | Medium | Medium | High | State bound to browser needs its own cookie | T2.3, T2.4, T2.5 | none | 2 |
| T2.7 Web sign-in | Medium | Low | Medium | Local dev needs real Atlassian OAuth (G10) | T1.8, T2.6 | none | 2 |

### Phase 3: Run engine

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T3.1 Run migrations | Low | Low | Medium | `retry_of` contradiction (X2); no `retried_by` (G4) | T1.4, T2.1 | Resolve N3 first | 3 |
| T3.2 Queue and worker | Medium | Medium | High | `pg-boss` version and API; both processes installing its schema (G8); no worker health (G7) | T1.4, T1.5 | Add N8 | 3 |
| T3.3 Run repository, service | Medium | Medium | High | Idempotency race, transition rules, retry model (X2) | T3.1 | none | 3 |
| T3.4 Job runner, retry policy | High | High | High | Double retry with `pg-boss` (X7); error classification; backoff testing | T2.4, T3.2, T3.3 | Resolve N3 first | 3 |
| T3.5 Sweeps, retention | Medium | Medium | Medium | 15 min timeout vs long bulk runs (X8); retention vs "audit" (G11) | T3.3 | Use heartbeat or `updated_at` | 3 |
| T3.6 Run routes | Medium | Low | High | Authorization matrix completeness | T3.3, T2.5 | none | 3 |
| T3.7 Run history UI | Medium | Low | Medium | Polling cleanup | T1.8, T3.6 | none | 3 |
| T3.8 Test-only run type | Low | Low | Medium | Must not ship in production | T3.4 | Do before T3.5 and T3.6 tests | 3 |

### Phase 4: Jira issue creation

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T4.1 Feature spec, plan, tasks | Low | Low | High | Written after code if left late | **T3.3** | **Remove the code dependency; do in Wave 0** (X6) | 0 |
| T4.2 Jira client | Medium | Medium | High | Missing methods for pickers (G1); Jira API specifics | T2.3, T1.7 | Add `listPriorities`, `searchUsers` | 4 |
| T4.3 Plain text to ADF | Low | Low | Medium | ADF shape errors | T1.1 | Pure logic; pull forward as filler | 1 |
| T4.4 Issue create schemas | Low | Low | Medium | Reserved `jca-` label prefix (X12) | T1.6 | Pure logic; pull forward | 1 |
| T4.5 Create service and job | High | High | High | Duplicate protection with Jira search lag; partial-failure test; visible labels | T3.4, T4.2, T4.3, T4.4 | none | 4 |
| T4.6 Routes | Medium | Low | High | Picker routes not in spec §6 (G1) | T3.3, T4.4, T4.5 | Add picker routes | 4 |
| T4.7 Issue UI | Medium | Medium | High | Needs assignee and priority data (G1); double submit | T3.7, T4.6 | none | 4 |
| T4.8 Smoke test | Medium | Medium | Medium | "Sign in with credentials from env" is not possible with 3LO (X5) | T4.7, T0.5 | Use a pre-obtained refresh token from the environment | 4 |

### Phase 5: Update and bulk

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T5.1 Update issue | Low | Low | Medium | Field semantics (label replace) | T4.5 | Cheap reuse; do before P6 | 5 |
| T5.2 CSV parsing | Medium | Medium | Medium | CSV library not in spec §3 (G2); edge cases | T4.4 | Pure logic; pull forward | 1 |
| T5.3 Bulk job | High | High | Medium | Partial failure; per-item idempotency; mid-batch rate limit; timeouts (X8) | T3.4, T4.5, T5.2 | none | 5 |
| T5.4 Bulk route and UI | Medium | Low | Medium | Multipart library (G2) | T5.3, T3.7 | none | 5 |

### Phase 6: Status report

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T6.1 Search and week logic | Medium | Medium | High | Time-zone and DST errors; library choice (G2) | T4.2, T0.7 | Drop T0.7 (needed by T6.2, not T6.1) | 5 |
| T6.2 Report builder | High | High | High | 20 line limit vs real data (X3); escaping; blocker definition | T6.1 | Add T0.7 and N3 | 5 |
| T6.3 Confluence client | High | High | High | v2 API gaps (parent lookup, properties); version conflicts | T2.3, T1.7 | Spike earlier (N2) | 5 |
| T6.4 Publish job | High | High | High | Duplicate page protection; ownership rule undetectable (X11) | T3.4, T6.2, T6.3 | none | 5 |
| T6.5 Report route and UI | Medium | Medium | High | Space and parent pickers missing (G1); `timeZone` field missing (G17) | T6.4, T3.7 | Add N4 | 5 |
| T6.6 Report smoke | Low | Low | Medium | Needs refresh token approach from X5 | T6.5, T4.8 | none | 5 |

### Phase 7: Export and admin

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T7.1 Search, filters, sprints | High | Medium | Medium | Agile scopes must be in T0.5 (G9); pagination model | T6.1 | none | 6 |
| T7.2 Export writers, artifacts | Medium | Medium | Medium | CSV formula injection; 25 MB bytea in memory | T7.1, T3.3 | none | 6 |
| T7.3 Export routes and UI | Medium | Low | Medium | Streaming from bytea; filter and sprint pickers (G1) | T7.2, T3.7 | none | 6 |
| T7.4 Admin | Medium | Medium | Low | Admin acts as the owner, with no audit trail (G4) | T3.6, T2.6 | Add `retried_by` (N7) | 6 |

### Phase 8: Hardening and release

| Task | Cx | Risk | Gain | Main risks | Deps (as written) | Fix | Wave |
|------|----|------|------|-----------|-------------------|-----|------|
| T8.1 Security review | High | Medium | High | Findings arrive late | T7.4 | Also run a light review after M4 | 7 |
| T8.2 OpenAPI | Medium | Medium | Medium | Generator library not in spec (G2) | T7.3 | none | 7 |
| T8.3 End-to-end tests | High | Medium | Medium | Needs a mocked OAuth server (G10) | T6.5 | Add T4.7 | 7 |
| T8.4 Performance | Medium | Low | Medium | Needs realistic data | T7.3 | none | 7 |
| T8.5 Accessibility | Medium | Low | Medium | Rework if found late | T7.3 | Run a quick scan after M4 | 7 |
| T8.6 Production build and deploy | High | High | High | Hosting undecided; web serving model (G3); backups and restore | T0.6, T7.4 | **Do a walking-deploy slice right after M4** | 4 then 7 |
| T8.7 Documentation | Medium | Low | High | Drift | T7.4 | Write incrementally | 7 |
| T8.8 Release | Low | Low | High | none | T8.1 to T8.7 | none | 7 |

**Totals (62 tasks):** complexity High 11, Medium 34, Low 17.

## 4. Contradictions and Inconsistencies

| ID | Sev | Finding | Where | Proposed fix |
|----|-----|---------|-------|--------------|
| X1 | High | Plan estimates (9 to 11 weeks; P1 about 1 week) contradict task sizes (26 to 37 weeks; P1 19 to 28 days) | plan §1, §3 vs tasks | Re-baseline (§5). Decide whether to cut scope or accept the longer schedule. |
| X2 | High | Retry model: spec §4.3 re-queues the same run; §5 has `retry_of` (new run). The unique index `(user_id, type, idempotency_key)` forbids a second run with the same key. T3.3 hedges "sets `retry_of` or reuses the run". | spec §4.3, §5, T3.3 | Choose the same-run model. Drop `retry_of`, and add an `automation_run_attempts` table (attempt number, started, finished, error) so history is not lost. |
| X3 | High | FR-5.2 lists all resolved issues while FR-5.3 allows at most 20 lines and fails with `REPORT_TOO_LONG`. | spec FR-5, T6.2 | Define grouping or a cap per section (for example top N plus "+N more", or a summary count), and keep the hard failure only for the user's own notes. |
| X4 | Medium | Feature folders are named by issue number, but `000-foundation`, `002-atlassian-sign-in` and `003-run-engine` assume issue numbers that T0.3 never fixes. | plan §3, tasks T0.3 | Create the issues in a defined order (#1 issue creation exists; next: #2 sign-in, #3 run engine, then others), and keep `000-foundation` as the one issue-less folder. |
| X5 | Medium | T4.8 smoke script "signs in with developer credentials from the environment"; 3LO needs interactive consent. | T4.8, T6.6 | Obtain a refresh token once by hand and supply it as an environment variable, or use a test-only token loader. |
| X6 | Medium | Constitution I requires a spec before code, but only T4.1 writes a feature spec, and T4.1 depends on code task T3.3. | constitution I, T4.1 | Remove T4.1's dependency; add a spec-writing task per feature (G6). |
| X7 | Medium | Spec §4.3 puts retries (5 attempts, backoff) in the job wrapper; `pg-boss` also has retry options. Without a rule both may retry, giving up to 25 attempts. | spec §4.3, T3.2, T3.4 | Decide: use `pg-boss` retries only (backoff configured there) or disable them and retry inside the handler. |
| X8 | Medium | 15 minute stuck-run sweep versus bulk runs (up to 200 items, each with retries) and large exports. | spec §4.3, T3.5, T5.3 | Use a heartbeat (`updated_at` touched per item or page); sweep on lack of progress, not total duration. |
| X9 | Medium | T1.5 tests need the harness (T1.7) but do not depend on it; its per-user rate limit cannot work before sessions exist. | T1.5 | Add dependency on T1.7; IP-only limit until T2.5. |
| X10 | Low | Spec §11.2 lists the OpenAPI freshness check in CI, but T1.9 omits it (added in T8.2). | spec §11.2, T1.9, T8.2 | Note it as a later addition in T1.9. |
| X11 | Low | FR-5.5 updates a page only "if this app created or last updated it". With per-user OAuth the user is the author, so "last updated by this app" cannot be detected; only the `jca.runId` property exists. | spec FR-5.5, T6.4 | Rule: update only if the page carries a `jca.*` property. |
| X12 | Low | Jira duplicate protection uses a visible label `jca-<runId>` while Confluence uses an invisible property; user-supplied labels (FR-2.1) could collide or be confusing. | spec §4.4 | Reserve the `jca-` prefix (reject in validation) and document the label in the README. |
| X13 | Low | T0.2 turns on "PR required" while T0.1 must be committed first. | T0.1, T0.2 | Order T0.1 before T0.2. |

## 5. Effort Reconciliation

Task sizes: S = 1 day (0.5 to 1), M = 2 to 3 days, L = 4 to 5 days. Midpoint S=1, M=2.5, L=4.5.

| Phase | Tasks | Person-days (low to high; mid) | Weeks (mid) | Plan estimate |
|-------|-------|-------------------------------|-------------|---------------|
| P0 | 7 | 5 to 9; 8.5 | 1.7 | 2 to 3 days |
| P1 | 10 | 19 to 28; 24 | 4.8 | about 1 week |
| P2 | 7 | 14.5 to 21; 18 | 3.6 | about 1 week |
| P3 | 8 | 15 to 22; 19 | 3.8 | 1 to 1.5 weeks |
| P4 | 8 | 16 to 22; 20 | 4.0 | about 1 week |
| P5 | 4 | 10 to 14; 12 | 2.4 | about 1 week |
| P6 | 6 | 18.5 to 24; 21.5 | 4.3 | about 1.5 weeks |
| P7 | 4 | 12 to 16; 14 | 2.8 | about 1 week |
| P8 | 8 | 20.5 to 28; 24.5 | 4.9 | 1 to 1.5 weeks |
| **Total** | **62** | **130 to 184; 161.5** | **32** | **9 to 11 weeks** |

The task sizes look closer to reality than the plan's phase estimates (for example, P1 contains ten tasks including CI, harness and lint rules). Recommended: adopt the task-level estimates, then either (a) accept about 7 months for one developer, (b) cut scope using the plan §7 order (E2E, admin, export, bulk saves roughly 8 to 10 weeks), or (c) add a second developer, since P5, P6 and P7 are independent after M4. Re-baseline after Wave 1 using real velocity.

## 6. Gaps and Missing Artifacts

| ID | Sev | Gap | Proposed fix |
|----|-----|-----|--------------|
| G1 | High | Picker data has no client, route or task: Jira priorities, user search for assignee, Confluence spaces and parent pages, saved filters, sprints and boards. | N4: add methods to the clients, routes to spec §6, and acceptance criteria to T4.2, T4.6, T4.7, T6.3, T6.5, T7.1, T7.3. |
| G2 | High | Dependencies implied by tasks but absent from spec §3: CSV parser (T5.2), multipart parser (T5.4), time-zone/date library or `Intl` decision (T6.1), OpenAPI generator (T8.2), Playwright (T8.3), accessibility scanner (T8.5). Principle VI requires listing and justifying them. | N6: add to spec §3 during T0.4, or decide to hand-roll with justification. |
| G3 | Medium | Who serves the SPA is undefined (API static files, CDN, or reverse proxy), plus the Vite dev proxy. This affects `SameSite` cookies, CORS, CSP, Dockerfiles and T8.6. | Decide in T0.6; record in spec §3 and §8. |
| G4 | Medium | FR-8.2 lets admins run retries as the owner, but nothing records who triggered it, so Atlassian attributes the action to the owner with no trace. | Add `retried_by` (or the attempts table from X2 with `triggered_by`) and show it in run detail (N7). |
| G5 | Medium | Missing repository files: LICENSE decision (the repo is public), `SECURITY.md`, PR template (the plan requires linking issue and spec folder), issue templates, `CODEOWNERS`, `.editorconfig`, `.prettierignore`, `.dockerignore`. | N5: add to Phase 0 or T1.1 to T1.3. |
| G6 | Medium | No tasks to write `spec.md`, `plan.md`, `tasks.md` for `000-foundation`, `002`, `003`, and the P5 to P7 features. | N1: one spec-writing task per feature, due before that feature's first code task. |
| G7 | Low | The worker process has no health or heartbeat endpoint, which T8.6 hosting needs. | N8: add to T3.2. |
| G8 | Low | `pg-boss` creates its own schema at start; both processes start it, risking a race. Test truncation must include `pgboss` tables or ignore them. | N8: let the worker (or a migrate step) own schema creation; document in T3.2 and T1.7. |
| G9 | Medium | Any scope change after launch forces every user to re-consent. T0.5 must finalize all scopes (Jira, Agile, Confluence) up front. | Add to T0.5 acceptance criteria. |
| G10 | Medium | Local development and E2E tests need Atlassian OAuth; no dev-mode login or mock OAuth server is planned. | Add a test-only login or a mock OAuth server task before T8.3, never enabled in production. |
| G11 | Low | The spec calls run history an audit trail but retention deletes runs after 180 days. | State that retention is acceptable, or archive. |
| G12 | Low | No procedure or tool to re-encrypt stored tokens after `TOKEN_ENCRYPTION_KEY` rotation (T2.2 only decrypts with old keys). | Add a small admin script or document the forced-reconnect alternative in T8.7. |
| G13 | Low | `POST /status-reports` AC (T6.5) omits the `timeZone` field that FR-5.1 depends on. | Add to T6.5. |
| G14 | Low | The `.vscode/` and `.github/` content and the training folders (`work/`, `echo-mcp/`) share the repo with the app; clarify.md D3 remains unaddressed. | Decide later; low impact. |

## 7. Recommended Execution Order

Principles applied: (1) cheap, low-risk, high-gain work first; (2) start long-lead external items immediately and in parallel; (3) resolve decisions before the tasks they block; (4) pure-logic tasks with no external dependencies fill idle time; (5) among features, build the highest-value ones first, and a walking deployment right after the MVP.

### Proposed new tasks

| ID | Task | Size | Placement |
|----|------|------|-----------|
| N1 | Write `spec.md`/`plan.md`/`tasks.md` for each feature folder (G6) | S each | Before each feature's first code task; for `000`, `002`, `003` in Wave 0 |
| N2 | Confluence spike: confirm v2 calls (find by title under parent, create, update, properties) with the OAuth app | S | With T0.5 |
| N3 | Decision record: retry model (X2, X7), report truncation (X3), sweep heartbeat (X8), `jca-` label prefix (X12), SPA serving (G3) | S | Wave 0, before T3.1 |
| N4 | Picker endpoints and client methods (G1) | M | Extend T4.2/T4.6 and T6.3/T6.5 |
| N5 | Repository files: LICENSE decision, `SECURITY.md`, PR and issue templates, `CODEOWNERS`, `.editorconfig`, `.dockerignore` (G5) | S | Wave 0 to 1 |
| N6 | Update spec §3 with missing dependencies (G2) | S | With T0.4 |
| N7 | `retried_by`/attempt history (G4) | S | In T3.1 and T7.4 |
| N8 | Worker health endpoint and `pgboss` schema ownership (G7, G8) | S | In T3.2 |
| N9 | Re-baseline estimates after Wave 1 | S | End of Wave 1 |

### Order

**Wave 0: quick wins, decisions and long-lead items (days 1 to 5; mostly parallel)**
1. T0.1 `.gitignore`, then T0.2 secret scanning and branch protection (stops a public secret leak).
2. T0.4 verify versions, with N6 (everything downstream depends on correct versions).
3. T0.5 OAuth app with N2 spike (start now; finishes alongside Wave 1).
4. N3 decisions, T0.7 and T0.6 (hosting and SPA serving), then T0.3 issues in the order from X4.
5. N5 repository files and N1 specs for `000`, `002`, `003`, plus T4.1 (the issue-creation spec).

**Wave 1: foundation (about 3 to 4 weeks)**
6. T1.1 monorepo. Then in parallel: T1.6 shared errors, T1.2 lint, T1.3 compose and config, T1.10 Dependabot.
7. Early CI shell (lint, typecheck), then T1.4 database.
8. T1.7 test harness, then in parallel T1.5 Express skeleton and T1.8 React skeleton.
9. Complete T1.9 CI with required checks (finish T0.2). Run N9.
10. Fillers whenever blocked on OAuth or review: T2.2 crypto, T4.3 ADF converter, T4.4 issue schemas, T5.2 CSV parsing.

**Wave 2: authentication (about 3 to 4 weeks)**
11. T2.1, T2.2 and T2.3 in parallel, then T2.4, T2.5, T2.6, T2.7.

**Wave 3: run engine (about 3 to 4 weeks)**
12. T3.1, T3.2 (with N8), T3.3, T3.4, T3.8, then T3.5 and T3.6 in parallel, then T3.7.

**Wave 4: MVP and a walking deployment (about 4 weeks)**
13. T4.2 (with N4 clients), T4.5, T4.6, T4.7, T4.8.
14. Right after M4: the deploy slice of T8.6 (production build and pipeline with the hosting chosen in T0.6) plus a light security and accessibility scan. This is early insurance against the biggest schedule risk (R5).

**Wave 5: features by value**
15. T5.1 update issue (cheap reuse).
16. Status report: T6.1, T6.3 (spike results already known), T6.2, T6.4, T6.5, T6.6.
17. Bulk create: T5.3, T5.4.

**Wave 6: remaining features**
18. Export: T7.1, T7.2, T7.3. Then T7.4 admin (lowest value, with N7).

**Wave 7: hardening and release**
19. T8.1, T8.2, T8.4, T8.5 in parallel; then T8.3 E2E (first to cut); finish T8.6 (backups and restore), T8.7, T8.8.

### Ten best first tasks (low risk, high gain)

T0.1, T0.2, T0.4, T1.1, T1.6, T1.3, T1.2, early CI, T0.3, T4.1.

## 8. Items to Update Before Starting

1. Re-baseline plan §1 and §3 estimates (X1).
2. Fix spec §4.3 and §5 for the retry model (X2) and add the attempts table; update T3.1 and T3.3.
3. Decide the report truncation rule (X3) and edit FR-5.2 and FR-5.3.
4. Fix task dependencies: T1.5 add T1.7; T1.9 add T1.8; T4.1 remove T3.3; T6.1 drop T0.7; T6.2 add T0.7; T8.3 add T4.7.
5. Add tasks N1 to N9 and the picker acceptance criteria (G1).
6. Update spec §3 for the missing dependencies (G2).

**Version**: 1.0.0 | **Created**: 2026-12-11 | **Based on**: tasks.md, plan.md v1.0.0, specification.md v1.1.0

# M3 Round 2 Implementation Plan

> **For agentic workers:** Execute the authorized backend task using TDD, systematic-debugging and verification-before-completion. Parallel owners have disjoint service/router/test files; no commits or tags.

**Goal:** Implement all 17 locked M3 operations and replace all 44 skipped acceptance scenarios with real HTTP/SQLite/Pillow assertions.

**Architecture:** Keep legacy domain functions unchanged. FastAPI service adapters share independent window/own-artifact authorization, a Beijing clock and immutable protected image storage. Mutations revalidate sessions and permissions inside write_lock + write_tx before idempotent replay.

**Tech Stack:** Existing Python 3.12.10 venv, FastAPI, SQLite WAL, Pillow, pytest.

**Spec:** docs/01-PRD产品需求文档.md; docs/02-系统设计方案与实施方法.md; docs/03-项目交接与续跑总控手册.md; M3-R2 user task; locked backend/openapi/m3.json.

## Global Constraints

- Write only backend/ and this plan. No edits to frontend/, docs/, scripts/, legacy_harness/ or any OpenAPI snapshot.
- No git checkout/reset/clean/stash/commit/tag; preserve concurrent frontend work.
- Python exclusively backend/.venv/Scripts/python.exe; no eval/exec in backend/app/.
- Keep all 175 legacy tests and all existing M1/M2 contracts; use only manager/employee roles and integer cents.
- Task authorization overrides skill defaults for plan location, approval pauses and commits.

## Review Focus

- Current permissions must precede replay, including revoked chat windows and the exact 86400-second edit boundary.
- Draft images remain private even when another artifact exists in the same context.
- Failed multi-shop writes roll back locks, versions, review events, audits and request keys together.
- Proxy attribution and history projection must not disclose unrelated shop/check-in/payroll data.
- Image deduplication checks disk integrity, commit failures remove new files, and protected headers survive middleware.

### Task 1: Shared infrastructure and acceptance fixtures

Files: backend/app/services/{m3_common,m3_authz,images}.py; backend/tests/api/m3_helpers.py; backend/app/main.py.
Interfaces: now_epoch/today_beijing/epoch_ms/now_iso; shift_brief(conn,row,allowed_shop_ids=None); get_shift; restrict_shift. Independent can_access_shop_window and can_access_own_artifact. images.upload_bytes/validate_image/store_image/image_response/cleanup_files.
- [x] Write clock/projection and real upload/permission tests; run RED.
- [x] Implement shared primitives and preserve explicit private, no-store headers.
- [x] Verify image format/byte/pixel boundaries and rollback cleanup with real files.

### Task 2: Handoff and proof integration

Files: backend/app/services/{handoff,proofs}.py; backend/app/api/v1/{handoff,proofs}.py; backend/tests/api/{test_m3_r2_skeleton,m3_proof_scenarios}.py.
- [x] Implement test scenarios for time windows, immutable check-in order, privacy and association unions; run RED.
- [x] Implement workspace/check-in/records, atomic proof batches, protected files, version history and review invalidation.
- [x] Run focused tests proving no fabricated attendance and no partial batch state.

### Task 3: Business dual attribution

Files: backend/app/services/business.py; backend/app/api/v1/business.py; backend/tests/api/m3_business_scenarios.py.
Interfaces: entry_item/can_read_entry/shift_business_entries for handoff composition.
- [x] Write six-kind, frozen-window, manual proxy, expiry and history scenarios; run RED.
- [x] Implement safe projections, uploads/saves, immutable source and max_work_id, review events and schedule locks.
- [x] Run focused tests including association-based reads after eviction.

### Task 4: Shop chat

Files: backend/app/services/chat.py; backend/app/api/v1/chat.py; backend/tests/api/m3_chat_scenarios.py.
- [x] Write revocation, historical-context, pagination, literal search and concurrent retry tests; run RED.
- [x] Implement strict window access, query-string date checks without changing OpenAPI, image privacy and audited sends.
- [x] Verify 205-message cursor traversals and permissions before replay.

### Task 5: Integration and final verification

Files: backend/tests/api/test_m3_routes.py and additional backend tests only.
- [x] Replace placeholder 501 expectations, retain authentication/CSRF/role/validation assertions.
- [x] Run all 44 unskipped scenarios and full pytest; investigate failures from evidence.
- [x] Compare live OpenAPI paths/components against locked m3.json and verify three snapshot diffs empty.
- [x] Verify diagnostics.inspect, backend/app forbidden-call scan, 113-file readonly baseline and write scope.
- [x] Record exact final commands/results and report in Chinese.

## Execution ledger

- Initial git status contained only untracked .orchestration/tasks/M3-R2-{agy,codex}.md; no tracked changes.
- Ruling: task-card live authorization precedes check-in replay after eviction, superseding the older skeleton docstring expecting replay after losing all selected windows.
- Ruling: historical chat write context comes from request.query_params['date'], preserving the locked OpenAPI signature exactly.
- Ruling: preserve the initial business_attribution.max_work_id across every edit, including mode changes, implementing the task's unqualified requirement that later edits never reset the watermark. First-submission time also never changes.
- RED evidence: clock import absent (1 failed); handoff/cross-module placeholders (15 failed); proof placeholders (11 failed); business placeholders (10 failed); chat placeholders (8 failed).
- GREEN evidence: root handoff/cross-module 15; image/proof expanded matrix 43; business 14; chat 8. Original 44 function names are all present, with parameterized boundary/fault cases collected through test_m3_r2_skeleton.py.
- Review fixes proven RED→GREEN: private,no-store middleware overwrite; generated file ID collision overwriting immutable bytes; invalid-target replay precedence; huge chat cursor SQLite overflow; historical empty-image write precedence; midnight message date/createdAt sampling.
- Integration and locked full paths/components/error-code comparison: 99 passed. Separate R1 route/model/contract run: 103 passed. Full-suite verification is pending below.
- Protected baseline: 113 checked, Readonly violations: 0; forbidden eval/exec call scan: 0. Live OpenAPI paths/components/error codes all equal m3.json (55 paths), all three snapshot diffs empty.
- Final independent read-only review (chat agent): no remaining high/medium findings after midnight regression fix. Other agents cross-reviewed business and image/proof implementations.

## Final verification

Command: `.\backend\.venv\Scripts\python.exe -m pytest backend/tests -q`

- First full run: `900 passed, 1 warning, 12 subtests passed in 692.12s (0:11:32)`.
- Final full run after all implementation changes: `900 passed, 1 warning, 12 subtests passed in 590.03s (0:09:50)`; exit 0, zero failed, zero skipped.
- The warning is the existing Starlette TestClient/httpx deprecation; dependencies were not changed.
- `git diff --exit-code -- backend/openapi/m1.json backend/openapi/m2.json backend/openapi/m3.json`: empty, exit 0. Raw HEAD bytes use LF while the original working tree uses CRLF; all three are equal under Git's configured newline normalization.
- Live OpenAPI paths, components and error codes equal the locked m3.json, 55 paths.
- All 44 original acceptance scenario names implemented; expanded suite has 80 cases across the four scenario modules.
- Image-format matrix checks original bytes, size and SHA-256, diagnostics.inspect issueCount=0, and backup create/restore with restored diagnostics issueCount=0.
- Successful image GETs preserve `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`; revocation tests prove denied subsequent GETs.
- Forbidden-call scan in backend/app: 0. Readonly files checked: 113; Readonly violations: 0.
- No changes to docs/, scripts/, backend/legacy_harness/ or backend/app/domain/. Frontend changes in git status are the user's separate parallel task; this task wrote only backend/ and this plan. No git commit or other prohibited Git mutation was executed.

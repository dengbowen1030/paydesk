# M3 Round 1 Implementation Plan

> **For agentic workers:** Execute the authorized task in this workspace using test-driven-development and verification-before-completion. Independent migration/security, contract, and R2 skeleton work runs in parallel; no commits or tags.

**Goal:** Lock the 17 M3 REST operations, database indexes, bounded uploads, and Round 2 acceptance scenarios without changing M1/M2 behavior.

**Architecture:** Reuse ContractModel and existing session/role/CSRF/idempotency dependencies. Add index-only migration 0005 and four validated, authenticated 501 routers; use shared ShiftBrief/image metadata to avoid schema cycles. Export a new m3.json snapshot.

**Tech Stack:** Python 3.12.10 in backend/.venv, FastAPI, Pydantic v2, SQLite, pytest.

**Spec:** docs/01-PRD产品需求文档.md; docs/02-系统设计方案与实施方法.md; docs/03-项目交接与续跑总控手册.md; user task M3-R1-codex.

## Global Constraints

- Write only backend/ and scripts/; never backend/legacy_harness/ or historical m1.json/m2.json.
- No git commit/tag, unrelated external services/dependencies, eval or exec in backend/app/.
- Run Python exclusively via .\backend\.venv\Scripts\python.exe.
- JSON camelCase, database snake_case, monetary values strict integer cents.
- Retain all 668 existing tests; only the new M3-R2 skeleton may skip.
- Initial unrelated untracked file: .orchestration/tasks/M3-R1-codex.md (preserve).
- Protected baseline: 113 files, initial Readonly violations: 0.

## Review Focus

- Missing/forged Content-Length and multipart on unrelated paths must not bypass stream limits (Task 1).
- Authentication and bound CSRF must run before successful placeholder entry (Task 2).
- Employee workspace/ShiftBrief schemas must not leak wages or unauthorized recent employees (Tasks 2–3).
- Strict amounts/versions, duplicate images, edit reasons, aware dates and opposing cursors must reject bad input (Task 2).
- Snapshot export must preserve both historical files byte-for-byte, including in a fresh destination (Task 3).

### Task 1: Migration and bounded request infrastructure

**Files:** backend/migrations/0005_m3_handoff_proofs_business_chat.sql; backend/app/core/{config,errors}.py; backend/app/main.py; backend/tests/api/{test_migrations,test_m2_request_body_limit}.py.

**Interfaces:** Settings.proof_dir -> db_path.parent / "proof-files"; seven stable ErrorCode/ERROR_STATUS additions; exact multipart upload allowlist capped at 10 * 1024 * 1024, all other API bodies capped at 1_048_576 bytes.

- [x] Add failing empty/data upgrade tests asserting all 14 exact index definitions, no foreign-key violations, rerun [].
- [x] Add failing streaming-boundary tests for all upload paths and forged multipart on ordinary routes, configuration/error-map tests.
- [x] Run focused tests; observe expected RED; implement only indexes, property, errors, bounded middleware and M3 metadata.
- [x] Run focused tests; require GREEN.

### Task 2: Schemas and 501 routers

**Files:** backend/app/schemas/{handoff,proofs,business,chat,m3_common}.py; backend/app/api/v1/{handoff,proofs,business,chat,m3_common,__init__}.py; backend/tests/api/test_m3_{models,routes}.py.

**Interfaces:** Exact request/response names in task card; handoff reexports shared ShiftBrief; business imports shared ShiftBrief. All 17 operations call existing authentication dependencies and validate inputs before AppError("NOT_IMPLEMENTED", 501, "M3-R2 实现").

- [x] Write and run failing tests for model constraints, role unions, 17 authenticated routes, CSRF, employee-only check-in and four required idempotency headers.
- [x] Implement schema validators, image response metadata, route descriptions and registration.
- [x] Run tests for good payload 501, invalid inputs 422, missing session 401, invalid CSRF/role 403.

### Task 3: OpenAPI and Round 2 coverage

**Files:** scripts/export_openapi.py; backend/openapi/m3.json; backend/tests/api/{test_openapi,test_openapi_export,test_m3_contracts,test_m3_r2_skeleton}.py.

**Interfaces:** 55 paths / 63 total operations; no body/form requestId; integer cents; only manager/employee; binary image headers; role-discriminated workspaces/records.

- [x] Write/run failing tests for combined path inventory, M3 metadata, binary responses, limits, headers and preserving m1/m2 bytes.
- [x] Change exporter destination to m3.json; add at least 22 individually skipped, actionable M3-R2 scenarios covering the complete task-card list.
- [x] Generate snapshot and rerun focused tests.

### Task 4: Review and final verification

- [x] Review full diff and independent requirements review; resolve findings using regression tests.
- [ ] Run .\backend\.venv\Scripts\python.exe -m pytest backend/tests -q; require all existing/new active tests passing, only M3-R2 skipped.
- [ ] Run exporter; verify git diff of m1.json/m2.json empty and original SHA-256 unchanged.
- [ ] Scan backend/app for eval/exec call text: zero results.
- [ ] Recheck all 113 protected baseline hashes: Readonly violations: 0.
- [ ] Inspect git status --short; all task-generated changes under backend/scripts; preserve initial unrelated task card.
- [ ] Report actual command outputs, 14 indexes, 17 operations, and R2 integration boundaries in Chinese.

## Execution notes

User authorization covers implementation now. The skill defaults to plans under docs, approval pauses, and commits are overridden by the explicit task scope and no-commit instruction. This plan is stored under backend/ so that no prohibited directory is written.

Ruling: the task-card total of 56 operations conflicts with its explicit endpoint inventory. The unchanged M2 snapshot has 39 paths / 46 operations; the 17 new operations occupy 16 paths. Preserve every endpoint and assert 55 paths / 63 operations, as communicated to the user.

Ruling: FastAPI refuses to mount Form/File routes without python-multipart, which was absent from both requirements.txt and the mandated venv. Add python-multipart==0.0.34. Network installation is blocked; use the existing local uv wheel cache after verifying its RECORD hashes, writing only inside backend/.

Verification ledger: infrastructure RED 44 failed / 47 passed, then GREEN 91 passed; initial schemas/routes RED 70 failed, then GREEN 70 passed. Global metadata/export tests detected missing routes and accidental M2 export. The pinned FastAPI 0.165 UploadFile schema uses contentMediaType rather than format; tests inspect its actual binary media contract. Combined focused suite: 195 passed. Final timestamp review found valid minute-precision input rejected; business-only aware ISO parsing corrected after RED 7 failed / 8 passed, then contracts/models/routes GREEN 103 passed. Pending-account and incorrect-CSRF checks were also added.

An early full run overlapped the migration addition and used already-collected old expectations: 665 passed / 3 failed in test_empty_database_migrates_all_versions_and_rerun_is_noop, test_seat_round_migration_backfills_and_freezes_legacy_insert_round, test_lifespan_migrates_nested_path_idempotently. Those assertions now include version 5; the final full run starts after all source changes.

## Round 2 handoff

- Implement shop-window authorization separately from own-artifact authorization; preserve the strict 24-hour boundary and original firstSubmittedAt. Chat images never gain an own-artifact exemption.
- Use real work_entries for attendance; work_started is only the schedule lock. Keep request IDs in headers and revalidate current authorization inside the shared write transaction before replay.
- Map legacy business amount (float yuan) to explicit amountCents from stored integer cents. Map review_shops status checked to public confirmed; never pass legacy snapshots directly into the new contract.
- Storage root is Settings.proof_dir. Existing diagnostics expects proof-files/{file_id}.{extension}; coordinate immutable file IDs/names with content hashes and backup metadata.
- Real binary responses must preserve private, no-store through the existing global cache middleware, which currently overwrites authenticated response headers. The R2 skeleton explicitly checks this.
- Current chat send/upload schemas contain no date context. Historical listings can expose isReadOnlyDate, but a server-side 409 for a historical-context write needs an explicit transport decision before R2 implementation; do not silently invent an extra field in the locked R1 schema.
- Frontend consumes m3.json, discriminates role unions, uses one X-Request-Id per logical submission, and clears shop chat caches on SHOP_WINDOW_FORBIDDEN. The 44 skipped tests are future acceptance scenarios, not implemented business coverage.

# M4 Round 1 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans and test-driven-development task by task. User scope overrides skill defaults: write only backend/ and scripts/, do not commit or tag, and proceed without another approval gate.

**Goal:** Deliver migration 0006, five validated REST contract modules with authenticated 501 placeholders, an M4 OpenAPI snapshot and executable contract tests plus deferred R2 scenarios.

**Architecture:** Preserve all legacy tables and domain behavior. Reuse ContractModel, integer money types and existing session/role/CSRF/request-id dependencies. Add isolated M4 tables and routers; business implementation remains R2.

**Tech Stack:** Python 3.12.10 from backend/.venv/Scripts/python.exe, FastAPI, Pydantic v2, SQLite, pytest.

**Spec:** docs/01-PRD产品需求文档.md; docs/02-系统设计方案与实施方法.md; docs/03-项目交接与续跑总控手册.md; user M4-R1 task card.

## Global Constraints

- Only backend/ and scripts/ writes; no frontend/, docs/, .orchestration/, backend/legacy_harness/ writes.
- Historical openapi/m1.json, m2.json, m3.json remain byte-identical.
- No git commit or tag; no prohibited cloud dependencies or skills.
- Never use system Python; backend/app must contain no eval/exec calls.
- Public JSON is camelCase, money is strict integer cents, rates are integer basis points.
- Preserve ShiftWageDisplay {bookingShopId, amountCents, stale} and all legacy tests.
- Protected SHA-256 baseline: 113 files, initial violations 0. Initial unrelated untracked file: .orchestration/tasks/M4-R1-codex.md.

## Review Focus

- Authorized but malformed input must produce 422 before 501; unauthorized users must not reach business placeholders.
- Historical event JSON must not expose legacy floating-yuan keys; R2 must project them to cents.
- Only GET /wages admits employees; its employee branch contains exactly three monthly fields.
- Re-running migration must preserve existing data, defaults and foreign-key integrity.
- Stateless formula evaluation requires CSRF but no request ID; 15 mutations require both.

### Task 1: Additive migration

**Files:** backend/migrations/0006_m4_reviews_formulas_payroll_adjustments_wages.sql; backend/tests/api/test_migrations.py.

**Interfaces:** Existing migrate() returns applied integer versions; new tables are formulas, formula_events, payroll_shop_inputs, payroll_shop_snapshots, adjustments, adjustment_events.

- [x] Extend empty/data upgrade tests to expect 0006, formula_v1, all 16 named indexes, protected legacy data and [] on repeat.
- [x] Run migration tests and observe missing migration failures.
- [x] Add exact task-card DDL, constraints and INSERT OR IGNORE seed without changing prior migrations.
- [x] Run migration tests: all pass, foreign_key_check empty.

### Task 2: REST schemas and routers

**Files:** backend/app/schemas/{m4_common,reviews,formulas,payroll,adjustments,wages}.py; backend/app/api/v1/{reviews,formulas,payroll,adjustments,wages}.py.

**Interfaces:** Existing common, schedules, proofs and business types; YearMonth in schemas/m4_common.py; 23 new paths/25 operations and response models named exactly in task card.

- [x] Add contract model validation tests before implementation and observe missing contract assertions fail.
- [x] Implement complete schema fields, enums, cross-field validators and privacy boundary.
- [x] Implement session then role dependencies; writes additionally require CSRF and request ID except evaluate.
- [x] Validated operations raise AppError("NOT_IMPLEMENTED", 501, "M4-R2 实现").
- [x] Run model tests, then HTTP tests after Task 3 integration.

### Task 3: Integration and contract coverage

**Files:** backend/app/{main.py,core/errors.py,api/v1/__init__.py}; scripts/export_openapi.py; backend/tests/api/{test_openapi,test_openapi_export,test_m4_contracts}.py; backend/openapi/m4.json.

**Interfaces:** Task 2 exports router from each API module; new ErrorCode and ERROR_STATUS contain 16 specified codes.

- [x] Write endpoint/header/auth/privacy/error/export assertions, run and observe absent M4 paths/metadata fail.
- [x] Mount routers, add error codes, set PayDesk M4 API / 4.0.0 and exporter default m4.json.
- [x] Run contract tests: 78 paths/88 operations, 24 manager-only operations, 15 idempotent writes, employee wages discriminator.
- [x] Export snapshot and prove m1/m2/m3 bytes unchanged.

### Task 4: R2 handoff and full verification

**Files:** backend/tests/api/test_m4_r2_skeleton.py; backend/M4-R1-plan.md.

**Interfaces:** Deferred tests each use @pytest.mark.skip(reason="M4-R2"); cover all task-card core acceptance cases.

- [x] Add at least 26 named scenarios including 136000 cents and complete unique pending difference lifecycle.
- [x] Run backend/.venv/Scripts/python.exe -m pytest backend/tests -q; require 0 failures and only intended M4 skips.
- [x] Run export, historical snapshot diff, forbidden-call scan, 113-file SHA-256 check and git status scope review.
- [x] Review entire diff independently and record real outputs and R2 caveats in final report.

## Execution evidence

- Pre-flight interfaces: Task 1 is independent. Task 2 schemas reuse existing types; Task 3 owns shared mounting/errors/metadata/export files to avoid overlapping edits. Task 4 depends on final mounted contract.
- Task 1 RED: 77 failed / 46 passed because migration 6 was absent; GREEN: 123 passed. Actual specified named-index count is 16, not 17.
- Task 2 RED: 39 review/formula and 51 payroll/adjustment/wage cases failed for missing modules. GREEN: 43 and 51 passed, including four additional review-history guards verified RED then GREEN.
- Task 3 RED: missing paths/metadata/export default plus all 16 missing error codes; mounted integration run: 331 passed, 3 failures limited to obsolete M3 title/full-document equality and migration-version expectations.
- Compatibility ruling: preserve all m3.json bytes, compare every old operation/schema/security scheme exactly after removing only the 16 newly added error-code metadata entries. Update API metadata to M4 and lifespan migration expectation to 1..6. Focused verification: 22 passed.
- Task 4: 40 individually marked M4-R2 skeletons collected/skipped. Independent cross-reviews found no substantive defects or deferred findings.
- Export: 78 paths / 88 operations to backend/openapi/m4.json. Historical snapshot diff empty and all three SHA-256 hashes match initial values; forbidden-call scan 0; protected baseline 113 checked / 0 violations; no new out-of-scope Git changes.
- R2 handoff: preserve the three-field ShiftWageDisplay; project all legacy history/snapshot money to cents; use one Decimal engine for preview/persistence; atomically replace stale pending statements and do not create zero differences. Request expr length >1000 is transport VALIDATION_ERROR; direct engine length/depth/numeric rejection is FORMULA_INVALID.
- Final full suite: `backend/.venv/Scripts/python.exe -m pytest backend/tests -q` exited 0: **1391 passed, 40 skipped, 1 warning, 12 subtests passed in 704.19s (0:11:44)**. This retains 929 existing cases and adds 462 passing cases; the 40 skips are exclusively the M4-R2 skeletons. The warning is the pre-existing Starlette/httpx deprecation. Full output: backend/.pytest_cache/m4-full-suite.log.
- No commits, tags, dependency changes, legacy harness changes or protected-source writes were performed.

# M1 R2 Backend Implementation Plan

> Execution: native implementation with independent parallel personnel, shops/settings, and infrastructure tasks. User scope overrides skill defaults: no commits/worktrees, no files outside backend (except OpenAPI exporter if necessary).

**Goal:** Implement the locked M1 API and prove all acceptance, security, legacy and concurrency checks.
**Architecture:** FastAPI request-local SQLite connections, shared write lock and BEGIN IMMEDIATE transactions; cookie sessions with hashed tokens and signed anonymous CSRF bootstrap. Existing Pydantic schemas and OpenAPI transport stay fixed.
**Tech Stack:** Python 3.12.10, FastAPI, SQLite, pytest, standard library cryptography primitives.
**Spec:** docs/01-PRD产品需求文档.md v1.2, docs/02-系统设计方案与实施方法.md v1.2, contract-m1, .orchestration/reviews/M1-R1-review.md.

## Global constraints
- Modify backend only; no frontend/docs/orchestration/git mutations. Use backend/.venv/Scripts/python.exe.
- No added dependencies, dynamic code evaluation or prohibited service stacks.
- Preserve all 25 paths / 29 operations, payload aliases, enums, responses and headers.
- Writes and audit share a transaction; passwords and token material never enter snapshots.

## Review focus
- CSRF missing/tampered/expired, including logged-in users using anonymous bootstrap.
- Unknown-account hash work, legacy hash format, rate limits persisting after restart/success.
- Mutual manager/shop disable under simultaneous requests and stale versions.
- Sparse settings inheritance distinguishes null from explicit zero; immutable historical data.
- Request connection cleanup and Windows unwritable pytest cache.

## Tasks and interfaces
1. Root: tests/api/m1_helpers.py and conftest.py provide isolated client, manager fixture, bootstrap/setup/login/create_user/db_rows helpers. Convert the 49 skips into groups with real assertions; run each selected group red before production code.
2. Root: main lifespan creates parent and migrates; db.request_db(request) context manager closes each connection. security.require_session(request, approved=True, manager=False) returns current joined user/session Row; user_public(row) returns seven camelCase fields. Implement hash_password/verify_password, issue/revoke sessions, CSRF, client_ip, persisted failure counters and auth routes. Run auth/security groups green.
3. Personnel: users.py retains decorators, consumes request_db/require_session/user_public/record_audit. Implement all CRUD transitions, versioning, last-manager and revocation guards. Activate personnel acceptance tests first, then green including concurrent mutual disable.
4. Shops/settings: shops.py/settings.py/system.py/audit.py consume request_db/require_session/record_audit. Implement server cropping, versioned settings/inheritance, last-shop protection, fixed time/slots, signed filter-bound audit cursor. Activate corresponding acceptance tests first, then green including concurrent disables.
5. Infrastructure: audit.py redacts recursive credential keys; idempotency replay/remember operate inside caller transaction with VERSION_CONFLICT on key reuse mismatch. Test red/green rollback and contention. Probe pytest temp directory and fall back safely; test failure branches without changing legacy tests.
6. Root integration: replace obsolete R1 501 assertions with live contract tests (legacy untouched); run full suite and --cov=app. Export OpenAPI, compare contract-m1 structures ignoring only allowed info metadata. Scan forbidden calls and git scope. Start actual Uvicorn on 8766 against temporary database, exercise bootstrap/setup/me, stop and remove temporary data.

## Evidence ledger
- Baseline: clean git status; R2 file contains 49 skipped placeholder tests. R1 tests intentionally assert 501 and no lifespan database; these need live-behavior assertions for R2.
- Shared interfaces fixed above before independent work. IPv6 ::1 proxy trust follows this task card, superseding R1 prose.
- Tasks 1–5 complete: 49 acceptance tests active; grouped RED evidence and independent GREEN runs recorded in M1-R2-report.md. No legacy tests changed.
- Task 6 complete: final plain suite 371 passed (279.17s); coverage suite 371 passed (293.56s), app line coverage 99%. JUnit confirms 175 legacy and 49 M1 cases, zero failures/errors/skips. OpenAPI equals contract-m1 except allowed info fields. Prohibited-call scan 0. Real Uvicorn smoke 200/201/200, process/database cleaned.
- Review: independent personnel agent inspected root authentication/security and shops/settings/audit, no blocking findings. Infrastructure reviewer identified PowerShell encoding loss (fixed and rerun) and Uvicorn default proxy rewriting (documented mandatory --no-proxy-headers and verified with actual TCP smoke).
- Final scope: tracked/new deliverables only backend; frontend/ visible in git status belongs to parallel frontend work. No commits or forbidden git commands.

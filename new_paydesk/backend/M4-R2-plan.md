# M4 R2 implementation plan

Goal: implement the frozen M4 API with exact per-shop payroll, immutable settlement, and employee privacy.

Architecture: reuse SQLite write transactions, session revalidation, idempotency and audit; isolated M4 services use one bounded Decimal formula engine. Every public monetary input/output and intermediate total is checked against ±9007199254740991 cents. Locked migrations and OpenAPI remain unchanged.

## Tasks and verification

- [x] Shared precision/transaction boundary; review readiness, proof-version concurrency, business review and legacy history projection.
- [x] Formula engine (parallel isolated owner), immutable formula catalog and stateless evaluation.
- [x] Per-shop inputs, immutable revision snapshots, stable frozen defaults, source hashes and weekly wage display.
- [x] Adjustment lifecycle, name snapshots, old/new employee-month attribution.
- [x] Monthly source reconciliation, single pending statement, refresh/publish/payments, employee projection.
- [x] Replace all 40 acceptance guards with real HTTP/database behavior; retain R1 transport/security checks.
- [ ] Full backend tests, locked-contract equality, readonly-source integrity, diff check; no commit/tag.

## Acceptance mapping

The original acceptance names remain in `tests/api/test_m4_r2_skeleton.py` and will become executable tests:

1–6: daily readiness; draft/confirm; missing proof; stale proof; business confirm/reset; M3 invalidation/history.

7–13: aliases; operators/functions; division zero; half-up; legacy round; invalid syntax; resource bounds. Pure-engine matrices additionally live in `test_m4_formula_engine.py`.

14–16: formula create/clone; default/archive; preview/persist parity.

17–22: 136000 cents across two shops; independent parameters; negatives; readiness; frozen defaults; weekly stale.

23–26: all adjustment types/natures; frozen name; locks/void; monthly/source attribution.

27–32: difference lifecycle; immutable publication; partial payments/void; overpayment; negative recovery; legacy wages/diagnostics compatibility.

33–36: employee projection; missing/stale/empty/legacy source rejection; publication/date guards; concurrent confirmations.

37–40: all mutation replay/changed-intent; snapshot concurrency tokens/cancelled shift; append revisions; overnight/disabled history.

Additional precision tests cover exact safe limits, ±1-cent overflow, aggregate overflow, nested legacy history and rollback. Legacy rounding fixtures document EPSILON and binary64 rounding points; full historical migration equality remains M5 work.

## Progress

R1 sealed at f8dcb90 / contract-m4. Core implementation complete; verification and compatibility cleanup ongoing. No contract change made.

## Exact acceptance mapping

All names below are collected in `backend/tests/api/test_m4_r2_skeleton.py`; aliases execute the named real integration test with the original fixtures and parametrization. There are no skip/fail placeholders.

| R1 # | Preserved collected scenario | Implementation |
| --- | --- | --- |
| 1 | `test_review_daily_overview_reports_shop_and_business_readiness` | `backend/tests/api/test_m4_r2_skeleton.py::test_review_daily_overview_reports_shop_and_business_readiness` |
| 2 | `test_review_saves_draft_then_confirms_current_proofs_and_amounts` | `backend/tests/api/test_m4_reviews_runtime.py::test_review_draft_confirm_and_readiness` |
| 3 | `test_review_confirm_rejects_either_missing_proof_image` | `backend/tests/api/test_m4_reviews_runtime.py::test_review_requires_both_proofs` |
| 4 | `test_review_rejects_proof_versions_from_before_a_revision` | `backend/tests/api/test_m4_reviews_runtime.py::test_review_rejects_old_proof_version_and_business_state` |
| 5 | `test_review_confirms_and_resets_each_attributed_business_entry` | `backend/tests/api/test_m4_r2_skeleton.py::test_review_confirms_and_resets_each_attributed_business_entry` |
| 6 | `test_m3_revisions_invalidate_confirmed_review_workspace_state` | `backend/tests/api/test_m4_r2_skeleton.py::test_m3_revisions_invalidate_confirmed_review_workspace_state` |
| 7 | `test_formula_engine_resolves_every_standard_and_chinese_alias` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_engine_resolves_every_standard_and_chinese_alias` |
| 8 | `test_formula_engine_supports_functions_comparisons_and_operator_precedence` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_engine_supports_functions_comparisons_and_operator_precedence` |
| 9 | `test_formula_division_by_zero_safely_returns_decimal_zero` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_division_by_zero_safely_returns_decimal_zero` |
| 10 | `test_formula_round_half_up_preserves_negative_half_cent_precision` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_round_half_up_preserves_negative_half_cent_precision` |
| 11 | `test_formula_legacy_js_round_matches_historical_negative_ties` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_legacy_js_round_matches_historical_negative_ties` |
| 12 | `test_formula_engine_rejects_unknown_names_and_malformed_syntax` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_engine_rejects_unknown_names_and_malformed_syntax` |
| 13 | `test_formula_engine_bounds_length_depth_round_precision_and_numeric_growth` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_engine_bounds_length_depth_round_precision_and_numeric_growth` |
| 14 | `test_formula_creation_and_cloning_append_monotonically_numbered_versions` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_creation_and_cloning_append_monotonically_numbered_versions` |
| 15 | `test_formula_default_switch_and_archive_protect_current_default` | `backend/tests/api/test_m4_catalogs_runtime.py::test_formula_catalog_immutability_and_guards` |
| 16 | `test_formula_preview_and_persisted_payroll_match_to_the_cent` | `backend/tests/api/test_m4_r2_skeleton.py::test_formula_preview_and_persisted_payroll_match_to_the_cent` |
| 17 | `test_payroll_two_shops_each_deduct_ad_spend_and_total_136000_cents` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_two_shops_each_deduct_ad_spend_and_total_136000_cents` |
| 18 | `test_payroll_each_shop_uses_its_own_rate_ad_spend_and_formula` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_each_shop_uses_its_own_rate_ad_spend_and_formula` |
| 19 | `test_payroll_retains_negative_shop_and_shift_wages` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_retains_negative_shop_and_shift_wages` |
| 20 | `test_payroll_blocks_snapshot_until_all_shops_business_and_parameters_are_ready` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_blocks_snapshot_until_all_shops_business_and_parameters_are_ready` |
| 21 | `test_payroll_frozen_snapshot_survives_employee_shop_and_default_formula_changes` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_frozen_snapshot_survives_employee_shop_and_default_formula_changes` |
| 22 | `test_upstream_proof_or_business_change_marks_weekly_wage_display_stale` | `backend/tests/api/test_m4_r2_skeleton.py::test_upstream_proof_or_business_change_marks_weekly_wage_display_stale` |
| 23 | `test_adjustment_crud_covers_all_types_and_both_natures_with_soft_void` | `backend/tests/api/test_m4_catalogs_runtime.py::test_adjustment_crud_names_and_locks` |
| 24 | `test_adjustment_employee_name_snapshot_survives_later_rename` | `backend/tests/api/test_m4_r2_skeleton.py::test_adjustment_employee_name_snapshot_survives_later_rename` |
| 25 | `test_adjustment_voided_or_legacy_locked_records_reject_edits_and_repeat_void` | `backend/tests/api/test_m4_r2_skeleton.py::test_adjustment_voided_or_legacy_locked_records_reject_edits_and_repeat_void` |
| 26 | `test_adjustments_automatically_update_monthly_payroll_totals_and_source_hash` | `backend/tests/api/test_m4_r2_skeleton.py::test_adjustments_automatically_update_monthly_payroll_totals_and_source_hash` |
| 27 | `test_wage_unique_difference_full_stale_refresh_and_zero_difference_lifecycle` | `backend/tests/api/test_m4_wages_runtime.py::test_wage_difference_refresh_zero_and_frozen_publication` |
| 28 | `test_published_wage_statement_is_permanently_frozen` | `backend/tests/api/test_m4_r2_skeleton.py::test_published_wage_statement_is_permanently_frozen` |
| 29 | `test_wage_positive_statement_supports_partial_payments_and_single_payment_void` | `backend/tests/api/test_m4_r2_skeleton.py::test_wage_positive_statement_supports_partial_payments_and_single_payment_void` |
| 30 | `test_wage_payment_exceeding_statement_amount_is_rejected_atomically` | `backend/tests/api/test_m4_r2_skeleton.py::test_wage_payment_exceeding_statement_amount_is_rejected_atomically` |
| 31 | `test_negative_difference_requires_recovery_and_forbids_forward_payment` | `backend/tests/api/test_m4_r2_skeleton.py::test_negative_difference_requires_recovery_and_forbids_forward_payment` |
| 32 | `test_wage_publication_writes_compatible_wages_and_passes_diagnostics` | `backend/tests/api/test_m4_r2_skeleton.py::test_wage_publication_writes_compatible_wages_and_passes_diagnostics` |
| 33 | `test_employee_wages_exposes_only_own_published_monthly_totals` | `backend/tests/api/test_m4_r2_skeleton.py::test_employee_wages_exposes_only_own_published_monthly_totals` |
| 34 | `test_wage_confirmation_rejects_missing_stale_empty_or_unlinked_legacy_sources` | `backend/tests/api/test_m4_r2_skeleton.py::test_wage_confirmation_rejects_missing_stale_empty_or_unlinked_legacy_sources` |
| 35 | `test_wage_payments_reject_unpublished_statements_and_future_beijing_dates` | `backend/tests/api/test_m4_r2_skeleton.py::test_wage_payments_reject_unpublished_statements_and_future_beijing_dates` |
| 36 | `test_concurrent_wage_confirmation_preserves_unique_pending_and_expected_versions` | `backend/tests/api/test_m4_r2_skeleton.py::test_concurrent_wage_confirmation_preserves_unique_pending_and_expected_versions` |
| 37 | `test_m4_mutation_retries_replay_once_and_reject_changed_intents` | `backend/tests/api/test_m4_r2_skeleton.py::test_m4_mutation_retries_replay_once_and_reject_changed_intents` |
| 38 | `test_payroll_snapshot_guards_source_hash_input_versions_and_cancelled_shifts` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_snapshot_guards_source_hash_input_versions_and_cancelled_shifts` |
| 39 | `test_payroll_new_revision_appends_all_shops_and_updates_latest_flags_atomically` | `backend/tests/api/test_m4_r2_skeleton.py::test_payroll_new_revision_appends_all_shops_and_updates_latest_flags_atomically` |
| 40 | `test_monthly_wages_preserve_overnight_month_and_disabled_employee_history` | `backend/tests/api/test_m4_r2_skeleton.py::test_monthly_wages_preserve_overnight_month_and_disabled_employee_history` |

## Runtime progress and verification

All five service modules and 25 routes are implemented. All 15 mutations share transaction/session revalidation/idempotency/audit, with actual persisted before/after audit values. R1 501 assertions now check implemented outcomes while retaining all role, CSRF, header and input checks.

| Command (using backend/.venv/Scripts/python.exe) | Result | Log |
| --- | --- | --- |
| `-m pytest backend/tests/api -q --tb=line` | exit 0; 1484 passed; 0 failed; 0 skipped; 432.86s | `backend/.pytest_cache/m4-r2-api-full.log` |
| `-m pytest backend/tests/api -q --tb=line -k m4` | exit 0; 739 passed; 752 deselected; 0 failed; 0 skipped; 159.94s | `backend/.pytest_cache/m4-r2-api-final-m4.log` |
| `-m pytest backend/tests/api/test_m4_wages_runtime.py backend/tests/api/test_m4_integrity_runtime.py backend/tests/api/test_m4_r2_skeleton.py -q --tb=line` | exit 0; 65 passed; 0 failed; 0 skipped; 47.28s | `backend/.pytest_cache/m4-r2-final-ledger.log` |
| `git diff --check -- backend scripts` | exit 0 | verified after implementation |

The supplementary runs cover changes made while the full API run was in progress: real audit before/after, authorization revocation while waiting for the write lock, exact projection of old business history (fractional cents rejected), zero originals, idempotent intent precedence, and pending amount/base consistency even when sourceHash matches. The final ledger run covers the last pending-amount consistency change. No earlier API/legacy module changed after the full API run began.

The original 40 scenarios retain their exact collected names and expand to 48 cases through the inherited type/nature and missing-proof parametrization. Final ledger coverage additionally includes 15 precision/integrity cases and two complete lifecycle cases. All test expectations derive from fixed examples, real HTTP requests, and persisted rows. A forced second-shop INSERT failure verifies rollback of all latest flags and rows.

Formula isolated owner verified 195 tests and 2754 old-JS rounding comparisons. The mode reproduces the legacy rounding steps, not every old floating-point arithmetic operation; full real-history migration verification remains M5.

Independent Codex verifier owns legacy regression and contract/113-file readonly integrity checks; those results are merged by the controller. Backend business code is ready for independent review. No commit/tag, migration edit or locked OpenAPI edit was performed.

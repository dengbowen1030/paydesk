import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { M4Schemas, PayrollDetail, ReviewDetail, WageDetail, WageStatement } from "@/api/m4";

export const TODAY = "2026-12-03", NOW = `${TODAY}T10:00:00+08:00`;
export const MANAGER = { id: "manager-m4", name: "薪酬店长", role: "manager" as const, status: "approved" as const, version: 1, createdAt: NOW };
export const shops = [{ id: "a", name: "甲店", status: "active", version: 1 }, { id: "b", name: "乙店", status: "active", version: 1 }];
export const users = [{ ...MANAGER, id: "employee-a", role: "employee", name: "员工甲" }, { ...MANAGER, id: "employee-b", role: "employee", name: "员工乙" }];
export function shift(id = "shift-a") { return { id, date: TODAY, slot: "morning", employeeId: "employee-a", employeeName: "员工甲", shopIds: ["a", "b"], shopNames: ["甲店", "乙店"], status: "active", isHistorical: false, version: 1, workStarted: true, shopCheckins: [], startsAt: `${TODAY}T06:00:00+08:00`, endsAt: `${TODAY}T13:00:00+08:00`, wageDisplay: null, historicalIncompleteCount: 0, historicalFutureCount: 0 }; }
export function review(id = "shift-a"): ReviewDetail {
  return { shift: shift(id), ready: false, shops: shops.map(shop => ({ shopId: shop.id, shopName: shop.name, proofs: (["start", "end"] as const).map(phase => ({ id: `${shop.id}-${phase}`, shiftId: id, shopId: shop.id, shopName: shop.name, phase, submitterId: "employee-a", submitterName: "员工甲", mainFileId: `${shop.id}-${phase}-v1`, extraFileIds: [], note: "当前凭证", firstSubmittedAt: NOW, editExpiresAt: NOW, updatedAt: NOW, version: 1, checkedStatus: "pending", canEdit: true, history: [] })), currentProofVersions: { start: 1, end: 1 }, recordedProofVersions: {}, proofChangedSinceReview: false, startCents: null, endCents: null, commuteDiffCents: null, status: "pending", version: 0, updatedAt: null, history: [] })), businessEntries: [] } as ReviewDetail;
}
export const formula: M4Schemas["FormulaItem"] = { id: "formula-1", version: 1, name: "标准公式", expr: "ROUND(上下班 * 提成比例 - 投流费, 2)", note: "默认", status: "active", isDefault: true, parentFormulaId: null, createdBy: null, createdByName: null, createdAt: NOW, archivedAt: null };
export const formulas: M4Schemas["FormulasListResponse"] = { items: [formula], defaultFormulaId: formula.id, events: [], supportedVariables: [{ key: "commute", aliases: ["上下班"], label: "上下班差额", unitDescription: "元" }], supportedFunctions: [{ name: "ROUND", signature: "ROUND(x, n)", description: "财务舍入" }] };
export function payroll(id = "shift-a"): PayrollDetail {
  const calculation = { commuteCents: 100000, refundCents: 0, transferCents: 0, commissionCents: 0, depositCents: 0, costCents: 0, afterSalesCents: 0, rateBp: 7000, adCents: 2000, formulaId: formula.id, formulaVersion: 1, formulaName: formula.name, formulaExpr: formula.expr, unroundedYuan: "680", amountCents: 68000, roundingMode: "ROUND_HALF_UP" };
  return { shift: shift(id), sourceHash: "source-hash-initial-123456", readyForSnapshot: true, hasSnapshot: false, stale: false, latestRevision: 0, issues: [], totalPreviewCents: 136000, totalSnapshotCents: null, shops: shops.map(shop => ({ shopId: shop.id, shopName: shop.name, reviewChecked: true, startCents: 0, endCents: 100000, commuteCents: 100000, reviewVersion: 1, attributedEntries: [], pendingBusinessCount: 0, rateBp: 7000, rateSource: "employee", adCents: 2000, adSource: "shop", formulaId: formula.id, formulaVersion: 1, formulaName: formula.name, formulaExpr: formula.expr, formulaSource: "default_formula", inputVersion: 0, shopSourceHash: `shop-source-${shop.id}`, issues: [], previewCalculation: calculation, latestSnapshot: null, stale: false })), history: [], inputHistory: [] } as PayrollDetail;
}
export const PAYROLL_MONDAY = "2026-12-07";

export function weekPayroll(id = "shift-a", date = PAYROLL_MONDAY): PayrollDetail {
  const detail = payroll(id);
  detail.shift = { ...detail.shift, date, startsAt: `${date}T06:00:00+08:00`, endsAt: `${date}T13:00:00+08:00` };
  return detail;
}

export function weekItem(detail = weekPayroll()): M4Schemas["PayrollWeekItem"] {
  const { shift, readyForSnapshot, hasSnapshot, stale, latestRevision, issues, totalPreviewCents,
    totalSnapshotCents, sourceHash, shops } = detail;
  return {
    shift, readyForSnapshot, hasSnapshot, stale, latestRevision, issues, totalPreviewCents, totalSnapshotCents,
    // The shared fixture uses a custom expression without a standard breakdown.
    sourceHash, reviewComplete: true, performanceCents: null, adCents: null,
    shopAmounts: Object.fromEntries(shops.map(s => [s.shopId, s.previewCalculation?.amountCents ?? null])),
    shopInputVersions: Object.fromEntries(shops.map(s => [s.shopId, s.inputVersion])),
  };
}

export function weekConfirmation(rows: M4Schemas["PayrollWeekItem"][]): M4Schemas["PayrollWeekConfirmation"] {
  const items = rows.map(({ shift, totalSnapshotCents, latestRevision }) => ({
    shiftId: shift.id, date: shift.date, slot: shift.slot, shopNames: shift.shopNames,
    amountCents: totalSnapshotCents!, revision: latestRevision,
  }));
  return {
    weekStart: PAYROLL_MONDAY, employeeId: rows[0].shift.employeeId, items,
    totalCents: items.reduce((sum, item) => sum + item.amountCents, 0),
    actorName: MANAGER.name, createdAt: "2026-12-14T09:00:00+08:00",
  };
}
export function statement(overrides: Partial<WageStatement> = {}): WageStatement {
  return { id: 1, employeeId: "employee-a", month: "2026-12", revision: 1, kind: "original", status: "pending", isStale: false, baseStatementId: null, amountCents: 100000, targetTotalCents: 100000, sourceHash: "monthly-source-hash-1234", paidCents: 0, remainingCents: 100000, recoveryRequired: false, version: 1, actorName: MANAGER.name, reason: "核对完成", createdAt: NOW, publishedAt: null, cancelledAt: null, snapshot: {}, payments: [], history: [], ...overrides };
}
export function wage(employeeId = "employee-a", statements = [statement()]): WageDetail {
  return { historicalCalculatedCents: 0, historicalRecordCount: 0, historicalIncompleteCount: 0, historicalFutureCount: 0, historicalCompletionStatus: "unknown", historicalPublicationStatus: "unknown", historicalPaymentStatus: "unknown", employeeId, employeeName: employeeId === "employee-a" ? "员工甲" : "员工乙", employeeStatus: "approved", month: "2026-12", shifts: [], adjustments: [], shiftCommissionCents: 100000, bonusCents: 0, deductionCents: 0, netAdjustmentCents: 0, latestTotalCents: 100000, sourceHash: "monthly-source-hash-1234", issues: [], canConfirmOrRefresh: true, latestRevision: 1, baseStatementId: null, lastPublishedTargetCents: null, proposedDiffCents: 100000, hasUnconfirmedDiff: false, pendingStatementId: statements.find(item => item.status === "pending" || item.status === "stale")?.id ?? null, pendingIsStale: statements.some(item => item.isStale), publishedTotalCents: 0, paidCents: 0, positiveRemainingCents: 100000, negativeRecoveryCents: 0, statements };
}
export function managerOverview(details = [wage(), wage("employee-b", [])]) {
  return { role: "manager", month: "2026-12", summary: { latestTotalCents: 200000, publishedTotalCents: 0, paidTotalCents: 0, positiveRemainingCents: 200000, negativeRecoveryCents: 0, pendingCount: 1, stalePendingCount: 0, unconfirmedDiffCount: 0 }, items: details.map(d => ({ ...d, shiftCount: 1, readyShiftCount: 1, missingShiftCount: 0, staleShiftCount: 0, adjustmentCount: 0, hasPublished: false, pendingStatement: d.statements.find(s => s.id === d.pendingStatementId) ?? null })) };
}
export const emptyAdjustments = { items: [], summary: { activeBonusCents: 0, activeDeductionCents: 0, netAdjustmentCents: 0, activeCount: 0, voidedCount: 0 } };
export function json(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }); }
export function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
export function queryWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, refetchOnWindowFocus: false } } });
  return { client, wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> };
}
export function commonRead(path: string): Response | undefined {
  if (path === "/api/v1/time") return json({ epochMs: Date.parse(NOW), iso8601: NOW, tz: "Asia/Shanghai" });
  if (path === "/api/v1/shops") return json({ role: "manager", items: shops });
  if (path === "/api/v1/users") return json({ items: users });
  if (path === "/api/v1/formulas") return json(formulas);
  if (path === "/api/v1/adjustments") return json(emptyAdjustments);
  if (path === "/api/v1/reviews/overview") return json({ date: TODAY, todayBeijing: TODAY, items: [{ shift: shift(), ready: false, checkedShopCount: 0, totalShopCount: 2, pendingBusinessCount: 0, confirmedBusinessCount: 0 }] });
  if (path === "/api/v1/payroll/overview") return json({ date: TODAY, todayBeijing: TODAY, draftTotalCents: 136000, readyCount: 1, missingCount: 0, staleCount: 0, items: [{ shift: shift(), readyForSnapshot: true, hasSnapshot: false, stale: false, latestRevision: 0, issues: [], totalPreviewCents: 136000, totalSnapshotCents: null, shopAmounts: { a: 68000, b: 68000 } }] });
  if (path === "/api/v1/wages") return json(managerOverview());
}

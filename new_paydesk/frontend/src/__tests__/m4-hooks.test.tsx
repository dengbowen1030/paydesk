import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { useEmployerReviewsData } from "@/features/reviews/useEmployerReviewsData";
import { useEmployerPayrollData } from "@/features/payroll/useEmployerPayrollData";
import { useEmployerFormulasData } from "@/features/formulas/useEmployerFormulasData";
import { useEmployerWagesData } from "@/features/wages/useEmployerWagesData";
import {
  commonRead, deferred, formula, json, MANAGER, NOW, PAYROLL_MONDAY, queryWrapper, review, statement, wage,
  weekConfirmation, weekItem, weekPayroll,
} from "@/test/m4Fixtures";
import { toast } from "sonner";

beforeEach(() => { setSessionUser(MANAGER); setSessionCsrfToken("csrf-m4"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); resetAllCsrfTokens(); });
function mockFetch(handler: (path: string, init: RequestInit, params: URLSearchParams) => Response | Promise<Response> | undefined) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { pathname: path, searchParams } = new URL(String(input), "http://localhost");
    const response = handler(path, init, searchParams) ?? commonRead(path);
    if (!response && path === "/api/v1/payroll/week")
      return json({ weekStart: PAYROLL_MONDAY, items: [weekItem()], history: [] });
    if (!response) throw Error(`缺少 mock ${init.method ?? "GET"} ${path}`);
    return response;
  }));
}
describe("M4 核对与算薪表单", () => {
  it("切换班次后仅恢复同一门店、同一版本的未确认金额", async () => {
    const first = review("draft-a");
    mockFetch((path) => {
      if (path.endsWith("/draft-a/review")) return json(first);
      if (path.endsWith("/draft-b/review")) return json(review("draft-b"));
    });
    const { wrapper } = queryWrapper();
    const { result } = renderHook(useEmployerReviewsData, { wrapper });
    const select = async (shift: string) => {
      act(() => result.current.setShiftId(shift));
      await waitFor(() => expect(result.current.detail.data?.shift.id).toBe(shift));
    };
    await select("draft-a");
    act(() => result.current.patch("a", { endShipped: "123.45" }));
    await select("draft-b");
    expect(result.current.drafts.a.endShipped).toBe("");
    await select("draft-a");
    expect(result.current.drafts.a).toMatchObject({ endShipped: "123.45", edited: true });
    expect(result.current.drafts.b.endShipped).toBe("");
    await select("draft-b");
    first.shops[0].currentProofVersions.end = 2;
    await select("draft-a");
    await waitFor(() => expect(result.current.drafts.a.proofVersions.end).toBe(2));
    expect(result.current.drafts.a.endShipped).toBe("");
    expect(result.current.drafts.a.edited).toBeFalsy();
  });
  it("填写乙店后保存甲店，乙店金额和原因仍保留", async () => {
    let current = review(); const writes: any[] = [];
    mockFetch((path, init) => {
      if (path.endsWith("/review")) return json(current);
      if (init.method === "PUT") { const body = JSON.parse(init.body as string); writes.push(body); current = { ...current, shops: current.shops.map(shop => shop.shopId === "a" ? { ...shop, startCents: body.startCents, endCents: body.endCents, version: 1 } : shop) }; return json(current); }
    });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerReviewsData, { wrapper });
    act(() => result.current.setShiftId("shift-a"));
    await waitFor(() => expect(result.current.drafts.b).toBeDefined());
    act(() => { result.current.patch("b", { start: "0.29", end: "999.99", reason: "乙店还在核对" }); result.current.patch("a", { start: "0", end: "1000", reason: "甲店先保存" }); });
    act(() => result.current.save("a", "draft"));
    await waitFor(() => expect(result.current.drafts.a.version).toBe(1));
    expect(writes).toHaveLength(1); expect(result.current.drafts.b).toMatchObject({ start: "0.29", end: "999.99", reason: "乙店还在核对", proofVersions: { start: 1, end: 1 } });
  });
  it("后台凭证 v2 不替换已看 v1，禁止盲提交；主动重读后才提交 v2", async () => {
    let current = review(); const writes: any[] = [];
    mockFetch((path, init) => { if (path.endsWith("/review")) return json(current); if (init.method === "PUT") { writes.push(JSON.parse(init.body as string)); return json(current); } });
    const { wrapper, client } = queryWrapper(), { result } = renderHook(useEmployerReviewsData, { wrapper });
    act(() => result.current.setShiftId("shift-a")); await waitFor(() => expect(result.current.drafts.a).toBeDefined());
    act(() => result.current.patch("a", { start: "0", end: "1000", reason: "看过旧图" }));
    current = { ...current, shops: current.shops.map(shop => shop.shopId === "a" ? { ...shop, currentProofVersions: { start: 2, end: 1 }, proofs: shop.proofs.map(proof => proof.phase === "start" ? { ...proof, mainFileId: "new-v2", version: 2 } : proof) } : shop) };
    await act(async () => { await client.invalidateQueries({ queryKey: ["m4", "review", "shift-a"] }); });
    await waitFor(() => expect(result.current.changed).toBe(true)); expect(result.current.drafts.a.proofVersions.start).toBe(1);
    expect(result.current.detail.data?.shops[0].proofs[0].mainFileId).toBe("a-start-v1");
    act(() => result.current.save("a", "confirm")); expect(writes).toHaveLength(0);
    await act(async () => { await result.current.refresh(); });
    act(() => result.current.patch("a", { start: "0", end: "1000", reason: "重新看过新图" }));
    act(() => result.current.save("a", "confirm")); await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].proofVersions).toEqual({ start: 2, end: 1 });
  });
  it("服务端旧图冲突后保留输入并要求重读，不能重复确认", async () => {
    let calls = 0;
    mockFetch((path, init) => { if (path.endsWith("/review")) return json(review()); if (init.method === "PUT") { calls++; return json({ error: { code: "REVIEW_PROOF_STALE", message: "图片已更新，请重新查看" } }, 409); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerReviewsData, { wrapper });
    act(() => result.current.setShiftId("shift-a")); await waitFor(() => expect(result.current.drafts.a).toBeDefined());
    act(() => result.current.patch("a", { start: "0", end: "1000", reason: "核对" })); act(() => result.current.save("a", "confirm"));
    await waitFor(() => expect(result.current.mutation.conflict).toBe(true));
    act(() => result.current.save("a", "confirm")); expect(calls).toBe(1); expect(result.current.drafts.a.end).toBe("1000");
  });
  it.each(["review", "payroll"] as const)("%s 主动重读 A 的晚到响应不得覆盖 B 的输入", async kind => {
    let reads = 0; const late = deferred<Response>();
    mockFetch(path => {
      if (path === `/api/v1/shifts/shift-a/${kind}`) return ++reads === 1 ? json(kind === "review" ? review() : weekPayroll()) : late.promise;
      if (path === `/api/v1/shifts/shift-b/${kind}`) return json(kind === "review" ? review("shift-b") : weekPayroll("shift-b"));
    });
    const { wrapper } = queryWrapper();
    const { result } = renderHook(() => kind === "review" ? useEmployerReviewsData() : useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    act(() => result.current.setShiftId("shift-a")); await waitFor(() => expect(result.current.detail.data).toBeDefined());
    let refreshing!: Promise<void>; act(() => { refreshing = result.current.refresh(); });
    act(() => result.current.setShiftId("shift-b")); await waitFor(() => expect(result.current.detail.data?.shift.id).toBe("shift-b"));
    act(() => { if ("drafts" in result.current) result.current.patch("a", { end: "123.45" }); else result.current.patch("a", { ad: "12.34" }); });
    await act(async () => { late.resolve(json(kind === "review" ? review() : weekPayroll())); await refreshing; });
    expect(result.current.detail.data?.shift.id).toBe("shift-b");
    if ("drafts" in result.current) expect(result.current.drafts.a.end).toBe("123.45"); else expect(result.current.inputs.a.ad).toBe("12.34");
  });
  it.each(["review", "payroll"] as const)("%s 跨页修改后重新打开不把失效的版本填进表单", async kind => {
    const pending = deferred<Response>();
    const { client, wrapper } = queryWrapper();
    const key = ["m4", kind, "shift-a"];
    client.setQueryDefaults(key, { staleTime: 60_000, gcTime: 60_000 });
    client.setQueryData(key, kind === "review" ? review() : weekPayroll());
    await client.invalidateQueries({ queryKey: key });
    mockFetch(path => path.endsWith("/" + kind) ? pending.promise : undefined);
    const { result, unmount } = renderHook(() => kind === "review" ? useEmployerReviewsData() : useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    act(() => result.current.setShiftId("shift-a"));
    await waitFor(() => expect(result.current.detail.isFetching).toBe(true));
    expect(result.current.detail.data).toBeUndefined();
    const next = kind === "review"
      ? { ...review(), shops: review().shops.map(item => ({ ...item, version: 2 })) }
      : { ...weekPayroll(), latestRevision: 2, hasSnapshot: true };
    await act(async () => pending.resolve(json(next)));
    await waitFor(() => expect(result.current.detail.data).toEqual(next));
    expect(result.current.changed).toBe(false);
    unmount();
    client.clear();
  });
  it.each(["保存参数", "整周确认", "整周确认后立即离开"])("%s成功更新月薪、经营流水、利润及关联页面缓存", async action => {
    const pending = deferred<Response>();
    let current = weekPayroll(), writes = 0;
    const saving = action === "保存参数";
    mockFetch((path, init) => {
      if (path.endsWith("/payroll")) return json(current);
      if (path === "/api/v1/payroll/week") {
        const items = [weekItem(current)];
        return json({ weekStart: PAYROLL_MONDAY, items, history: current.hasSnapshot ? [weekConfirmation(items)] : [] });
      }
      if (init.method === (saving ? "PUT" : "POST") && path.endsWith(saving ? "/inputs" : "/payroll/week/confirm")) {
        writes++;
        return pending.promise;
      }
    });
    const { wrapper, client } = queryWrapper();
    const keys = [["m4", "manager-wages", "2026-12"], ["m5", "profit"], ["m5", "ledgers"], ["audit-logs"], ["handoff"], ["schedules"]];
    for (const key of keys) {
      client.setQueryDefaults(key, { gcTime: 60_000 });
      client.setQueryData(key, {});
    }
    const { result, unmount } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    act(() => result.current.setShiftId("shift-a"));
    await waitFor(() => expect(result.current.inputs.a).toBeDefined());
    await waitFor(() => expect(result.current.week.data?.items).toHaveLength(1));
    if (saving) {
      act(() => { result.current.patch("a", { ad: "15" }); result.current.setReason("调整投流"); });
      act(() => result.current.saveInputs());
    } else act(() => result.current.confirmWeek("employee-a"));
    await waitFor(() => expect(writes).toBe(1));
    expect(keys.some(key => client.getQueryState(key)?.isInvalidated)).toBe(false);
    const leaving = action === "整周确认后立即离开";
    if (leaving) unmount();
    current = saving
      ? { ...current, shops: current.shops.map(item => ({ ...item, inputVersion: 1, adCents: item.shopId === "a" ? 1500 : item.adCents })) }
      : { ...current, hasSnapshot: true, latestRevision: 1, totalSnapshotCents: current.totalPreviewCents };
    await act(async () => pending.resolve(json(saving ? current : weekConfirmation([weekItem(current)]))));
    await waitFor(() => {
      for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    });
    if (!leaving) {
      await waitFor(() => expect(result.current.detail.data).toEqual(current));
      await waitFor(() => expect(result.current.week.data?.items).toEqual([weekItem(current)]));
      expect(result.current.week.data?.history).toHaveLength(saving ? 0 : 1);
      unmount();
    }
    client.clear();
  });
  it("展开明细时班次已更新，刷新周汇总前不能提交旧版本", async () => {
    const initial = weekPayroll();
    const updated = { ...initial, sourceHash: "source-hash-updated-123456" };
    let weekly = initial, writes = 0;
    mockFetch((path, init) => {
      if (path.endsWith("/payroll")) return json(updated);
      if (path === "/api/v1/payroll/week")
        return json({ weekStart: PAYROLL_MONDAY, items: [weekItem(weekly)], history: [] });
      if (init.method === "POST") writes++;
    });
    const { wrapper } = queryWrapper();
    const { result } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    await waitFor(() => expect(result.current.employees).toHaveLength(1));
    act(() => result.current.setShiftId("shift-a"));
    await waitFor(() => expect(result.current.outOfSync).toBe(true));
    expect(result.current.canConfirmWeek).toBe(false);
    act(() => result.current.confirmWeek("employee-a"));
    expect(writes).toBe(0);
    weekly = updated;
    await act(async () => result.current.refreshWeek());
    await waitFor(() => expect(result.current.canConfirmWeek).toBe(true));
  });
  it("后台算薪来源变化保留未保存参数，禁止按旧数据整周确认", async () => {
    let current = weekPayroll(), writes = 0;
    mockFetch((path, init) => { if (path.endsWith("/payroll")) return json(current); if (init.method === "POST") { writes++; return json(current); } });
    const { wrapper, client } = queryWrapper(), { result } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    act(() => result.current.setShiftId("shift-a")); await waitFor(() => expect(result.current.inputs.a).toBeDefined());
    await waitFor(() => expect(result.current.week.data?.items).toHaveLength(1));
    act(() => result.current.patch("a", { rate: "72.55", ad: "0.29" })); current = { ...current, sourceHash: "source-hash-updated-123456" };
    await act(async () => { await client.invalidateQueries({ queryKey: ["m4", "payroll", "shift-a"] }); });
    expect(result.current.inputs.a).toMatchObject({ rate: "72.55", ad: "0.29" }); await waitFor(() => expect(result.current.changed).toBe(true));
    act(() => result.current.confirmWeek("employee-a")); expect(writes).toBe(0);
  });
  it.each(["wait", "setup", "overflow", "ok"] as const)("整周状态为 %s 时不允许部分确认或重复写入", async status => {
    const first = { ...weekItem(), hasSnapshot: true, latestRevision: 1, totalSnapshotCents: 136000 };
    const last = weekItem(weekPayroll("sunday", "2026-12-13"));
    if (status === "ok") {
      last.hasSnapshot = true;
      last.latestRevision = 2;
      last.totalSnapshotCents = last.totalPreviewCents;
    } else if (status === "overflow") {
      last.totalPreviewCents = Number.MAX_SAFE_INTEGER;
    } else {
      last.reviewComplete = status === "setup";
      last.readyForSnapshot = false;
      last.totalPreviewCents = null;
    }
    let writes = 0;
    mockFetch((path, init) => {
      if (path === "/api/v1/payroll/week") return json({ weekStart: PAYROLL_MONDAY, items: [first, last], history: [] });
      if (init.method === "POST") writes++;
    });
    const { wrapper } = queryWrapper(), { result } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    await waitFor(() => expect(result.current.employees[0]).toMatchObject({
      status, amount: status === "ok" ? 272000 : null, canConfirm: false,
    }));
    act(() => result.current.confirmWeek("employee-a"));
    expect(writes).toBe(0);
  });
  it("自定义公式保留服务端负工资，不从工资倒推出业绩、提成或投流费", async () => {
    const custom = { ...weekItem(), totalPreviewCents: -1 };
    mockFetch(path => path === "/api/v1/payroll/week"
      ? json({ weekStart: PAYROLL_MONDAY, items: [custom], history: [] }) : undefined);
    const { wrapper } = queryWrapper(), { result } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    await waitFor(() => expect(result.current.employees[0]).toMatchObject({
      amount: -1, performance: null, ad: null, commission: null, canConfirm: true,
    }));
  });
  it("上一周迟到的列表不能覆盖下一周，确认请求只携带当前周的班次", async () => {
    const late = deferred<Response>(), next = "2026-12-14", calls: unknown[] = [];
    const current = weekItem(weekPayroll("next-week", next));
    mockFetch((path, init, params) => {
      if (path === "/api/v1/payroll/week") return params.get("weekStart") === PAYROLL_MONDAY
        ? late.promise : json({ weekStart: next, items: [current], history: [] });
      if (path === "/api/v1/payroll/week/confirm") {
        calls.push(JSON.parse(init.body as string));
        return json({ error: { code: "VERSION_CONFLICT", message: "班次已变动" } }, 409);
      }
    });
    const { wrapper } = queryWrapper(), { result } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    await waitFor(() => expect(result.current.week.isFetching).toBe(true));
    act(() => result.current.setDate(next));
    await waitFor(() => expect(result.current.week.data?.weekStart).toBe(next));
    await act(async () => late.resolve(json({ weekStart: PAYROLL_MONDAY, items: [weekItem()], history: [] })));
    expect(result.current.week.data?.items).toEqual([current]);
    act(() => result.current.confirmWeek("employee-a"));
    await waitFor(() => expect(result.current.weekMutation.conflict).toBe(true));
    act(() => result.current.confirmWeek("employee-a"));
    expect(calls).toMatchObject([{ weekStart: next, employeeId: "employee-a", items: [{ shiftId: "next-week" }] }]);
    expect(result.current.week.data?.items[0].hasSnapshot).toBe(false);
  });
  it("整周确认超时后重试复用原始请求号和原班次版本", async () => {
    const calls: { body: string; requestId: string | null }[] = [];
    const confirmed = { ...weekItem(), hasSnapshot: true, latestRevision: 1, totalSnapshotCents: 136000 };
    const resultDoc = weekConfirmation([confirmed]);
    mockFetch((path, init) => {
      if (path === "/api/v1/payroll/week" && calls.length === 2)
        return json({ weekStart: PAYROLL_MONDAY, items: [confirmed], history: [resultDoc] });
      if (path === "/api/v1/payroll/week/confirm") {
        calls.push({ body: init.body as string, requestId: new Headers(init.headers).get("X-Request-Id") });
        return calls.length === 1 ? json({ error: { code: "INTERNAL_ERROR", message: "超时" } }, 504) : json(resultDoc);
      }
    });
    const { wrapper } = queryWrapper(), { result } = renderHook(() => useEmployerPayrollData(PAYROLL_MONDAY), { wrapper });
    await waitFor(() => expect(result.current.week.data?.items).toHaveLength(1));
    act(() => result.current.confirmWeek("employee-a"));
    await waitFor(() => expect(result.current.weekMutation.retryable).toBe(true));
    act(() => result.current.weekMutation.retry());
    await waitFor(() => expect(result.current.week.data?.history).toEqual([resultDoc]));
    expect(calls).toHaveLength(2);
    expect(calls[0].requestId).toBeTruthy();
    expect(calls[1]).toEqual(calls[0]);
  });
});
describe("M4 公式与月结", () => {
  it("公式防抖只采用最新请求，旧响应不能覆盖新预览", async () => {
    const first = deferred<Response>(), second = deferred<Response>(); let evaluations = 0;
    mockFetch(path => { if (path.endsWith("/evaluate")) return ++evaluations === 1 ? first.promise : second.promise; });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerFormulasData, { wrapper });
    act(() => result.current.open(formula)); await waitFor(() => expect(evaluations).toBe(1));
    act(() => result.current.patch({ expr: "上下班 - 1", name: "持续输入不丢" })); await waitFor(() => expect(evaluations).toBe(2));
    await act(async () => { second.resolve(json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: "-1", amountCents: -100 })); });
    await waitFor(() => expect(result.current.preview?.amountCents).toBe(-100));
    await act(async () => { first.resolve(json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: "999", amountCents: 99900 })); });
    expect(result.current.preview?.amountCents).toBe(-100); expect(result.current.draft.name).toBe("持续输入不丢");
  });
  it("stale 禁公布；刷新携带来源和旧待公布版本，归零明确提示仅撤销", async () => {
    const current = wage("employee-a", [statement({ status: "stale", isStale: true, version: 8 })]); const writes: { path: string; body: any }[] = [];
    const info = vi.spyOn(toast, "info");
    mockFetch((path, init) => { if (path.includes("/employees/")) return json(current); if (init.method === "POST") { writes.push({ path, body: JSON.parse(init.body as string) }); return json({ outcome: "cancelled_zero_difference", cancelledStatementId: 1, statement: null, detail: wage("employee-a", []) }); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerWagesData, { wrapper });
    act(() => result.current.setEmployeeId("employee-a")); await waitFor(() => expect(result.current.detail.data).toBeDefined());
    act(() => result.current.setAction({ kind: "publish", statement: current.statements[0] })); act(() => result.current.confirmAction("不该公布")); expect(writes).toHaveLength(0);
    act(() => result.current.setAction({ kind: "confirm" })); act(() => result.current.confirmAction("刷新来源")); await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].body).toMatchObject({ expectedPendingId: 1, expectedPendingVersion: 8, sourceHash: current.sourceHash, latestRevision: 1 });
    await waitFor(() => expect(info).toHaveBeenCalledWith(expect.stringContaining("未新增工资单")));
  });
  it("发放拒绝超额与未来日期，合法分次发放使用正确分值与版本", async () => {
    const published = statement({ status: "published", publishedAt: NOW, paidCents: 99000, remainingCents: 1000, version: 4 }); const current = wage("employee-a", [published]); const writes: any[] = [];
    mockFetch((path, init) => { if (path.includes("/employees/")) return json(current); if (init.method === "POST") { writes.push(JSON.parse(init.body as string)); return json({ statement: published, detail: current }); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerWagesData, { wrapper });
    act(() => result.current.setEmployeeId("employee-a")); await waitFor(() => expect(result.current.detail.data).toBeDefined());
    act(() => result.current.openPayment(published)); act(() => result.current.patchPayment({ amount: "10.01", reason: "付款" })); act(() => result.current.pay()); expect(writes).toHaveLength(0);
    act(() => result.current.patchPayment({ amount: "0.29", paidOn: "2099-01-01" })); act(() => result.current.pay()); expect(writes).toHaveLength(0);
    act(() => result.current.patchPayment({ paidOn: "2026-12-01" })); act(() => result.current.pay()); await waitFor(() => expect(writes).toHaveLength(1)); expect(writes[0]).toMatchObject({ amountCents: 29, version: 4 });
  });
  it("提交时切员工与月份，旧响应不能打开或填写另一人的付款表单", async () => {
    const published = statement({ status: "published", publishedAt: NOW }), pending = deferred<Response>(); let writes = 0;
    mockFetch((path, init) => { if (path.includes("/employees/")) return json(wage(path.endsWith("employee-a") ? "employee-a" : "employee-b", [published])); if (init.method === "POST") { writes++; return pending.promise; } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerWagesData, { wrapper });
    act(() => result.current.setEmployeeId("employee-a")); await waitFor(() => expect(result.current.detail.data).toBeDefined());
    act(() => result.current.openPayment(published)); act(() => result.current.patchPayment({ amount: "1.23", reason: "员工甲付款", paidOn: "2026-12-01" })); act(() => result.current.pay());
    await waitFor(() => expect(writes).toBe(1)); act(() => { result.current.setMonth("2026-11"); result.current.setEmployeeId("employee-b"); });
    await waitFor(() => expect(result.current.detail.data?.employeeId).toBe("employee-b"));
    await act(async () => { pending.resolve(json({ statement: published, detail: wage() })); });
    expect(result.current.paymentStatement).toBeNull(); expect(result.current.payment.amount).toBe(""); expect(result.current.detail.data?.employeeId).toBe("employee-b");
  });
});

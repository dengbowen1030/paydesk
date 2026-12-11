import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { useEmployerReviewsData } from "@/features/reviews/useEmployerReviewsData";
import { useEmployerPayrollData } from "@/features/payroll/useEmployerPayrollData";
import { useEmployerFormulasData } from "@/features/formulas/useEmployerFormulasData";
import { useEmployerWagesData } from "@/features/wages/useEmployerWagesData";
import { commonRead, deferred, formula, json, MANAGER, NOW, payroll, queryWrapper, review, statement, wage } from "@/test/m4Fixtures";
import { toast } from "sonner";

beforeEach(() => { setSessionUser(MANAGER); setSessionCsrfToken("csrf-m4"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); resetAllCsrfTokens(); });
function mockFetch(handler: (path: string, init: RequestInit) => Response | Promise<Response> | undefined) {
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), "http://localhost").pathname;
    const response = handler(path, init) ?? commonRead(path);
    if (!response) throw Error(`缺少 mock ${init.method ?? "GET"} ${path}`);
    return response;
  }));
}
describe("M4 核对与算薪表单", () => {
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
      if (path === `/api/v1/shifts/shift-a/${kind}`) return ++reads === 1 ? json(kind === "review" ? review() : payroll()) : late.promise;
      if (path === `/api/v1/shifts/shift-b/${kind}`) return json(kind === "review" ? review("shift-b") : payroll("shift-b"));
    });
    const { wrapper } = queryWrapper();
    const { result } = renderHook(() => kind === "review" ? useEmployerReviewsData() : useEmployerPayrollData(), { wrapper });
    act(() => result.current.setShiftId("shift-a")); await waitFor(() => expect(result.current.detail.data).toBeDefined());
    let refreshing!: Promise<void>; act(() => { refreshing = result.current.refresh(); });
    act(() => result.current.setShiftId("shift-b")); await waitFor(() => expect(result.current.detail.data?.shift.id).toBe("shift-b"));
    act(() => { if ("drafts" in result.current) result.current.patch("a", { end: "123.45" }); else result.current.patch("a", { ad: "12.34" }); });
    await act(async () => { late.resolve(json(kind === "review" ? review() : payroll())); await refreshing; });
    expect(result.current.detail.data?.shift.id).toBe("shift-b");
    if ("drafts" in result.current) expect(result.current.drafts.a.end).toBe("123.45"); else expect(result.current.inputs.a.ad).toBe("12.34");
  });
  it("后台算薪来源变化保留未保存参数，必须重新读取后冻结", async () => {
    let current = payroll(); let snapshots = 0;
    mockFetch((path, init) => { if (path.endsWith("/payroll")) return json(current); if (init.method === "POST") { snapshots++; return json(current); } });
    const { wrapper, client } = queryWrapper(), { result } = renderHook(useEmployerPayrollData, { wrapper });
    act(() => result.current.setShiftId("shift-a")); await waitFor(() => expect(result.current.inputs.a).toBeDefined());
    act(() => result.current.patch("a", { rate: "72.55", ad: "0.29" })); current = { ...current, sourceHash: "source-hash-updated-123456" };
    await act(async () => { await client.invalidateQueries({ queryKey: ["m4", "payroll", "shift-a"] }); });
    expect(result.current.inputs.a).toMatchObject({ rate: "72.55", ad: "0.29" }); await waitFor(() => expect(result.current.changed).toBe(true));
    act(() => result.current.freeze("不应提交")); expect(snapshots).toBe(0);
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

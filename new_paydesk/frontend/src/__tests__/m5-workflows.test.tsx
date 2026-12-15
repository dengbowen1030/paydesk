import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiClientError, resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { assertM5Money, m5Api, type M5 } from "@/api/m5";
import { cents, sumCents } from "@/features/finance/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";
import { useEmployerDailyLedgersData } from "@/features/daily-ledgers/useEmployerDailyLedgersData";
import { useEmployerImportData, parseLegacyModules } from "@/features/import/useEmployerImportData";
import { useEmployerBackupsData } from "@/features/backups/useEmployerBackupsData";
import { useEmployerAdjustmentsData } from "@/features/adjustments/useEmployerAdjustmentsData";
import type { Adjustment } from "@/api/m4";
import { EmployerProfitReportsPage } from "@/pages/employer/EmployerProfitReportsPage";
import { EmployerImportPage } from "@/pages/employer/EmployerImportPage";
import { EmployerBackupsPage } from "@/pages/employer/EmployerBackupsPage";
import { LedgerCalendar } from "@/components/finance/LedgerCalendar";
import { commonRead, deferred, json, MANAGER, queryWrapper } from "@/test/m4Fixtures";
import { backups, ledger, legacyShift, preview, profit, restorePreview } from "@/test/m5Fixtures";

const chartData = vi.hoisted(() => vi.fn());
vi.mock("@/components/finance/FinanceChart", () => ({ FinanceChart: (props: { title: string; series: unknown }) => { chartData(props); return <div role="img" aria-label={props.title} />; } }));
beforeEach(() => { setSessionUser(MANAGER); setSessionCsrfToken("m5-csrf"); chartData.mockClear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); resetAllCsrfTokens(); });
function mockFetch(handler: (path: string, init: RequestInit) => Response | Promise<Response> | undefined = () => undefined) {
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), "http://localhost").pathname;
    const response = handler(path, init) ?? commonRead(path);
    if (response) return response;
    if (path === "/api/v1/daily-ledgers") return json({ items: [], missingDays: [], warnings: [] });
    if (path === "/api/v1/schedules") return json({ role: "manager", items: [] });
    if (path === "/api/v1/imports") return json({ items: [] });
    if (path === "/api/v1/manual-shifts") return json({ items: [], total: 0 });
    if (path === "/api/v1/imports/batch-1") return json(preview);
    if (path.endsWith("/reconciliation")) return json({ importId: "batch-1", status: "not_run", comparedShifts: 0, comparedEmployeeMonths: 0, comparedShopMonths: 0, differenceCount: 0, message: "尚未执行对账", details: [] });
    if (path === "/api/v1/backups") return json(backups);
    if (path === "/api/v1/profit-reports") return json(profit);
    if (path === "/api/v1/month-fees") return json({ items: [], totalCents: 0 });
    throw new Error(`缺少mock ${path}`);
  });
  vi.stubGlobal("fetch", fetch); return fetch;
}

describe("M5 金额、文件与提交保护", () => {
  it("精确换分、负数及汇总边界；空白多格不变成0", () => {
    expect(cents("0.29")).toBe(29); expect(cents("-1.13", "金额", true)).toBe(-113);
    expect(() => cents("0.291")).toThrow(); expect(() => sumCents([Number.MAX_SAFE_INTEGER, 1])).toThrow();
    const modules: Parameters<typeof parseLegacyModules>[0] = { commuteStart: [], commuteEnd: [], refund: [], transfer: [], commission: [], deposit: [], cost: [], afterSales: [] };
    modules.refund = [{ value: "0", checked: false }, { value: "0.29", checked: true }];
    expect(parseLegacyModules(modules)).toMatchObject({ commuteStart: [], commuteEnd: [], refund: [0, 29] });
    modules.refund[0].value = ""; expect(() => parseLegacyModules(modules)).toThrow();
    expect(() => assertM5Money({ netProfitCents: Number.MAX_SAFE_INTEGER + 1 })).toThrow(/安全整数/);
    expect(() => assertM5Money({ usedPercent: 75.52, raw: { amount: 0.29 }, netProfitCents: null })).not.toThrow();
  });
  it("Blob下载携带CSRF，ZIP上传保留原始文件且不JSON化", async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(new Uint8Array([80, 75, 3, 4]))); vi.stubGlobal("fetch", fetch);
    const blob = await m5Api.downloadBackup("job-a"); expect(blob.size).toBe(4);
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ method: "POST", headers: { "X-CSRF-Token": "m5-csrf" }, credentials: "include" });
    const file = new File(["zip-content"], "backup.zip", { type: "application/zip" });
    fetch.mockImplementationOnce(async () => json(restorePreview)); await m5Api.previewRestore(file, "restore-request");
    expect(fetch.mock.calls[1]?.[1]).toMatchObject({ body: file, headers: { "Content-Type": "application/zip", "X-CSRF-Token": "m5-csrf", "X-Request-Id": "restore-request" } });
  });
  it("下载响应晚到时账号已切换，不交付旧账号Blob", async () => {
    const pending = deferred<Response>(); vi.stubGlobal("fetch", vi.fn(() => pending.promise));
    const task = apiRequest<Blob>("/api/v1/imports/source/original", { method: "POST", responseType: "blob" });
    setSessionUser({ ...MANAGER, id: "manager-new" }); pending.resolve(new Response("private-file"));
    await expect(task).rejects.toThrow(/账号|身份|切换/);
  });
  it("500重试复用原requestId和冻结内容，双击不新增请求", async () => {
    const { wrapper } = queryWrapper(), { result } = renderHook(() => useM5Mutation("finance"), { wrapper });
    const seen: string[] = [], body = { version: 3, amountCents: 29 }; let attempts = 0;
    const action = vi.fn(async (id: string) => { seen.push(id); if (++attempts === 1) throw new ApiClientError({ status: 500, code: "INTERNAL_ERROR", message: "暂不可用" }); return body; });
    await act(async () => { await result.current.run(action, "保存"); }); expect(result.current.retryable).toBe(true);
    await act(async () => { result.current.retry(); }); await waitFor(() => expect(result.current.retryable).toBe(false));
    expect(seen[1]).toBe(seen[0]);
    const pending = deferred<boolean>(), delayed = vi.fn(() => pending.promise);
    let task!: Promise<void>; act(() => { task = result.current.run(delayed, "成功"); void result.current.run(delayed, "重复"); });
    expect(delayed).toHaveBeenCalledTimes(1); await act(async () => { pending.resolve(true); await task; });
  });
});

describe("M5 核心表单与未知历史状态", () => {
  it("离开流水页后完成保存仍刷新首页与工资，不把结果回填到其他页面", async () => {
    const { wrapper, client } = queryWrapper();
    const invalidate = vi.spyOn(client,"invalidateQueries");
    const { result, unmount } = renderHook(() => useM5Mutation("ledger-save"), { wrapper });
    const deferredSave = deferred<boolean>(), done = vi.fn();
    let task!: Promise<void>;
    act(() => { task = result.current.run(() => deferredSave.promise, "已录入", done); });
    unmount();
    await act(async () => { deferredSave.resolve(true); await task; });
    expect(done).not.toHaveBeenCalled();
    for (const key of ["m4","m5","audit-logs"]) expect(invalidate).toHaveBeenCalledWith({ queryKey:[key] });
  });
  it("导入奖惩允许显式历史修订，先确认再提交版本和原因", async () => {
    const item = { id: "adjustment-old", shopId: "a", employeeId: "employee-a", date: "2026-11-20", type: "临时奖惩", nature: "deduction", amountCents: 100, note: "旧账", version: 3, voided: false, isHistorical: true, legacyLocked: true } as Adjustment;
    const writes: Record<string, unknown>[] = [];
    mockFetch((path, init) => { if (path.endsWith("/adjustment-old") && init.method === "PATCH") { writes.push(JSON.parse(String(init.body))); return json({ adjustment: item }); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerAdjustmentsData, { wrapper });
    act(() => result.current.open(item)); expect(result.current.draft?.historical).toBe(true);
    act(() => result.current.patch({ amount: "0.29", reason: "更正原奖惩输入" })); act(() => result.current.save());
    expect(result.current.historicalConfirm).toBe(true); expect(writes).toHaveLength(0);
    act(() => result.current.save(true)); await waitFor(() => expect(writes).toHaveLength(1)); expect(writes[0]).toMatchObject({ amountCents: 29, version: 3, reason: "更正原奖惩输入" });
  });
  it("新流水0.29精确提交，新增不携带版本字段且输入不被重绘清空", async () => {
    const writes: Record<string, unknown>[] = [];
    mockFetch((path, init) => { if (path === "/api/v1/daily-ledgers" && init.method === "POST") { writes.push(JSON.parse(String(init.body))); return json({ ledger }); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerDailyLedgersData, { wrapper });
    act(() => result.current.open()); act(() => result.current.patch({ shopId: "a", revenueCents: "0.29", adSpendCents: "0", reason: "核对后录入" }));
    expect(result.current.draft?.revenueCents).toBe("0.29"); act(() => result.current.save());
    await waitFor(() => expect(writes).toHaveLength(1)); expect(writes[0]).toMatchObject({ revenueCents: 29, shopId: "a", reason: "核对后录入" }); expect(writes[0]).not.toHaveProperty("version");
  });
  it("历史流水保存先确认，再带原版本与原因PATCH", async () => {
    const writes: Record<string, unknown>[] = [];
    mockFetch((path, init) => { if (path.endsWith("/ledger-1") && init.method === "PATCH") { writes.push(JSON.parse(String(init.body))); return json({ ledger }); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerDailyLedgersData, { wrapper });
    act(() => result.current.open({ ...ledger, isHistorical: true, legacyLocked: true, version: 7 }));
    act(() => result.current.patch({ revenueCents: "1.29", reason: "修订旧账输入" })); act(() => result.current.save());
    expect(result.current.historicalConfirm).toBe(true); expect(writes).toHaveLength(0);
    act(() => result.current.save(true)); await waitFor(() => expect(writes).toHaveLength(1)); expect(writes[0]).toMatchObject({ version: 7, revenueCents: 129, reason: "修订旧账输入" });
  });
  it("导入上传只预览，修改映射后显式确认，重复记录默认跳过", async () => {
    const commits: M5["CommitImportRequest"][] = [];
    mockFetch((path, init) => {
      if (path.endsWith("/preview")) return json(preview);
      if (path.endsWith("/commit")) { commits.push(JSON.parse(String(init.body))); return json({ batch: { ...preview.batch, status: "committed" }, importedCount: 0, revisedCount: 0, skippedCount: 1, duplicate: true, accounts: [], warnings: [] }); }
    });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerImportData, { wrapper });
    act(() => result.current.setFile(new File(["{}"], "old.json", { type: "application/json" })));
    act(() => result.current.prepare()); await waitFor(() => expect(result.current.preview?.batch.id).toBe("batch-1"));
    expect(commits).toHaveLength(0); expect(result.current.shopMappings[0].targetId).toBe("a");
    act(() => { result.current.updateMapping("employees", 0, { targetId: null, name: "历史员工甲" }); result.current.setCommitReason("核对同份旧备份"); });
    act(() => result.current.commit()); await waitFor(() => expect(commits).toHaveLength(1));
    expect(commits[0].employees[0]).toMatchObject({ targetId: null, name: "历史员工甲" }); expect(commits[0].conflicts?.[0]).toMatchObject({ action: "skip", version: 3 });
  });
  it("无原档也能补录，空白与零值分别保存，不生成付款操作", async () => {
    const writes: Record<string, unknown>[] = [];
    const fetch = mockFetch((path, init) => { if (path === "/api/v1/manual-shifts" && init.method === "POST") { writes.push(JSON.parse(String(init.body))); return json({ shift: legacyShift }); } });
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerImportData, { wrapper });
    await act(async () => { await result.current.openShift(); });
    act(() => { result.current.patchDraft({ shopId: "a", employeeId: "employee-a", reason: "手工补录" }); });
    act(() => result.current.addCell("refund")); act(() => result.current.updateCell("refund", 0, { value: "0", checked: true })); act(() => result.current.saveShift());
    await waitFor(() => expect(writes).toHaveLength(1)); expect(writes[0]).toMatchObject({ importId: null, modules: { commuteStart: [], refund: [0] }, checkedModules: { refund: [true] } }); expect(writes[0]).not.toHaveProperty("version");
    expect(fetch.mock.calls.some(call => String(call[0]).includes("payments"))).toBe(false);
  });
  it("日历区分已录0与未录入日期", () => {
    render(<LedgerCalendar month="2026-12" items={[{ ...ledger, revenueCents: 0 }]} missing={[{ shopId: "a", shopName: "甲店", date: "2026-12-02", state: "not_recorded", referenceCostCents: 0, referenceRefundCents: 0, referenceTransferCents: 0 }]} selected="2026-12-01" onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: "2026-12-01 已录1店" })).toBeInTheDocument(); expect(screen.getByRole("button", { name: "2026-12-02 未录入" })).toBeInTheDocument();
  });
  it("净利润null显示未齐，五张图保留缺值，旧对账值独立标注", async () => {
    const withPeriod = { ...profit, periods: [{ ...profit.totals, period: "2026-12-01" }] };
    mockFetch(path => path === "/api/v1/profit-reports" ? json(withPeriod) : undefined);
    render(<EmployerProfitReportsPage />, { wrapper: queryWrapper().wrapper });
    expect(await screen.findByText("数据未齐，暂不形成完整净利润")).toBeInTheDocument(); expect(screen.getByText("旧程序计算值（仅同份备份对账）")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "营收与净利" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "计算口径" }));
    fireEvent.click(screen.getByRole("button", { name: "查看分项图表" }));
    await waitFor(() => expect(screen.getAllByRole("img")).toHaveLength(5));
    const profitOption = chartData.mock.calls.map(call => call[0]).find(option => option.series?.[0]?.name === "净利润");
    expect(profitOption.series[0].data).toEqual([null]);
  });
  it("历史空白未来班次仅显示计算值，明确完成与付款未知", async () => {
    mockFetch(path => path === "/api/v1/manual-shifts" ? json({ items: [legacyShift], total: 1 }) : undefined);
    render(<EmployerImportPage />, { wrapper: queryWrapper().wrapper });
    expect(await screen.findByText("空白输入")).toBeInTheDocument(); expect(screen.getByText("未来班次")).toBeInTheDocument(); expect(screen.getByText("完成状态未知")).toBeInTheDocument(); expect(screen.getByText("上方为旧口径计算值；公布和付款状态未知。")).toBeInTheDocument();
  });
  it("恢复ZIP只预检不自动apply，异地未配置如实展示", async () => {
    const fetch = mockFetch(path => path.endsWith("/restore/preview") ? json(restorePreview) : undefined);
    render(<EmployerBackupsPage />, { wrapper: queryWrapper().wrapper });
    expect(await screen.findByText("未配置")).toBeInTheDocument();
    expect(screen.getByText("当前仅在本地保留备份")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "上传 ZIP 预检" }));
    fireEvent.change(screen.getByLabelText("完整 ZIP 恢复包"), { target: { files: [new File(["zip"], "restore.zip", { type: "application/zip" })] } });
    fireEvent.click(screen.getByRole("button", { name: "开始预检" })); expect(await screen.findByText("预检通过")).toBeInTheDocument();
    expect(fetch.mock.calls.filter(call => String(call[0]).endsWith("/apply"))).toHaveLength(0);
  });
  it("未通过恢复校验时不能请求apply", async () => {
    const fetch = mockFetch(path => path.endsWith("/restore/preview") ? json({ ...restorePreview, status: "invalid", canApply: false }) : undefined);
    const { wrapper } = queryWrapper(), { result } = renderHook(useEmployerBackupsData, { wrapper });
    act(() => result.current.setFile(new File(["bad"], "bad.zip"))); act(() => result.current.prepareRestore()); await waitFor(() => expect(result.current.preview?.status).toBe("invalid"));
    act(() => result.current.restore("不应恢复")); expect(fetch.mock.calls.filter(call => String(call[0]).endsWith("/apply"))).toHaveLength(0);
  });
});

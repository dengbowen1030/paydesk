import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { apiRequest, resetAllCsrfTokens } from "@/api/client";
import { commonRead, deferred, emptyAdjustments, formula, json, MANAGER, NOW, payroll, review, statement, users, wage } from "@/test/m4Fixtures";

let currentUser = { ...MANAGER } as { id: string; name: string; role: "manager" | "employee"; status: "approved"; version: number; createdAt: string };
beforeEach(() => { resetAllCsrfTokens(); currentUser = { ...MANAGER }; window.innerWidth = 1440; });
afterEach(() => { cleanup(); resetAllCsrfTokens(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });
function install(route: string, handler: (path: string, init: RequestInit) => Response | Promise<Response> | undefined = () => undefined) {
  window.history.replaceState({}, "", route);
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), "http://localhost").pathname;
    const custom = handler(path, init); if (custom) return custom;
    if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
    if (path === "/api/v1/auth/me") return json({ user: currentUser, csrfToken: `csrf-${currentUser.id}` });
    if (path.endsWith("/review")) return json(review());
    if (path.endsWith("/payroll")) return json(payroll());
    if (path.includes("/employees/")) return json(wage());
    if (path === "/api/v1/schedules") return json({ role: currentUser.role, items: [] });
    if (path === "/api/v1/grab-plans") return json({ role: currentUser.role, serverNowEpochMs: Date.parse(NOW), items: [] });
    if (path === "/api/v1/shift-changes") return json({ role: currentUser.role, items: [], colleagues: [], myEligibleShifts: [] });
    const common = commonRead(path); if (common) return common;
    throw Error(`缺少 mock ${init.method ?? "GET"} ${path}`);
  }));
}
async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
describe("M4 六页交互", () => {
  it("核对页金额持续输入不丢，提交精确分值与看到的图片版本", async () => {
    const writes: any[] = [];
    install("/employer/reviews", (_path, init) => { if (init.method === "PUT") { writes.push(JSON.parse(init.body as string)); return json(review()); } });
    render(<App />); fireEvent.click(await screen.findByRole("button", { name: /员工甲 · 早班/ }));
    const input = await screen.findByLabelText("甲店上班金额（元）");
    fireEvent.change(input, { target: { value: "0.2" } }); fireEvent.change(input, { target: { value: "0.29" } });
    fireEvent.change(screen.getByLabelText("甲店下班金额（元）"), { target: { value: "1000.01" } });
    fireEvent.change(screen.getAllByLabelText("操作原因")[0], { target: { value: "对照原图核对" } });
    expect(input).toHaveValue("0.29");
    fireEvent.click(screen.getAllByRole("button", { name: "确认该店核对" })[0]);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ action: "confirm", startCents: 29, endCents: 100001, proofVersions: { start: 1, end: 1 }, version: 0 });
  });
  it("公式页可新建和在线试算，默认公式归档按钮禁用", async () => {
    const saves: any[] = [], evaluations: any[] = [];
    install("/employer/formulas", (path, init) => {
      if (path.endsWith("/evaluate")) { evaluations.push(JSON.parse(init.body as string)); return json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: "-1.13", amountCents: -113 }); }
      if (path === "/api/v1/formulas" && init.method === "POST") { saves.push(JSON.parse(init.body as string)); return json({ formula: { ...formula, id: "formula-2", version: 2 }, defaultFormulaId: formula.id }, 201); }
    });
    render(<App />); expect(await screen.findByRole("button", { name: "归档" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "新建公式" }));
    fireEvent.change(screen.getByLabelText("公式名称"), { target: { value: "负数检查" } });
    fireEvent.change(screen.getByLabelText("公式表达式"), { target: { value: "-1.13" } });
    fireEvent.change(screen.getByLabelText("操作原因"), { target: { value: "创建新版本" } });
    expect(await screen.findByText("结果为负工资，请检查公式和输入。")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存新版本" })); await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].expr).toBe("-1.13"); expect(evaluations[0].variables.rateBp).toBe(7000);
  });
  it("算薪页保存覆盖参数后以最新来源版本冻结，不在前端计算公式", async () => {
    let current = payroll(); const writes: { path: string; body: any }[] = [];
    install("/employer/payroll", (path, init) => {
      if (path.endsWith("/payroll")) return json(current);
      if (path.endsWith("/inputs") || path.endsWith("/snapshots")) {
        const body = JSON.parse(init.body as string); writes.push({ path, body });
        if (path.endsWith("/inputs")) current = { ...current, sourceHash: "saved-source-hash-123456", shops: current.shops.map(shop => { const item = body.items.find((row: any) => row.shopId === shop.shopId); return { ...shop, inputVersion: 1, rateBp: item.rateBp, adCents: item.adCents }; }) };
        return json(current);
      }
    });
    render(<App />); fireEvent.click(await screen.findByRole("button", { name: /员工甲 · 早班/ }));
    fireEvent.change(await screen.findByLabelText("甲店投流费（元）"), { target: { value: "0.29" } });
    fireEvent.change(screen.getByLabelText("甲店提成（%）"), { target: { value: "72.55" } });
    fireEvent.change(screen.getByLabelText("操作原因"), { target: { value: "调整甲店" } });
    expect(screen.getByRole("button", { name: "冻结本班工资快照" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "保存各店参数并更新预览" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "冻结本班工资快照" })).toBeEnabled());
    expect(writes[0].body.items[0]).toMatchObject({ adCents: 29, rateBp: 7255, version: 0 });
    fireEvent.click(screen.getByRole("button", { name: "冻结本班工资快照" }));
    fireEvent.change(screen.getByLabelText("操作原因（必填）"), { target: { value: "预览确认" } });
    fireEvent.click(screen.getByRole("button", { name: "确认执行" })); await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1].body).toMatchObject({ sourceHash: current.sourceHash, latestRevision: 0, shopInputVersions: { a: 1, b: 1 } });
  });
  it("奖惩页可新增，编辑选择器不允许选择店长或停用员工", async () => {
    const writes: any[] = [];
    install("/employer/adjustments", (path, init) => {
      if (path === "/api/v1/users") return json({ items: [...users, MANAGER, { ...users[0], id: "disabled-user", name: "停用员工", status: "disabled" }] });
      if (path === "/api/v1/adjustments" && init.method === "POST") { writes.push(JSON.parse(init.body as string)); return json({ adjustment: {} }, 201); }
      if (path === "/api/v1/adjustments") return json(emptyAdjustments);
    });
    render(<App />); fireEvent.click(await screen.findByRole("button", { name: "新增奖惩" }));
    await choose("归属门店", "甲店");
    fireEvent.click(screen.getByRole("combobox", { name: "归属员工" }));
    expect(screen.queryByRole("option", { name: MANAGER.name })).not.toBeInTheDocument(); expect(screen.queryByRole("option", { name: "停用员工" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("option", { name: "员工甲" }));
    fireEvent.change(screen.getByLabelText("奖惩金额（元）"), { target: { value: "0.29" } });
    fireEvent.change(screen.getByLabelText("操作原因"), { target: { value: "全勤加奖" } });
    fireEvent.click(screen.getByRole("button", { name: "保存奖惩" })); await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ amountCents: 29, employeeId: "employee-a", shopId: "a", nature: "bonus" });
  });
  it("店长工资页 stale 单禁止公布，仍可刷新待公布单", async () => {
    const stale = statement({ isStale: true, status: "stale" });
    install("/employer/wages", path => path.includes("/employees/") ? json(wage("employee-a", [stale])) : undefined);
    render(<App />); fireEvent.click(await screen.findByRole("button", { name: /员工甲 最新应发/ }));
    expect(await screen.findByRole("button", { name: "公布本单" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "刷新待公布单" })).toBeEnabled();
    expect(screen.getByText(/待公布单已过期，禁止公布/)).toBeInTheDocument();
  });
  it("员工工资只投影三项公开字段，即使响应混入额外敏感字段也不呈现", async () => {
    currentUser = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" };
    const paths: string[] = [];
    install("/employee/wages", path => { paths.push(path); if (path === "/api/v1/wages") return json({ role: "employee", items: [{ month: "2026-12", totalAmountCents: 100000, lastPublishedAt: NOW, formulaExpr: "秘密公式", rateBp: 7000, payments: [{ note: "秘密支付" }], adjustments: [{ note: "秘密奖惩" }] }] }); });
    render(<App />); expect((await screen.findAllByText("¥1,000.00"))[0]).toBeInTheDocument();
    expect(screen.queryByText(/秘密/)).not.toBeInTheDocument(); expect(paths.some(path => path.includes("/employees/") || path === "/api/v1/users")).toBe(false);
  });
  it("手机底部筛选只有一组 id，标签准确关联可见控件", async () => {
    window.innerWidth = 390; install("/employer/reviews"); render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "筛选条件" }));
    const sheet = screen.getByRole("dialog", { name: "筛选条件" });
    const input = within(sheet).getByLabelText("核对日期"); expect(document.querySelectorAll('[id="review-date"]')).toHaveLength(1);
    fireEvent.change(input, { target: { value: "2026-12-02" } }); expect(input).toHaveValue("2026-12-02");
    fireEvent.click(within(sheet).getByRole("button", { name: "查看结果" })); expect(screen.getByLabelText("核对日期")).toHaveValue("2026-12-02");
  });
  it("同角色切号清空工资与旧请求，B 不会看到 A 的晚到工资", async () => {
    currentUser = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" };
    const late = deferred<Response>(); let reads = 0;
    install("/employee/wages", (path, init) => {
      if (path === "/api/v1/wages") { if (currentUser.id === "employee-a") return ++reads === 1 ? json({ role: "employee", items: [{ month: "2026-11", totalAmountCents: 123456, lastPublishedAt: NOW }] }) : late.promise; return json({ role: "employee", items: [{ month: "2026-12", totalAmountCents: 200000, lastPublishedAt: NOW }] }); }
      if (path === "/api/v1/auth/password" && init.method === "POST") return json({ error: { code: "CSRF_INVALID", message: "身份变化" } }, 403);
    });
    render(<App />); expect((await screen.findAllByText("¥1,234.56"))[0]).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "刷新工资" }));
    await waitFor(() => expect(reads).toBe(2));
    currentUser = { ...currentUser, id: "employee-b", name: "员工乙" };
    await act(async () => { await apiRequest("/api/v1/auth/password", { method: "POST", body: {} }).catch(() => {}); });
    expect((await screen.findAllByText("¥2,000.00"))[0]).toBeInTheDocument(); expect(screen.queryByText("¥1,234.56")).not.toBeInTheDocument();
    await act(async () => { late.resolve(json({ role: "employee", items: [{ month: "2026-10", totalAmountCents: 999999, lastPublishedAt: NOW }] })); });
    expect(screen.queryByText("¥9,999.99")).not.toBeInTheDocument(); expect(window.location.pathname).toBe("/employee/wages");
  });
  it("员工直访店长月结会重定向，不能发起店长工资接口", async () => {
    currentUser = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" }; const wageRequests: string[] = [];
    install("/employer/wages", path => { if (path.includes("wages")) wageRequests.push(path); return undefined; });
    render(<App />); await waitFor(() => expect(window.location.pathname).toBe("/employee")); expect(wageRequests.every(path => path === "/api/v1/wages")).toBe(true);
  });
});

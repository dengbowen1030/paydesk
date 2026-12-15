import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { apiRequest, getCsrfSnapshot, resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import type { SessionUserPublic } from "@/api/types";
import { useEmployerWagesData } from "@/features/wages/useEmployerWagesData";
import { EmployerWagesPage } from "@/pages/employer/EmployerWagesPage";
import { commonRead, deferred, json, MANAGER, NOW, payroll, queryWrapper, statement, wage } from "@/test/m4Fixtures";

const employeeA: SessionUserPublic = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" };
const employeeB: SessionUserPublic = { ...employeeA, id: "employee-b", name: "员工乙" };
const wages = (cents = 123456) => ({ role: "employee", items: [{ month: "2026-12", totalAmountCents: cents, lastPublishedAt: NOW }] });
beforeEach(() => { resetAllCsrfTokens(); window.innerWidth = 1440; });
afterEach(() => { cleanup(); resetAllCsrfTokens(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

function install(route: string, initialUser: SessionUserPublic, handler: (path: string, init: RequestInit) => Response | Promise<Response> | undefined) {
  window.history.replaceState({}, "", route);
  const calls: { path: string; method: string }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), "http://localhost").pathname;
    calls.push({ path, method: init.method ?? "GET" });
    const custom = handler(path, init); if (custom) return custom;
    if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
    if (path === "/api/v1/auth/me") return json({ user: initialUser, csrfToken: "csrf-initial" });
    if (path.endsWith("/payroll")) return json(payroll());
    if (path === "/api/v1/schedules") return json({ role: "employee", items: [] });
    if (path === "/api/v1/grab-plans") return json({ role: "employee", serverNowEpochMs: Date.parse(NOW), items: [] });
    if (path === "/api/v1/shift-changes") return json({ role: "employee", items: [], colleagues: [], myEligibleShifts: [] });
    return commonRead(path) ?? json({ role: "employee", items: [] });
  }));
  return calls;
}

describe("R3-P2-01 月结弹窗意图", () => {
  it("弹窗展示冻结的员工、月份与金额，后台涨额后仍展示旧意图并要求重读", async () => {
    setSessionUser(MANAGER); setSessionCsrfToken("csrf");
    let current = wage("employee-a", []);
    install("/", MANAGER, path => path.includes("/employees/") ? json(current) : undefined);
    const { wrapper, client } = queryWrapper();
    render(<EmployerWagesPage />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: /员工甲 最新应发/ }));
    fireEvent.click(await screen.findByRole("button", { name: "确认月度工资单" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("员工甲 · 2026-12")).toBeVisible();
    expect(within(dialog).getAllByText(/1,000.00/)).toHaveLength(2);
    current = { ...current, sourceHash: "new-source", latestTotalCents: 200000, proposedDiffCents: 200000 };
    await act(async () => { await client.invalidateQueries({ queryKey: ["m4", "wage"] }); });
    expect(await within(dialog).findByRole("button", { name: "重新检查月度来源" })).toBeVisible();
    expect(within(dialog).queryByText(/2,000.00/)).not.toBeInTheDocument();
    expect(within(dialog).getAllByText(/1,000.00/)).toHaveLength(2);
  });

  it.each([false, true])("打开时有 pending=%s，后台更新不能替换确认令牌；重读再打开才采用新来源", async hasPending => {
    setSessionUser(MANAGER); setSessionCsrfToken("csrf");
    let current = wage("employee-a", hasPending ? [statement({ status: "stale", isStale: true, version: 7 })] : []);
    const writes: any[] = [];
    install("/", MANAGER, (path, init) => {
      if (path.includes("/employees/")) return json(current);
      if (path === "/api/v1/wages/confirm") { writes.push(JSON.parse(init.body as string)); return json({ outcome: "created", detail: current, statement: statement() }); }
    });
    const { wrapper, client } = queryWrapper();
    const { result } = renderHook(useEmployerWagesData, { wrapper });
    act(() => result.current.setEmployeeId("employee-a"));
    await waitFor(() => expect(result.current.detail.data).toBeDefined());
    act(() => result.current.setAction({ kind: "confirm" }));
    current = { ...current, sourceHash: "changed-month-source", latestTotalCents: 200000, proposedDiffCents: 200000, latestRevision: 2, statements: hasPending ? [statement({ status: "stale", isStale: true, version: 8 })] : [] };
    await act(async () => { await client.invalidateQueries({ queryKey: ["m4", "wage"] }); });
    await waitFor(() => expect(result.current.detail.data?.sourceHash).toBe(current.sourceHash));
    act(() => result.current.confirmAction("核对过旧金额"));
    await act(async () => {});
    expect(writes).toHaveLength(0);
    expect(result.current.mutation.error).toMatch(/重新检查/);
    await act(async () => { await result.current.refresh(); });
    act(() => result.current.setAction({ kind: "confirm" }));
    act(() => result.current.confirmAction("重新检查新金额"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ sourceHash: "changed-month-source", latestRevision: 2, expectedPendingId: hasPending ? 1 : null, expectedPendingVersion: hasPending ? 8 : null });
  });

  it.each([200, 500])("同账号焦点核验期间月结写返回 %s，安全收尾且失败重试原样保留意图", async status => {
    let checking = false; const auth = deferred<Response>(), write = deferred<Response>();
    const writes: { body: string; id: string | null }[] = [];
    const original = wage("employee-a", []);
    let current = original;
    install("/employer/wages", MANAGER, (path, init) => {
      if (path === "/api/v1/auth/me" && checking) return auth.promise.then(response => response.clone());
      if (path.includes("/employees/")) return json(current);
      if (path === "/api/v1/wages/confirm") {
        writes.push({ body: init.body as string, id: new Headers(init.headers).get("X-Request-Id") });
        return writes.length === 1 ? write.promise : json({ outcome: "created", detail: original, statement: statement() });
      }
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /员工甲 最新应发/ }));
    fireEvent.click(await screen.findByRole("button", { name: "确认月度工资单" }));
    fireEvent.change(screen.getByLabelText("操作原因（必填）"), { target: { value: "已逐项核对" } });
    fireEvent.click(screen.getByRole("button", { name: "确认执行" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    checking = true; fireEvent(window, new Event("focus"));
    expect(await screen.findByText("正在核实当前登录账号…")).toBeVisible();
    current = { ...original, sourceHash: "other-operator-changed-source", latestTotalCents: 200000 };
    await act(async () => { write.resolve(status === 200 ? json({ outcome: "created", detail: original, statement: statement() }) : json({ error: { code: "INTERNAL_ERROR", message: "暂时失败" } }, 500)); });
    await act(async () => { auth.resolve(json({ user: MANAGER, csrfToken: "csrf-same" })); });
    if (status === 500) {
      const dialog = screen.getByRole("alertdialog");
      fireEvent.click(await within(dialog).findByRole("button", { name: "重试本次操作" }));
      await waitFor(() => expect(writes).toHaveLength(2));
      expect(writes[1]).toEqual(writes[0]);
      expect(writes[0].id).toBeTruthy();
      expect(JSON.parse(writes[1].body)).toMatchObject({ sourceHash: original.sourceHash, reason: "已逐项核对", latestRevision: 1 });
    }
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.queryByText(/登录账号已切换/)).not.toBeInTheDocument();
  });
});

describe("R3-P2-02 纯只读会话同步", () => {
  it.each(["focus", "visible", "refresh", "inflight"] as const)("%s 边界切到同角色 B，核验期间隐藏 A，晚到 A 响应不能恢复旧金额", async trigger => {
    let switched = false, wageReads = 0;
    const auth = deferred<Response>(), late = deferred<Response>();
    const calls = install("/employee/wages", employeeA, path => {
      if (path === "/api/v1/auth/me" && switched) return auth.promise.then(response => response.clone());
      if (path === "/api/v1/wages") {
        wageReads++;
        if (!switched && trigger === "inflight") return late.promise;
        return json(wages(switched ? 200000 : 123456));
      }
    });
    render(<App />);
    await waitFor(() => expect(wageReads).toBe(1));
    if (trigger !== "inflight") expect((await screen.findAllByText("¥1,234.56"))[0]).toBeVisible();
    switched = true;
    if (trigger === "refresh") fireEvent.click(screen.getByRole("button", { name: "刷新工资" }));
    else if (trigger === "visible") { vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible"); fireEvent(document, new Event("visibilitychange")); }
    else fireEvent(window, new Event("focus"));
    expect(await screen.findByText("正在核实当前登录账号…")).toBeVisible();
    if (trigger !== "inflight") expect(screen.getAllByText("¥1,234.56")[0]).not.toBeVisible();
    await act(async () => { auth.resolve(json({ user: employeeB, csrfToken: "csrf-b" })); });
    expect((await screen.findAllByText("¥2,000.00"))[0]).toBeVisible();
    expect(screen.queryByText("¥1,234.56")).not.toBeInTheDocument();
    await act(async () => { late.resolve(json(wages(999999))); });
    expect(screen.queryByText("¥9,999.99")).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/employee/wages");
    expect(calls.every(call => call.method === "GET")).toBe(true);
  });

  it("同账号焦点核验隐藏内联公式表单，但保留原节点和未提交输入", async () => {
    let checking = false; const auth = deferred<Response>();
    install("/employer/formulas", MANAGER, path => path === "/api/v1/auth/me" && checking ? auth.promise : undefined);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "新建公式" }));
    const input = screen.getByLabelText("公式名称");
    fireEvent.change(input, { target: { value: "尚未保存的新公式" } });
    checking = true; fireEvent(window, new Event("focus"));
    expect(await screen.findByText("正在核实当前登录账号…")).toBeVisible();
    expect(input).not.toBeVisible();
    await act(async () => { auth.resolve(json({ user: MANAGER, csrfToken: "csrf-current" })); });
    await waitFor(() => expect(input).toBeVisible());
    expect(screen.getByLabelText("公式名称")).toBe(input);
    expect(input).toHaveValue("尚未保存的新公式");
  });

  it("核验网络失败保持工资隐藏，用户重试后才恢复同账号数据", async () => {
    let checking = false, fail = true;
    install("/employee/wages", employeeA, path => {
      if (path === "/api/v1/wages") return json(wages());
      if (path === "/api/v1/auth/me" && checking && fail) return Promise.reject(new TypeError("Failed to fetch"));
    });
    render(<App />); const amount = (await screen.findAllByText("¥1,234.56"))[0];
    checking = true; fireEvent(window, new Event("focus"));
    expect(await screen.findByText("暂时无法核实登录账号，页面内容已隐藏。")).toBeVisible();
    expect(amount).not.toBeVisible();
    fail = false; fireEvent.click(screen.getByRole("button", { name: "重新核实账号" }));
    await waitFor(() => expect(amount).toBeVisible());
  });

  it("公式保存弹窗核验失败后，键盘可达的真实指针重试不关闭弹窗或丢草稿", async () => {
    let checking = false, fail = true;
    install("/employer/formulas", MANAGER, path => {
      if (path === "/api/v1/auth/me" && checking && fail) return Promise.reject(new TypeError("Failed to fetch"));
      if (path.endsWith("/evaluate")) return json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: "505", amountCents: 50500 });
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "新建公式" }));
    const input = screen.getByLabelText("公式名称");
    fireEvent.change(input, { target: { value: "失败重试也保留" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "保存新版本" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "保存新版本" }));
    const dialog = await screen.findByRole("dialog", { name: "保存新版本" });
    const reason = within(dialog).getByLabelText(/操作原因/);
    fireEvent.change(reason, { target: { value: "调整提成" } });
    act(() => reason.focus());
    checking = true; fireEvent(window, new Event("focus"));
    const retry = await screen.findByRole("button", { name: "重新核实账号" });
    expect(retry).toBeVisible();
    await waitFor(() => expect(retry).toHaveFocus());
    fireEvent.keyDown(retry, { key: "Tab" });
    expect(retry).toHaveFocus();
    expect(input).not.toBeVisible();
    expect(reason).not.toBeVisible();
    fail = false;
    fireEvent.pointerDown(retry, { button: 0, pointerType: "mouse" });
    fireEvent.mouseDown(retry, { button: 0 });
    fireEvent.pointerUp(retry, { button: 0, pointerType: "mouse" });
    fireEvent.mouseUp(retry, { button: 0 });
    fireEvent.click(retry);
    await waitFor(() => expect(dialog).toBeVisible());
    expect(screen.getByRole("dialog", { name: "保存新版本" })).toBe(dialog);
    expect(within(dialog).getByLabelText(/操作原因/)).toBe(reason);
    expect(reason).toHaveValue("调整提成");
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(input).toBeVisible());
    expect(screen.getByLabelText("公式名称")).toBe(input);
    expect(input).toHaveValue("失败重试也保留");
  });

  it("店长切员工只读核验后卸载店长结算，员工不能沿用旧管理路由", async () => {
    let switched = false;
    install("/employer/wages", MANAGER, path => path === "/api/v1/auth/me" && switched ? json({ user: employeeB, csrfToken: "csrf-b" }) : undefined);
    render(<App />); expect(await screen.findByRole("heading", { name: "员工工资" })).toBeVisible();
    switched = true; fireEvent(window, new Event("focus"));
    await waitFor(() => expect(window.location.pathname).toBe("/employee"));
    expect(screen.queryByRole("heading", { name: "员工工资" })).not.toBeInTheDocument();
  });

  it.each(["signed-out", "disabled", "manager"] as const)("重新核验得到 %s 时卸载旧工资并遵守角色/状态隔离", async next => {
    let switched = false;
    install("/employee/wages", employeeA, path => {
      if (path === "/api/v1/wages") return json(wages());
      if (path === "/api/v1/auth/me" && switched) return next === "signed-out" ? json({ error: { code: "AUTH_REQUIRED", message: "未登录" } }, 401) : json({ user: next === "manager" ? MANAGER : { ...employeeA, status: "disabled" }, csrfToken: "csrf-next" });
    });
    render(<App />); expect((await screen.findAllByText("¥1,234.56"))[0]).toBeVisible();
    switched = true; fireEvent(window, new Event("focus"));
    await waitFor(() => expect(window.location.pathname).toBe(next === "signed-out" ? "/login" : next === "disabled" ? "/account-status" : "/employer"));
    expect(screen.queryByText("¥1,234.56")).not.toBeInTheDocument();
    expect(screen.queryByText("我的月度工资")).not.toBeInTheDocument();
  });

  it.each([
    ["missing", 200, "headers"], ["missing", 200, "body"],
    ["csrf", 200, "headers"], ["csrf", 200, "body"],
    ["csrf", 401, "headers"], ["csrf", 401, "body"],
  ] as const)("旧 %s 恢复 /me 返回 %s（延迟 %s）不能覆盖焦点已确认的 B", async (mode, status, delay) => {
    let stage: "initial" | "recovery" | "b" = "initial", recoveryStarted = false;
    const delayedHeaders = deferred<Response>(), delayedBody = deferred<unknown>();
    const oldPayload = status === 200 ? { user: employeeA, csrfToken: "csrf-old-a" } : { error: { code: "AUTH_REQUIRED", message: "旧会话过期" } };
    const calls = install("/employee/wages", employeeA, (path, init) => {
      if (path === "/api/v1/auth/me" && stage === "recovery") {
        if (delay === "headers") { recoveryStarted = true; return delayedHeaders.promise; }
        const response = json(oldPayload, status);
        vi.spyOn(response, "json").mockImplementation(() => { recoveryStarted = true; return delayedBody.promise; });
        return response;
      }
      if (path === "/api/v1/auth/me" && stage === "b") return json({ user: employeeB, csrfToken: "csrf-b" });
      if (path === "/api/v1/wages") return json(wages(stage === "b" ? 200000 : 123456));
      if (path === "/api/v1/auth/password" && init.method === "POST") return json({ error: { code: "CSRF_INVALID", message: "过期令牌" } }, 403);
    });
    render(<App />); expect((await screen.findAllByText("¥1,234.56"))[0]).toBeVisible();
    stage = "recovery";
    if (mode === "missing") setSessionCsrfToken(null);
    let oldRequest!: Promise<unknown>;
    act(() => { oldRequest = apiRequest("/api/v1/auth/password", { method: "POST", body: {} }).catch(error => error); });
    await waitFor(() => expect(recoveryStarted).toBe(true));
    stage = "b"; fireEvent(window, new Event("focus"));
    expect((await screen.findAllByText("¥2,000.00"))[0]).toBeVisible();
    await act(async () => {
      if (delay === "headers") delayedHeaders.resolve(json(oldPayload, status)); else delayedBody.resolve(oldPayload);
      await oldRequest;
    });
    expect(getCsrfSnapshot()).toMatchObject({ sessionUserId: employeeB.id, sessionUserRole: "employee", sessionCsrfToken: "csrf-b" });
    expect(screen.getAllByText("¥2,000.00")[0]).toBeVisible();
    expect(screen.queryByText("¥1,234.56")).not.toBeInTheDocument();
    expect(calls.filter(call => call.method === "POST")).toHaveLength(mode === "missing" ? 0 : 1);
    expect(window.location.pathname).toBe("/employee/wages");
  });

  it("旧工资 GET 的错误正文晚到不能注销 B 或重新失效 B 缓存", async () => {
    let switched = false, wageReads = 0, decoding = false;
    const body = deferred<unknown>();
    const calls = install("/employee/wages", employeeA, path => {
      if (path === "/api/v1/auth/me" && switched) return json({ user: employeeB, csrfToken: "csrf-b" });
      if (path === "/api/v1/wages") {
        if (++wageReads === 2) {
          const response = json({}, 401);
          vi.spyOn(response, "json").mockImplementation(() => { decoding = true; return body.promise; });
          return response;
        }
        return json(wages(switched ? 200000 : 123456));
      }
    });
    render(<App />); expect((await screen.findAllByText("¥1,234.56"))[0]).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "刷新工资" }));
    await waitFor(() => expect(decoding).toBe(true));
    switched = true; fireEvent(window, new Event("focus"));
    expect((await screen.findAllByText("¥2,000.00"))[0]).toBeVisible();
    await act(async () => { body.resolve({ error: { code: "AUTH_REQUIRED", message: "旧会话过期" } }); });
    expect(getCsrfSnapshot().sessionUserId).toBe(employeeB.id);
    expect(screen.getAllByText("¥2,000.00")[0]).toBeVisible();
    expect(calls.every(call => call.method === "GET")).toBe(true);
  });
});

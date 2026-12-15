import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App, resolveRouterBasename } from "@/App";
import { resetAllCsrfTokens } from "@/api/client";
import { resolveDefaultLandingPath } from "@/config/navigation";

describe("启动路由守卫、VITE_BASE_PATH basename 与三段式角色硬隔离分流", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    resetAllCsrfTokens();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    window.history.pushState({}, "", "/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolveRouterBasename 与 resolveDefaultLandingPath 正确处理根路径、子前缀与角色落地页", () => {
    expect(resolveRouterBasename(undefined)).toBeUndefined();
    expect(resolveRouterBasename("")).toBeUndefined();
    expect(resolveRouterBasename("/")).toBeUndefined();
    expect(resolveRouterBasename("/paydesk/")).toBe("/paydesk");
    expect(resolveRouterBasename("/paydesk")).toBe("/paydesk");
    expect(resolveRouterBasename("paydesk/")).toBe("/paydesk");
    expect(resolveRouterBasename("/sub/paydesk/")).toBe("/sub/paydesk");

    expect(resolveDefaultLandingPath("employee")).toBe("/employee");
    expect(resolveDefaultLandingPath("manager")).toBe("/employer");
  });

  it("空库公开展示页保留，初始化不再暴露为前台表单", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ initialized: false, setupTokenRequired: true }),
        {
          status: 200,
          headers: { "X-CSRF-Token": "preauth-init" },
        }
      )
    );

    render(<App />);

    const header = within(await screen.findByRole("banner"));
    expect(header.getByRole("link", { name: "登录工作台" })).toHaveAttribute("href", "/login");
    expect(header.getByRole("link", { name: "员工注册" })).toHaveAttribute("href", "/register");
    expect(screen.getByRole("link", { name: "看看怎么用" })).toHaveAttribute("href", "#demo");
    expect(
      screen.queryByLabelText(/服务器初始化令牌/)
    ).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });

  it("当已登录但账号为 pending 待审核状态时，强制拦截在 /account-status", async () => {
    window.history.pushState({}, "", "/employer");

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          {
            status: 200,
            headers: { "X-CSRF-Token": "preauth-01" },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "u-pending",
              name: "王五",
              role: "employee",
              status: "pending",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-pending",
          }),
          { status: 200 }
        )
      );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("等待店长审核")).toBeInTheDocument();
    });
    expect(screen.getByText("王五")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/account-status");
  });

  it("普通员工直接访问老板专属路由 /employer/schedules 时物理硬重定向至 /employee", async () => {
    window.innerWidth = 1440;
    window.history.pushState({}, "", "/employer/schedules");

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-emp" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user: {
              id: "u-emp",
              name: "赵六",
              role: "employee",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-emp",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/time")) {
        return new Response(
          JSON.stringify({
            iso8601: "2026-11-30T10:00:00+08:00",
            epochMs: 1796004000000,
            tz: "Asia/Shanghai",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/schedules")) {
        return new Response(
          JSON.stringify({ role: "employee", items: [] }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/grab-plans")) {
        return new Response(
          JSON.stringify({
            role: "employee",
            serverNowEpochMs: 1796004000000,
            items: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/shift-changes")) {
        return new Response(
          JSON.stringify({
            role: "employee",
            myEligibleShifts: [],
            colleagues: [],
            items: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    });

    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/employee");
    });
    expect(await screen.findByRole("heading", { level: 1, name: /^(早上好|中午好|下午好|晚上好|夜班辛苦了)，赵六$/ })).toBeVisible();
    expect(screen.queryByText("老板总览首页")).not.toBeInTheDocument();
  });

  it("老板/店长访问员工专属抢班路由 /employee/grab 时物理硬重定向至 /employer", async () => {
    window.innerWidth = 390;
    window.history.pushState({}, "", "/employee/grab");

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-mgr" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user: {
              id: "u-mgr",
              name: "张店长",
              role: "manager",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-mgr",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/time")) {
        return new Response(
          JSON.stringify({
            iso8601: "2026-11-30T10:00:00+08:00",
            epochMs: 1796004000000,
            tz: "Asia/Shanghai",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/settings/payroll-defaults")) {
        return new Response(
          JSON.stringify({
            rateBp: 7000,
            adCents: { morning: 2000, afternoon: 2000, evening: 2000, overnight: 2500 },
            version: 1,
            updatedBy: "u-mgr",
            updatedAt: "2026-11-30T08:00:00+08:00",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/schedules")) {
        return new Response(
          JSON.stringify({ role: "manager", items: [] }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/grab-plans")) {
        return new Response(
          JSON.stringify({
            role: "manager",
            serverNowEpochMs: 1796004000000,
            items: [],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    });

    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/employer");
    });
    expect(await screen.findByRole("heading", { name: "老板总览首页" })).toBeInTheDocument();
  });

  it("点击退出登录遭遇服务端 500 时保留当前会话状态不跳登录页，遭遇 401 时正常清理跳 /login", async () => {
    window.history.pushState({}, "", "/account-status");
    let logoutAttempt = 0;

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-pending" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user: {
              id: "u-pending-2",
              name: "陈七",
              role: "employee",
              status: "pending",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-pending-2",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/auth/logout")) {
        logoutAttempt += 1;
        if (logoutAttempt === 1) {
          return new Response(
            JSON.stringify({
              error: { code: "INTERNAL_ERROR", message: "服务端临时不可用" },
            }),
            { status: 500 }
          );
        }
        return new Response(
          JSON.stringify({
            error: { code: "AUTH_REQUIRED", message: "会话已过期" },
          }),
          { status: 401 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("陈七")).toBeInTheDocument();
    });

    // 第一次退出：后端返回 500，不得谎报退出成功或跳 /login
    fireEvent.click(screen.getAllByRole("button", { name: "退出登录" })[0]);

    await waitFor(() => {
      expect(logoutAttempt).toBe(1);
    });
    expect(window.location.pathname).toBe("/account-status");
    expect(screen.getByText("陈七")).toBeInTheDocument();

    // 第二次退出：后端返回 401（会话确已不存在），平滑清理本地状态并跳 /login
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: "退出登录" })[0]
      ).not.toBeDisabled();
    });
    fireEvent.click(screen.getAllByRole("button", { name: "退出登录" })[0]);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
    });
  });

  it("员工访问 /employee/account 账号设置页仅展示基础档案，绝不出现提成比例字样或比例数值", async () => {
    window.innerWidth = 390;
    window.history.pushState({}, "", "/employee/account");

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-emp-acc" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user: {
              id: "u-emp-acc",
              name: "孙八",
              role: "employee",
              status: "approved",
              version: 3,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-emp-acc",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/time")) {
        return new Response(
          JSON.stringify({
            iso8601: "2026-11-30T10:00:00+08:00",
            epochMs: 1796004000000,
            tz: "Asia/Shanghai",
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const { container } = render(<App />);

    expect(
      await screen.findByRole("heading", { name: "个人账号" })
    ).toBeInTheDocument();
    expect(screen.getByText("账号资料")).toBeInTheDocument();
    expect(screen.getAllByText("孙八").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("资料版本 v3")).toBeInTheDocument();

    // PRD 2.3 节保密红线：员工账号页严禁出现任何“提成比例”字样或百分比数值
    expect(screen.queryByText(/提成比例/)).not.toBeInTheDocument();
    expect(screen.queryByText(/继承分店\/全局默认/)).not.toBeInTheDocument();
    expect(container.textContent).not.toContain("提成比例");
    expect(container.textContent).not.toMatch(/\d+(\.\d+)?%/);
  });

  it("跨标签切号安全联动：员工抢班提交遇 403 CSRF_INVALID 且 /auth/me 已切为店长时，中止重发并自动同步切换至老板工作台", async () => {
    window.innerWidth = 390;
    window.history.pushState({}, "", "/employee/grab");

    let sessionSwitchedToManager = false;
    let claimPostCalls = 0;

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-switch" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          if (!sessionSwitchedToManager) {
            return new Response(
              JSON.stringify({
                user: {
                  id: "u-emp-tab1",
                  name: "员工甲",
                  role: "employee",
                  status: "approved",
                  version: 1,
                  createdAt: "2026-11-30T08:00:00+08:00",
                },
                csrfToken: "csrf-emp-tab1",
              }),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify({
              user: {
                id: "u-mgr-tab2",
                name: "张店长",
                role: "manager",
                status: "approved",
                version: 1,
                createdAt: "2026-11-30T08:00:00+08:00",
              },
              csrfToken: "csrf-mgr-tab2",
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/time")) {
          return new Response(
            JSON.stringify({
              iso8601: "2026-12-01T10:00:00+08:00",
              epochMs: Date.parse("2026-12-01T10:00:00+08:00"),
              tz: "Asia/Shanghai",
            }),
            { status: 200 }
          );
        }
        if (
          url.includes("/api/v1/grab-plans/plan-switch/claims") &&
          init?.method === "POST"
        ) {
          claimPostCalls += 1;
          return new Response(
            JSON.stringify({
              error: { code: "CSRF_INVALID", message: "CSRF 校验失败" },
            }),
            { status: 403 }
          );
        }
        if (url.includes("/api/v1/grab-plans")) {
          if (sessionSwitchedToManager) {
            return new Response(
              JSON.stringify({
                role: "manager",
                serverNowEpochMs: Date.parse("2026-12-01T10:00:00+08:00"),
                items: [],
              }),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify({
              role: "employee",
              serverNowEpochMs: Date.parse("2026-12-01T10:00:00+08:00"),
              items: [
                {
                  id: "plan-switch",
                  name: "跨标签防护抢班计划",
                  startDate: "2026-12-03",
                  endDate: "2026-12-03",
                  closed: false,
                  version: 1,
                  currentRound: 1,
                  rounds: [
                    {
                      opens: "2026-12-01T09:00:00+08:00",
                      closes: "2026-12-01T12:00:00+08:00",
                      quota: 2,
                    },
                    {
                      opens: "2026-12-01T14:00:00+08:00",
                      closes: "2026-12-01T16:00:00+08:00",
                      quota: 2,
                    },
                    {
                      opens: "2026-12-01T18:00:00+08:00",
                      closes: "2026-12-01T20:00:00+08:00",
                      quota: 2,
                    },
                  ],
                  myUsedByRound: [0, 0, 0],
                  cells: [
                    {
                      date: "2026-12-03",
                      slot: "morning",
                      shopId: "s1",
                      shopName: "一店旗舰",
                      shopActive: true,
                      capacity: 1,
                      used: 0,
                      remaining: 1,
                      mine: false,
                    },
                  ],
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/settings/payroll-defaults")) {
          return new Response(
            JSON.stringify({
              rateBp: 7000,
              adCents: {
                morning: 2000,
                afternoon: 2000,
                evening: 2000,
                overnight: 2500,
              },
              version: 1,
              updatedBy: "u-mgr-tab2",
              updatedAt: "2026-11-30T08:00:00+08:00",
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/schedules")) {
          return new Response(
            JSON.stringify({ role: "manager", items: [] }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
    );

    render(<App />);

    expect(
      await screen.findByText("跨标签防护抢班计划")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "一店旗舰 2026-12-03 早班 可抢" }));
    expect(screen.getByRole("checkbox", { name: "选择 一店旗舰" })).toBeChecked();
    expect(claimPostCalls).toBe(0);

    // 模拟在点击提交前，浏览器已在标签页 2 切换登录为张店长
    sessionSwitchedToManager = true;
    fireEvent.click(screen.getByRole("button", { name: "提交抢班" }));

    await waitFor(() => {
      expect(window.location.pathname).toBe("/employer");
    });
    expect(
      await screen.findByRole("heading", { name: "老板总览首页" })
    ).toBeInTheDocument();
    // 抢班写请求只发起过第一次（403），绝未携带店长新 CSRF Token 自动重发
    expect(claimPostCalls).toBe(1);
  });
});

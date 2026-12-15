import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { resetAllCsrfTokens } from "@/api/client";
import {
  QUICK_ACTION_OPTIONS,
  TARGET_TYPE_OPTIONS,
} from "@/pages/employer/AuditLogsPage";

describe("M1 Round 4 审计枚举快捷筛选与人员本人治理保护", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    resetAllCsrfTokens();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    window.innerWidth = 1440;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("AuditLogsPage 目标类型严格对齐后端真实枚举，且支持快捷动作胶囊一键筛选与取消", async () => {
    expect(TARGET_TYPE_OPTIONS.map((o) => o.value)).toEqual([
      "all",
      "user",
      "shop",
      "payroll_defaults",
      "shop_settings",
    ]);
    expect(QUICK_ACTION_OPTIONS.map((o) => o.value)).toContain(
      "settings.payroll-defaults"
    );

    window.history.pushState({}, "", "/employer/audit-logs");
    const requestedAuditUrls: string[] = [];

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-audit" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user: {
              id: "u-mgr-1",
              name: "张店长",
              role: "manager",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-audit",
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
      if (url.includes("/api/v1/users")) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (url.includes("/api/v1/audit-logs")) {
        requestedAuditUrls.push(url);
        return new Response(
          JSON.stringify({ items: [], nextCursor: null }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<App />);

    fireEvent.focus(await screen.findByRole("searchbox", { name: "按动作标识精确筛选" }));
    const quickBtn = await screen.findByRole("button", {
      name: /settings\.payroll-defaults/,
    });

    fireEvent.click(quickBtn);

    await waitFor(() => {
      expect(
        requestedAuditUrls.some((u) =>
          u.includes("action=settings.payroll-defaults")
        )
      ).toBe(true);
    });
    expect(quickBtn).toHaveAttribute("aria-pressed", "true");

    // 再次点击同一胶囊，取消快捷筛选
    fireEvent.click(quickBtn);
    await waitFor(() => {
      expect(quickBtn).toHaveAttribute("aria-pressed", "false");
    });
  });

  it("StaffPage 本人行隐藏重置密码并引导跳转 /employer/account，且停用本人成功后平滑刷新引导切回登录页", async () => {
    window.history.pushState({}, "", "/employer/staff");
    let selfDisabled = false;
    let usersListFetchCount = 0;

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-staff" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        if (selfDisabled) {
          return new Response(
            JSON.stringify({
              error: { code: "AUTH_REQUIRED", message: "会话已吊销" },
            }),
            { status: 401 }
          );
        }
        return new Response(
          JSON.stringify({
            user: {
              id: "u-mgr-self",
              name: "张店长",
              role: "manager",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "sess-staff",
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
      if (url.includes("/api/v1/users/u-mgr-self/disable") && init?.method === "POST") {
        selfDisabled = true;
        return new Response(
          JSON.stringify({
            user: {
              id: "u-mgr-self",
              name: "张店长",
              role: "manager",
              status: "disabled",
              rateBp: null,
              version: 2,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/users")) {
        usersListFetchCount += 1;
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "u-mgr-self",
                name: "张店长",
                role: "manager",
                status: "approved",
                rateBp: null,
                version: 1,
                createdAt: "2026-11-30T08:00:00+08:00",
              },
              {
                id: "u-mgr-other",
                name: "李店长",
                role: "manager",
                status: "approved",
                rateBp: null,
                version: 1,
                createdAt: "2026-11-30T08:05:00+08:00",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<App />);

    const selfMenuTrigger = await screen.findByRole("button", {
      name: "更多操作 张店长",
    });

    // 打开本人行菜单：应展示「修改本人密码」而非「重置密码」
    fireEvent.click(selfMenuTrigger);

    const selfPwdItem = await screen.findByText("修改本人密码");
    expect(selfPwdItem).toBeInTheDocument();
    expect(screen.queryByText("重置密码")).not.toBeInTheDocument();

    // 关闭菜单，再打开他人行菜单：应正常展示「重置密码」
    fireEvent.keyDown(selfPwdItem, { key: "Escape" });
    const otherMenuTrigger = screen.getByRole("button", {
      name: "更多操作 李店长",
    });
    fireEvent.click(otherMenuTrigger);
    expect(await screen.findByText("重置密码")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByText("重置密码"), { key: "Escape" });

    // 测试本人执行「停用账号」：不应触发二次 /users 请求，而是走 refreshBootstrap 切回 /login
    const fetchCountBeforeDisable = usersListFetchCount;
    fireEvent.click(selfMenuTrigger);
    fireEvent.click(await screen.findByRole("button", { name: "停用账号" }));

    const confirmBtn = await screen.findByRole("button", {
      name: "确认停用账号",
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/login");
    });
    expect(usersListFetchCount).toBe(fetchCountBeforeDisable);
  });
});

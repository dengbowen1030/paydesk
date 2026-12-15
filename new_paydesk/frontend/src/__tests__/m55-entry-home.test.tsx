import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { resetAllCsrfTokens } from "@/api/client";
import {
  getHoursRange,
  summarizeScheduleHours,
} from "@/features/schedules/useEmployeeHomeData";
import type { EmployeeScheduleItem } from "@/api/types";
const json = (value: unknown, status = 200, headers = {}) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
beforeEach(() => {
  resetAllCsrfTokens();
  window.history.replaceState({}, "", "/");
});
afterEach(() => {
  cleanup();
  resetAllCsrfTokens();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("M5.5 公开入口与认证", () => {
  it("后端故障不会遮住公开展示页和登录注册入口", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    render(<App />);
    const header = within(screen.getByRole("banner"));
    expect(header.getByRole("link", { name: "登录工作台" })).toHaveAttribute(
      "href",
      "/login",
    );
    await act(async () => {});
    expect(
      screen.getByRole("heading", { level: 1, name: /从排班到算薪\s*，\s*每一班都\s*清楚/ }),
    ).toBeVisible();
    expect(header.getByRole("link", { name: "登录工作台" })).toBeVisible();
    expect(header.getByRole("link", { name: "员工注册" })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.queryByText("暂时无法连接后端服务")).not.toBeInTheDocument();
  });
  it("空库直接访问登录页提示部署初始化，不再进入setup", async () => {
    window.history.replaceState({}, "", "/login");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          json({ initialized: false, setupTokenRequired: true }, 200, {
            "X-CSRF-Token": "preauth",
          }),
        ),
    );
    render(<App />);
    expect(
      await screen.findByText("系统尚未开放使用，请联系管理员完成初始化。"),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "登录系统" })).toBeDisabled();
    expect(window.location.pathname).toBe("/login");
  });
  it("注册拒绝7位而接受8位密码，沿用姓名归一化和匿名CSRF，不创建登录会话", async () => {
    window.history.replaceState({}, "", "/register");
    const writes: { body: unknown; csrf: string | null }[] = [];
    const fetcher = vi.fn(
      async (input: RequestInfo | URL, init: RequestInit = {}) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (path === "/api/v1/setup/status")
          return json({ initialized: true, setupTokenRequired: false }, 200, {
            "X-CSRF-Token": "anonymous-token",
          });
        if (path === "/api/v1/auth/me")
          return json(
            { error: { code: "AUTH_REQUIRED", message: "未登录" } },
            401,
          );
        if (path === "/api/v1/auth/register") {
          writes.push({
            body: JSON.parse(String(init.body)),
            csrf: new Headers(init.headers).get("X-CSRF-Token"),
          });
          return json(
            {
              user: {
                id: "new",
                name: "小禾",
                role: "employee",
                status: "pending",
                createdAt: "2026-12-06T08:00:00+08:00",
                version: 1,
              },
            },
            201,
          );
        }
        throw new Error("unexpected " + path);
      },
    );
    vi.stubGlobal("fetch", fetcher);
    render(<App />);
    fireEvent.change(await screen.findByLabelText("姓名"), {
      target: { value: "  小禾  " },
    });
    fireEvent.change(screen.getByLabelText("密码", { exact: true }), {
      target: { value: "abcdefg" },
    });
    fireEvent.change(screen.getByLabelText("确认密码"), {
      target: { value: "abcdefg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交注册申请" }));
    expect((await screen.findAllByText("密码长度至少 8 位")).length).toBeGreaterThan(0);
    expect(writes).toEqual([]);
    fireEvent.change(screen.getByLabelText("密码", { exact: true }), {
      target: { value: "abcdefgh" },
    });
    fireEvent.change(screen.getByLabelText("确认密码"), {
      target: { value: "abcdefgh" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交注册申请" }));
    expect(
      await screen.findByRole("heading", { name: "申请已提交。" }),
    ).toBeVisible();
    expect(screen.getByText("小禾")).toBeVisible();
    expect(writes).toEqual([
      {
        body: {
          name: "小禾",
          password: "abcdefgh",
          passwordConfirm: "abcdefgh",
        },
        csrf: "anonymous-token",
      },
    ]);
    expect(window.location.pathname).toBe("/register");
    expect(
      fetcher.mock.calls.some(([url]) => String(url).endsWith("/auth/login")),
    ).toBe(false);
  });
});

describe("M5.5 首页排班时长口径", () => {
  it("周一至周日，跨年与闰年月范围正确", () => {
    expect(getHoursRange("2027-01-01", "week")).toEqual({
      startDate: "2026-12-28",
      endDate: "2027-01-03",
    });
    expect(getHoursRange("2028-02-29", "month")).toEqual({
      startDate: "2028-02-01",
      endDate: "2028-02-29",
    });
    expect(getHoursRange("2026-12-06", "day")).toEqual({
      startDate: "2026-12-06",
      endDate: "2026-12-06",
    });
  });
  it("跨店同班和重复响应只计一次，跨夜按真实起止计7小时，取消班次排除", () => {
    const shift = {
      id: "night",
      date: "2026-12-06",
      slot: "overnight",
      employeeId: "e",
      employeeName: "小禾",
      shopIds: ["A", "B"],
      shopNames: ["甲", "乙"],
      status: "active",
      isHistorical: false,
      version: 1,
      workStarted: false,
      shopCheckins: [],
      startsAt: "2026-12-06T23:00:00+08:00",
      endsAt: "2026-12-07T06:00:00+08:00",
    } satisfies EmployeeScheduleItem;
    expect(
      summarizeScheduleHours([
        shift,
        shift,
        { ...shift, id: "cancelled", status: "cancelled" },
      ]),
    ).toEqual({ hours: 7, count: 1 });
  });
});

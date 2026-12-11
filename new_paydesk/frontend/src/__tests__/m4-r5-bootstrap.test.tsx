import { StrictMode } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { getCsrfSnapshot, resetAllCsrfTokens } from "@/api/client";
import { commonRead, deferred, json, MANAGER, NOW } from "@/test/m4Fixtures";

beforeEach(() => { resetAllCsrfTokens(); window.innerWidth = 1440; });
afterEach(() => { cleanup(); resetAllCsrfTokens(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

describe("R5 已有 Cookie 的新标签初始化", () => {
  it.each(["manager", "employee"] as const)("StrictMode 双初始化：%s 同账号 /me 依次返回仍直接进入工作页", async role => {
    const user = role === "manager" ? MANAGER : { ...MANAGER, id: "employee-a", name: "员工甲", role };
    const firstMe = deferred<Response>(), repeatedMe = deferred<Response>();
    const requests: string[] = [];
    let meReads = 0;
    window.history.replaceState({}, "", role === "manager" ? "/employer/adjustments" : "/employee/wages");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = new URL(String(input), "http://localhost").pathname;
      requests.push(`${init.method ?? "GET"} ${path}`);
      if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
      if (path === "/api/v1/auth/me") {
        meReads++;
        if (meReads === 1) return firstMe.promise;
        if (meReads === 2) return repeatedMe.promise;
        return json({ user, csrfToken: "same-session" });
      }
      if (role === "employee" && path === "/api/v1/wages") return json({ role, items: [{ month: "2026-12", totalAmountCents: 100000, lastPublishedAt: NOW }] });
      return commonRead(path) ?? json({ role, items: [] });
    }));
    render(<StrictMode><App /></StrictMode>);
    await waitFor(() => expect(meReads).toBeGreaterThan(0));
    // The first StrictMode effect has already been cleaned up. Its response must
    // not cause the active initialization for the same cookie to report a switch.
    await act(async () => { firstMe.resolve(json({ user, csrfToken: "same-session" })); });
    await act(async () => { repeatedMe.resolve(json({ user, csrfToken: "same-session" })); });
    await waitFor(() => expect(screen.queryByText("正在初始化安全会话与工作台配置...")).not.toBeInTheDocument());
    expect(screen.queryByText("暂时无法连接后端服务")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "重新连接" })).not.toBeInTheDocument();
    expect(getCsrfSnapshot()).toMatchObject({ sessionUserId: user.id, sessionUserRole: role, sessionCsrfToken: "same-session" });
    if (role === "employee") expect((await screen.findAllByText("¥1,000.00"))[0]).toBeVisible();
    else expect(await screen.findByRole("button", { name: "新增奖惩" })).toBeVisible();
    expect(requests.every(request => request.startsWith("GET "))).toBe(true);
  });
});

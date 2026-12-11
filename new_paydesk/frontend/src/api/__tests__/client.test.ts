import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  IDENTITY_SWITCHED_ERROR_MESSAGE,
  apiRequest,
  getCsrfSnapshot,
  registerApiLifecycleHooks,
  resetAllCsrfTokens,
  setPreauthCsrfToken,
  setSessionCsrfToken,
  setSessionUser,
} from "@/api/client";
import { m1Api } from "@/api/m1";

describe("双阶段 CSRF 协议与统一错误映射", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    resetAllCsrfTokens();
    registerApiLifecycleHooks({});
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("登录前公开写接口在无 preauthCsrfToken 时自动拉取 /setup/status 并附带 X-CSRF-Token", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          {
            status: 200,
            headers: { "X-CSRF-Token": "preauth-token-001" },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "u-1",
              name: "张店长",
              role: "manager",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "session-token-999",
          }),
          { status: 200 }
        )
      );

    const res = await apiRequest<{ csrfToken: string }>("/api/v1/auth/login", {
      method: "POST",
      body: { name: "张店长", password: "ValidPassword123" },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/setup/status");
    const loginOptions = fetchMock.mock.calls[1][1] as RequestInit;
    expect((loginOptions.headers as Record<string, string>)["X-CSRF-Token"]).toBe(
      "preauth-token-001"
    );
    expect(res.csrfToken).toBe("session-token-999");
    expect(getCsrfSnapshot().sessionCsrfToken).toBe("session-token-999");
  });

  it("公开写接口遭遇 403 CSRF_INVALID 时自动重拉 /setup/status 刷新 token 并重试成功", async () => {
    setPreauthCsrfToken("expired-preauth");

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "CSRF 校验失败" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          {
            status: 200,
            headers: { "X-CSRF-Token": "fresh-preauth-002" },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "u-2",
              name: "李四",
              role: "employee",
              status: "pending",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
          }),
          { status: 201 }
        )
      );

    await apiRequest("/api/v1/auth/register", {
      method: "POST",
      body: {
        name: "李四",
        password: "ValidPassword123",
        passwordConfirm: "ValidPassword123",
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const retryInit = fetchMock.mock.calls[2][1] as RequestInit;
    expect((retryInit.headers as Record<string, string>)["X-CSRF-Token"]).toBe(
      "fresh-preauth-002"
    );
  });

  it("退出登录成功后清空 sessionCsrfToken，并对 VERSION_CONFLICT / RATE_LIMITED 生成友好中文提示", async () => {
    const onVersionConflict = vi.fn();
    registerApiLifecycleHooks({ onVersionConflict });

    // 先模拟改密更新 sessionCsrfToken
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "u-1",
              name: "张店长",
              role: "manager",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "initial-session",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 })
      );

    await apiRequest("/api/v1/auth/me");
    expect(getCsrfSnapshot().sessionCsrfToken).toBe("initial-session");

    await apiRequest("/api/v1/auth/logout", { method: "POST" });
    expect(getCsrfSnapshot().sessionCsrfToken).toBeNull();

    // 模拟 VERSION_CONFLICT
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: "VERSION_CONFLICT", message: "请求无法完成" },
        }),
        { status: 409 }
      )
    );

    await expect(apiRequest("/api/v1/shops")).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
      message: "数据已被其他人更新，已为您刷新最新数据",
    });
    expect(onVersionConflict).toHaveBeenCalledTimes(1);

    // 模拟 RATE_LIMITED
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "RATE_LIMITED",
            message: "请求无法完成",
            details: { retryAfter: 180 },
          },
        }),
        { status: 429, headers: { "Retry-After": "180" } }
      )
    );

    try {
      await apiRequest("/api/v1/time");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      expect((err as ApiClientError).message).toBe(
        "操作过于频繁，请等待 180 秒后再试"
      );
    }
  });

  it("认证后写接口（含 logout）遭遇 403 CSRF_INVALID 时自动通过 /auth/me 刷新 sessionCsrfToken 并透明重试成功", async () => {
    setSessionCsrfToken("stale-session-token");

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "安全凭证无效，请刷新后重试" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "u-1",
              name: "张店长",
              role: "manager",
              status: "approved",
              version: 1,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "fresh-session-token-888",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 })
      );

    const res = await m1Api.logout("req-logout-retry");
    expect(res).toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/auth/logout");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/auth/me");
    expect(fetchMock.mock.calls[2][0]).toBe("/api/v1/auth/logout");

    const retryInit = fetchMock.mock.calls[2][1] as RequestInit;
    const retryHeaders = retryInit.headers as Record<string, string>;
    expect(retryHeaders["X-CSRF-Token"]).toBe("fresh-session-token-888");
    expect(retryHeaders["X-Request-Id"]).toBe("req-logout-retry");
    expect(getCsrfSnapshot().sessionCsrfToken).toBeNull();
  });

  it("认证后写接口遇 403 CSRF_INVALID 且 /auth/me 返回 401 时：业务写接口触发未授权钩子，logout 直接视为会话已失效", async () => {
    const onUnauthorized = vi.fn();
    registerApiLifecycleHooks({ onUnauthorized });
    setSessionCsrfToken("stale-csrf-1");

    // 1. 普通业务写接口
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "CSRF 校验失败" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "AUTH_REQUIRED", message: "请先登录" },
          }),
          { status: 401 }
        )
      );

    await expect(
      apiRequest("/api/v1/shops", {
        method: "POST",
        body: { name: "测试门店", note: null, version: 0 },
      })
    ).rejects.toMatchObject({
      status: 401,
      code: "AUTH_REQUIRED",
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getCsrfSnapshot().sessionCsrfToken).toBeNull();

    // 2. logout 写接口遇 403 -> /auth/me 401 视为已注销
    setSessionCsrfToken("stale-csrf-2");
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "CSRF 校验失败" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "AUTH_REQUIRED", message: "请先登录" },
          }),
          { status: 401 }
        )
      );

    await expect(m1Api.logout()).resolves.toEqual({ success: true });
    expect(getCsrfSnapshot().sessionCsrfToken).toBeNull();
  });

  it("logout 遭遇 500 或网络错误时保留 sessionCsrfToken 并向上抛出异常；遭遇 401 时正常视为已注销", async () => {
    setSessionCsrfToken("keep-alive-session-csrf");

    // 1. 500 错误：不得清空 sessionCsrfToken，且必须抛出异常
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: "INTERNAL_ERROR", message: "服务器内部故障" },
        }),
        { status: 500 }
      )
    );

    await expect(m1Api.logout()).rejects.toMatchObject({
      status: 500,
      code: "INTERNAL_ERROR",
    });
    expect(getCsrfSnapshot().sessionCsrfToken).toBe("keep-alive-session-csrf");

    // 2. 网络断连：不得清空 sessionCsrfToken，且必须抛出异常
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(m1Api.logout()).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
    expect(getCsrfSnapshot().sessionCsrfToken).toBe("keep-alive-session-csrf");

    // 3. 401 AUTH_REQUIRED：代表服务端会话确实已失效，视为已安全退出并清空令牌
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: "AUTH_REQUIRED", message: "会话已过期" },
        }),
        { status: 401 }
      )
    );

    await expect(m1Api.logout()).resolves.toEqual({ success: true });
    expect(getCsrfSnapshot().sessionCsrfToken).toBeNull();
  });

  it("已绑定 sessionUserId 的同一用户遭遇 403 CSRF_INVALID 时，通过 /auth/me 校验身份一致后透明重试成功", async () => {
    const onIdentityChanged = vi.fn();
    registerApiLifecycleHooks({ onIdentityChanged });

    setSessionCsrfToken("emp-a-old-csrf");
    setSessionUser({ id: "u-emp-a", role: "employee" });

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "CSRF 令牌已轮换" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "u-emp-a",
              name: "员工甲",
              role: "employee",
              status: "approved",
              version: 2,
              createdAt: "2026-11-30T08:00:00+08:00",
            },
            csrfToken: "emp-a-fresh-csrf",
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ roundNumber: 1, myUsedByRound: [1, 0, 0] }),
          { status: 200 }
        )
      );

    const res = await apiRequest<{ roundNumber: number }>(
      "/api/v1/grab-plans/plan-1/claims",
      {
        method: "POST",
        requestId: "req-same-user-claim",
        body: { version: 1, date: "2026-12-03", slot: "morning", shopIds: ["s1"] },
      }
    );

    expect(res.roundNumber).toBe(1);
    expect(onIdentityChanged).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/grab-plans/plan-1/claims");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/auth/me");
    expect(fetchMock.mock.calls[2][0]).toBe("/api/v1/grab-plans/plan-1/claims");

    const retryHeaders = (fetchMock.mock.calls[2][1] as RequestInit)
      .headers as Record<string, string>;
    expect(retryHeaders["X-CSRF-Token"]).toBe("emp-a-fresh-csrf");
    expect(retryHeaders["X-Request-Id"]).toBe("req-same-user-claim");
    expect(getCsrfSnapshot().sessionUserId).toBe("u-emp-a");
    expect(getCsrfSnapshot().sessionCsrfToken).toBe("emp-a-fresh-csrf");
  });

  it("跨标签页切换账号或角色变更时：写请求遭遇 403 CSRF_INVALID 后严禁自动重发，同步最新身份并触发 onIdentityChanged", async () => {
    const onIdentityChanged = vi.fn();
    registerApiLifecycleHooks({ onIdentityChanged });

    // 1. 模拟标签页 1 停留在员工甲（u-emp-a），但浏览器会话已在标签页 2 切为员工乙（u-emp-b）
    setSessionCsrfToken("emp-a-stale-csrf");
    setSessionUser({ id: "u-emp-a", role: "employee" });

    const switchedUserB = {
      id: "u-emp-b",
      name: "员工乙",
      role: "employee" as const,
      status: "approved" as const,
      version: 1,
      createdAt: "2026-11-30T09:00:00+08:00",
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "CSRF 校验失败" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: switchedUserB,
            csrfToken: "emp-b-session-csrf",
          }),
          { status: 200 }
        )
      );

    await expect(
      apiRequest("/api/v1/grab-plans/plan-1/claims", {
        method: "POST",
        requestId: "req-cross-tab-claim",
        body: { version: 1, date: "2026-12-03", slot: "morning", shopIds: ["s1"] },
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "VERSION_CONFLICT",
      message: IDENTITY_SWITCHED_ERROR_MESSAGE,
    });

    // 断言仅发起过 1 次原写请求 + 1 次 /auth/me，绝未用员工乙的 CSRF Token 重发第二次写请求
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/grab-plans/plan-1/claims");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/auth/me");
    expect(onIdentityChanged).toHaveBeenCalledTimes(1);
    expect(onIdentityChanged).toHaveBeenCalledWith(switchedUserB);
    expect(getCsrfSnapshot().sessionCsrfToken).toBe("emp-b-session-csrf");
    expect(getCsrfSnapshot().sessionUserId).toBe("u-emp-b");
    expect(getCsrfSnapshot().sessionUserRole).toBe("employee");

    // 2. 模拟同账号 ID 但角色已变更（如 u-mgr-1 由 manager 被降级为 employee）
    fetchMock.mockReset();
    onIdentityChanged.mockReset();
    setSessionCsrfToken("mgr-stale-csrf");
    setSessionUser({ id: "u-mgr-1", role: "manager" });

    const demotedUser = {
      id: "u-mgr-1",
      name: "张店长",
      role: "employee" as const,
      status: "approved" as const,
      version: 3,
      createdAt: "2026-11-30T08:00:00+08:00",
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "CSRF_INVALID", message: "CSRF 校验失败" },
          }),
          { status: 403 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: demotedUser,
            csrfToken: "demoted-fresh-csrf",
          }),
          { status: 200 }
        )
      );

    await expect(
      apiRequest("/api/v1/shops", {
        method: "POST",
        body: { name: "新分店", note: null, version: 0 },
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "VERSION_CONFLICT",
      message: IDENTITY_SWITCHED_ERROR_MESSAGE,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onIdentityChanged).toHaveBeenCalledTimes(1);
    expect(onIdentityChanged).toHaveBeenCalledWith(demotedUser);
    expect(getCsrfSnapshot().sessionUserId).toBe("u-mgr-1");
    expect(getCsrfSnapshot().sessionUserRole).toBe("employee");
  });
});

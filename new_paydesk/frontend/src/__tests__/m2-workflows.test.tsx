import * as React from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeViteBasePath } from "@/lib/basePath";
import { resetAllCsrfTokens } from "@/api/client";
import { AuthProvider } from "@/contexts/AuthContext";
import { EmployeeGrabPage } from "@/pages/employee/EmployeeGrabPage";
import { EmployeeSchedulesPage } from "@/pages/employee/EmployeeSchedulesPage";
import { EmployerGrabPlansPage } from "@/pages/employer/EmployerGrabPlansPage";
import { EmployerSchedulesPage } from "@/pages/employer/EmployerSchedulesPage";
import { EmployerShiftChangesPage } from "@/pages/employer/EmployerShiftChangesPage";

const EMPLOYEE_USER = {
  id: "u-emp-1",
  name: "赵六",
  role: "employee" as const,
  status: "approved" as const,
  version: 1,
  createdAt: "2026-11-30T08:00:00+08:00",
};

const MANAGER_USER = {
  id: "u-mgr-1",
  name: "张店长",
  role: "manager" as const,
  status: "approved" as const,
  version: 1,
  createdAt: "2026-11-30T08:00:00+08:00",
};

const STAFF_USERS_LIST = [
  { ...MANAGER_USER, rateBp: null },
  { ...EMPLOYEE_USER, rateBp: 7000 },
];

function renderPageWithAuth(
  initialEntry: string,
  routePath: string,
  ui: React.ReactElement
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route path={routePath} element={ui} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("M2 核心工作流、红线 4 打卡解耦、幂等抢班、退转换班与受控表单单测", () => {
  const fetchMock = vi.fn();
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetAllCsrfTokens();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    window.innerWidth = 390;
    consoleErrorSpy = vi.spyOn(console, "error");
  });

  afterEach(() => {
    const errorMessages = consoleErrorSpy.mock.calls
      .flat()
      .map((arg: unknown) => String(arg))
      .join("\n");
    expect(errorMessages).not.toContain("Maximum update depth exceeded");
    consoleErrorSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("normalizeViteBasePath 支持根路径与子路径自动补全尾斜杠", () => {
    expect(normalizeViteBasePath(undefined)).toBe("/");
    expect(normalizeViteBasePath("")).toBe("/");
    expect(normalizeViteBasePath("/")).toBe("/");
    expect(normalizeViteBasePath("/paydesk")).toBe("/paydesk/");
    expect(normalizeViteBasePath("paydesk/")).toBe("/paydesk/");
  });

  it("红线 4 打卡解耦（员工端 & 店长端）：workStarted=true 且 checkedIn=false 时渲染『未打卡』+ 锁定标志，绝不误报为已打卡；checkedIn=true 时精确展示打卡时间", async () => {
    // 1) 员工端：workStarted=true 但 shopCheckins checkedIn=false -> 必须显示「未打卡」与「已锁定（不可退改）」，严禁出现「已打卡」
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
          JSON.stringify({ user: EMPLOYEE_USER, csrfToken: "sess-emp" }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/shops")) {
        return new Response(
          JSON.stringify({
            items: [{ id: "s1", name: "小婵租号", status: "active" }],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/schedules/week")) {
        return new Response(
          JSON.stringify({
            role: "employee",
            startDate: "2026-11-30",
            endDate: "2026-12-06",
            items: [
              {
                id: "sch-locked-uncheck",
                date: "2026-12-01",
                slot: "morning",
                employeeId: EMPLOYEE_USER.id,
                employeeName: EMPLOYEE_USER.name,
                shopIds: ["s1"],
                shopNames: ["小婵租号"],
                status: "active",
                workStarted: true,
                isHistorical: false,
                version: 2,
                startsAt: "2026-12-01T06:00:00+08:00",
                endsAt: "2026-12-01T13:00:00+08:00",
                shopCheckins: [
                  {
                    shopId: "s1",
                    shopName: "小婵租号",
                    checkedIn: false,
                    enteredAt: null,
                  },
                ],
              },
            ],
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

    const empView = renderPageWithAuth(
      "/employee/schedules?date=2026-12-01",
      "/employee/schedules",
      <EmployeeSchedulesPage />
    );

    expect(
      (await screen.findAllByText("未打卡")).length
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("已锁定（不可退改）").length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/已打卡/)).not.toBeInTheDocument();
    expect(screen.queryByText(/已上班/)).not.toBeInTheDocument();

    empView.unmount();

    // 2) 店长端：同时验证 checkedIn=false (workStarted=true) 与 checkedIn=true (enteredAt 有值) 的双店真实打卡展示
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
          JSON.stringify({ user: MANAGER_USER, csrfToken: "sess-mgr" }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/shops")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "s1",
                name: "小婵租号",
                status: "active",
                note: null,
                version: 1,
                createdAt: "2026-11-30T08:00:00+08:00",
              },
              {
                id: "s2",
                name: "二店旗舰",
                status: "active",
                note: null,
                version: 1,
                createdAt: "2026-11-30T08:00:00+08:00",
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/users")) {
        return new Response(
          JSON.stringify({ items: STAFF_USERS_LIST }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/schedules")) {
        return new Response(
          JSON.stringify({
            role: "manager",
            items: [
              {
                id: "sch-mgr-1",
                date: "2026-12-01",
                slot: "morning",
                employeeId: EMPLOYEE_USER.id,
                employeeName: EMPLOYEE_USER.name,
                shopIds: ["s1", "s2"],
                shopNames: ["小婵租号", "二店旗舰"],
                status: "active",
                source: "manual",
                workStarted: true,
                isHistorical: false,
                version: 3,
                updatedAt: "2026-12-01T06:10:00+08:00",
                wageDisplay: null,
                historyWages: null,
                shopCheckins: [
                  {
                    shopId: "s1",
                    shopName: "小婵租号",
                    checkedIn: false,
                    enteredAt: null,
                  },
                  {
                    shopId: "s2",
                    shopName: "二店旗舰",
                    checkedIn: true,
                    enteredAt: "2026-12-01T06:08:00+08:00",
                  },
                ],
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    });

    renderPageWithAuth(
      "/employer/schedules",
      "/employer/schedules",
      <EmployerSchedulesPage />
    );

    expect(await screen.findByText("排班已锁定")).toBeInTheDocument();
    expect(screen.getByText("未打卡")).toBeInTheDocument();
    expect(screen.getByText("已打卡 06:08")).toBeInTheDocument();
  });

  it("员工三轮抢班与 useSubmitIntent 幂等：勾选同日同班多家有余位门店提交，首次网络异常后点击重试携带完全相同的 X-Request-Id", async () => {
    const capturedClaimRequests: Array<{
      requestId: string | null;
      body: unknown;
    }> = [];
    let claimCallCount = 0;
    let planVersion = 1;
    let grabReadCount = 0;

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-grab" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(
            JSON.stringify({ user: EMPLOYEE_USER, csrfToken: "sess-grab" }),
            { status: 200 }
          );
        }
        if (
          url.includes("/api/v1/grab-plans/plan-dec-w1/claims") &&
          init?.method === "POST"
        ) {
          claimCallCount += 1;
          const headers = new Headers(init.headers);
          capturedClaimRequests.push({
            requestId: headers.get("X-Request-Id"),
            body: JSON.parse(String(init.body)),
          });

          if (claimCallCount === 1) {
            planVersion = 2;
            throw new TypeError("Failed to fetch");
          }

          return new Response(
            JSON.stringify({
              roundNumber: 1,
              myUsedByRound: [1, 0, 0],
              schedule: {
                id: "sch-claimed-1",
                date: "2026-12-03",
                slot: "morning",
                employeeId: EMPLOYEE_USER.id,
                employeeName: EMPLOYEE_USER.name,
                shopIds: ["s1", "s2"],
                shopNames: ["小婵租号", "二店旗舰"],
                status: "active",
                source: "grab",
                workStarted: false,
                isHistorical: false,
                version: 1,
                updatedAt: "2026-12-01T10:05:00+08:00",
                shopCheckins: [
                  {
                    shopId: "s1",
                    shopName: "小婵租号",
                    checkedIn: false,
                    enteredAt: null,
                  },
                  {
                    shopId: "s2",
                    shopName: "二店旗舰",
                    checkedIn: false,
                    enteredAt: null,
                  },
                ],
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/grab-plans")) {
          grabReadCount += 1;
          const response = {
            role: "employee",
            serverNowEpochMs: Date.parse("2026-12-01T10:00:00+08:00"),
            items: [
              {
                id: "plan-dec-w1",
                name: "12月首周三轮抢班",
                startDate: "2026-12-03",
                endDate: "2026-12-05",
                closed: claimCallCount > 0,
                version: planVersion,
                currentRound: claimCallCount > 0 ? null : 1,
                rounds: [
                  {
                    opens: "2026-12-01T09:30:00+08:00",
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
                    quota: 3,
                  },
                ],
                myUsedByRound: [0, 0, 0],
                cells: [
                  {
                    date: "2026-12-03",
                    slot: "morning",
                    shopId: "s1",
                    shopName: "小婵租号",
                    shopActive: true,
                    capacity: 1,
                    used: 0,
                    remaining: 1,
                    mine: false,
                  },
                  {
                    date: "2026-12-03",
                    slot: "morning",
                    shopId: "s2",
                    shopName: "二店旗舰",
                    shopActive: true,
                    capacity: 1,
                    used: 0,
                    remaining: 1,
                    mine: false,
                  },
                  {
                    date: "2026-12-03",
                    slot: "morning",
                    shopId: "s3",
                    shopName: "三店满员",
                    shopActive: true,
                    capacity: 1,
                    used: 1,
                    remaining: 0,
                    mine: false,
                  },
                ],
              },
            ],
          };
          if (claimCallCount > 0) {
            response.items.unshift({
              ...response.items[0], id: "refill", name: "补发 · 12月首周三轮抢班",
              closed: false, currentRound: 1, version: 1,
              cells: [{ ...response.items[0].cells[2], remaining: 1, used: 0 }],
            });
          }
          return Response.json(response);
        }
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
    );

    renderPageWithAuth("/employee/grab", "/employee/grab", <EmployeeGrabPage />);

    // 校验第 1 轮开放中与满员禁用按钮
    expect(await screen.findByText("12月首周三轮抢班")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "日视图" }));
    fireEvent.click(screen.getByRole("button", { name: "小婵租号 2026-12-03 早班 可抢" }));
    const fullShopBtn = screen.getByRole("checkbox", { name: "选择 三店满员" });
    expect(fullShopBtn).toBeDisabled();

    // 点格预选第一家，再加选同日同班的第二家。
    const shop1Btn = screen.getByRole("checkbox", { name: "选择 小婵租号" });
    const shop2Btn = screen.getByRole("checkbox", { name: "选择 二店旗舰" });
    expect(shop1Btn).toBeChecked();
    expect(shop2Btn).not.toBeChecked();
    fireEvent.click(shop2Btn);

    expect(screen.getByText(/已选 2 家门店/)).toBeInTheDocument();
    expect(capturedClaimRequests).toHaveLength(0);

    // 第一次点击「一键提交抢班」：遭遇网络错误
    fireEvent.click(screen.getByRole("button", { name: "提交抢班" }));

    const retryBtn = await screen.findByRole("button", { name: "重试本次抢班" });
    expect(
      screen.getByText(/发送结果待确认/)
    ).toBeInTheDocument();
    expect(capturedClaimRequests).toHaveLength(1);
    expect(screen.getByRole("button", { name: "小婵租号 2026-12-03 早班 已选" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "筛选抢班门店" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "后一天" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "提交抢班" })).toBeDisabled();

    // 旧计划已关闭且有新补发时，仍须先向旧计划重放原版本与原请求体。
    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    await waitFor(() => expect(grabReadCount).toBeGreaterThanOrEqual(2));
    expect(await screen.findByRole("heading", { name: "12月首周三轮抢班" })).toBeVisible();
    expect(await screen.findByRole("combobox", { name: "选择抢班计划" })).toBeDisabled();
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(capturedClaimRequests).toHaveLength(2);
    });

    const firstReq = capturedClaimRequests[0];
    const secondReq = capturedClaimRequests[1];
    expect(firstReq.requestId).toBeTruthy();
    expect(secondReq.requestId).toBe(firstReq.requestId);
    expect(secondReq.body).toEqual(firstReq.body);
    expect(secondReq.body).toEqual({
      version: 1,
      date: "2026-12-03",
      slot: "morning",
      shopIds: ["s1", "s2"],
    });
    expect(await screen.findByRole("heading", { name: "补发 · 12月首周三轮抢班" })).toBeVisible();
  });

  it("退转换班与店长只读：员工发起退班/换班、接收方同意时返回 200 status='invalid' 友好提示，以及店长端严格只读无代审批按钮", async () => {
    const createShiftChangeCalls: Array<{
      requestId: string | null;
      body: Record<string, unknown>;
    }> = [];
    let acceptRequestId: string | null = null;

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-sc" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(
            JSON.stringify({ user: EMPLOYEE_USER, csrfToken: "sess-sc" }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/shops")) {
          return new Response(
            JSON.stringify({
              items: [
                { id: "s1", name: "小婵租号", status: "active" },
                { id: "s2", name: "二店旗舰", status: "active" },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/schedules/week")) {
          return new Response(
            JSON.stringify({
              role: "employee",
              weekStart: "2026-11-30",
              weekEnd: "2026-12-06",
              items: [],
            }),
            { status: 200 }
          );
        }
        if (
          url.includes("/api/v1/shift-changes/colleagues/u-emp-2/shifts") &&
          (!init?.method || init.method === "GET")
        ) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "sch-colleague-1",
                  date: "2026-12-05",
                  slot: "evening",
                  employeeId: "u-emp-2",
                  employeeName: "李四",
                  shopIds: ["s2"],
                  shopNames: ["二店旗舰"],
                  status: "active",
                  source: "manual",
                  workStarted: false,
                  isHistorical: false,
                  version: 2,
                  updatedAt: "2026-12-01T08:00:00+08:00",
                  shopCheckins: [],
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (
          url.includes("/api/v1/shift-changes/req-incoming-1/accept") &&
          init?.method === "POST"
        ) {
          acceptRequestId = new Headers(init.headers).get("X-Request-Id");
          return new Response(
            JSON.stringify({
              request: {
                id: "req-incoming-1",
                kind: "swap",
                status: "invalid",
                applicantId: "u-emp-2",
                applicantName: "李四",
                recipientId: EMPLOYEE_USER.id,
                recipientName: EMPLOYEE_USER.name,
                source: {
                  id: "sch-other-1",
                  date: "2026-12-04",
                  slot: "afternoon",
                  shopIds: ["s2"],
                  shopNames: ["二店旗舰"],
                  version: 5,
                },
                shopIds: ["s2"],
                target: {
                  id: "sch-mine-1",
                  date: "2026-12-03",
                  slot: "morning",
                  shopIds: ["s1"],
                  shopNames: ["小婵租号"],
                  version: 1,
                },
                targetShopIds: ["s1"],
                reason: "家里临时有事希望换班",
                responseReason: "原排班已被店长改派，复核自动失效",
                staleReason: null,
                version: 2,
                createdAt: "2026-12-01T09:00:00+08:00",
                resolvedAt: "2026-12-01T10:15:00+08:00",
                events: [],
              },
            }),
            { status: 200 }
          );
        }
        if (url.endsWith("/api/v1/shift-changes") && init?.method === "POST") {
          const parsedBody = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          createShiftChangeCalls.push({
            requestId: new Headers(init.headers).get("X-Request-Id"),
            body: parsedBody,
          });
          return new Response(
            JSON.stringify({
              request: {
                id: "req-created",
                kind: parsedBody.kind,
                status: parsedBody.kind === "withdraw" ? "completed" : "pending",
                applicantId: EMPLOYEE_USER.id,
                applicantName: EMPLOYEE_USER.name,
                recipientId:
                  parsedBody.kind === "withdraw" ? null : "u-emp-2",
                recipientName:
                  parsedBody.kind === "withdraw" ? null : "李四",
                source: {
                  id: "sch-mine-1",
                  date: "2026-12-03",
                  slot: "morning",
                  shopIds: ["s1"],
                  shopNames: ["小婵租号"],
                  version: 1,
                },
                shopIds: ["s1"],
                target: null,
                targetShopIds: [],
                reason: parsedBody.reason,
                responseReason: null,
                staleReason: null,
                version: 1,
                createdAt: "2026-12-01T10:00:00+08:00",
                resolvedAt: null,
                events: [],
              },
            }),
            { status: 201 }
          );
        }
        if (url.includes("/api/v1/shift-changes")) {
          return new Response(
            JSON.stringify({
              role: "employee",
              myEligibleShifts: [
                {
                  id: "sch-mine-1",
                  date: "2026-12-03",
                  slot: "morning",
                  employeeId: EMPLOYEE_USER.id,
                  employeeName: EMPLOYEE_USER.name,
                  shopIds: ["s1"],
                  shopNames: ["小婵租号"],
                  status: "active",
                  source: "grab",
                  workStarted: false,
                  isHistorical: false,
                  version: 1,
                  updatedAt: "2026-12-01T08:00:00+08:00",
                  shopCheckins: [],
                },
              ],
              colleagues: [{ id: "u-emp-2", name: "李四" }],
              items: [
                {
                  id: "req-incoming-1",
                  kind: "swap",
                  status: "pending",
                  applicantId: "u-emp-2",
                  applicantName: "李四",
                  recipientId: EMPLOYEE_USER.id,
                  recipientName: EMPLOYEE_USER.name,
                  source: {
                    id: "sch-other-1",
                    date: "2026-12-04",
                    slot: "afternoon",
                    shopIds: ["s2"],
                    shopNames: ["二店旗舰"],
                    version: 4,
                  },
                  shopIds: ["s2"],
                  target: {
                    id: "sch-mine-1",
                    date: "2026-12-03",
                    slot: "morning",
                    shopIds: ["s1"],
                    shopNames: ["小婵租号"],
                    version: 1,
                  },
                  targetShopIds: ["s1"],
                  reason: "家里临时有事希望换班",
                  responseReason: null,
                  staleReason: "对方原排班已被修改版本，确认时可能自动失效",
                  version: 1,
                  createdAt: "2026-12-01T09:00:00+08:00",
                  resolvedAt: null,
                  events: [],
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
    );

    const empChangesView = renderPageWithAuth(
      "/employee/schedules?tab=changes",
      "/employee/schedules",
      <EmployeeSchedulesPage />
    );

    // A) 验证接收方同意换班时返回 HTTP 200 status="invalid" 的醒目失效提示
    fireEvent.click(await screen.findByRole("button", { name: "处理" }));
    const acceptSwapBtn = await screen.findByRole("button", {
      name: "同意换班",
    });
    expect(screen.getByText(/对方原排班已被修改版本/)).toBeInTheDocument();
    fireEvent.click(acceptSwapBtn);
    fireEvent.click(await screen.findByRole("button", { name: "确认同意" }));

    expect(
      await screen.findByText("该申请已自动失效，未改动任何排班")
    ).toBeInTheDocument();
    expect(
      screen.getByText("原排班已被店长改派，复核自动失效")
    ).toBeInTheDocument();
    expect(acceptRequestId).toBeTruthy();

    // B) 验证员工发起自助退班（withdraw）
    fireEvent.click(
      screen.getByRole("button", { name: "发起调班申请" })
    );
    const reasonTextarea = await screen.findByLabelText(/申请原因/);
    fireEvent.change(reasonTextarea, { target: { value: "生病请假退班" } });
    fireEvent.click(screen.getByRole("button", { name: "下一步：确认退班" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "确认立即退班" })
    );

    await waitFor(() => {
      expect(createShiftChangeCalls).toHaveLength(1);
    });
    expect(createShiftChangeCalls[0].requestId).toBeTruthy();
    expect(createShiftChangeCalls[0].body).toEqual({
      kind: "withdraw",
      sourceId: "sch-mine-1",
      sourceVersion: 1,
      shopIds: ["s1"],
      reason: "生病请假退班",
    });

    // C) 验证员工发起与同事换班（swap）
    fireEvent.click(
      screen.getByRole("button", { name: "发起调班申请" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "与同事换班" }));

    const recipientSelect = screen.getByRole("combobox", {
      name: "选择接收同事",
    });
    fireEvent.click(recipientSelect);
    fireEvent.click(await screen.findByRole("option", { name: "李四" }));

    const targetShiftSelect = await screen.findByRole("combobox", {
      name: "选择对方可交换班次",
    });
    fireEvent.click(targetShiftSelect);
    fireEvent.click(
      await screen.findByRole("option", { name: /2026-12-05/ })
    );

    const swapReasonInput = screen.getByLabelText(/申请原因/);
    fireEvent.change(swapReasonInput, {
      target: { value: "协商互换周五晚班" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交申请" }));

    await waitFor(() => {
      expect(createShiftChangeCalls).toHaveLength(2);
    });
    expect(createShiftChangeCalls[1].requestId).toBeTruthy();
    expect(createShiftChangeCalls[1].body).toEqual({
      kind: "swap",
      sourceId: "sch-mine-1",
      sourceVersion: 1,
      shopIds: ["s1"],
      recipientId: "u-emp-2",
      targetId: "sch-colleague-1",
      targetVersion: 2,
      targetShopIds: ["s2"],
      reason: "协商互换周五晚班",
    });

    empChangesView.unmount();

    // D) 验证店长访问 /employer/shift-changes 严格只读，绝无同意/拒绝代审批按钮
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/setup/status")) {
        return new Response(
          JSON.stringify({ initialized: true, setupTokenRequired: false }),
          { status: 200, headers: { "X-CSRF-Token": "pre-mgr-sc" } }
        );
      }
      if (url.includes("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({ user: MANAGER_USER, csrfToken: "sess-mgr-sc" }),
          { status: 200 }
        );
      }
      if (url.includes("/api/v1/shift-changes")) {
        return new Response(
          JSON.stringify({
            role: "manager",
            items: [
              {
                id: "req-mgr-view-1",
                kind: "transfer",
                status: "pending",
                applicantId: EMPLOYEE_USER.id,
                applicantName: EMPLOYEE_USER.name,
                recipientId: "u-emp-2",
                recipientName: "李四",
                source: {
                  id: "sch-mine-1",
                  date: "2026-12-03",
                  slot: "morning",
                  shopIds: ["s1"],
                  shopNames: ["小婵租号"],
                  version: 1,
                },
                shopIds: ["s1"],
                target: null,
                targetShopIds: [],
                reason: "临时调休转给李四",
                responseReason: null,
                staleReason: null,
                version: 1,
                createdAt: "2026-12-01T10:20:00+08:00",
                resolvedAt: null,
                events: [],
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    });

    renderPageWithAuth(
      "/employer/shift-changes",
      "/employer/shift-changes",
      <EmployerShiftChangesPage />
    );

    expect(await screen.findByRole("region", { name: "退转/换班只读记录" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "查看" }));
    expect(await screen.findByRole("dialog", { name: "转班详情" })).toBeInTheDocument();
    expect(screen.getByText(/临时调休转给李四/)).toBeInTheDocument();
    expect(screen.getByText("等待接收人确认")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /同意/ })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /拒绝/ })
    ).not.toBeInTheDocument();
  });

  it("周表深链接定位到周一，旧多人班逐人取消后用单次请求换人，冲突时回到最新排班", async () => {
    window.innerWidth = 1440;
    const date = "2026-12-02";
    const requests: Record<string,unknown>[] = [];
    const reads: string[] = [];
    const roster = ["甲", "乙"].map((employeeName, index) => ({
      employeeName, employeeId: "old-" + index, id: "sch-" + index, date, slot: "morning", status: "active",
      shopIds: ["s1"], shopNames: ["一店"], isHistorical: false, workStarted: false, version: 7, shopCheckins: [],
    }));
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input),"http://localhost");
      if (url.pathname.endsWith("/setup/status")) return json({ initialized: true, setupTokenRequired: false });
      if (url.pathname.endsWith("/auth/me")) return json({user: MANAGER_USER, csrfToken: "sess-cell"});
      if (url.pathname.endsWith("/shops")) return json({items:[{id:"s1",name:"一店",status:"active"}]});
      if (url.pathname.endsWith("/users")) return json({items:STAFF_USERS_LIST});
      if (url.pathname.endsWith("/schedules/week")) {
        reads.push(url.searchParams.get("date") ?? "");
        return json({role:"manager",items:roster});
      }
      if (url.pathname.endsWith("/schedules/public-week")) return json({ published:true });
      if (url.pathname.endsWith("/schedules/cell")) {
        requests.push(JSON.parse(String(init?.body)));
        if (requests.length === 1) {
          roster.shift();
          return json({published:true,notified:1});
        }
        return json({error:{code:"VERSION_CONFLICT", message:"排班已变更，请刷新后重试"}},409);
      }
      return json({items:[]});
    });
    renderPageWithAuth("/employer/schedules?date=" + date, "/employer/schedules", <EmployerSchedulesPage />);
    fireEvent.click(await screen.findByRole("button", {name:"甲"}));
    expect(reads[0]).toBe("2026-11-30");
    expect(screen.queryByRole("button", {name:"换人"})).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", {name:"取消班次"}));
    const cancel = await screen.findByRole("button", {name:"确认取消并通知"});
    expect(cancel).toBeDisabled();
    fireEvent.change(screen.getByLabelText("取消原因"), {target:{value:" 历史排班重复 "}});
    fireEvent.click(cancel);
    await waitFor(() => expect(screen.queryByRole("button", {name:"甲"})).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole("button", {name:"乙"}));
    fireEvent.click(await screen.findByRole("button", {name:"换人"}));
    fireEvent.click(await screen.findByRole("button", {name:EMPLOYEE_USER.name}));
    fireEvent.click(await screen.findByRole("button", {name:"返回查看最新排班"}));
    expect(requests).toEqual([
      {date, slot:"morning", shopId:"s1", employeeId:null, previousId:"sch-0", previousVersion:7, reason:"历史排班重复"},
      {date, slot:"morning", shopId:"s1", employeeId:EMPLOYEE_USER.id, previousId:"sch-1", previousVersion:7},
    ]);
    expect(reads.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(screen.getByRole("button", {name:"查看历史"}));
    expect(await screen.findByRole("dialog", {name:"全店排班变更历史"})).toBeInTheDocument();
  });

  it("抢班表尊重服务端已占用标记，停用门店不计入待抢，真实动态关联店铺和班次", async () => {
    const day = "2026-12-14";
    const vacancy = {date:day, shopId:"s1", shopName:"一店", capacity:1, used:0, remaining:1, shopActive:true, assignees:[]};
    const plan = {
      id:"plan", name:"本期计划", startDate:day, endDate:day, closed:false, currentRound:1, version:1,
      rounds:[9,11,13].map(hour => ({
        opens:"2026-12-01T" + String(hour).padStart(2,"0") + ":00",
        closes:"2026-12-01T" + (hour + 1) + ":00", quota:2,
      })),
      cells:[
        {...vacancy,slot:"morning",remaining:0},
        {...vacancy,slot:"afternoon",remaining:0,used:1,assignees:[{employeeName:"小东",employeeId:"a",roundNumber:1}]},
        {...vacancy,slot:"evening"},
        {...vacancy,slot:"overnight",shopId:"s2",shopName:"二店",shopActive:false},
      ],
      events:[{id:1,actorName:"小东",action:"claim",createdAt:"2026-12-01T09:12:00+08:00",shopIds:["s1"],slot:"afternoon",date:day}],
    };
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/setup/status")) return Response.json({ initialized:true,setupTokenRequired:false });
      if (url.includes("/auth/me")) return Response.json({user: MANAGER_USER, csrfToken: "sess-grab"});
      if (url.includes("/grab-plans")) return Response.json({role:"manager",items:[plan],serverNowEpochMs:Date.parse("2026-12-01T09:26:00+08:00")});
      return Response.json({items:[{id:"s1",name:"一店",status:"active"},{id:"s2",name:"二店",status:"inactive"}]});
    });
    renderPageWithAuth("/employer/grab-plans", "/employer/grab-plans", <EmployerGrabPlansPage />);
    expect(await screen.findByText("已占用")).toBeInTheDocument();
    expect(screen.getByText("已抢 1 班 · 待抢 1 班")).toBeInTheDocument();
    expect(screen.getByText("已抢 0 班 · 待抢 0 班")).toBeInTheDocument();
    expect(screen.getByText("抢得").parentElement).toHaveTextContent("09:12小东抢得12月14日一店下午班");
    fireEvent.click(screen.getByRole("button",{name:/二店/}));
    expect(screen.getByText("停用")).toBeInTheDocument();
  });

  it.each([
    { closed: false, full: false },
    { closed: true, full: true },
  ])("补发按最新排班跳过已安排的门店班次，不改原计划 %o", async ({ closed, full }) => {
    const day = "2026-12-15";
    const now = Date.parse("2026-12-14T11:00:00+08:00");
    const shop = { id: "s1", name: "云杉体验店", status: "active" };
    const plan = {
      id: "original", name: "下周抢班", closed, currentRound: null, version: 2,
      startDate: day, endDate: day, events: [],
      rounds: [1, 2, 3].map((hour) => ({
        opens: `2026-12-13T0${hour}:00`, closes: `2026-12-13T0${hour}:30`, quota: 2,
      })),
      cells: ["morning", "afternoon", "evening"].map((slot) => ({
        date: day, shopId: shop.id, shopName: shop.name, slot, shopActive: true, used: 0,
        capacity: slot === "evening" ? 0 : 1, remaining: slot === "evening" ? 0 : 1, assignees: [],
      })),
    };
    const requests: Array<{method: string; path: string; body: {cells: Array<{slot: string; capacity: number}>}}> = [];
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname.endsWith("/auth/me")) return Response.json({ user: MANAGER_USER, csrfToken: "csrf" });
      if (url.pathname.endsWith("/setup/status")) return Response.json({ initialized: true, setupTokenRequired: false });
      if (url.pathname.endsWith("/shops")) return Response.json({ items: [shop] });
      if (url.pathname.endsWith("/schedules")) {
        expect(url.searchParams.get("startDate")).toBe(day);
        expect(url.searchParams.get("endDate")).toBe(day);
        const slots = full ? ["morning", "afternoon"] : ["morning"];
        return Response.json({ role: "manager", items: slots.map((slot) => ({
          date: day, slot, status: "active", isHistorical: false, employeeName: "小禾", shopIds: [shop.id],
        })) });
      }
      if (init?.method && init.method !== "GET") {
        requests.push({ method: init.method, path: url.pathname, body: JSON.parse(String(init.body)) });
        return Response.json({ plan: { ...plan, id: "new" } }, { status: 201 });
      }
      return Response.json({ role: "manager", serverNowEpochMs: now, items: [plan] });
    });
    renderPageWithAuth("/employer/grab-plans", "/employer/grab-plans", <EmployerGrabPlansPage />);
    fireEvent.click(await screen.findByRole("button", { name: "补发空班" }));
    const publish = await screen.findByRole("button", { name: "发布抢班计划" });
    fireEvent.click(await screen.findByText(/开放班次/));
    const taken = await screen.findByRole("checkbox", { name: /早班.*已排班.*小禾/ });
    expect(taken).toBeDisabled();
    expect(taken).not.toBeChecked();
    expect(screen.queryByRole("checkbox", { name: /晚班/ })).toBeNull();
    if (full) {
      expect(screen.getByText(/所选范围内没有空缺班次/)).toBeVisible();
      expect(publish).toBeDisabled();
      expect(requests).toHaveLength(0);
    } else {
      expect(screen.getByRole("checkbox", { name: /下午班/ })).toBeChecked();
      fireEvent.click(publish);
      await waitFor(() => expect(requests).toHaveLength(1));
      expect(requests[0]).toMatchObject({ method: "POST", path: "/api/v1/grab-plans" });
      expect(requests[0].body.cells.filter((cell) => cell.capacity > 0)).toEqual([
        { date: day, slot: "afternoon", shopId: shop.id, capacity: 1 },
      ]);
    }
  });

  it("受控表单防坑回归：空班搜索与新建计划不丢失输入，单格保存断网后复用同一请求", async () => {
    const cellRequests: { body: unknown; id: string | null }[] = [];
    let createdPlanPayload: unknown = null;
    let createdPlanReqId: string | null = null;

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-forms" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(
            JSON.stringify({ user: MANAGER_USER, csrfToken: "sess-forms" }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/shops")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "s1",
                  name: "小婵租号",
                  status: "active",
                  note: null,
                  version: 1,
                  createdAt: "2026-11-30T08:00:00+08:00",
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/users")) {
          return new Response(
            JSON.stringify({ items: STAFF_USERS_LIST }),
            { status: 200 }
          );
        }
        if (url.endsWith("/api/v1/schedules/cell")) {
          cellRequests.push({ body: JSON.parse(String(init?.body)), id: new Headers(init?.headers).get("X-Request-Id") });
          if (cellRequests.length === 1) throw new TypeError("连接中断");
          return new Response(JSON.stringify({ published: false, notified: 0 }), { status: 200 });
        }
        if (url.includes("/api/v1/schedules")) {
          return new Response(
            JSON.stringify({ role: "manager", items: [] }),
            { status: 200 }
          );
        }
        if (url.endsWith("/api/v1/grab-plans") && init?.method === "POST") {
          createdPlanReqId = new Headers(init.headers).get("X-Request-Id");
          createdPlanPayload = JSON.parse(String(init.body));
          return new Response(
            JSON.stringify({
              plan: {
                id: "plan-new-1",
                name: "12月中旬抢班计划",
                startDate: "2026-12-03",
                endDate: "2026-12-05",
                closed: false,
                version: 1,
                currentRound: null,
                rounds: [
                  {
                    opens: "2026-12-02T10:00:00+08:00",
                    closes: "2026-12-02T12:00:00+08:00",
                    quota: 2,
                  },
                  {
                    opens: "2026-12-02T14:00:00+08:00",
                    closes: "2026-12-02T16:00:00+08:00",
                    quota: 2,
                  },
                  {
                    opens: "2026-12-02T18:00:00+08:00",
                    closes: "2026-12-02T20:00:00+08:00",
                    quota: 3,
                  },
                ],
                cells: [],
                events: [],
              },
            }),
            { status: 201 }
          );
        }
        if (url.includes("/api/v1/grab-plans")) {
          return new Response(
            JSON.stringify({
              role: "manager",
              serverNowEpochMs: Date.parse("2026-12-01T10:00:00+08:00"),
              items: [],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
    );

    // 1) 排班新建弹窗连续打字保持测试
    const schedView = renderPageWithAuth(
      "/employer/schedules",
      "/employer/schedules",
      <EmployerSchedulesPage />
    );

    fireEvent.click(await screen.findByRole("button", { name: /小婵租号 .* 早班 添加员工/ }));
    const search = await screen.findByLabelText("搜索员工姓名");
    fireEvent.change(search, { target: { value: "赵" } });
    fireEvent.change(search, { target: { value: "赵六" } });
    expect(search).toHaveValue("赵六");
    fireEvent.click(screen.getByRole("button", { name: "赵六" }));
    fireEvent.click(await screen.findByRole("button", { name: "重试本次操作" }));
    await waitFor(() => expect(cellRequests).toHaveLength(2));
    expect(cellRequests[0].id).toBeTruthy();
    expect(cellRequests[0].body).toMatchObject({ shopId: "s1", employeeId: "u-emp-1", slot: "morning" });
    expect(cellRequests[1]).toEqual(cellRequests[0]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    schedView.unmount();

    // 2) 抢班计划新建弹窗连续打字 + 批量生成名额格 + 提交验证
    renderPageWithAuth(
      "/employer/grab-plans",
      "/employer/grab-plans",
      <EmployerGrabPlansPage />
    );

    expect(
      await screen.findByText("尚未创建三轮抢班计划")
    ).toBeInTheDocument();
    const newPlanButtons = screen.getAllByRole("button", {
      name: "新建抢班计划",
    });
    fireEvent.click(newPlanButtons[0]);

    const planNameInput = await screen.findByLabelText("计划名称");
    fireEvent.change(planNameInput, { target: { value: "12月" } });
    expect(planNameInput).toHaveValue("12月");
    fireEvent.change(planNameInput, {
      target: { value: "12月中旬抢班计划" },
    });
    expect(planNameInput).toHaveValue("12月中旬抢班计划");

    const planReasonInput = screen.getByLabelText(/操作原因/);
    fireEvent.change(planReasonInput, { target: { value: "发" } });
    expect(planReasonInput).toHaveValue("发");
    fireEvent.change(planReasonInput, {
      target: { value: "发布12月中旬三轮抢班名额" },
    });
    expect(planReasonInput).toHaveValue("发布12月中旬三轮抢班名额");

    expect(screen.getByText(/开放班次/)).toBeInTheDocument();
    expect(planNameInput).toHaveValue("12月中旬抢班计划");
    expect(planReasonInput).toHaveValue("发布12月中旬三轮抢班名额");

    const publish = screen.getByRole("button", { name: "发布抢班计划" });
    await waitFor(() => expect(publish).toBeEnabled());
    fireEvent.click(publish);

    await waitFor(() => {
      expect(createdPlanPayload).not.toBeNull();
    });
    expect(createdPlanReqId).toBeTruthy();
    const cells = (createdPlanPayload as { cells: Array<{capacity: number}> }).cells;
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.every(cell => cell.capacity === 1)).toBe(true);
    expect(
      (createdPlanPayload as { name: string; reason: string }).name
    ).toBe("12月中旬抢班计划");
    expect(
      (createdPlanPayload as { name: string; reason: string }).reason
    ).toBe("发布12月中旬三轮抢班名额");
  });
});

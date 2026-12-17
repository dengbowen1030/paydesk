import * as React from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens } from "@/api/client";
import type {
  BusinessEntryItem,
  BusinessType,
  EmployeeHandoffShiftItem,
  EmployeeHandoffWorkspaceResponse,
  ProofItem,
  ShiftBrief,
} from "@/api/types";
import type {
  ConversationMessage,
  ConversationMessages,
} from "@/api/chatRooms";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { EmployeeWorkPage } from "@/pages/employee/EmployeeWorkPage";
import { EmployeeChatPage } from "@/pages/employee/EmployeeChatPage";
import { EmployerHandoffPage } from "@/pages/employer/EmployerHandoffPage";

const TODAY = "2026-12-03";
const NOW = "2026-12-03T10:00:00+08:00";
const NOW_MS = Date.parse(NOW);
const USER = {
  id: "employee-m3",
  name: "当班员工",
  role: "employee" as const,
  status: "approved" as const,
  version: 1,
  createdAt: "2026-12-01T08:00:00+08:00",
};
const MANAGER = {
  ...USER,
  id: "manager-m3",
  name: "测试店长",
  role: "manager" as const,
};
const SHOP_ID = "shop-m3";
const SHOP_NAME = "测试一店";
const SHIFT: EmployeeHandoffShiftItem = {
  id: "shift-m3",
  date: TODAY,
  slot: "morning",
  employeeId: USER.id,
  employeeName: USER.name,
  shopIds: [SHOP_ID],
  shopNames: [SHOP_NAME],
  status: "active",
  isHistorical: false,
  version: 2,
  workStarted: true,
  shopCheckins: [
    { shopId: SHOP_ID, shopName: SHOP_NAME, checkedIn: false, enteredAt: null, checkedOut: false, exitedAt: null },
  ],
  startsAt: `${TODAY}T06:00:00+08:00`,
  endsAt: `${TODAY}T13:00:00+08:00`,
  startedShopIds: [],
  canStartWork: true,
};
function checkedInShift(checkedOut = false): EmployeeHandoffShiftItem {
  return {
    ...SHIFT,
    startedShopIds: [SHOP_ID],
    canStartWork: false,
    shopCheckins: [{
      ...SHIFT.shopCheckins[0],
      checkedIn: true,
      enteredAt: NOW,
      checkedOut,
      exitedAt: checkedOut ? NOW : null,
    }],
  };
}

const OTHER_SHIFT: ShiftBrief = {
  ...SHIFT,
  id: "shift-other-m3",
  employeeId: "other-employee",
  employeeName: "另一位员工",
};
const PEER = { employeeId: OTHER_SHIFT.employeeId, employeeName: OTHER_SHIFT.employeeName };
const UNSCHEDULED = { employeeId: "unscheduled", employeeName: "无排班同事" };
const PROOF: ProofItem = {
  id: "proof-m3",
  shiftId: SHIFT.id,
  shopId: SHOP_ID,
  shopName: SHOP_NAME,
  phase: "start",
  submitterId: USER.id,
  submitterName: USER.name,
  mainFileId: "proof-main-m3",
  extraFileIds: [],
  note: "原始凭证备注",
  firstSubmittedAt: `${TODAY}T09:00:00+08:00`,
  editExpiresAt: "2026-12-04T09:00:00+08:00",
  updatedAt: `${TODAY}T09:00:00+08:00`,
  version: 1,
  checkedStatus: "confirmed",
  canEdit: true,
  history: [],
};
const END_PROOF: ProofItem = {
  ...PROOF,
  id: "end-proof-m3",
  phase: "end",
  mainFileId: "end-proof-main-m3",
};
const BUSINESS: BusinessEntryItem = {
  canWithdraw: true,
  id: "biz-m3-existing-001",
  attributionMode: "window",
  sourceShiftId: SHIFT.id,
  targetShiftId: SHIFT.id,
  sourceShift: SHIFT,
  targetShift: SHIFT,
  shopId: SHOP_ID,
  shopName: SHOP_NAME,
  submitterId: USER.id,
  submitterName: USER.name,
  type: "refund",
  typeLabel: "退款",
  formulaModule: "refund",
  amountCents: 1234,
  occurredAt: NOW,
  fileIds: ["business-main-m3"],
  note: "原始业务备注",
  firstSubmittedAt: `${TODAY}T09:00:00+08:00`,
  editExpiresAt: "2026-12-04T09:00:00+08:00",
  updatedAt: `${TODAY}T09:00:00+08:00`,
  version: 1,
  checkedStatus: "pending",
  canEdit: true,
  history: [],
};
const MESSAGE: ConversationMessage = {
  id: 10,
  conversationId: "general",
  senderId: "other-employee",
  senderName: "另一位员工",
  senderRole: "employee",
  text: "失去会话权限后必须消失的交接消息",
  fileIds: ["chat-image-m3"],
  date: TODAY,
  createdAt: NOW,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function uploaded(fileId: string) {
  return json({
    fileId,
    contentType: "image/png",
    sizeBytes: 64,
    contentHash: "a".repeat(64),
  });
}

function imageFile() {
  return new File(
    [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
    "proof.png",
    { type: "image/png" },
  );
}

function AuthReady({ children }: { children: React.ReactNode }) {
  const { isBootstrapping } = useAuth();
  return isBootstrapping ? null : <>{children}</>;
}

const clients: QueryClient[] = [];
function renderPage(
  path: "/employee/work" | `/employee/work?shiftId=${string}` | "/employee/chat" | "/employer/handoff",
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, gcTime: Infinity },
    },
  });
  clients.push(queryClient);
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <AuthReady>
            <Routes>
              <Route path="/employee/work" element={<EmployeeWorkPage />} />
              <Route path="/employee/chat" element={<EmployeeChatPage />} />
              <Route
                path="/employer/handoff"
                element={<EmployerHandoffPage />}
              />
            </Routes>
          </AuthReady>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

interface TestState {
  role?: "employee" | "manager";
  shift: EmployeeHandoffShiftItem;
  otherShifts?: EmployeeHandoffShiftItem[];
  serverNow?: string;
  proofs: ProofItem[];
  business: BusinessEntryItem[];
}

type RequestOverride = (
  url: URL,
  init: RequestInit,
) => Response | Promise<Response> | undefined;
function mockApi(state: TestState, override?: RequestOverride) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), "http://localhost");
      const custom = override?.(url, init);
      if (custom !== undefined) return await custom;
      switch (url.pathname) {
        case "/api/v1/setup/status":
          return json({ initialized: true, setupTokenRequired: false });
        case "/api/v1/auth/me":
          return json({
            user: state.role === "manager" ? MANAGER : USER,
            csrfToken: "csrf-m3-session",
          });
        case "/api/v1/time":
          return json({ iso8601: NOW, epochMs: NOW_MS, tz: "Asia/Shanghai" });
        case "/api/v1/shops":
          return json({
            items: state.shift.shopCheckins.map(({ shopId, shopName }) => ({
              id: shopId, name: shopName, status: "active", version: 1,
            })),
          });
        case "/api/v1/handoff/workspace": {
          const workspace: EmployeeHandoffWorkspaceResponse = {
            role: "employee",
            serverNowEpochMs: Date.parse(state.serverNow ?? NOW),
            serverNowIso: state.serverNow ?? NOW,
            todayBeijing: (state.serverNow ?? NOW).slice(0, 10),
            shifts: [state.shift, ...(state.otherShifts ?? [])],
            windowShops: [
              {
                shopId: SHOP_ID,
                shopName: SHOP_NAME,
                shopStatus: "active",
                inRecentWindow: true,
                recentEmployees: [],
              },
            ],
          };
          return json(workspace);
        }
        case "/api/v1/handoff/records":
          if (state.role === "manager") {
            return json({
              role: "manager",
              date: TODAY,
              serverNowEpochMs: NOW_MS,
              windowShops: [],
              bundles: [
                {
                  shift: state.shift,
                  proofs: state.proofs,
                  businessEntries: state.business,
                  canOpenShiftDetails: true,
                },
              ],
            });
          }
          return json({
            role: "employee",
            date: TODAY,
            serverNowEpochMs: NOW_MS,
            windowShopIds: [SHOP_ID],
            windowShops: [],
            bundles: [],
          });
        case `/api/v1/shifts/${SHIFT.id}/proofs`:
          return json({
            shift: state.shift,
            serverNowEpochMs: NOW_MS,
            items: state.proofs,
          });
        case `/api/v1/shifts/${SHIFT.id}/business-entries`:
          return json({
            shift: state.shift,
            defaultShopIds: [SHOP_ID],
            serverNowEpochMs: NOW_MS,
            items: state.business,
          });
        case `/api/v1/shifts/${SHIFT.id}/business-targets`:
          return json({
            date: url.searchParams.get("date") ?? TODAY,
            attributionAt: NOW,
            windowShifts: [SHIFT, OTHER_SHIFT],
            dateShifts: [SHIFT, OTHER_SHIFT],
            recentEmployeeTargets: [SHIFT, OTHER_SHIFT].map(shift => ({ employeeId: shift.employeeId, employeeName: shift.employeeName, targetShiftId: shift.id })),
            salaryEmployeeTargets: [PEER, UNSCHEDULED],
          });
        case "/api/v1/chat/conversations":
          return json({
            todayBeijing: TODAY,
            serverNowEpochMs: NOW_MS,
            items: [
              {
                id: "general",
                kind: "general",
                name: "总聊天群",
                shopId: null,
                status: "active",
                canSend: true,
              },
              ...state.shift.shopCheckins.map(({ shopId, shopName }) => ({
                id: `shop:${shopId}`,
                kind: "shop",
                name: shopName,
                shopId,
                status: "active",
                canSend: true,
              })),
            ],
          });
        case "/api/v1/chat/conversations/general/messages":
          return json(chatResponse([MESSAGE]));
        default:
          for (const id of state.shift.shopIds) {
            if (url.pathname === `/api/v1/chat/conversations/shop%3A${id}/messages`)
              return json(chatResponse([], { conversationId: `shop:${id}` }));
          }
          throw new Error(
            `未配置的测试请求：${init.method ?? "GET"} ${url.pathname}`,
          );
      }
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function chatResponse(
  items: ConversationMessage[],
  overrides: Partial<ConversationMessages> = {},
): ConversationMessages {
  return {
    date: TODAY,
    todayBeijing: TODAY,
    isReadOnlyDate: false,
    conversationId: "general",
    canSend: true,
    hasMore: false,
    cursor: items.at(-1)?.id ?? null,
    oldestCursor: items[0]?.id ?? null,
    items,
    ...overrides,
  };
}

async function selectOption(label: string, option: string | RegExp) {
  const trigger = screen.getByRole("combobox", { name: label });
  await waitFor(() => expect(trigger).not.toBeDisabled());
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function openBusinessTab() {
  fireEvent.click(await screen.findByRole("tab", { name: "业务记录" }));
}

async function openProof(phase: "start" | "end") {
  const name = phase === "start" ? /^上班凭证/ : /^下班凭证/;
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

async function clickWhenEnabled(name: string | RegExp) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

describe("M3 当班交接、分类业务与群聊权限完整工作流", () => {
  let state: TestState;

  beforeEach(() => {
    resetAllCsrfTokens();
    window.innerWidth = 1440;
    state = { shift: structuredClone(SHIFT), proofs: [], business: [] };
  });

  afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.clear());
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("workStarted 不代表已打卡；分别保存本店上、下班凭证后才能手动打卡", async () => {
    const punches: RequestInit[] = [];
    const order: string[] = [];
    const uploads: FormData[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/proofs/upload") {
        const body = init.body as FormData;
        uploads.push(body);
        return uploaded(body.get("phase") === "start" ? PROOF.mainFileId : END_PROOF.mainFileId);
      }
      if (url.pathname === "/api/v1/proofs/save-batch") {
        const body = JSON.parse(init.body as string);
        const proof = body.phase === "start" ? PROOF : END_PROOF;
        state.proofs.push(proof);
        order.push(body.phase);
        return json({ proofs: [proof] });
      }
      if (url.pathname === "/api/v1/handoff/check-in") {
        order.push("in");
        punches.push(init);
        state.shift = checkedInShift();
        return json({ shift: state.shift, checkedInShopIds: [SHOP_ID], windowShopIds: [SHOP_ID] });
      }
      if (url.pathname === "/api/v1/handoff/check-out") {
        order.push("out");
        punches.push(init);
        state.shift = checkedInShift(true);
        return json({ shift: state.shift, checkedOutShopIds: [SHOP_ID] });
      }
    });
    const { queryClient } = renderPage("/employee/work");
    const invalidations = vi.spyOn(queryClient, "invalidateQueries");
    const submitProof = async (phase: "start" | "end") => {
      await openProof(phase);
      const picker = await screen.findByLabelText("选择凭证截图");
      fireEvent.change(picker, { target: { files: [imageFile()] } });
      await clickWhenEnabled("保存凭证");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const upload = uploads.at(-1);
      expect(upload?.get("phase")).toBe(phase);
      expect(upload?.get("shiftId")).toBe(SHIFT.id);
      expect(upload?.get("shopId")).toBe(SHOP_ID);
    };

    expect(await screen.findByRole("button", { name: "上班打卡" })).toBeDisabled();
    expect(await screen.findByRole("button", { name: /^下班凭证/ })).toBeDisabled();
    expect(screen.queryByText(/^已打卡/)).not.toBeInTheDocument();
    await submitProof("start");
    expect(order).toEqual(["start"]);
    await clickWhenEnabled("上班打卡");
    expect(await screen.findByRole("button", { name: "下班打卡" })).toBeDisabled();
    await submitProof("end");
    expect(order).toEqual(["start", "in", "end"]);
    await clickWhenEnabled("下班打卡");
    expect(await screen.findByRole("button", { name: "下班补充" })).toBeVisible();
    const finished = screen.getByRole("complementary");
    expect(finished).toHaveClass("work-finished");
    expect(within(finished).getByRole("button", { name: "放大上班凭证" })).toBeEnabled();
    expect(within(finished).getByRole("button", { name: "放大下班凭证" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "提交记录" })).not.toBeInTheDocument();
    expect(order).toEqual(["start", "in", "end", "out"]);
    expect(uploads).toHaveLength(2);
    for (const request of punches) {
      expect(request.method).toBe("POST");
      const headers = new Headers(request.headers);
      expect(headers.get("X-CSRF-Token")).toBe("csrf-m3-session");
      expect(headers.get("X-Request-Id")).toBeTruthy();
      expect(JSON.parse(request.body as string)).toEqual({ shiftId: SHIFT.id, shopIds: [SHOP_ID] });
    }
    expect(new Headers(punches[0].headers).get("X-Request-Id")).not.toBe(
      new Headers(punches[1].headers).get("X-Request-Id"),
    );
    expect(invalidations).toHaveBeenCalledWith({ queryKey: ["handoff"] });
    expect(invalidations).toHaveBeenCalledWith({ queryKey: ["schedules"] });
  });

  it("本店有未提交业务时，返回填写保留草稿，明确放弃后才下班打卡", async () => {
    state.shift = checkedInShift();
    state.proofs = [PROOF, END_PROOF];
    const checkouts: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname !== "/api/v1/handoff/check-out") return;
      checkouts.push(init);
      state.shift = checkedInShift(true);
      return json({ shift: state.shift, checkedOutShopIds: [SHOP_ID] });
    });
    renderPage("/employee/work");
    await openBusinessTab();
    fireEvent.change(await screen.findByLabelText("金额（元）"), { target: { value: "15.26" } });
    fireEvent.change(screen.getByLabelText("业务备注"), { target: { value: "顾客原路退回" } });

    const confirm = () => screen.findByRole("alertdialog", { name: "还有业务没提交" });
    await clickWhenEnabled("下班打卡");
    fireEvent.click(within(await confirm()).getByRole("button", { name: "返回填写" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(checkouts).toHaveLength(0);
    expect(screen.getByLabelText("金额（元）")).toHaveValue("15.26");
    expect(screen.getByLabelText("业务备注")).toHaveValue("顾客原路退回");

    await clickWhenEnabled("下班打卡");
    const discard = within(await confirm()).getByRole("button", { name: "放弃草稿并下班" });
    expect(checkouts).toHaveLength(0);
    fireEvent.click(discard);
    await clickWhenEnabled("下班补充");
    expect(await screen.findByLabelText("金额（元）")).toHaveValue("");
    expect(screen.getByLabelText("业务备注")).toHaveValue("");
    expect(checkouts).toHaveLength(1);
    expect(JSON.parse(checkouts[0].body as string)).toEqual({ shiftId: SHIFT.id, shopIds: [SHOP_ID] });
  });

  it.each([
    ["上班", "check-in"],
    ["下班", "check-out"],
  ])("%s打卡结果未知时，轮询刷新后重试仍复用原门店、方向、请求编号与内容", async (label, endpoint) => {
    const finishing = endpoint === "check-out";
    if (finishing) state.shift = checkedInShift();
    state.proofs = finishing ? [PROOF, END_PROOF] : [PROOF];
    const attempts: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname !== `/api/v1/handoff/${endpoint}`) return;
      attempts.push(init);
      state.shift = checkedInShift(finishing);
      if (attempts.length === 1) return Promise.reject(new TypeError("Failed to fetch"));
      return finishing
        ? json({ shift: state.shift, checkedOutShopIds: [SHOP_ID] })
        : json({ shift: state.shift, checkedInShopIds: [SHOP_ID], windowShopIds: [SHOP_ID] });
    });
    const { queryClient } = renderPage("/employee/work");
    await clickWhenEnabled(label + "打卡");
    const retry = "重试" + label + "打卡";
    await screen.findByRole("button", { name: retry });
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["handoff", "workspace"] }); });
    await clickWhenEnabled(retry);
    await waitFor(() => expect(screen.queryByRole("button", { name: retry })).not.toBeInTheDocument());
    expect(attempts).toHaveLength(2);
    expect(JSON.parse(attempts[0].body as string)).toEqual({ shiftId: SHIFT.id, shopIds: [SHOP_ID] });
    expect(attempts[1].body).toBe(attempts[0].body);
    const requestId = new Headers(attempts[0].headers).get("X-Request-Id");
    expect(requestId).toBeTruthy();
    expect(new Headers(attempts[1].headers).get("X-Request-Id")).toBe(requestId);
  });

  it("上传截图后关窗再刷新，草稿标为待提交，不能解锁上班打卡", async () => {
    mockApi(state, (url) => {
      if (url.pathname === "/api/v1/proofs/upload") return uploaded("pending-image");
    });
    renderPage("/employee/work");
    await openProof("start");
    fireEvent.paste(screen.getByLabelText("凭证截图区域"), {
      clipboardData: { files: [imageFile()] },
    });
    await screen.findByAltText(`${SHOP_NAME}主图`);
    await clickWhenEnabled("关闭凭证弹窗");
    await clickWhenEnabled("刷新班次");
    const pending = await screen.findByRole("button", { name: "上班凭证 待提交" });
    expect(screen.getByRole("button", { name: "上班打卡" })).toBeDisabled();
    fireEvent.click(pending);
    expect(await screen.findByAltText(`${SHOP_NAME}主图`)).toHaveAttribute("src", expect.stringContaining("pending-image"));
    expect(screen.getByRole("button", { name: "保存凭证" })).toBeEnabled();
  });

  it("其他门店、其他班次、非本人或没有主图的凭证都不能解锁本店上班打卡", async () => {
    state.proofs = [
      { ...PROOF, id: "other-shop", shopId: "other-shop" },
      { ...PROOF, id: "other-shift", shiftId: OTHER_SHIFT.id },
      { ...PROOF, id: "not-mine", submitterId: OTHER_SHIFT.employeeId },
      { ...PROOF, id: "missing-main", mainFileId: "" },
    ];
    const requests = mockApi(state);
    renderPage("/employee/work");
    expect(await screen.findByText("请先提交上班凭证")).toBeVisible();
    const button = screen.getByRole("button", { name: "上班打卡" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(requests.mock.calls.some(([url]) => String(url).endsWith("/handoff/check-in"))).toBe(false);
  });

  it.each([
    ["05:59:00", "班次开始后可打卡"],
    ["13:00:00", "已过上班打卡时间"],
  ])("服务端北京时间 %s 超出早班打卡窗口，即使有上班凭证也不能上班", async (time, reason) => {
    state.serverNow = `${TODAY}T${time}+08:00`;
    state.shift.canStartWork = false;
    state.proofs = [PROOF];
    mockApi(state);
    renderPage("/employee/work");
    expect(await screen.findByText(reason)).toBeVisible();
    expect(screen.getByRole("button", { name: "上班打卡" })).toBeDisabled();
  });

  it("凭证主图使用 FormData 保留 CSRF，批量保存断网后重试复用同一 X-Request-Id 和请求体", async () => {
    let uploadRequest: RequestInit | undefined;
    let proofUploads = 0;
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/proofs/upload") {
        proofUploads += 1;
        uploadRequest = init;
        return uploaded(PROOF.mainFileId);
      }
      if (url.pathname === "/api/v1/proofs/save-batch") {
        saves.push(init);
        if (saves.length === 1)
          return Promise.reject(new TypeError("Failed to fetch"));
        state.proofs = [PROOF];
        return json({ proofs: state.proofs });
      }
    });
    renderPage("/employee/work");
    await openProof("start");
    expect(screen.queryByLabelText(`${SHOP_NAME}凭证备注`)).not.toBeInTheDocument();
    const area = await screen.findByLabelText("凭证截图区域");
    fireEvent.paste(area, {
      clipboardData: { files: [imageFile()] },
    });
    await waitFor(() => expect(uploadRequest).toBeDefined());
    expect(uploadRequest?.body).toBeInstanceOf(FormData);
    const formData = uploadRequest?.body as FormData;
    expect(formData.get("shiftId")).toBe(SHIFT.id);
    expect(formData.get("shopId")).toBe(SHOP_ID);
    expect(formData.get("phase")).toBe("start");
    expect(formData.get("file")).toBeInstanceOf(File);
    expect(new Headers(uploadRequest?.headers).has("Content-Type")).toBe(false);
    expect(new Headers(uploadRequest?.headers).get("X-CSRF-Token")).toBe(
      "csrf-m3-session",
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "保存凭证" }),
      ).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "保存凭证" }));
    const retry = await screen.findByRole("button", { name: "重试保存凭证" });
    expect(screen.getByLabelText("选择凭证截图")).toBeDisabled();
    fireEvent.paste(area, { clipboardData: { files: [imageFile()] } });
    expect(proofUploads).toBe(1);
    expect(screen.getByRole("button", { name: "关闭凭证弹窗" })).toBeDisabled();
    fireEvent.click(retry);
    await waitFor(() => expect(saves).toHaveLength(2));
    const firstId = new Headers(saves[0].headers).get("X-Request-Id");
    expect(firstId).toBeTruthy();
    expect(new Headers(saves[1].headers).get("X-Request-Id")).toBe(firstId);
    expect(saves[1].body).toBe(saves[0].body);
    expect(JSON.parse(saves[0].body as string)).toMatchObject({
      shiftId: SHIFT.id,
      phase: "start",
      items: [{ shopId: SHOP_ID, version: 0, mainFileId: PROOF.mainFileId }],
    });
  });

  it("跨天轮询换班后，新班凭证不能重放前一班保存失败的内容", async () => {
    const tomorrow = "2026-12-04";
    const next: EmployeeHandoffShiftItem = {
      ...SHIFT, id: "shift-next", date: tomorrow,
      startsAt: tomorrow + "T06:00:00+08:00", endsAt: tomorrow + "T13:00:00+08:00",
    };
    state.serverNow = TODAY + "T23:59:45+08:00";
    state.shift = checkedInShift(true);
    state.proofs = [PROOF, END_PROOF];
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/proofs/upload")
        return uploaded(state.shift.id === next.id ? "new-main" : "previous-extra");
      if (url.pathname === "/api/v1/proofs/save-batch") {
        saves.push(init);
        if (saves.length === 1) return Promise.reject(new TypeError("Failed to fetch"));
        state.proofs = [{ ...PROOF, id: "next-proof", shiftId: next.id, mainFileId: "new-main" }];
        return json({ proofs: state.proofs });
      }
      if (url.pathname === `/api/v1/shifts/${next.id}/business-targets`)
        return json({ windowShifts: [], dateShifts: [], recentEmployeeTargets: [] });
      if (url.pathname.startsWith(`/api/v1/shifts/${next.id}/`))
        return json({ shift: next, serverNowEpochMs: Date.parse(state.serverNow!),
          items: url.pathname.endsWith("/proofs") ? state.proofs : [] });
    });
    const { queryClient } = renderPage("/employee/work");
    await openProof("end");
    fireEvent.paste(await screen.findByLabelText("凭证截图区域"), { clipboardData: { files: [imageFile()] } });
    await screen.findByAltText(`${SHOP_NAME}补充图1`);
    fireEvent.change(screen.getByLabelText(`${SHOP_NAME}修改原因`), { target: { value: "补图" } });
    await clickWhenEnabled("保存凭证");
    await screen.findByRole("button", { name: "重试保存凭证" });
    expect(JSON.parse(saves[0].body as string)).toMatchObject({ shiftId: SHIFT.id, phase: "end" });

    state.shift = next;
    state.proofs = [];
    state.serverNow = tomorrow + "T00:00:15+08:00";
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["handoff", "workspace"] }); });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openProof("start");
    fireEvent.paste(await screen.findByLabelText("凭证截图区域"), { clipboardData: { files: [imageFile()] } });
    await clickWhenEnabled("保存凭证");
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(JSON.parse(saves[1].body as string)).toMatchObject({
      shiftId: next.id, phase: "start",
      items: [{ shopId: SHOP_ID, version: 0, mainFileId: "new-main", extraFileIds: [] }],
    });
    expect(new Headers(saves[1].headers).get("X-Request-Id")).not.toBe(
      new Headers(saves[0].headers).get("X-Request-Id"),
    );
  });

  it("一体凭证列表删除首张后提升下一张，保存保留剩余图片、版本和修改原因", async () => {
    state.proofs = [{ ...PROOF, extraFileIds: ["extra-first", "extra-second"] }];
    let saved: unknown;
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/proofs/save-batch") {
        saved = JSON.parse(init.body as string);
        return json({ proofs: state.proofs });
      }
    });
    renderPage("/employee/work");
    await openProof("start");
    fireEvent.click(await screen.findByRole("button", { name: `移除${SHOP_NAME}主图` }));
    expect(screen.getByAltText(`${SHOP_NAME}主图`)).toHaveAttribute("src", expect.stringContaining("extra-first"));
    expect(screen.getByAltText(`${SHOP_NAME}补充图1`)).toHaveAttribute("src", expect.stringContaining("extra-second"));
    fireEvent.change(screen.getByLabelText(`${SHOP_NAME}修改原因`), { target: { value: "删除重复截图" } });
    fireEvent.click(screen.getByRole("button", { name: "保存凭证" }));
    await waitFor(() => expect(saved).toMatchObject({
      shiftId: SHIFT.id,
      phase: "start",
      items: [{ shopId: SHOP_ID, version: 1, mainFileId: "extra-first", extraFileIds: ["extra-second"], note: PROOF.note, reason: "删除重复截图" }],
    }));
  });

  it("凭证未保存草稿遇后台新版本时保留截图与修改原因，重新载入后使用最新主图", async () => {
    state.proofs = [PROOF];
    let saves = 0;
    mockApi(state, (url) => {
      if (url.pathname === "/api/v1/proofs/upload") return uploaded("draft-extra");
      if (url.pathname === "/api/v1/proofs/save-batch") {
        saves += 1;
        return json({ proofs: state.proofs });
      }
    });
    const { queryClient } = renderPage("/employee/work");
    await openProof("start");
    fireEvent.paste(await screen.findByLabelText("凭证截图区域"), { clipboardData: { files: [imageFile()] } });
    const extra = await screen.findByAltText(`${SHOP_NAME}补充图1`);
    expect(extra).toHaveAttribute("src", expect.stringContaining("draft-extra"));
    const reason = screen.getByLabelText(`${SHOP_NAME}修改原因`);
    fireEvent.change(reason, { target: { value: "补充工作截图" } });
    state.proofs = [{ ...PROOF, version: 2, mainFileId: "new-main" }];
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: ["handoff", "shift-proofs", SHIFT.id],
      });
    });
    await screen.findByText(/^v2 · 可修改剩余/);
    expect(reason).toHaveValue("补充工作截图");
    expect(extra).toBeInTheDocument();
    expect(screen.getByAltText(`${SHOP_NAME}主图`)).toHaveAttribute("src", expect.stringContaining(PROOF.mainFileId));
    fireEvent.click(screen.getByRole("button", { name: "保存凭证" }));
    expect(await screen.findByText(/凭证已有新版本，请重新载入/)).toBeInTheDocument();
    expect(saves).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "重新载入该店凭证" }));
    expect(screen.getByAltText(`${SHOP_NAME}主图`)).toHaveAttribute("src", expect.stringContaining("new-main"));
    expect(screen.queryByAltText(`${SHOP_NAME}补充图1`)).not.toBeInTheDocument();
    expect(screen.getByLabelText(`${SHOP_NAME}修改原因`)).toHaveValue("");
  });

  it("凭证编辑权在服务端校准的 24 小时边界到达时自动转只读", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.setSystemTime(NOW_MS);
    state.proofs = [{ ...PROOF, editExpiresAt: `${TODAY}T10:00:01+08:00` }];
    mockApi(state);
    renderPage("/employee/work");
    await openProof("start");
    expect(await screen.findByLabelText("选择凭证截图")).toBeEnabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(await screen.findByText("首次提交已满 24 小时，如需更正请联系店长")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "保存凭证" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(`${SHOP_NAME}修改原因`)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `移除${SHOP_NAME}主图` })).not.toBeInTheDocument();
    expect(screen.getByAltText(`${SHOP_NAME}主图`)).toHaveAttribute("src", expect.stringContaining(PROOF.mainFileId));
  });

  it("打卡前能准备图文金额但不能提交，打卡后沿用本店原草稿", async () => {
    state.proofs = [PROOF];
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/business-entries/upload") return uploaded("draft-before-checkin");
      if (url.pathname === "/api/v1/handoff/check-in") {
        state.shift = checkedInShift();
        return json({ shift: state.shift, checkedInShopIds: [SHOP_ID], windowShopIds: [SHOP_ID] });
      }
      if (url.pathname.startsWith("/api/v1/business-entries/") && init.method === "PUT") {
        saves.push(init);
        return json({ entry: { ...BUSINESS, ...JSON.parse(init.body as string) } });
      }
    });
    renderPage("/employee/work");
    await openBusinessTab();
    fireEvent.change(await screen.findByLabelText("金额（元）"), { target: { value: "15.26" } });
    fireEvent.change(screen.getByLabelText("业务备注"), { target: { value: "顾客原路退回" } });
    fireEvent.paste(screen.getByLabelText("业务备注"), { clipboardData: { files: [imageFile()] } });
    await screen.findByAltText("业务截图1");
    const submit = screen.getByRole("button", { name: "提交记录" });
    expect(submit).toBeDisabled();
    fireEvent.submit(submit.closest("form")!);
    expect(saves).toHaveLength(0);
    await clickWhenEnabled("上班打卡");
    await waitFor(() => expect(screen.getByRole("button", { name: "提交记录" })).toBeEnabled());
    expect(screen.getByLabelText("金额（元）")).toHaveValue("15.26");
    expect(screen.getByLabelText("业务备注")).toHaveValue("顾客原路退回");
    expect(screen.getByAltText("业务截图1")).toHaveAttribute("src", expect.stringContaining("draft-before-checkin"));
    fireEvent.click(screen.getByRole("button", { name: "提交记录" }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(JSON.parse(saves[0].body as string)).toMatchObject({
      shopId: SHOP_ID, sourceShiftId: SHIFT.id, targetShiftId: SHIFT.id, amountCents: 1526,
      note: "顾客原路退回", fileIds: ["draft-before-checkin"],
    });
  });

  it.each([
    ["shop-b", "测试二店"],
    ["missing-shop", "测试一店"],
  ])("从首页进入当班工作台时只选中该班次已有的门店 %s", async (shop, expected) => {
    state.shift = checkedInShift();
    state.shift.shopIds = [SHOP_ID, "shop-b"];
    state.shift.shopNames = [SHOP_NAME, "测试二店"];
    state.shift.shopCheckins.push({
      shopId: "shop-b", shopName: "测试二店",
      checkedIn: false, enteredAt: null, checkedOut: false, exitedAt: null,
    });
    mockApi(state);
    renderPage(`/employee/work?shiftId=${SHIFT.id}&shopId=${shop}`);
    const rail = within(await screen.findByRole("tablist", { name: "工作门店" }));
    expect(rail.getByRole("tab", { selected: true })).toHaveAccessibleName(new RegExp(expected));
    fireEvent.click(rail.getByRole("tab", { name: /测试一店.*早班/ }));
    expect(rail.getByRole("tab", { selected: true })).toHaveAccessibleName(/测试一店/);
  });

  it("切换门店和刷新班次保留各店草稿，上班状态和下班凭证只属于对应的门店", async () => {
    const second = {
      shopId: "shop-b", shopName: "测试二店",
      checkedIn: false, enteredAt: null, checkedOut: false, exitedAt: null,
    };
    state.shift = checkedInShift();
    state.shift.canStartWork = true;
    state.shift.shopIds = [SHOP_ID, second.shopId];
    state.shift.shopNames = [SHOP_NAME, second.shopName];
    state.shift.shopCheckins.push(second);
    state.proofs = [PROOF];
    const requests = mockApi(state);
    renderPage("/employee/work");
    await openBusinessTab();
    const amount = () => screen.getByRole("textbox", { name: "金额（元）" });
    const firstTab = () => screen.getByRole("tab", { name: /测试一店.*早班/ });
    const secondTab = () => screen.getByRole("tab", { name: /测试二店.*早班/ });
    fireEvent.change(amount(), { target: { value: "12.00" } });
    await waitFor(() => expect(screen.getByRole("button", { name: /^下班凭证/ })).toBeEnabled());
    fireEvent.keyDown(firstTab(), { key: "ArrowRight" });
    expect(secondTab()).toHaveAttribute("aria-selected", "true");
    expect(amount()).toHaveValue("");
    expect(screen.getByRole("button", { name: /^下班凭证/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "上班打卡" })).toBeDisabled();
    fireEvent.change(amount(), { target: { value: "34.50" } });
    const reads = () => requests.mock.calls.filter(([url]) => String(url).endsWith("/handoff/workspace")).length;
    const before = reads();
    await clickWhenEnabled(/刷新.*班次/);
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    await waitFor(() => expect(firstTab()).toBeEnabled());
    expect(secondTab()).toHaveAttribute("aria-selected", "true");
    expect(amount()).toHaveValue("34.50");
    await act(async () => { fireEvent.click(firstTab()); });
    expect(amount()).toHaveValue("12.00");
    await act(async () => { fireEvent.click(secondTab()); });
    expect(amount()).toHaveValue("34.50");
  });

  it.each([
    ["shift-afternoon", "下午班"],
    ["not-in-workspace", "早班"],
  ])("首页传入 %s 时，仅从已授权班次选中对应标签，找不到则回退", async (shiftId, label) => {
    const afternoon: EmployeeHandoffShiftItem = {
      ...SHIFT, id: "shift-afternoon", slot: "afternoon",
      startsAt: `${TODAY}T13:00:00+08:00`, endsAt: `${TODAY}T18:00:00+08:00`,
      canStartWork: false,
    };
    state.otherShifts = [afternoon];
    const requests = mockApi(state, (url) => {
      if (url.pathname === `/api/v1/shifts/${afternoon.id}/business-targets`)
        return json({ windowShifts: [], dateShifts: [], recentEmployeeTargets: [] });
      if (url.pathname.startsWith(`/api/v1/shifts/${afternoon.id}/`))
        return json({ shift: afternoon, serverNowEpochMs: NOW_MS, items: [] });
    });
    renderPage(`/employee/work?shiftId=${shiftId}`);
    expect(await screen.findByRole("tab", { name: new RegExp(SHOP_NAME + ".*" + label), selected: true })).toBeVisible();
    const expectedId = label === "下午班" ? afternoon.id : SHIFT.id;
    await waitFor(() => expect(requests.mock.calls.some(([url]) =>
      String(url).endsWith(`/shifts/${expectedId}/proofs`),
    )).toBe(true));
    expect(requests.mock.calls.some(([url]) => String(url).includes("/shifts/not-in-workspace/"))).toBe(false);
  });

  it.each<[BusinessType, string]>([
    ["refund", "退款"],
    ["transfer", "转账"],
    ["usedDeposit", "顾客用存款/佣金"],
    ["deposit", "顾客存款"],
    ["cost", "成本"],
    ["afterSales", "售后"],
  ])(
    "%s 分类业务按 %s 选择器录入，12.34 元精确转为 1234 分并保留双归属及稳定草稿编号",
    async (type, label) => {
      state.shift = checkedInShift();
      state.proofs = [PROOF];
      let uploadBody: FormData | undefined;
      let saved: { url: URL; init: RequestInit } | undefined;
      mockApi(state, (url, init) => {
        if (url.pathname === "/api/v1/business-entries/upload") {
          uploadBody = init.body as FormData;
          return uploaded("business-new-image");
        }
        if (
          url.pathname.startsWith("/api/v1/business-entries/") &&
          init.method === "PUT"
        ) {
          saved = { url, init };
          return json({
            entry: {
              ...BUSINESS,
              ...JSON.parse(init.body as string),
              id: url.pathname.split("/").at(-1),
            },
          });
        }
      });
      renderPage("/employee/work");
      await openBusinessTab();
      await selectOption("业务类型", label);
      fireEvent.change(screen.getByLabelText("金额（元）"), {
        target: { value: "12.34" },
      });
      expect(
        screen.queryByLabelText("发生时间（北京时间）"),
      ).not.toBeInTheDocument();
      await selectOption("计薪员工", "另一位员工");
      fireEvent.paste(screen.getByLabelText("业务备注"), {
        clipboardData: { files: [imageFile()] },
      });
      await waitFor(() => expect(uploadBody).toBeDefined());
      const draftId = uploadBody?.get("entryId");
      expect(uploadBody?.has("isAfterShiftSupplement")).toBe(false);
      expect(draftId).toMatch(/^[A-Za-z0-9_-]{16,80}$/);
      fireEvent.change(screen.getByLabelText("业务备注"), {
        target: { value: "跨班代录，金额核对无误" },
      });
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "提交记录" }),
        ).not.toBeDisabled(),
      );
      fireEvent.click(screen.getByRole("button", { name: "提交记录" }));
      await waitFor(() => expect(saved).toBeDefined());
      expect(saved?.url.pathname).toBe(`/api/v1/business-entries/${draftId}`);
      expect(JSON.parse(saved?.init.body as string)).not.toHaveProperty("isAfterShiftSupplement");
      expect(JSON.parse(saved?.init.body as string)).toMatchObject({
        type,
        amountCents: 1234,
        sourceShiftId: SHIFT.id,
        targetShiftId: OTHER_SHIFT.id,
        targetEmployeeId: OTHER_SHIFT.employeeId,
        attributionMode: "recent",
        fileIds: ["business-new-image"],
        note: "跨班代录，金额核对无误",
      });
      expect(JSON.parse(saved?.init.body as string)).not.toHaveProperty(
        "occurredAt",
      );
      expect(new Headers(saved?.init.headers).get("X-Request-Id")).toBeTruthy();
    },
  );

  it("下班补充与其他门店的当班草稿隔离，重试时保持请求编号和截图", async () => {
    state.shift = checkedInShift(true);
    state.shift.shopIds = [SHOP_ID, "shop-b"];
    state.shift.shopNames = [SHOP_NAME, "测试二店"];
    state.shift.shopCheckins.push({ ...checkedInShift().shopCheckins[0], shopId: "shop-b", shopName: "测试二店" });
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/business-entries/upload") return uploaded("first-shop-image");
      if (url.pathname.startsWith("/api/v1/business-entries/") && init.method === "PUT") {
        saves.push(init);
        if (saves.length === 1) throw new TypeError("Failed to fetch");
        const entry = { ...BUSINESS, ...JSON.parse(init.body as string), id: url.pathname.split("/").at(-1) };
        state.business = [entry];
        return json({ entry });
      }
    });
    renderPage(`/employee/work?shiftId=${SHIFT.id}&shopId=${SHOP_ID}`);
    await clickWhenEnabled("下班补充");
    const amount = () => screen.getByRole("textbox", { name: "金额（元）" });
    fireEvent.change(amount(), { target: { value: "15.25" } });
    fireEvent.paste(screen.getByLabelText("业务备注"), { clipboardData: { files: [imageFile()] } });
    await clickWhenEnabled("收起下班补充");
    fireEvent.click(screen.getByRole("tab", { name: /测试二店.*早班/ }));
    expect(screen.queryByRole("button", { name: /下班补充/ })).toBeNull();
    expect(amount()).toHaveValue("");
    fireEvent.change(amount(), { target: { value: "38" } });
    fireEvent.click(screen.getByRole("tab", { name: /测试一店.*早班/ }));
    await clickWhenEnabled("继续下班补充");
    expect(amount()).toHaveValue("15.25");
    await clickWhenEnabled("提交记录");
    const retry = await screen.findByRole("button", { name: "重试提交记录" });
    expect(screen.getByRole("button", { name: "收起下班补充" })).toBeDisabled();
    expect(screen.getByRole("tab", { name: /测试二店.*早班/ })).toBeDisabled();
    fireEvent.click(retry);
    await screen.findByRole("button", { name: /查看退款记录/ });
    expect(saves).toHaveLength(2);
    expect(JSON.parse(saves[0].body as string)).toMatchObject({
      isAfterShiftSupplement: true, shopId: SHOP_ID, amountCents: 1525, fileIds: ["first-shop-image"],
    });
    expect(saves[1].body).toBe(saves[0].body);
    const ids = saves.map(call => new Headers(call.headers).get("X-Request-Id"));
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toEqual(ids[0]);
    fireEvent.click(screen.getByRole("tab", { name: /测试二店.*早班/ }));
    expect(amount()).toHaveValue("38");
  });

  it("下班补充复用工作台录入，收起保留草稿，修改补充记录不再新建", async () => {
    state.shift = checkedInShift(true);
    state.proofs = [PROOF, END_PROOF];
    const uploads: FormData[] = [];
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/business-entries/upload") {
        uploads.push(init.body as FormData);
        return uploaded("cost-" + uploads.length);
      }
      if (url.pathname.startsWith("/api/v1/business-entries/") && init.method === "PUT") {
        saves.push(init);
        const body = JSON.parse(init.body as string);
        const entry = {
          ...BUSINESS, ...state.business[0], ...body, id: url.pathname.split("/").at(-1),
          version: body.version + 1, typeLabel: "成本", formulaModule: "cost",
        };
        state.business = [entry];
        return json({ entry });
      }
    });
    renderPage("/employee/work");
    await clickWhenEnabled("下班补充");
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "业务类型" }), { key: "ArrowDown" });
    const options = await screen.findAllByRole("option");
    expect(options.map(option => option.textContent)).toEqual([
      "退款", "转账", "顾客用存款/佣金", "顾客存款", "成本", "换号调薪",
    ]);
    fireEvent.click(screen.getByRole("option", { name: "成本" }));
    fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "33.50" } });
    expect(screen.getByRole("button", { name: "提交记录" })).toBeDisabled();
    fireEvent.paste(screen.getByLabelText("业务备注"), { clipboardData: { files: [imageFile()] } });
    await screen.findByAltText("业务截图1");
    expect(uploads[0].get("isAfterShiftSupplement")).toBe("true");
    expect(uploads[0].get("sourceShiftId")).toBe(SHIFT.id);
    expect(uploads[0].get("shopId")).toBe(SHOP_ID);
    await clickWhenEnabled("收起下班补充");
    expect(screen.queryByLabelText("金额（元）")).toBeNull();
    expect(screen.getByText("已保留未提交的补充草稿")).toBeVisible();
    await clickWhenEnabled("继续下班补充");
    expect(screen.getByLabelText("金额（元）")).toHaveValue("33.50");
    expect(screen.getByAltText("业务截图1")).toHaveAttribute("src", expect.stringContaining("cost-1"));
    await clickWhenEnabled("提交记录");
    const bubble = await screen.findByRole("button", { name: /查看成本记录/ });
    expect(bubble).toHaveTextContent("待核对");
    expect(bubble.parentElement?.querySelector("time")).toHaveTextContent("下班补充");
    expect(state.business[0].id).toBe(uploads[0].get("entryId"));
    expect(JSON.parse(saves[0].body as string)).toMatchObject({
      isAfterShiftSupplement: true, version: 0, type: "cost", sourceShiftId: SHIFT.id,
      shopId: SHOP_ID, targetShiftId: SHIFT.id, targetEmployeeId: USER.id, attributionMode: "recent",
      amountCents: 3350, fileIds: ["cost-1"],
    });

    fireEvent.click(bubble);
    const edit = within(await screen.findByRole("dialog", { name: "编辑分类业务" }));
    fireEvent.keyDown(edit.getByRole("combobox", { name: "业务类型" }), { key: "ArrowDown" });
    expect(await screen.findByRole("option", { name: "成本" })).toBeVisible();
    expect(screen.queryByRole("option", { name: "售后" })).toBeNull();
    expect(screen.queryByRole("option", { name: "换号调薪" })).toBeNull();
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    fireEvent.change(edit.getByLabelText("金额（元）"), { target: { value: "12" } });
    fireEvent.paste(edit.getByLabelText("业务备注"), { clipboardData: { files: [imageFile()] } });
    await edit.findByAltText("业务截图2");
    expect(uploads[1].has("isAfterShiftSupplement")).toBe(false);
    expect(uploads[1].get("entryId")).toBe(uploads[0].get("entryId"));
    expect(edit.getByRole("button", { name: "保存修改" })).toBeDisabled();
    fireEvent.change(edit.getByLabelText("修改原因"), { target: { value: "核实成本" } });
    await clickWhenEnabled("保存修改");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(saves).toHaveLength(2);
    const revision = JSON.parse(saves[1].body as string);
    expect(revision).not.toHaveProperty("isAfterShiftSupplement");
    expect(revision).toMatchObject({ version: 1, amountCents: 1200, reason: "核实成本", fileIds: ["cost-1", "cost-2"] });
    expect(screen.getAllByRole("button", { name: /查看成本记录/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /查看成本记录/ }).parentElement?.querySelector("time")).toHaveTextContent("下班补充");
  });

  it.each([
    ["senderPlus", false], ["senderMinus", false], ["senderPlus", true],
  ] as const)("换号调薪 %s（下班补充 %s）直接发送一笔待核记录，双方等额增减", async (direction, afterShift) => {
    state.shift = checkedInShift(afterShift);
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname.endsWith("/business-targets")) return json({
        windowShifts: [], dateShifts: [], recentEmployeeTargets: [],
        salaryEmployeeTargets: [{ employeeId: USER.id, employeeName: USER.name }, PEER],
      });
      if (url.pathname.endsWith("/business-entries/upload")) {
        expect((init.body as FormData).get("isAfterShiftSupplement")).toBe(afterShift ? "true" : null);
        return uploaded("transfer-image");
      }
      if (url.pathname.startsWith("/api/v1/business-entries/") && init.method === "PUT") {
        saves.push(init);
        const entry = {
          ...BUSINESS, ...JSON.parse(init.body as string), id: url.pathname.split("/").at(-1),
          typeLabel: "换号调薪", targetShift: SHIFT, targetShiftId: SHIFT.id, salaryPeer: PEER,
        };
        state.business = [entry];
        return json({ entry });
      }
    });
    renderPage("/employee/work");
    await openBusinessTab();
    if (afterShift) await clickWhenEnabled("下班补充");
    fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "89" } });
    await selectOption("业务类型", "换号调薪");
    expect(screen.getByLabelText("金额（元）")).toHaveValue("");
    expect(screen.queryByLabelText(/订单号|快捷粘贴/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "我加，对方减" })).toHaveAttribute("aria-pressed", "true");
    const other = screen.getByRole("combobox", { name: "对方员工" });
    await waitFor(() => expect(other).toBeEnabled());
    fireEvent.keyDown(other, { key: "ArrowDown" });
    expect(await screen.findByRole("option", { name: "另一位员工" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: USER.name })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: "另一位员工" }));
    fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "13.01" } });
    if (direction === "senderMinus") {
      fireEvent.click(screen.getByRole("button", { name: "双人对照" }));
      fireEvent.click(screen.getByRole("button", { name: "调换加减" }));
    }
    expect(screen.getByText(/合计 ¥0.00/)).toBeVisible();
    expect(screen.getByText("订单 另一位员工 → 当班员工")).toBeVisible();
    expect(screen.getByRole("button", { name: "发送" })).toBeDisabled();
    fireEvent.paste(screen.getByLabelText("业务备注"), { clipboardData: { files: [imageFile()] } });
    await clickWhenEnabled("发送");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    const message = await screen.findByRole("button", { name: /查看换号调薪记录/ });
    expect(message).toHaveTextContent("待核对");
    const [sender, recipient] = direction === "senderPlus" ? ["+", "-"] : ["-", "+"];
    expect(message).toHaveTextContent(USER.name + sender + "¥13.01");
    expect(message).toHaveTextContent(OTHER_SHIFT.employeeName + recipient + "¥13.01");
    expect(saves).toHaveLength(1);
    const body = JSON.parse(saves[0].body as string);
    expect(body.isAfterShiftSupplement).toBe(afterShift || undefined);
    expect(body).toMatchObject({
      type: "salaryTransfer", salaryDirection: direction, amountCents: 1301,
      sourceShiftId: SHIFT.id, targetEmployeeId: PEER.employeeId,
      attributionMode: "employee", fileIds: ["transfer-image"],
    });
    expect(body).not.toHaveProperty("targetShiftId");
    expect(body).not.toHaveProperty("orderNo");
    await waitFor(() => expect(screen.getByLabelText("金额（元）")).toHaveValue(""));
    await selectOption("业务类型", "退款");
    expect(screen.getByLabelText("金额（元）")).toHaveValue("89");
    expect(screen.queryByRole("button", { name: "移除业务截图1" })).not.toBeInTheDocument();
    fireEvent.click(message);
    const edit = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    expect(edit.queryByLabelText(/订单号/)).not.toBeInTheDocument();
    expect(edit.getByText("订单 另一位员工 → 当班员工")).toBeVisible();
    expect(edit.getByRole("combobox", { name: "业务类型" })).toBeDisabled();
    expect(edit.getByRole("button", { name: direction === "senderPlus" ? "我加，对方减" : "我减，对方加" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  it("更正旧调薪记录仍以原提交人为方向基准，按员工提交并保留发生时间", async () => {
    state.role = "manager";
    const entry = { ...BUSINESS, type: "salaryTransfer", typeLabel: "换号调薪",
      salaryDirection: "senderPlus", attributionMode: "recent", targetShiftId: OTHER_SHIFT.id,
      targetShift: OTHER_SHIFT, canWithdraw: false } as const;
    state.business = [entry];
    let request: RequestInit | undefined;
    mockApi(state, (url, init) => {
      if (url.pathname === `/api/v1/business-entries/${entry.id}` && init.method === "PUT") {
        request = init;
        return json({ entry: { ...entry, ...JSON.parse(init.body as string), version: 2 } });
      }
    });
    renderPage("/employer/handoff");
    fireEvent.click(await screen.findByRole("button", { name: "查看换号调薪详情" }));
    fireEvent.click(screen.getByRole("button", { name: "修改已有业务" }));
    const edit = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    expect(edit.queryByRole("button", { name: "撤回业务" })).toBeNull();
    fireEvent.click(edit.getByRole("button", { name: "当班员工减，对方加" }));
    expect(edit.getByText("订单 另一位员工 → 当班员工")).toBeVisible();
    fireEvent.change(edit.getByLabelText("修改原因"), { target: { value: "方向更正" } });
    await waitFor(() => expect(edit.getByRole("button", { name: "保存修改" })).toBeEnabled());
    fireEvent.click(edit.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(request).toBeDefined());
    expect(JSON.parse(request?.body as string)).toMatchObject({
      version: 1, sourceShiftId: SHIFT.id,
      targetEmployeeId: PEER.employeeId, attributionMode: "employee", occurredAt: NOW,
      type: "salaryTransfer", salaryDirection: "senderMinus", reason: "方向更正",
    });
    expect(JSON.parse(request?.body as string)).not.toHaveProperty("targetShiftId");
  });

  it("仅更换调薪对方也可保存，无排班同事不需要关联任何目标班次", async () => {
    const entry: BusinessEntryItem = {
      ...BUSINESS, type: "salaryTransfer", typeLabel: "换号调薪",
      salaryDirection: "senderPlus", attributionMode: "employee", salaryPeer: PEER,
    };
    state.business = [entry];
    let request: RequestInit | undefined;
    mockApi(state, (url, init) => {
      if (url.pathname === `/api/v1/business-entries/${entry.id}` && init.method === "PUT") {
        request = init;
        state.business = [{ ...entry, salaryPeer: UNSCHEDULED, version: 2 }];
        return json({ entry: state.business[0] });
      }
    });
    renderPage("/employee/work");
    fireEvent.click(await screen.findByRole("button", { name: /查看换号调薪记录/ }));
    const edit = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    await waitFor(() => expect(edit.getByRole("combobox", { name: "对方员工" })).toHaveTextContent(PEER.employeeName));
    fireEvent.change(edit.getByLabelText("修改原因"), { target: { value: "更正员工" } });
    expect(edit.getByRole("button", { name: "保存修改" })).toBeDisabled();
    await selectOption("对方员工", UNSCHEDULED.employeeName);
    expect(edit.getByText("订单 无排班同事 → 当班员工")).toBeVisible();
    fireEvent.click(edit.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(request).toBeDefined());
    const body = JSON.parse(request?.body as string);
    expect(body).toMatchObject({
      targetEmployeeId: UNSCHEDULED.employeeId, attributionMode: "employee",
      sourceShiftId: SHIFT.id, type: "salaryTransfer", salaryDirection: "senderPlus",
    });
    expect(body).not.toHaveProperty("targetShiftId");
    expect(await screen.findByRole("button", { name: /查看换号调薪记录/ })).toHaveTextContent(UNSCHEDULED.employeeName);
  });

  it("撤回要求确认和原因，网络结果不明时复用请求，成功保留原图与历史并且只读", async () => {
    state.business = [BUSINESS];
    const calls: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname === `/api/v1/business-entries/${BUSINESS.id}/withdraw`) {
        calls.push(init);
        if (calls.length === 1) throw new Error("连接中断");
        const entry = { ...BUSINESS, canWithdraw: false, canEdit: false, withdrawalReason: "重复登记", withdrawnAt: NOW, version: 2 };
        state.business = [entry];
        return json({ entry });
      }
    });
    renderPage("/employee/work");
    fireEvent.click(await screen.findByRole("button", { name: /查看退款记录/ }));
    const drawer = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    fireEvent.change(drawer.getByLabelText("金额（元）"), { target: { value: "15" } });
    fireEvent.click(drawer.getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(screen.getByRole("button", { name: "返回填写" }));
    expect(drawer.getByLabelText("金额（元）")).toHaveValue("15");
    fireEvent.click(drawer.getByRole("button", { name: "撤回业务" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("¥12.34");
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    fireEvent.click(drawer.getByRole("button", { name: "撤回业务" }));
    fireEvent.click(screen.getByRole("button", { name: "确认撤回" }));
    expect(calls).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("撤回原因"), { target: { value: " 重复登记 " } });
    fireEvent.click(screen.getByRole("button", { name: "确认撤回" }));
    const retry = await drawer.findByRole("button", { name: "重试撤回" });
    expect(drawer.getByLabelText("金额（元）")).toBeDisabled();
    fireEvent.click(retry);
    const message = await screen.findByRole("button", { name: /查看退款记录/ });
    expect(message).toHaveTextContent("已撤回");
    expect(calls).toHaveLength(2);
    expect(calls[0].method).toBe("POST");
    expect(JSON.parse(calls[0].body as string)).toEqual({ version: 1, reason: "重复登记" });
    expect(calls[0].body).toBe(calls[1].body);
    const ids = calls.map(call => new Headers(call.headers).get("X-Request-Id"));
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toEqual(ids[0]);
    fireEvent.click(message);
    const detail = within(screen.getByRole("dialog", { name: "业务记录详情" }));
    expect(detail.getByText(/重复登记/)).toBeVisible();
    expect(detail.getByText(/版本历史/)).toBeVisible();
    expect(detail.getByRole("button", { name: /放大/ })).toBeInTheDocument();
    expect(detail.queryByRole("button", { name: /撤回|保存修改/ })).toBeNull();
  });

  it("已核对普通业务可编辑不可撤回，已核对调薪仅可查看", async () => {
    state.business = [
      { ...BUSINESS, checkedStatus: "confirmed" },
      { ...BUSINESS, id: "biz-checked-salary", type: "salaryTransfer", typeLabel: "换号调薪",
        salaryDirection: "senderPlus", checkedStatus: "confirmed", targetShiftId: OTHER_SHIFT.id, targetShift: OTHER_SHIFT },
    ];
    mockApi(state);
    renderPage("/employee/work");
    fireEvent.click(await screen.findByRole("button", { name: /查看退款记录/ }));
    expect(screen.getByRole("button", { name: "保存修改" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "撤回业务" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(screen.getByRole("button", { name: /查看换号调薪记录/ }));
    const detail = within(screen.getByRole("dialog", { name: "业务记录详情" }));
    expect(detail.getByText(/双方工资已同步调整/)).toBeVisible();
    expect(detail.getByText("订单 另一位员工 → 当班员工")).toBeVisible();
    expect(detail.queryByRole("button", { name: /撤回|修改|编辑/ })).toBeNull();
  });

  it("调薪详情跟随刷新，撤销核对后关闭旧详情及预览，重新点击可以编辑", async () => {
    const transfer: BusinessEntryItem = {
      ...BUSINESS, type: "salaryTransfer", typeLabel: "换号调薪", salaryDirection: "senderPlus",
      salaryPeer: UNSCHEDULED, attributionMode: "employee", checkedStatus: "confirmed",
      canEdit: false, canWithdraw: false,
    };
    state.business = [transfer];
    mockApi(state);
    const { queryClient } = renderPage("/employee/work");
    const refreshEntries = () => act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["handoff", "shift-business", SHIFT.id] });
    });
    const detail = () => screen.queryByRole("dialog", { name: "业务记录详情" });
    fireEvent.click(await screen.findByRole("button", { name: /查看换号调薪记录/ }));
    expect(detail()).toHaveTextContent(transfer.note);
    expect(detail()).toHaveTextContent("订单 无排班同事 → 当班员工");
    expect(detail()).not.toHaveTextContent("对方班次");
    state.business = [{ ...transfer, version: 2, note: "更新后的说明", fileIds: ["revised-image"] }];
    await refreshEntries();
    expect(await screen.findByText("更新后的说明")).toBeVisible();
    expect(detail()).not.toHaveTextContent(transfer.note);
    fireEvent.click(within(detail()!).getByRole("button", { name: /放大/ }));
    expect(screen.getByRole("dialog", { name: /业务截图1/ })).toBeVisible();
    state.business = [{ ...state.business[0], checkedStatus: "pending", canEdit: true, canWithdraw: true }];
    await refreshEntries();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /查看换号调薪记录/ }));
    const edit = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    expect(edit.getByLabelText("业务备注")).toHaveValue("更新后的说明");
    expect(edit.getByRole("button", { name: "撤回业务" })).toBeEnabled();
  });

  it("他班代录归属给本人的业务保留只读查看权且不显示编辑按钮", async () => {
    const delegated = {
      ...BUSINESS,
      id: "biz-m3-delegated-001",
      sourceShiftId: OTHER_SHIFT.id,
      sourceShift: OTHER_SHIFT,
      submitterId: OTHER_SHIFT.employeeId,
      submitterName: OTHER_SHIFT.employeeName,
      canEdit: false,
      note: "他人录入归属本人的只读业务",
    };
    state.business = [delegated];
    mockApi(state);
    renderPage("/employee/work");
    await openBusinessTab();
    fireEvent.click(
      await screen.findByRole("button", {
        name: `查看退款记录 ${delegated.id}`,
      }),
    );
    const article = await screen.findByRole("article", {
      name: `退款 ${SHOP_NAME} ${delegated.id}`,
    });
    expect(within(article).getByText("他班代录归属给我")).toBeInTheDocument();
    expect(within(article).getByText(delegated.note)).toBeInTheDocument();
    expect(
      within(article).queryByRole("button", { name: /编辑|修改/ }),
    ).not.toBeInTheDocument();
  });

  it("店长查阅他班代录业务显示归属本班，不使用员工本人的归属给我文案", async () => {
    state.role = "manager";
    state.business = [
      {
        ...BUSINESS,
        sourceShiftId: OTHER_SHIFT.id,
        sourceShift: OTHER_SHIFT,
        submitterId: OTHER_SHIFT.employeeId,
        submitterName: OTHER_SHIFT.employeeName,
      },
    ];
    mockApi(state);
    renderPage("/employer/handoff");
    fireEvent.click(await screen.findByRole("button", { name: "查看退款详情" }));
    const article = await screen.findByRole("article", {
      name: `退款 ${SHOP_NAME} ${BUSINESS.id}`,
    });
    expect(within(article).getByText("他班代录归属本班")).toBeInTheDocument();
    expect(screen.queryByText("他班代录归属给我")).not.toBeInTheDocument();
  });

  async function openEmployeeRecords(
    businessEntries: BusinessEntryItem[],
    shift: EmployeeHandoffShiftItem = SHIFT,
  ) {
    // Keep the drawer on the fixed service date during initial clock calibration.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW_MS);
    mockApi(state, (url) => {
      if (url.pathname === "/api/v1/handoff/records") {
        return json({
          role: "employee",
          date: TODAY,
          serverNowEpochMs: NOW_MS,
          windowShopIds: [SHOP_ID],
          windowShops: [],
          bundles: [{ shift, proofs: [], businessEntries, canOpenShiftDetails: true }],
        });
      }
    });
    renderPage("/employee/work");
    fireEvent.click(await screen.findByRole("button", { name: "本人记录" }));
  }

  it("本人记录与历史快照优先显示调薪对方，旧版本从目标员工回退，均不虚构对方班次", async () => {
    const entry: BusinessEntryItem = {
      ...BUSINESS, type: "salaryTransfer", typeLabel: "换号调薪", attributionMode: "employee",
      salaryPeer: UNSCHEDULED, salaryDirection: "senderPlus", version: 2,
      history: [{
        actorName: USER.name, createdAt: NOW, reason: "更正同事",
        before: { type: "salaryTransfer", salaryDirection: "senderMinus", targetShift: OTHER_SHIFT },
        after: { type: "salaryTransfer", salaryDirection: "senderPlus", salaryPeer: UNSCHEDULED, targetShift: SHIFT },
      }],
    };
    await openEmployeeRecords([entry]);
    const record = within(await screen.findByRole("article", { name: `换号调薪 ${SHOP_NAME} ${BUSINESS.id}` }));
    fireEvent.click(record.getByRole("button", { expanded: false }));
    expect(record.getByText("订单 无排班同事 → 当班员工")).toBeVisible();
    expect(record.queryByText(/对方班次/)).toBeNull();
    fireEvent.click(record.getByText(/版本历史/));
    expect(record.getByText("对方员工 另一位员工")).toBeVisible();
    expect(record.getByText("对方员工 无排班同事")).toBeVisible();
    expect(record.queryByText("对方员工 当班员工")).toBeNull();
  });

  it("本人记录默认仅显示逐笔摘要，展开后可查看截图、备注和编辑入口，收起后卸载详情", async () => {
    const rejected = { ...BUSINESS, id: "rejected-m3", rejectionReason: "请补充退款截图" };
    await openEmployeeRecords([BUSINESS, rejected]);
    const name = `退款 ${SHOP_NAME} ${BUSINESS.id}`;
    const card = within(await screen.findByRole("article", { name }));
    const summary = card.getByRole("button", { expanded: false });
    for (const text of ["退款", SHOP_NAME, "10:00", "待核对", "¥12.34"]) {
      expect(summary).toHaveTextContent(text);
    }
    expect(card.queryByText(BUSINESS.note)).not.toBeInTheDocument();
    expect(card.queryByRole("img")).not.toBeInTheDocument();
    expect(card.queryByRole("button", { name: "编辑" })).not.toBeInTheDocument();

    fireEvent.click(summary);
    expect(summary).toHaveAttribute("aria-expanded", "true");
    expect(card.getByText(BUSINESS.note)).toBeVisible();
    expect(card.getByRole("button", { name: /放大/ })).toBeVisible();
    expect(card.getByRole("button", { name: "编辑" })).toBeEnabled();
    const other = within(screen.getByRole("article", { name: `退款 ${SHOP_NAME} ${rejected.id}` }));
    expect(other.getByRole("button", { expanded: false })).toHaveTextContent("未通过");
    expect(other.queryByText(/请补充退款截图/)).not.toBeInTheDocument();

    fireEvent.click(summary);
    expect(summary).toHaveAttribute("aria-expanded", "false");
    expect(card.queryByText(BUSINESS.note)).not.toBeInTheDocument();
    expect(card.queryByRole("img")).not.toBeInTheDocument();

    fireEvent.click(summary);
    fireEvent.click(screen.getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(await screen.findByRole("button", { name: "本人记录" }));
    const reopened = within(await screen.findByRole("article", { name }));
    expect(reopened.getByRole("button", { expanded: false })).toBeVisible();
  });

  it.each([
    [SHIFT, "他班代录归属给我"],
    [OTHER_SHIFT, "他班代录归属本班"],
  ])(
    "本人记录中的代录业务按关系归属 %o 显示 %s",
    async (targetShift, badge) => {
      const delegated = {
        ...BUSINESS,
        sourceShiftId: "shift-third-m3",
        sourceShift: {
          ...OTHER_SHIFT,
          id: "shift-third-m3",
          employeeId: "third-employee",
        },
        targetShiftId: targetShift.id,
        targetShift,
        submitterId: "third-employee",
        canEdit: false,
      };
      await openEmployeeRecords([delegated], { ...SHIFT, ...targetShift });
      const article = await screen.findByRole("article", {
        name: `退款 ${SHOP_NAME} ${BUSINESS.id}`,
      });
      fireEvent.click(within(article).getByRole("button", { expanded: false }));
      expect(within(article).getByText(badge)).toBeInTheDocument();
      expect(within(article).queryByRole("button", { name: "编辑" })).not.toBeInTheDocument();
      if (targetShift.employeeId !== USER.id) {
        expect(
          within(article).queryByText("他班代录归属给我"),
        ).not.toBeInTheDocument();
      }
    },
  );

  it.each([
    [SHIFT, "本班提交"],
    [OTHER_SHIFT, "本班代录至他班"],
  ])("本班提交的业务按计薪归属 %o 显示 %s", async (targetShift, badge) => {
    state.business = [
      { ...BUSINESS, targetShiftId: targetShift.id, targetShift },
    ];
    mockApi(state);
    renderPage("/employee/work");
    await openBusinessTab();
    fireEvent.click(
      await screen.findByRole("button", {
        name: `查看退款记录 ${BUSINESS.id}`,
      }),
    );
    const article = await screen.findByRole("article", {
      name: `退款 ${SHOP_NAME} ${BUSINESS.id}`,
    });
    expect(within(article).getByText(badge)).toBeInTheDocument();
  });

  it("业务卡直接打开编辑抽屉，连续输入备注、修改原因和后台刷新不会覆盖未保存草稿", async () => {
    state.business = [BUSINESS];
    mockApi(state);
    const { queryClient } = renderPage("/employee/work");
    await openBusinessTab();
    fireEvent.click(
      await screen.findByRole("button", {
        name: `查看退款记录 ${BUSINESS.id}`,
      }),
    );
    const article = await screen.findByRole("article", {
      name: `退款 ${SHOP_NAME} ${BUSINESS.id}`,
    });
    expect(within(article).queryByRole("button", { name: "编辑" })).not.toBeInTheDocument();
    const editor = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    const note = editor.getByLabelText("业务备注");
    const reason = editor.getByLabelText("修改原因");
    for (const value of ["已", "已核", "已核对全部截图与金额"]) {
      fireEvent.change(note, { target: { value } });
      expect(note).toHaveValue(value);
    }
    for (const value of ["补", "补充", "补充遗漏的交易说明"]) {
      fireEvent.change(reason, { target: { value } });
      expect(reason).toHaveValue(value);
      expect(note).toHaveValue("已核对全部截图与金额");
    }
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["handoff"] });
    });
    expect(note).toHaveValue("已核对全部截图与金额");
    expect(reason).toHaveValue("补充遗漏的交易说明");
    expect(editor.getByLabelText("金额（元）")).toHaveValue("12.34");
    state.business = [{ ...BUSINESS, version: 2, canWithdraw: false, checkedStatus: "confirmed" }];
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["handoff", "shift-business"] });
    });
    expect(await editor.findByText(/当前草稿仅供查看/)).toBeVisible();
    expect(editor.getByRole("button", { name: "保存修改" })).toBeDisabled();
    expect(editor.queryByRole("button", { name: "撤回业务" })).toBeNull();
    expect(note).toHaveValue("已核对全部截图与金额");
    expect(reason).toHaveValue("补充遗漏的交易说明");
  });

  it("业务粘贴截图后默认归属本班，候选为空或刷新不改归属，重试复用无发生时间的同一请求", async () => {
    state.shift = checkedInShift();
    state.proofs = [PROOF];
    let candidates: ShiftBrief[] = [];
    let uploadedBody: FormData | undefined;
    const saves: RequestInit[] = [];
    mockApi(state, (url, init) => {
      if (url.pathname.endsWith("/business-targets"))
        return json({ windowShifts: [], dateShifts: candidates });
      if (url.pathname === "/api/v1/business-entries/upload") {
        uploadedBody = init.body as FormData;
        return uploaded("pasted-business-image");
      }
      if (
        url.pathname.startsWith("/api/v1/business-entries/") &&
        init.method === "PUT"
      ) {
        saves.push(init);
        if (saves.length === 1)
          return Promise.reject(new TypeError("Failed to fetch"));
        return json({
          entry: { ...BUSINESS, ...JSON.parse(init.body as string) },
        });
      }
    });
    const { queryClient } = renderPage("/employee/work");
    await openBusinessTab();
    expect(await screen.findByRole("combobox", { name: "计薪员工" })).toHaveTextContent(USER.name);
    fireEvent.change(screen.getByLabelText("金额（元）"), {
      target: { value: "20.01" },
    });
    fireEvent.paste(screen.getByLabelText("业务备注"), {
      clipboardData: { files: [imageFile()] },
    });
    await waitFor(() => expect(uploadedBody).toBeDefined());
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "提交记录" }),
      ).not.toBeDisabled(),
    );
    await selectOption("业务类型", "顾客存款");
    expect(screen.getByLabelText("金额（元）")).toHaveValue("20.01");
    candidates = [OTHER_SHIFT];
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: ["handoff", "business-targets"],
      });
    });
    expect(screen.getByRole("combobox", { name: "计薪员工" })).toHaveTextContent(USER.name);
    fireEvent.click(screen.getByRole("button", { name: "提交记录" }));
    const retry = await screen.findByRole("button", { name: "重试提交记录" });
    expect(screen.getByLabelText("金额（元）")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "打开门店班次" }),
    ).toBeDisabled();
    candidates = [];
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: ["handoff", "business-targets"],
      });
    });
    fireEvent.click(retry);
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1].body).toBe(saves[0].body);
    expect(new Headers(saves[1].headers).get("X-Request-Id")).toBe(
      new Headers(saves[0].headers).get("X-Request-Id"),
    );
    const body = JSON.parse(saves[0].body as string);
    expect(body).toMatchObject({
      sourceShiftId: SHIFT.id,
      targetShiftId: SHIFT.id,
      attributionMode: "recent",
      type: "deposit",
      amountCents: 2001,
      fileIds: ["pasted-business-image"],
    });
    expect(body).not.toHaveProperty("occurredAt");
    expect(uploadedBody?.get("sourceShiftId")).toBe(SHIFT.id);
  });

  it("修订保留旧计薪归属和原发生时间，即使旧归属已不在公开候选列表", async () => {
    const existing = {
      ...BUSINESS,
      targetShiftId: OTHER_SHIFT.id,
      targetShift: OTHER_SHIFT,
      occurredAt: `${TODAY}T09:03:47+08:00`,
    };
    state.business = [existing];
    let save: RequestInit | undefined;
    mockApi(state, (url, init) => {
      if (url.pathname.endsWith("/business-targets"))
        return json({ windowShifts: [], dateShifts: [] });
      if (
        url.pathname.startsWith("/api/v1/business-entries/") &&
        init.method === "PUT"
      ) {
        save = init;
        return json({
          entry: {
            ...existing,
            ...JSON.parse(init.body as string),
            version: 2,
          },
        });
      }
    });
    renderPage("/employee/work");
    fireEvent.click(
      await screen.findByRole("button", {
        name: `查看退款记录 ${existing.id}`,
      }),
    );
    const editor = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    expect(editor.getByRole("combobox", { name: "计薪员工" })).toHaveTextContent("另一位员工");
    fireEvent.change(editor.getByLabelText("业务备注"), {
      target: { value: "只补充备注" },
    });
    fireEvent.change(editor.getByLabelText("修改原因"), {
      target: { value: "补充说明" },
    });
    fireEvent.click(editor.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(save).toBeDefined());
    expect(JSON.parse(save?.body as string)).toMatchObject({
      sourceShiftId: SHIFT.id,
      targetShiftId: OTHER_SHIFT.id,
      occurredAt: existing.occurredAt,
      version: 1,
      note: "只补充备注",
      reason: "补充说明",
    });
  });

  it("店长等待员工首次提交凭证，已有凭证可修订且必须填写原因并提交正确版本与图片", async () => {
    state.role = "manager";
    let upload: FormData | undefined;
    let save: RequestInit | undefined;
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/proofs/upload") {
        upload = init.body as FormData;
        return uploaded("manager-revised-main");
      }
      if (url.pathname === "/api/v1/proofs/save-batch") {
        save = init;
        state.proofs = [
          {
            ...state.proofs[0],
            version: 8,
            mainFileId: "manager-revised-main",
            note: "补正后的凭证备注",
            checkedStatus: "pending",
          },
        ];
        return json({ proofs: state.proofs });
      }
    });
    const { queryClient } = renderPage("/employer/handoff");
    queryClient.setQueryData(["m4", "review", SHIFT.id], { ready: true });
    queryClient.setQueryData(["m4", "payroll", SHIFT.id], { stale: false });
    queryClient.setQueryData(["m4", "wage", "2026-12", USER.id], {
      pendingIsStale: false,
    });
    fireEvent.click(await screen.findByRole("button", { name: "查看上下班凭证详情" }));
    expect(await screen.findAllByText("待当班员工首次提交")).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: "修订凭证" }),
    ).not.toBeInTheDocument();
    state.proofs = [
      {
        ...PROOF,
        version: 7,
        firstSubmittedAt: "2026-12-01T09:00:00+08:00",
        editExpiresAt: "2026-12-02T09:00:00+08:00",
      },
    ];
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: ["handoff", "employer-records"],
      });
    });
    fireEvent.click(await screen.findByRole("button", { name: "修订凭证" }));
    const dialog = screen.getByRole("dialog", { name: "修订凭证" });
    expect(
      within(dialog).getByText(/修订将使已核对状态回退为待核对/),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "保存凭证修订" }),
    );
    expect(
      await within(dialog).findByText(/店长修订凭证必须填写修订原因/),
    ).toBeInTheDocument();
    expect(save).toBeUndefined();
    fireEvent.change(within(dialog).getByLabelText("替换凭证主图"), {
      target: { files: [imageFile()] },
    });
    await waitFor(() => expect(upload).toBeDefined());
    expect(upload?.get("shiftId")).toBe(SHIFT.id);
    expect(upload?.get("shopId")).toBe(SHOP_ID);
    expect(upload?.get("phase")).toBe("start");
    const note = within(dialog).getByLabelText("凭证备注");
    await waitFor(() => expect(note).not.toBeDisabled());
    fireEvent.change(note, { target: { value: "补正后的凭证备注" } });
    fireEvent.change(within(dialog).getByLabelText("修订原因"), {
      target: { value: "  原图不完整，补齐可核对截图  " },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "保存凭证修订" }),
    );
    await waitFor(() => expect(save).toBeDefined());
    expect(JSON.parse(save?.body as string)).toEqual({
      shiftId: SHIFT.id,
      phase: "start",
      items: [
        {
          shopId: SHOP_ID,
          version: 7,
          mainFileId: "manager-revised-main",
          extraFileIds: [],
          note: "补正后的凭证备注",
          reason: "原图不完整，补齐可核对截图",
        },
      ],
    });
    expect(new Headers(save?.headers).get("X-CSRF-Token")).toBe(
      "csrf-m3-session",
    );
    expect(new Headers(save?.headers).get("X-Request-Id")).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "修订凭证" }),
      ).not.toBeInTheDocument(),
    );
    const proofs = await screen.findByRole("dialog", { name: "上下班凭证详情" });
    expect(await within(proofs).findByText("待核对")).toBeInTheDocument();
    expect(within(proofs).getAllByText("待当班员工首次提交")).toHaveLength(1);
    await waitFor(() =>
      expect(
        queryClient.getQueryState(["m4", "review", SHIFT.id])?.isInvalidated,
      ).toBe(true),
    );
    expect(
      queryClient.getQueryState(["m4", "payroll", SHIFT.id])?.isInvalidated,
    ).toBe(true);
    expect(
      queryClient.getQueryState(["m4", "wage", "2026-12", USER.id])
        ?.isInvalidated,
    ).toBe(true);
  });

  it("店长在有效班次代录业务必须说明原因，并保存精确金额与原提交及计薪归属班次", async () => {
    state.role = "manager";
    let saved: { url: URL; init: RequestInit } | undefined;
    mockApi(state, (url, init) => {
      if (url.pathname === "/api/v1/business-entries/upload")
        return uploaded("manager-business-image");
      if (
        url.pathname.startsWith("/api/v1/business-entries/") &&
        init.method === "PUT"
      ) {
        saved = { url, init };
        return json({
          entry: {
            ...BUSINESS,
            ...JSON.parse(init.body as string),
            id: url.pathname.split("/").at(-1),
          },
        });
      }
    });
    renderPage("/employer/handoff");
    fireEvent.click(await screen.findByRole("button", { name: "代录新业务" }));
    await selectOption("业务类型", "顾客存款");
    fireEvent.change(screen.getByLabelText("金额（元）"), {
      target: { value: "100.01" },
    });
    fireEvent.change(screen.getByLabelText("发生时间（北京时间）"), {
      target: { value: `${TODAY}T09:42` },
    });
    await selectOption("归属方式", "手动选择指定日期排班");
    await selectOption("计薪归属班次", /另一位员工/);
    fireEvent.change(screen.getByLabelText("业务截图"), {
      target: { files: [imageFile()] },
    });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "保存分类业务" }),
      ).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "保存分类业务" }));
    expect(await screen.findByText(/必须填写.*原因/)).toBeInTheDocument();
    expect(saved).toBeUndefined();
    fireEvent.change(screen.getByLabelText("代录原因"), {
      target: { value: "  员工现场交接，店长代为补录  " },
    });
    fireEvent.change(screen.getByLabelText("业务备注"), {
      target: { value: "顾客存款已核对" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存分类业务" }));
    await waitFor(() => expect(saved).toBeDefined());
    expect(JSON.parse(saved?.init.body as string)).toMatchObject({
      version: 0,
      type: "deposit",
      amountCents: 10001,
      sourceShiftId: SHIFT.id,
      targetShiftId: OTHER_SHIFT.id,
      targetEmployeeId: null,
      attributionMode: "manual",
      occurredAt: `${TODAY}T09:42:00+08:00`,
      fileIds: ["manager-business-image"],
      note: "顾客存款已核对",
      reason: "员工现场交接，店长代为补录",
    });
    expect(new Headers(saved?.init.headers).get("X-Request-Id")).toBeTruthy();
  });

  it("群聊三秒增量轮询收到 403 时立即从 DOM 和 TanStack Query 缓存清除失权消息与图片", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    let revoke = false;
    let denied = false;
    const requests: URL[] = [];
    mockApi(state, (url, init) => {
      if (
        url.pathname === "/api/v1/chat/conversations/general/messages" &&
        (!init.method || init.method === "GET")
      ) {
        requests.push(url);
        if (revoke) {
          denied = true;
          return json(
            {
              error: {
                code: "SHOP_WINDOW_FORBIDDEN",
                message: "窗口权限已收回",
              },
            },
            403,
          );
        }
        return json(chatResponse([MESSAGE]));
      }
      if (url.pathname === "/api/v1/chat/conversations" && denied) {
        return json({
          todayBeijing: TODAY,
          serverNowEpochMs: NOW_MS,
          items: [],
        });
      }
    });
    const { queryClient, container } = renderPage("/employee/chat");
    expect(await screen.findByText(MESSAGE.text)).toBeInTheDocument();
    queryClient.setQueryData(
      ["chat", "messages", "general", TODAY],
      chatResponse([MESSAGE]),
    );
    revoke = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await waitFor(() =>
      expect(screen.queryByText(MESSAGE.text)).not.toBeInTheDocument(),
    );
    expect(
      requests.some(
        (url) => url.searchParams.get("after") === String(MESSAGE.id),
      ),
    ).toBe(true);
    expect(
      container.querySelector(`img[src*="${MESSAGE.fileIds[0]}"]`),
    ).not.toBeInTheDocument();
    const cachedData = JSON.stringify(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    );
    expect(cachedData).not.toContain(MESSAGE.text);
    expect(cachedData).not.toContain(MESSAGE.fileIds[0]);
  });

  it.each(["send", "upload"] as const)(
    "群聊 %s 收到 403 时同样立即清除旧消息及跨日期缓存",
    async (operation) => {
      let deniedRequest: { url: URL; init: RequestInit } | undefined;
      mockApi(state, (url, init) => {
        if (
          init.method === "POST" &&
          url.pathname ===
            (operation === "send"
              ? "/api/v1/chat/conversations/general/messages"
              : "/api/v1/chat/conversations/general/upload")
        ) {
          deniedRequest = { url, init };
          return json(
            {
              error: {
                code: "SHOP_WINDOW_FORBIDDEN",
                message: "窗口权限已收回",
              },
            },
            403,
          );
        }
      });
      const { queryClient } = renderPage("/employee/chat");
      expect(await screen.findByText(MESSAGE.text)).toBeInTheDocument();
      queryClient.setQueryData(
        ["chat", "messages", SHOP_ID, "2026-12-02", ""],
        chatResponse([{ ...MESSAGE, text: "旧日期的受保护缓存" }]),
      );
      if (operation === "send") {
        fireEvent.change(screen.getByLabelText("消息内容"), {
          target: { value: "请求发送时会话权限已收回" },
        });
        fireEvent.click(screen.getByRole("button", { name: "发送" }));
      } else {
        fireEvent.change(screen.getByLabelText("上传聊天图片"), {
          target: { files: [imageFile()] },
        });
      }
      await waitFor(() => expect(deniedRequest).toBeDefined());
      expect(deniedRequest?.url.searchParams.get("date")).toBe(TODAY);
      expect(new Headers(deniedRequest?.init.headers).get("X-CSRF-Token")).toBe(
        "csrf-m3-session",
      );
      await waitFor(() =>
        expect(screen.queryByText(MESSAGE.text)).not.toBeInTheDocument(),
      );
      expect(
        queryClient.getQueriesData({ queryKey: ["chat", "messages"] }),
      ).toHaveLength(0);
      expect(
        screen.getByText("会话权限已更新，已清除失效的消息与图片草稿。"),
      ).toBeInTheDocument();
    },
  );

  it("刷新会话列表发现权限已收回，即使未收到 403 也清除消息与缓存", async () => {
    let lostWindow = false;
    mockApi(state, (url) => {
      if (url.pathname === "/api/v1/chat/conversations" && lostWindow) {
        return json({
          todayBeijing: TODAY,
          serverNowEpochMs: NOW_MS,
          items: [],
        });
      }
    });
    const { queryClient } = renderPage("/employee/chat");
    expect(await screen.findByText(MESSAGE.text)).toBeInTheDocument();
    lostWindow = true;
    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    await waitFor(() =>
      expect(screen.queryByText(MESSAGE.text)).not.toBeInTheDocument(),
    );
    expect(
      queryClient.getQueriesData({ queryKey: ["chat", "messages"] }),
    ).toHaveLength(0);
    expect(screen.getByText("暂无可访问会话")).toBeInTheDocument();
  });
});

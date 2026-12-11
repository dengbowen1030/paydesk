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
    { shopId: SHOP_ID, shopName: SHOP_NAME, checkedIn: false, enteredAt: null },
  ],
  startsAt: `${TODAY}T06:00:00+08:00`,
  endsAt: `${TODAY}T13:00:00+08:00`,
  startedShopIds: [],
  canStartWork: true,
};
const OTHER_SHIFT: ShiftBrief = {
  ...SHIFT,
  id: "shift-other-m3",
  employeeId: "other-employee",
  employeeName: "另一位员工",
};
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
const BUSINESS: BusinessEntryItem = {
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
  path: "/employee/work" | "/employee/chat" | "/employer/handoff",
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
            items: [
              { id: SHOP_ID, name: SHOP_NAME, status: "active", version: 1 },
            ],
          });
        case "/api/v1/handoff/workspace": {
          const workspace: EmployeeHandoffWorkspaceResponse = {
            role: "employee",
            serverNowEpochMs: NOW_MS,
            serverNowIso: NOW,
            todayBeijing: TODAY,
            shifts: [state.shift],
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
              {
                id: `shop:${SHOP_ID}`,
                kind: "shop",
                name: SHOP_NAME,
                shopId: SHOP_ID,
                status: "active",
                canSend: true,
              },
            ],
          });
        case "/api/v1/chat/conversations/general/messages":
          return json(chatResponse([MESSAGE]));
        case `/api/v1/chat/conversations/shop%3A${SHOP_ID}/messages`:
          return json(chatResponse([], { conversationId: `shop:${SHOP_ID}` }));
        default:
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

describe("M3 当班交接、分类业务与群聊权限完整工作流", () => {
  let state: TestState;

  beforeEach(() => {
    resetAllCsrfTokens();
    window.innerWidth = 390;
    state = { shift: structuredClone(SHIFT), proofs: [], business: [] };
  });

  afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.clear());
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("workStarted 仅表示锁定；真实打卡携带 CSRF 和幂等编号，并刷新交接及排班缓存", async () => {
    let request: RequestInit | undefined;
    mockApi(state, (url, init) => {
      if (url.pathname !== "/api/v1/handoff/check-in") return;
      request = init;
      state.shift = {
        ...state.shift,
        startedShopIds: [SHOP_ID],
        canStartWork: false,
        shopCheckins: [
          {
            shopId: SHOP_ID,
            shopName: SHOP_NAME,
            checkedIn: true,
            enteredAt: NOW,
          },
        ],
      };
      return json({
        shift: state.shift,
        checkedInShopIds: [SHOP_ID],
        windowShopIds: [SHOP_ID],
      });
    });
    const { queryClient } = renderPage("/employee/work");
    const invalidations = vi.spyOn(queryClient, "invalidateQueries");
    expect((await screen.findAllByText("待打卡")).length).toBeGreaterThan(0);
    expect(
      await screen.findByRole("button", { name: /上班凭证.*上传锁定/ }),
    ).toBeDisabled();
    expect(screen.queryByText(/^已打卡/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "上班打卡 · 1 家" }));
    await waitFor(() => expect(request).toBeDefined());
    expect(request?.method).toBe("POST");
    const headers = new Headers(request?.headers);
    expect(headers.get("X-CSRF-Token")).toBe("csrf-m3-session");
    expect(headers.get("X-Request-Id")).toBeTruthy();
    expect(JSON.parse(request?.body as string)).toEqual({
      shiftId: SHIFT.id,
      shopIds: [SHOP_ID],
    });
    await waitFor(() =>
      expect(screen.getAllByText(/^已打卡 10:00/).length).toBeGreaterThan(0),
    );
    expect(invalidations).toHaveBeenCalledWith({ queryKey: ["handoff"] });
    expect(invalidations).toHaveBeenCalledWith({ queryKey: ["schedules"] });
  });

  it("凭证主图使用 FormData 保留 CSRF，批量保存断网后重试复用同一 X-Request-Id 和请求体", async () => {
    state.shift.startedShopIds = [SHOP_ID];
    state.shift.shopCheckins[0] = {
      ...state.shift.shopCheckins[0],
      checkedIn: true,
      enteredAt: NOW,
    };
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
    fireEvent.click(await screen.findByRole("button", { name: /^上班凭证/ }));
    const note = await screen.findByLabelText(`${SHOP_NAME}凭证备注`);
    await waitFor(() => expect(note).not.toBeDisabled());
    fireEvent.paste(note, {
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
    expect(screen.getByLabelText(`${SHOP_NAME}凭证备注`)).toBeDisabled();
    fireEvent.paste(note, { clipboardData: { files: [imageFile()] } });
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
    fireEvent.click(await screen.findByRole("button", { name: /^上班凭证/ }));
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

  it("凭证未保存草稿遇后台新版本时保留输入并阻止覆盖，重新载入后展示新版本内容", async () => {
    state.proofs = [PROOF];
    let saves = 0;
    mockApi(state, (url) => {
      if (url.pathname === "/api/v1/proofs/save-batch") {
        saves += 1;
        return json({ proofs: state.proofs });
      }
    });
    const { queryClient } = renderPage("/employee/work");
    fireEvent.click(await screen.findByRole("button", { name: /^上班凭证/ }));
    const note = await screen.findByLabelText(`${SHOP_NAME}凭证备注`);
    await waitFor(() => expect(note).toHaveValue(PROOF.note));
    fireEvent.change(note, { target: { value: "本人尚未保存的修改" } });
    fireEvent.change(screen.getByLabelText(`${SHOP_NAME}修改原因`), {
      target: { value: "补充工作说明" },
    });
    state.proofs = [{ ...PROOF, version: 2, note: "另一位店长已修订的新版本" }];
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: ["handoff", "shift-proofs", SHIFT.id],
      });
    });
    await screen.findByText(/^v2 · 可修改剩余/);
    expect(note).toHaveValue("本人尚未保存的修改");
    fireEvent.click(screen.getByRole("button", { name: "保存凭证" }));
    expect(
      await screen.findByText(/凭证已有新版本，请重新载入/),
    ).toBeInTheDocument();
    expect(saves).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "重新载入该店凭证" }));
    expect(note).toHaveValue("另一位店长已修订的新版本");
    expect(screen.getByLabelText(`${SHOP_NAME}修改原因`)).toHaveValue("");
  });

  it("凭证编辑权在服务端校准的 24 小时边界到达时自动转只读", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.setSystemTime(NOW_MS);
    state.proofs = [{ ...PROOF, editExpiresAt: `${TODAY}T10:00:01+08:00` }];
    mockApi(state);
    renderPage("/employee/work");
    fireEvent.click(await screen.findByRole("button", { name: /^上班凭证/ }));
    const note = await screen.findByLabelText(`${SHOP_NAME}凭证备注`);
    await waitFor(() => expect(note).toHaveValue(PROOF.note));
    expect(note).not.toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(
      await screen.findByText("首次提交已满 24 小时，如需更正请联系店长"),
    ).toBeInTheDocument();
    expect(note).toBeDisabled();
    expect(
      screen.queryByLabelText(`${SHOP_NAME}修改原因`),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `移除${SHOP_NAME}主图` })).not.toBeInTheDocument();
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
    const article = await screen.findByRole("article", {
      name: `退款 ${SHOP_NAME} ${BUSINESS.id}`,
    });
    expect(within(article).getByText("他班代录归属本班")).toBeInTheDocument();
    expect(screen.queryByText("他班代录归属给我")).not.toBeInTheDocument();
  });

  it.each([
    [SHIFT, "他班代录归属给我"],
    [OTHER_SHIFT, "他班代录归属本班"],
  ])(
    "本人记录中的代录业务按关系归属 %o 显示 %s",
    async (targetShift, badge) => {
      // This fixture has a fixed service date; avoid a real midnight date-calibration remount.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW_MS);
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
      mockApi(state, (url) => {
        if (url.pathname === "/api/v1/handoff/records") {
          return json({
            role: "employee",
            date: TODAY,
            serverNowEpochMs: NOW_MS,
            windowShopIds: [SHOP_ID],
            windowShops: [],
            bundles: [
              {
                shift: { ...SHIFT, ...targetShift },
                proofs: [],
                businessEntries: [delegated],
                canOpenShiftDetails: true,
              },
            ],
          });
        }
      });
      renderPage("/employee/work");
      fireEvent.click(await screen.findByRole("button", { name: "本人记录" }));
      const article = await screen.findByRole("article", {
        name: `退款 ${SHOP_NAME} ${BUSINESS.id}`,
      });
      expect(within(article).getByText(badge)).toBeInTheDocument();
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

  it("分类业务编辑弹窗连续输入备注与原因不会清空，后台刷新也不会覆盖未保存草稿", async () => {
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
    fireEvent.click(within(article).getByRole("button", { name: "编辑" }));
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
  });

  it("业务粘贴截图后默认归属本班，候选为空或刷新不改归属，重试复用无发生时间的同一请求", async () => {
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
      screen.getByRole("combobox", { name: "当前工作班次" }),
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
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "业务记录详情" })).getByRole(
        "button",
        { name: "编辑" },
      ),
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
    expect(await screen.findByText("待核对")).toBeInTheDocument();
    expect(screen.getAllByText("待当班员工首次提交")).toHaveLength(1);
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

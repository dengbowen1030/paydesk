import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api/client";
import { m3Api } from "@/api/m3";
import type { ChatMessageItem, ChatMessagesResponse, ChatShopsResponse, UploadedFileResponse } from "@/api/types";
import { ShopChatView } from "@/components/chat/ShopChatView";
import { useShopChatData, type ShopChatData } from "@/features/chat/useShopChatData";
import { getBeijingTodayYmd } from "@/lib/format";

const auth = vi.hoisted(() => ({ userId: "chat-employee-a" }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: auth.userId, role: "employee" } }),
}));

const TODAY = "2026-12-03";
const SHOP_ID = "chat-shop-one";
const cacheKey = ["chat", "messages", "all", TODAY, ""];

function shops(): ChatShopsResponse {
  return {
    todayBeijing: getBeijingTodayYmd(Date.now()),
    serverNowEpochMs: Date.now(),
    items: [{ shopId: SHOP_ID, shopName: "测试门店", status: "active", canSend: true, recentMemberCount: 4 }],
  };
}

function message(id: number): ChatMessageItem {
  return { id, shopId: SHOP_ID, shopName: "测试门店", senderId: "colleague", senderName: "同事", senderRole: "employee", text: `交接消息 ${id}`, fileIds: [], date: TODAY, createdAt: `${TODAY}T10:00:00+08:00` };
}

function page(ids: number[], overrides: Partial<ChatMessagesResponse> = {}): ChatMessagesResponse {
  return {
    date: TODAY, todayBeijing: getBeijingTodayYmd(Date.now()), isReadOnlyDate: false,
    accessibleShopIds: [SHOP_ID], sendableShopIds: [SHOP_ID],
    items: ids.map(message), hasMore: false, cursor: ids.at(-1) ?? null, oldestCursor: ids[0] ?? null,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function mountChat() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let current!: ShopChatData;
  function Harness() {
    current = useShopChatData();
    return <ShopChatView data={current} />;
  }
  const view = () => <QueryClientProvider client={queryClient}><MemoryRouter><Harness /></MemoryRouter></QueryClientProvider>;
  const rendered = render(view());
  return {
    queryClient,
    get data() { return current; },
    switchUser(id: string) { auth.userId = id; rendered.rerender(view()); },
  };
}

async function settle() {
  await act(async () => {});
}

beforeEach(() => {
  auth.userId = "chat-employee-a";
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T10:00:00+08:00`));
  vi.spyOn(m3Api, "getChatShops").mockImplementation(async () => shops());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("聊天 Hook 游标、失权竞态与跨日重试", () => {
  it("未重挂载时切号也清除消息、图文草稿与预览，旧读取和上传不能写入新账号", async () => {
    const oldRead = deferred<ChatMessagesResponse>();
    const oldUpload = deferred<UploadedFileResponse>();
    const newShops = deferred<ChatShopsResponse>();
    const newUpload = deferred<UploadedFileResponse>();
    const uploaded = (fileId: string): UploadedFileResponse => ({ fileId, contentType: "image/png", sizeBytes: 8, contentHash: "a".repeat(64) });
    vi.spyOn(m3Api, "getChatMessages")
      .mockResolvedValueOnce(page([1]))
      .mockReturnValueOnce(oldRead.promise)
      .mockResolvedValue(page([20]));
    const uploads = vi.spyOn(m3Api, "uploadChatImage")
      .mockResolvedValueOnce(uploaded("account-a-draft"))
      .mockReturnValueOnce(oldUpload.promise)
      .mockReturnValueOnce(newUpload.promise);
    const sends = vi.spyOn(m3Api, "sendChatMessage").mockResolvedValue({ message: message(21) });
    const app = mountChat();
    await settle();
    act(() => app.data.changeText("账号 A 的未发草稿"));
    const file = new File(["png"], "draft.png", { type: "image/png" });
    await act(async () => { await app.data.upload([file]); });
    act(() => app.data.setPreview({ fileId: "account-a-draft", shopId: SHOP_ID }));
    expect(screen.getByAltText("聊天图片原图")).toBeInTheDocument();
    let refreshing!: Promise<void>;
    let uploadingOld!: ReturnType<ShopChatData["upload"]>;
    act(() => { refreshing = app.data.refresh(); uploadingOld = app.data.upload([file]); });
    await settle();
    vi.mocked(m3Api.getChatShops).mockReturnValue(newShops.promise);
    app.switchUser("chat-employee-b");

    expect(app.data.shops).toEqual([]);
    expect(app.data.messages).toEqual([]);
    expect(app.data.text).toBe("");
    expect(app.data.fileIds).toEqual([]);
    expect(app.data.preview).toBeNull();
    expect(app.queryClient.getQueriesData({ queryKey: ["chat"] })).toEqual([]);
    expect(screen.queryByText("交接消息 1")).not.toBeInTheDocument();
    expect(screen.queryByAltText("聊天图片原图")).not.toBeInTheDocument();

    await act(async () => { newShops.resolve(shops()); });
    await settle();
    expect(app.data.messages.map((item) => item.id)).toEqual([20]);
    act(() => app.data.changeText("账号 B 的新草稿"));
    let uploadingNew!: ReturnType<ShopChatData["upload"]>;
    act(() => { uploadingNew = app.data.upload([file]); });
    await act(async () => {
      oldRead.resolve(page([1, 2]));
      oldUpload.resolve(uploaded("account-a-late-image"));
      await Promise.all([refreshing, uploadingOld]);
    });
    expect(app.data.messages.map((item) => item.id)).toEqual([20]);
    expect(app.data.text).toBe("账号 B 的新草稿");
    expect(app.data.fileIds).toEqual([]);
    expect(app.data.uploading).toBe(true);
    await act(async () => { await app.data.upload([file]); });
    expect(uploads).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(app.queryClient.getQueriesData({ queryKey: ["chat"] }))).not.toContain("交接消息 1");
    await act(async () => { newUpload.resolve(uploaded("account-b-image")); await uploadingNew; });
    await act(async () => { await app.data.send(); });
    expect(sends).toHaveBeenCalledExactlyOnceWith({ shopId: SHOP_ID, text: "账号 B 的新草稿", fileIds: ["account-b-image"] }, expect.any(String), { date: TODAY });
  });

  it("before 与 after 去重保序，发送返回的新 ID 不跳过并发同事消息", async () => {
    const reads = vi.spyOn(m3Api, "getChatMessages").mockImplementation(async (query) => {
      if (query?.before === 3) return page([1, 2, 3]);
      if (query?.after === 4) return page([4, 5]);
      if (query?.after === 5) return page([6, 7, 8]);
      return page([3, 4], { hasMore: true });
    });
    vi.spyOn(m3Api, "sendChatMessage").mockResolvedValue({ message: message(8) });
    const app = mountChat();
    await settle();
    expect(app.data.messages.map((item) => item.id)).toEqual([3, 4]);
    expect(screen.getByRole("button", { name: "加载更早消息" })).toBeEnabled();

    await act(async () => { await app.data.loadEarlier(); });
    expect(reads).toHaveBeenLastCalledWith(expect.objectContaining({ before: 3 }));
    expect(app.data.messages.map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(app.data.hasMore).toBe(false);

    await act(async () => { await app.data.refresh(); });
    expect(reads).toHaveBeenLastCalledWith(expect.objectContaining({ after: 4 }));
    expect(app.data.messages.map((item) => item.id)).toEqual([1, 2, 3, 4, 5]);

    act(() => app.data.changeText("本人发送，期间同事发送了两条消息"));
    await act(async () => { await app.data.send(); });
    expect(app.data.messages.map((item) => item.id)).toEqual([1, 2, 3, 4, 5, 8]);
    await act(async () => { await app.data.refresh(); });
    // Advancing directly to the send response's id=8 would permanently miss 6/7.
    expect(reads).toHaveBeenLastCalledWith(expect.objectContaining({ after: 5 }));
    expect(app.data.messages.map((item) => item.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(screen.getAllByText("交接消息 8")).toHaveLength(1);
    const cached = app.queryClient.getQueryData<ChatMessagesResponse>(cacheKey);
    expect(cached?.items.map((item) => item.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(cached?.cursor).toBe(8);
    expect(cached?.oldestCursor).toBe(1);
  });

  it("门店失权后，之前在途的成功响应不能恢复消息、原图预览或缓存", async () => {
    const lateRead = deferred<ChatMessagesResponse>();
    const reads = vi.spyOn(m3Api, "getChatMessages")
      .mockResolvedValueOnce(page([3, 4]))
      .mockReturnValue(lateRead.promise);
    const app = mountChat();
    await settle();
    expect(screen.getByText("交接消息 3")).toBeInTheDocument();
    act(() => app.data.setPreview({ fileId: "sensitive-image", shopId: SHOP_ID }));
    expect(screen.getByAltText("聊天图片原图")).toBeInTheDocument();
    app.queryClient.setQueryData(["chat", "messages", SHOP_ID, "2026-12-02", "旧搜索"], page([1]));

    let refresh!: Promise<void>;
    act(() => { refresh = app.data.refresh(); });
    await settle();
    expect(reads).toHaveBeenCalledTimes(2);
    // The next independent shop-authority poll revokes access while that read waits.
    vi.mocked(m3Api.getChatShops).mockImplementation(async () => ({ ...shops(), items: [] }));
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(screen.queryByText("交接消息 3")).not.toBeInTheDocument();
    expect(screen.queryByAltText("聊天图片原图")).not.toBeInTheDocument();
    expect(app.queryClient.getQueriesData({ queryKey: ["chat", "messages"] })).toEqual([]);

    await act(async () => { lateRead.resolve(page([4, 5])); await refresh; });
    expect(app.data.messages).toEqual([]);
    expect(screen.queryByText("交接消息 5")).not.toBeInTheDocument();
    expect(app.queryClient.getQueriesData({ queryKey: ["chat", "messages"] })).toEqual([]);
  });

  it("网络失败跨北京午夜后仍按原日期、原正文及原 requestId 回放，明确拒绝后解锁", async () => {
    vi.setSystemTime(new Date(`${TODAY}T23:59:58+08:00`));
    vi.spyOn(m3Api, "getChatMessages").mockImplementation(async (query) => page([], {
      date: query?.date ?? TODAY,
      isReadOnlyDate: query?.date !== getBeijingTodayYmd(Date.now()),
    }));
    const sends = vi.spyOn(m3Api, "sendChatMessage")
      .mockRejectedValueOnce(new TypeError("网络连接中断"))
      .mockRejectedValueOnce(new ApiClientError({ status: 409, code: "CHAT_READ_ONLY", message: "历史日期消息仅供查看" }));
    const app = mountChat();
    await settle();
    act(() => app.data.changeText("午夜前的业务消息"));
    await act(async () => { await app.data.send(); });
    expect(app.data.retrySend).toBe(true);
    expect(app.data.draftLocked).toBe(true);
    const [originalBody, originalRequestId, originalOptions] = sends.mock.calls[0];
    expect(originalOptions).toEqual({ date: TODAY });
    expect(originalRequestId).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(app.data.todayBeijing).toBe("2026-12-04");
    expect(app.data.date).toBe(TODAY);
    expect(app.data.isReadOnlyDate).toBe(true);
    expect(app.data.canSend).toBe(false);
    expect(screen.queryByLabelText("消息正文")).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "重试发送" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    await settle();
    expect(sends).toHaveBeenCalledTimes(2);
    expect(sends.mock.calls[1]).toEqual([originalBody, originalRequestId, originalOptions]);
    expect(app.data.retrySend).toBe(false);
    expect(app.data.draftLocked).toBe(false);
    act(() => app.data.changeDate("2026-12-04"));
    await settle();
    expect(app.data.date).toBe("2026-12-04");
  });

  it("初次门店请求 403 显示服务器错误和刷新入口，重试成功结束空白加载态", async () => {
    vi.mocked(m3Api.getChatShops).mockRejectedValueOnce(new ApiClientError({ status: 403, code: "FORBIDDEN", message: "当前账号暂无群聊访问权限" }));
    vi.spyOn(m3Api, "getChatMessages").mockResolvedValue(page([1]));
    const app = mountChat();
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("当前账号暂无群聊访问权限");
    expect(screen.queryByLabelText("正在加载群聊")).not.toBeInTheDocument();
    expect(app.data.shopsLoaded).toBe(true);
    expect(screen.getByRole("button", { name: "刷新群聊" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "刷新群聊" }));
    await settle();
    expect(screen.getByText("交接消息 1")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

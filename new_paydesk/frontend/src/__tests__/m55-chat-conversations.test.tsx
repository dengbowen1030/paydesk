import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api/client";
import { useConversationData } from "@/features/chat/useConversationData";
import { ConversationPanel } from "@/components/chat/ConversationPanel";
import type { ConversationMessages } from "@/api/chatRooms";

const api = vi.hoisted(() => ({
  list: vi.fn(),
  messages: vi.fn(),
  send: vi.fn(),
  upload: vi.fn(),
  fileUrl: (id: string) => `/chat/files/${id}`,
}));
const cache = vi.hoisted(() => ({
  cancelQueries: vi.fn(),
  removeQueries: vi.fn(),
}));
const auth = vi.hoisted(() => ({
  user: { id: "u1", name: "张三", role: "employee", status: "approved" },
}));
vi.mock("@/api/chatRooms", () => ({ chatRoomsApi: api }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => cache }));

const today = "2026-12-06";
const rooms = [
  {
    id: "general",
    kind: "general",
    name: "总聊天群",
    shopId: null,
    status: "active",
    canSend: true,
  },
  {
    id: "shop:s1",
    kind: "shop",
    name: "一店",
    shopId: "s1",
    status: "active",
    canSend: true,
  },
];
const message = (id: number, conversationId = "general") => ({
  id,
  conversationId,
  senderId: "u1",
  senderName: "张三",
  senderRole: "employee" as const,
  text: `消息${id}`,
  fileIds: [],
  date: today,
  createdAt: `${today}T10:00:00+08:00`,
});
const page = (
  id = "general",
  items = [message(10, id)],
): ConversationMessages => ({
  conversationId: id,
  date: today,
  todayBeijing: today,
  isReadOnlyDate: false,
  canSend: true,
  hasMore: false,
  cursor: items.at(-1)?.id ?? null,
  oldestCursor: items[0]?.id ?? null,
  items,
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.user = { id: "u1", name: "张三", role: "employee", status: "approved" };
  api.list.mockResolvedValue({
    todayBeijing: today,
    serverNowEpochMs: Date.parse(`${today}T10:00:00+08:00`),
    items: rooms,
  });
  api.messages.mockImplementation(async (id: string) => page(id));
  api.send.mockImplementation(async (id: string) => ({
    message: message(11, id),
  }));
  api.upload.mockResolvedValue({ fileId: "f1" });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function openComposer() {
  render(<ConversationPanel />);
  const input = screen.getByRole("textbox", { name: "消息内容" });
  await waitFor(() => expect(input).toBeEnabled());
  return input;
}

describe("聊天输入框键盘发送", () => {
  it("Enter和按钮使用同一提交路径，成功后清空草稿", async () => {
    const input = await openComposer();
    fireEvent.change(input, { target: { value: "回车发送" } });
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    await waitFor(() => expect(input).toHaveValue(""));
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send.mock.calls[0].slice(0, 3)).toEqual([
      "general", today, { text: "回车发送", fileIds: [] },
    ]);
    fireEvent.change(input, { target: { value: "按钮发送" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    await waitFor(() => expect(input).toHaveValue(""));
    expect(api.send).toHaveBeenCalledTimes(2);
    expect(api.send.mock.calls[1][2].text).toBe("按钮发送");
  });

  it("Shift+Enter保留原生换行，组合键和长按不发送", async () => {
    const input = await openComposer();
    fireEvent.change(input, { target: { value: "第一行" } });
    for (const modifier of ["shiftKey", "ctrlKey", "altKey", "metaKey"]) {
      expect(fireEvent.keyDown(input, { key: "Enter", [modifier]: true })).toBe(true);
    }
    expect(fireEvent.keyDown(input, { key: "Enter", repeat: true })).toBe(false);
    expect(api.send).not.toHaveBeenCalled();
    // jsdom不执行textarea的默认换行，由change事件提供用户编辑后的多行值。
    fireEvent.change(input, { target: { value: "第一行\n第二行" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input).toHaveValue(""));
    expect(api.send.mock.calls[0][2].text).toBe("第一行\n第二行");
  });

  it("中文选字Enter和229兼容事件不误发，结束输入后可正常发送", async () => {
    const input = await openComposer();
    fireEvent.change(input, { target: { value: "你好" } });
    fireEvent.compositionStart(input);
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(true);
    fireEvent.compositionEnd(input);
    expect(fireEvent.keyDown(input, { key: "Enter", isComposing: true })).toBe(true);
    expect(fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })).toBe(true);
    expect(api.send).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input).toHaveValue(""));
    expect(api.send).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: "失焦后继续" } });
    fireEvent.compositionStart(input);
    fireEvent.blur(input);
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input).toHaveValue(""));
    expect(api.send).toHaveBeenCalledTimes(2);
  });

  it("空白和历史只读日期不能通过回车发送", async () => {
    const input = await openComposer();
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "  " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("button", { name: "发送" })).toBeDisabled();
    fireEvent.change(input, { target: { value: "历史只读" } });
    fireEvent.change(screen.getByLabelText("群聊日期"), { target: { value: "2026-12-05" } });
    await waitFor(() => expect(input).toBeDisabled());
    fireEvent.keyDown(input, { key: "Enter" });
    expect(api.send).not.toHaveBeenCalled();
  });

  it("上传和发送期间禁止回车重复提交，图片上传后可发送", async () => {
    const upload = deferred<{ fileId: string }>();
    const send = deferred<{ message: ReturnType<typeof message> }>();
    api.upload.mockReturnValueOnce(upload.promise);
    api.send.mockReturnValueOnce(send.promise);
    const input = await openComposer();
    fireEvent.change(screen.getByLabelText("上传聊天图片"), {
      target: { files: [new File(["png"], "a.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "发送" })).toBeDisabled());
    fireEvent.keyDown(input, { key: "Enter" });
    expect(api.send).not.toHaveBeenCalled();
    await act(async () => upload.resolve({ fileId: "uploaded" }));
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.keyDown(input, { key: "Enter" });
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send.mock.calls[0][2]).toEqual({ text: "", fileIds: ["uploaded"] });
    expect(screen.getByRole("button", { name: "发送中…" })).toBeDisabled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(api.send).toHaveBeenCalledTimes(1);
    await act(async () => send.resolve({ message: message(11) }));
    await waitFor(() => expect(screen.queryByAltText("待发送图片 1")).not.toBeInTheDocument());
  });
});

describe("独立聊天会话、草稿与权限", () => {
  it("总群独立请求，切换分店不会合并总群消息，草稿按会话保留", async () => {
    const { result } = renderHook(() => useConversationData());
    await waitFor(() => expect(result.current.canSend).toBe(true));
    act(() => result.current.changeText("总群草稿"));
    act(() => result.current.changeConversation("shop:s1"));
    await waitFor(() =>
      expect(result.current.messages[0]?.conversationId).toBe("shop:s1"),
    );
    expect(result.current.draft.text).toBe("");
    act(() => result.current.changeText("分店草稿"));
    act(() => result.current.changeConversation("general"));
    await waitFor(() => expect(result.current.canSend).toBe(true));
    expect(result.current.draft.text).toBe("总群草稿");
    expect(
      result.current.messages.every(
        (item) => item.conversationId === "general",
      ),
    ).toBe(true);
    expect(api.messages).toHaveBeenCalledWith("general", { date: today });
  });

  it("网络失败后切换再返回、刷新轮询均保留同一请求号、内容和日期", async () => {
    api.send.mockRejectedValueOnce(new Error("网络中断"));
    const { result } = renderHook(() => useConversationData());
    await waitFor(() => expect(result.current.canSend).toBe(true));
    act(() => result.current.changeText("请检查凭证"));
    await act(() => result.current.send());
    const first = api.send.mock.calls[0];
    expect(result.current.draft.pending).toBeDefined();
    act(() => result.current.changeText("不能改写原请求"));
    act(() => result.current.changeConversation("shop:s1"));
    await waitFor(() => expect(result.current.canSend).toBe(true));
    act(() => result.current.changeText("独立分店消息"));
    act(() => result.current.changeConversation("general"));
    await waitFor(() => expect(result.current.canSend).toBe(true));
    await act(() => result.current.refresh());
    expect(result.current.draft.text).toBe("请检查凭证");
    await act(() => result.current.send());
    expect(api.send.mock.calls[1]).toEqual(first);
    expect(result.current.draft.text).toBe("");
  });

  it("迟到上传只写入原会话草稿，切换后的分店无法携带该图片", async () => {
    const pending = deferred<{ fileId: string }>();
    api.upload.mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => useConversationData());
    await waitFor(() => expect(result.current.canSend).toBe(true));
    let upload!: Promise<void>;
    act(() => {
      upload = result.current.upload([
        new File(["png"], "a.png", { type: "image/png" }),
      ]);
    });
    act(() => result.current.changeConversation("shop:s1"));
    await waitFor(() => expect(result.current.canSend).toBe(true));
    await act(async () => {
      pending.resolve({ fileId: "general-image" });
      await upload;
    });
    expect(result.current.draft.files).toEqual([]);
    act(() => result.current.changeText("门店文字"));
    await act(() => result.current.send());
    expect(api.send.mock.calls[0][2]).toEqual({
      text: "门店文字",
      fileIds: [],
    });
    act(() => result.current.changeConversation("general"));
    expect(result.current.draft.files).toEqual(["general-image"]);
  });

  it("撤权清除消息、图片预览和草稿，晚到上传不能恢复", async () => {
    const pending = deferred<{ fileId: string }>();
    api.upload.mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => useConversationData("shop:s1"));
    await waitFor(() => expect(result.current.canSend).toBe(true));
    act(() => {
      result.current.changeText("保密草稿");
      result.current.setPreview({ conversationId: "shop:s1", fileId: "old" });
    });
    let upload!: Promise<void>;
    act(() => {
      upload = result.current.upload([
        new File(["png"], "a.png", { type: "image/png" }),
      ]);
    });
    api.list.mockResolvedValue({
      todayBeijing: today,
      serverNowEpochMs: Date.parse(`${today}T10:00:00+08:00`),
      items: [rooms[0]],
    });
    await act(() => result.current.refresh());
    await act(async () => {
      pending.resolve({ fileId: "late-image" });
      await upload;
    });
    expect(result.current.messages).toEqual([]);
    expect(result.current.preview).toBeNull();
    expect(result.current.draft.text).toBe("");
    expect(result.current.draft.files).toEqual([]);
    expect(result.current.canSend).toBe(false);
  });

  it("游标分页去重，发送返回不会越过其他人的轮询游标", async () => {
    api.messages.mockResolvedValueOnce({ ...page(), hasMore: true });
    const { result } = renderHook(() => useConversationData());
    await waitFor(() => expect(result.current.canSend).toBe(true));
    api.messages.mockResolvedValueOnce({
      ...page("general", [message(5), message(10)]),
      hasMore: false,
    });
    await act(() => result.current.loadEarlier());
    expect(api.messages.mock.calls.at(-1)).toEqual([
      "general",
      { date: today, before: 10 },
    ]);
    expect(result.current.messages.map((item) => item.id)).toEqual([5, 10]);
    act(() => result.current.changeText("新消息"));
    await act(() => result.current.send());
    api.messages.mockResolvedValueOnce(
      page("general", [message(11), message(12)]),
    );
    await act(() => result.current.refresh());
    expect(api.messages.mock.calls.at(-1)).toEqual([
      "general",
      { date: today, after: 10 },
    ]);
    expect(result.current.messages.map((item) => item.id)).toEqual([
      5, 10, 11, 12,
    ]);
  });

  it("北京时间跨日立即只读，不在历史日期继续发送或上传", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T23:59:59+08:00"));
    api.list.mockResolvedValue({
      todayBeijing: today,
      serverNowEpochMs: Date.now(),
      items: rooms,
    });
    const { result } = renderHook(() => useConversationData());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.canSend).toBe(true);
    act(() => result.current.changeText("隔日不能发"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(result.current.today).toBe("2026-12-07");
    expect(result.current.canSend).toBe(false);
    await act(() => result.current.send());
    await act(() =>
      result.current.upload([
        new File(["png"], "a.png", { type: "image/png" }),
      ]),
    );
    expect(api.send).not.toHaveBeenCalled();
    expect(api.upload).not.toHaveBeenCalled();
  });

  it("停用账号清空实例状态，旧账号晚到消息不会展示", async () => {
    const pending = deferred<ConversationMessages>();
    const { result, rerender } = renderHook(() => useConversationData());
    await waitFor(() => expect(result.current.canSend).toBe(true));
    act(() => result.current.changeText("旧账号草稿"));
    api.messages.mockReturnValueOnce(pending.promise);
    let refresh!: Promise<void>;
    act(() => {
      refresh = result.current.refresh();
    });
    await act(async () => {
      await Promise.resolve();
    });
    auth.user = { ...auth.user, status: "disabled" };
    rerender();
    await act(async () => {
      pending.resolve(page("general", [message(99)]));
      await refresh;
    });
    expect(result.current.messages).toEqual([]);
    expect(result.current.draft.text).toBe("");
    expect(result.current.canSend).toBe(false);
  });

  it("明确业务拒绝保留文字但解锁修改；最多三张图不发送超额上传", async () => {
    const { result } = renderHook(() => useConversationData());
    await waitFor(() => expect(result.current.canSend).toBe(true));
    await act(() =>
      result.current.upload(
        Array.from(
          { length: 4 },
          () => new File(["png"], "a.png", { type: "image/png" }),
        ),
      ),
    );
    expect(api.upload).not.toHaveBeenCalled();
    expect(result.current.draft.error).toContain("3 张");
    api.send.mockRejectedValueOnce(
      new ApiClientError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "格式错误",
      }),
    );
    act(() => result.current.changeText("原文"));
    await act(() => result.current.send());
    expect(result.current.draft.text).toBe("原文");
    expect(result.current.draft.pending).toBeUndefined();
    act(() => result.current.changeText("修正后"));
    expect(result.current.draft.text).toBe("修正后");
  });
});

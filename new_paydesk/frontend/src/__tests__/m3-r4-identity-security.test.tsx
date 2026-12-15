import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { getCsrfSnapshot, resetAllCsrfTokens } from "@/api/client";
import type { Role, SessionUserPublic } from "@/api/types";
import type { ConversationMessage, ConversationMessages } from "@/api/chatRooms";

const TODAY = "2026-12-03";
const NOW = `${TODAY}T10:00:00+08:00`;
const CONVERSATION_ID = "general";
const OLD_TEXT = "账号 A 已加载的私密交接消息";
const OLD_DRAFT = "账号 A 尚未发出的草稿";
const DRAFT_IMAGE = "identity-a-draft-image";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function user(role: Role, account: "a" | "b"): SessionUserPublic {
  return {
    id: `${role}-${account}`, name: `测试账号 ${account.toUpperCase()}`, role,
    status: "approved", version: 1, createdAt: "2026-12-01T08:00:00+08:00",
  };
}

function message(role: Role, overrides: Partial<ConversationMessage> = {}): ConversationMessage {
  return {
    id: 10, conversationId: CONVERSATION_ID, senderId: `${role}-a`,
    senderName: "旧消息发送人", senderRole: role, text: OLD_TEXT,
    fileIds: ["identity-a-message-image"], date: TODAY, createdAt: NOW, ...overrides,
  };
}

function messages(items: ConversationMessage[]): ConversationMessages {
  return {
    date: TODAY, todayBeijing: TODAY, isReadOnlyDate: false,
    conversationId: CONVERSATION_ID, canSend: true, hasMore: false,
    cursor: items.at(-1)?.id ?? null, oldestCursor: items[0]?.id ?? null, items,
  };
}

beforeEach(() => {
  resetAllCsrfTokens();
  // Stop background polling so the deferred reads below represent exact requests.
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  window.innerWidth = 1440;
});

afterEach(() => {
  cleanup();
  resetAllCsrfTokens();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("M3-R4 同角色跨标签切号隔离", () => {
  it.each<Role>(["employee", "manager"])("%s A 切为 B 立即卸载消息、草稿和预览，并丢弃 A 的晚到响应", async (role) => {
    const route = role === "employee" ? "/employee/chat" : "/employer/chat";
    window.history.replaceState({}, "", route);
    let currentUser = user(role, "a");
    let oldReads = 0;
    let newReads = 0;
    const oldPendingRead = deferred<Response>();
    const newPendingRead = deferred<Response>();
    const deniedSend = deferred<Response>();
    const sends: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), "http://localhost");
      switch (url.pathname) {
        case "/api/v1/setup/status":
          return json({ initialized: true, setupTokenRequired: false });
        case "/api/v1/auth/me":
          return json({ user: currentUser, csrfToken: `csrf-${currentUser.id}` });
        case "/api/v1/time":
          return json({ iso8601: NOW, epochMs: Date.parse(NOW), tz: "Asia/Shanghai" });
        case "/api/v1/chat/conversations":
          return json({ todayBeijing: TODAY, serverNowEpochMs: Date.parse(NOW), items: [{
            id: CONVERSATION_ID, kind: "general", shopId: null, name: "总聊天群", status: "active", canSend: true,
          }] });
        case "/api/v1/chat/conversations/general/upload":
          return json({ fileId: DRAFT_IMAGE, contentType: "image/png", sizeBytes: 8, contentHash: "a".repeat(64) });
        case "/api/v1/chat/conversations/general/messages":
          if (init.method === "POST") {
            sends.push(init);
            if (sends.length === 1) return deniedSend.promise;
            const body = JSON.parse(init.body as string);
            return json({ message: message(role, { id: 20, senderId: currentUser.id, text: body.text, fileIds: body.fileIds }) });
          }
          if (currentUser.id === `${role}-a`) {
            oldReads += 1;
            return oldReads === 1 ? json(messages([message(role)])) : oldPendingRead.promise;
          }
          newReads += 1;
          return newPendingRead.promise;
        default:
          throw new Error(`未配置的测试请求：${init.method ?? "GET"} ${url.pathname}`);
      }
    }));

    const { container } = render(<App />);
    expect(await screen.findByText(OLD_TEXT)).toBeInTheDocument();
    const originalInput = screen.getByLabelText("消息内容");
    fireEvent.change(originalInput, { target: { value: OLD_DRAFT } });
    fireEvent.change(screen.getByLabelText("上传聊天图片"), { target: { files: [
      new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "draft.png", { type: "image/png" }),
    ] } });
    expect(await screen.findByAltText("待发送图片 1")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "发送" })).toBeEnabled());

    // Hold an A read in flight before the other tab changes the authenticated account.
    await waitFor(() => expect(screen.getByRole("button", { name: "刷新" })).toBeEnabled());
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "刷新" })); });
    expect(oldReads).toBe(2);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "发送" })); });
    expect(sends).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "预览待发送图片 1" }));
    expect(screen.getByRole("dialog", { name: "聊天图片" })).toBeInTheDocument();

    currentUser = user(role, "b");
    await act(async () => {
      deniedSend.resolve(json({ error: { code: "CSRF_INVALID", message: "跨标签页会话令牌已变更" } }, 403));
    });
    await waitFor(() => expect(newReads).toBe(1));

    // B's messages have not arrived: cleanup must happen on identity change itself.
    expect(window.location.pathname).toBe(route);
    // The new employee sidebar does not show a display name. Verify the actual
    // session binding before B's deferred message response has completed.
    expect(getCsrfSnapshot().sessionUserId).toBe(currentUser.id);
    expect(getCsrfSnapshot().sessionUserRole).toBe(role);
    if (role === "manager") expect(screen.getByRole("button", { name: "个人菜单" })).toHaveAttribute("title", currentUser.name);
    expect(screen.queryByText(OLD_TEXT)).not.toBeInTheDocument();
    expect(originalInput).not.toBeInTheDocument();
    expect(screen.getByLabelText("消息内容")).toHaveValue("");
    expect(screen.queryByAltText("待发送图片 1")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "聊天图片" })).not.toBeInTheDocument();
    expect(screen.queryByAltText("聊天图片原图")).not.toBeInTheDocument();
    expect(container.querySelector('img[src*="identity-a-"]')).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "发送" })).toBeDisabled();
    expect(sends).toHaveLength(1);

    await act(async () => {
      oldPendingRead.resolve(json(messages([message(role, { id: 11, text: "账号 A 晚到的旧消息" })])));
      newPendingRead.resolve(json(messages([])));
    });
    expect(screen.queryByText("账号 A 晚到的旧消息")).not.toBeInTheDocument();
    expect(screen.getByLabelText("消息内容")).toHaveValue("");
    expect(sends).toHaveLength(1);

    // The next deliberate send belongs only to B and uses a fresh submission intent.
    fireEvent.change(screen.getByLabelText("消息内容"), { target: { value: "账号 B 的新消息" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    await waitFor(() => expect(sends).toHaveLength(2));
    expect(JSON.parse(sends[0].body as string)).toEqual({ text: OLD_DRAFT, fileIds: [DRAFT_IMAGE] });
    expect(JSON.parse(sends[1].body as string)).toEqual({ text: "账号 B 的新消息", fileIds: [] });
    expect(new Headers(sends[1].headers).get("X-CSRF-Token")).toBe(`csrf-${role}-b`);
    const firstIntent = new Headers(sends[0].headers).get("X-Request-Id");
    const secondIntent = new Headers(sends[1].headers).get("X-Request-Id");
    expect(firstIntent).toBeTruthy();
    expect(secondIntent).toBeTruthy();
    expect(secondIntent).not.toBe(firstIntent);
    expect(await screen.findByText("账号 B 的新消息")).toBeInTheDocument();
  });
});

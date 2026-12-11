import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiClientError } from "@/api/client";
import {
  chatRoomsApi,
  type Conversation,
  type ConversationBody,
  type ConversationMessage,
  type ConversationMessages,
} from "@/api/chatRooms";
import { useAuth } from "@/contexts/AuthContext";
import { validateImageFileClientSide } from "@/features/handoff/handoffMeta";
import { getBeijingTodayYmd } from "@/lib/format";

type Draft = {
  text: string;
  files: string[];
  uploading: boolean;
  sending: boolean;
  error: string;
  pending?: {
    id: string;
    body: ConversationBody;
    date: string;
    conversationId: string;
  };
};
const newDraft = (): Draft => ({
  text: "",
  files: [],
  uploading: false,
  sending: false,
  error: "",
});
const merge = (...groups: ConversationMessage[][]) =>
  [
    ...new Map(groups.flat().map((message) => [message.id, message])).values(),
  ].sort((a, b) => a.id - b.id);

/** Each panel owns its drafts. Every asynchronous operation is bound to an account,
 * conversation and date; late responses can never populate the next view. */
export function useConversationData(controlledId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("general");
  const conversationId = controlledId ?? selectedId;
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [snapshot, setSnapshot] = useState<ConversationMessages | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<{
    conversationId: string;
    fileId: string;
  } | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const drafts = useRef(new Map<string, Draft>());
  const mounted = useRef(false);
  const generation = useRef(0);
  const rooms = useRef<Conversation[]>([]);
  const snapshotRef = useRef(snapshot);
  const clockOffset = useRef<number | null>(null);
  const requests = useRef(new Set<string>());
  const viewKey = `${conversationId}|${date}`;
  const view = useRef({ conversationId, date, key: viewKey });
  view.current = { conversationId, date, key: viewKey };
  const activeSnapshot =
    snapshot?.conversationId === conversationId && snapshot.date === date
      ? snapshot
      : null;
  const conversation = conversations.find((room) => room.id === conversationId);
  const draft = drafts.current.get(viewKey) ?? newDraft();
  const canSend = Boolean(
    conversation?.canSend &&
      conversation.status === "active" &&
      date &&
      date === today &&
      activeSnapshot?.canSend &&
      !activeSnapshot.isReadOnlyDate,
  );
  const draftLocked =
    draft.sending || draft.uploading || Boolean(draft.pending);
  const publish = useCallback((value: ConversationMessages | null) => {
    snapshotRef.current = value;
    setSnapshot(value);
  }, []);
  const changeDraft = (update: (value: Draft) => void) => {
    const value = drafts.current.get(view.current.key) ?? newDraft();
    update(value);
    drafts.current.set(view.current.key, value);
    redraw();
  };

  const revoke = useCallback(
    (ids: string[], removeRooms = true) => {
      const revoked = new Set(ids);
      if (!revoked.size) return;
      generation.current += 1;
      void queryClient.cancelQueries({ queryKey: ["chat"] });
      queryClient.removeQueries({ queryKey: ["chat"] });
      // No message/image cache is shared with another panel or account.
      for (const key of drafts.current.keys()) {
        if (revoked.has(key.split("|")[0])) drafts.current.delete(key);
      }
      setPreview((current) =>
        current && revoked.has(current.conversationId) ? null : current,
      );
      if (
        snapshotRef.current &&
        revoked.has(snapshotRef.current.conversationId)
      )
        publish(null);
      if (removeRooms) {
        rooms.current = rooms.current.filter((room) => !revoked.has(room.id));
        setConversations(rooms.current);
      }
      setNotice("会话权限已更新，已清除失效的消息与图片草稿。");
      setLoading(false);
      setLoadingEarlier(false);
      redraw();
    },
    [publish, queryClient],
  );

  const handleError = useCallback(
    (caught: unknown, id?: string) => {
      if (
        caught instanceof ApiClientError &&
        [401, 403, 404].includes(caught.status)
      ) {
        revoke(id ? [id] : rooms.current.map((room) => room.id));
      }
      setError(
        caught instanceof Error ? caught.message : "群聊加载失败，请重试",
      );
    },
    [revoke],
  );

  const refreshRooms = useCallback(async () => {
    const locks = requests.current;
    if (locks.has("rooms")) return;
    locks.add("rooms");
    const epoch = generation.current;
    try {
      const result = await chatRoomsApi.list();
      if (!mounted.current || epoch !== generation.current) return;
      const lost = rooms.current
        .filter((room) => !result.items.some((next) => next.id === room.id))
        .map((room) => room.id);
      if (lost.length) revoke(lost);
      const readonly = rooms.current
        .filter(
          (room) =>
            room.canSend &&
            result.items.some((next) => next.id === room.id && !next.canSend),
        )
        .map((room) => room.id);
      if (readonly.length) revoke(readonly, false);
      rooms.current = result.items;
      setConversations(result.items);
      clockOffset.current = result.serverNowEpochMs - Date.now();
      setToday(result.todayBeijing);
      setDate((current) => current || result.todayBeijing);
      setLoaded(true);
      setError("");
    } catch (caught) {
      if (mounted.current && epoch === generation.current) {
        setLoaded(true);
        handleError(caught);
      }
    } finally {
      locks.delete("rooms");
    }
  }, [handleError, revoke]);

  const load = useCallback(
    async (mode: "initial" | "after" | "before" = "initial") => {
      const target = { ...view.current };
      if (
        !target.date ||
        !rooms.current.some((room) => room.id === target.conversationId)
      )
        return;
      const previous =
        snapshotRef.current?.conversationId === target.conversationId &&
        snapshotRef.current.date === target.date
          ? snapshotRef.current
          : null;
      if (mode === "after" && !previous?.cursor) mode = "initial";
      if (mode === "before" && (!previous?.hasMore || !previous.oldestCursor))
        return;
      const locks = requests.current;
      // Serialize pagination and polling for this view so cursors cannot regress.
      const lock = target.key;
      if (locks.has(lock)) return;
      locks.add(lock);
      const epoch = generation.current;
      if (mode === "initial") setLoading(true);
      if (mode === "before") setLoadingEarlier(true);
      try {
        const result = await chatRoomsApi.messages(target.conversationId, {
          date: target.date,
          ...(mode === "before"
            ? { before: previous?.oldestCursor }
            : mode === "after"
              ? { after: previous?.cursor }
              : {}),
        });
        if (
          !mounted.current ||
          epoch !== generation.current ||
          view.current.key !== target.key
        )
          return;
        const current =
          snapshotRef.current?.conversationId === target.conversationId &&
          snapshotRef.current.date === target.date
            ? snapshotRef.current
            : null;
        publish({
          ...result,
          items: merge(
            mode === "initial" ? [] : (current?.items ?? []),
            result.items,
          ),
          cursor:
            mode === "before"
              ? (current?.cursor ?? result.cursor)
              : (result.cursor ?? current?.cursor ?? null),
          oldestCursor:
            mode === "after"
              ? (current?.oldestCursor ?? result.oldestCursor)
              : (result.oldestCursor ?? current?.oldestCursor ?? null),
          hasMore:
            mode === "after"
              ? (current?.hasMore ?? result.hasMore)
              : result.hasMore,
        });
        setToday(result.todayBeijing);
        setError("");
      } catch (caught) {
        if (mounted.current && epoch === generation.current)
          handleError(caught, target.conversationId);
      } finally {
        locks.delete(lock);
        if (
          mounted.current &&
          epoch === generation.current &&
          view.current.key === target.key
        ) {
          setLoading(false);
          setLoadingEarlier(false);
        }
      }
    },
    [handleError, publish],
  );

  useEffect(() => {
    mounted.current = true;
    generation.current += 1;
    requests.current = new Set();
    drafts.current.clear();
    rooms.current = [];
    clockOffset.current = null;
    setConversations([]);
    setLoaded(false);
    setDate("");
    setToday("");
    setError("");
    setNotice("");
    setPreview(null);
    publish(null);
    if (user?.status === "approved") void refreshRooms();
    return () => {
      mounted.current = false;
      generation.current += 1;
      drafts.current.clear();
    };
  }, [user?.id, user?.role, user?.status, publish, refreshRooms]);

  useEffect(() => {
    publish(null);
    setPreview(null);
    setError("");
    setLoadingEarlier(false);
    void load();
  }, [viewKey, loaded, load, publish]);

  useEffect(() => {
    if (user?.status !== "approved") return;
    const poll = window.setInterval(() => {
      void refreshRooms().then(() => load("after"));
    }, 3000);
    const clock = window.setInterval(() => {
      if (clockOffset.current !== null)
        setToday(getBeijingTodayYmd(Date.now() + clockOffset.current));
    }, 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [user?.status, load, refreshRooms]);

  const upload = async (files: FileList | File[] | null) => {
    if (!canSend || draftLocked || !files?.length) return;
    const target = { ...view.current };
    const value = drafts.current.get(target.key) ?? newDraft();
    if (value.uploading || value.sending || value.pending) return;
    drafts.current.set(target.key, value);
    const selected = Array.from(files);
    if (selected.length + value.files.length > 3) {
      value.error = "每条消息最多附加 3 张图片";
      redraw();
      return;
    }
    const invalid = selected.map(validateImageFileClientSide).find(Boolean);
    if (invalid) {
      value.error = invalid;
      redraw();
      return;
    }
    const epoch = generation.current;
    value.uploading = true;
    value.error = "";
    redraw();
    try {
      for (const file of selected) {
        const result = await chatRoomsApi.upload(
          target.conversationId,
          target.date,
          file,
        );
        if (
          !mounted.current ||
          epoch !== generation.current ||
          drafts.current.get(target.key) !== value
        )
          return;
        // A result stays with its original draft even if the user has switched rooms.
        if (!value.files.includes(result.fileId))
          value.files.push(result.fileId);
        redraw();
      }
    } catch (caught) {
      if (mounted.current && epoch === generation.current) {
        value.error = caught instanceof Error ? caught.message : "图片上传失败";
        if (
          caught instanceof ApiClientError &&
          [401, 403, 404].includes(caught.status)
        )
          handleError(caught, target.conversationId);
      }
    } finally {
      value.uploading = false;
      if (mounted.current) redraw();
    }
  };

  const send = async () => {
    if (!canSend) return;
    const target = { ...view.current };
    const value = drafts.current.get(target.key);
    if (
      !value ||
      value.sending ||
      value.uploading ||
      (!value.text.trim() && !value.files.length)
    )
      return;
    const payload = value.pending ?? {
      id: crypto.randomUUID(),
      conversationId: target.conversationId,
      date: target.date,
      body: { text: value.text.trim(), fileIds: [...value.files] },
    };
    value.pending = payload;
    value.sending = true;
    value.error = "";
    redraw();
    const epoch = generation.current;
    try {
      const result = await chatRoomsApi.send(
        payload.conversationId,
        payload.date,
        payload.body,
        payload.id,
      );
      if (
        !mounted.current ||
        epoch !== generation.current ||
        drafts.current.get(target.key) !== value
      )
        return;
      drafts.current.delete(target.key);
      const current = snapshotRef.current;
      if (
        view.current.key === target.key &&
        current?.conversationId === target.conversationId &&
        current.date === target.date
      ) {
        // Do not advance the polling cursor past other senders' in-flight messages.
        publish({ ...current, items: merge(current.items, [result.message]) });
      }
    } catch (caught) {
      if (!mounted.current || epoch !== generation.current) return;
      value.error =
        caught instanceof Error ? caught.message : "发送失败，请重试";
      if (
        caught instanceof ApiClientError &&
        caught.status >= 400 &&
        caught.status < 500
      ) {
        value.pending = undefined;
        if ([401, 403, 404].includes(caught.status))
          handleError(caught, target.conversationId);
        if (caught.code === "CHAT_READ_ONLY") void refreshRooms();
      }
    } finally {
      value.sending = false;
      if (mounted.current) redraw();
    }
  };

  return {
    user,
    conversations,
    conversation,
    conversationId,
    loaded,
    date,
    today,
    messages: activeSnapshot?.items ?? [],
    hasMore: activeSnapshot?.hasMore ?? false,
    loading,
    loadingEarlier,
    error,
    notice,
    preview,
    setPreview,
    canSend,
    draft,
    draftLocked,
    changeConversation: setSelectedId,
    changeDate: (next: string) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(next) && next <= today) setDate(next);
    },
    changeText: (text: string) => {
      if (canSend && !draftLocked)
        changeDraft((value) => {
          value.text = text.slice(0, 2000);
          value.error = "";
        });
    },
    removeImage: (id: string) => {
      if (!draftLocked)
        changeDraft((value) => {
          value.files = value.files.filter((file) => file !== id);
        });
    },
    upload,
    send,
    loadEarlier: () => load("before"),
    refresh: async () => {
      await refreshRooms();
      await load("after");
    },
  };
}

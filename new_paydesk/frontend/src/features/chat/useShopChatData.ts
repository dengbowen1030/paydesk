import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m3Api } from "@/api/m3";
import type { ChatMessageItem, ChatMessagesResponse, ChatShopItem, SendChatMessageRequest } from "@/api/types";
import { useAuth } from "@/contexts/AuthContext";
import { validateImageFileClientSide } from "@/features/handoff/handoffMeta";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { addDaysYmd, getBeijingTodayYmd } from "@/lib/format";

const REVOKED_MESSAGE = "该会话权限已更新，群聊权限已收回";
const MESSAGE_CACHE = ["chat", "messages"] as const;

function emptyMessages(): ChatMessagesResponse {
  return { date: "", todayBeijing: "", isReadOnlyDate: true, accessibleShopIds: [], sendableShopIds: [], hasMore: false, cursor: null, oldestCursor: null, items: [] };
}

function mergeMessages(...groups: ChatMessageItem[][]): ChatMessageItem[] {
  return [...new Map(groups.flat().map((item) => [item.id, item])).values()].sort((a, b) => a.id - b.id);
}

/** All chat I/O, cursors, permissions and draft lifecycle live here; pages only render. */
export function useShopChatData() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [shops, setShops] = useState<ChatShopItem[]>([]);
  const [shopsLoaded, setShopsLoaded] = useState(false);
  const [shopId, setShopId] = useState("all");
  const [date, setDate] = useState("");
  const [todayBeijing, setTodayBeijing] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [snapshot, setSnapshot] = useState<ChatMessagesResponse>(emptyMessages);
  const [loading, setLoading] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [error, setError] = useState("");
  const [permissionNotice, setPermissionNotice] = useState("");
  const [text, setText] = useState("");
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [sendShopId, setSendShopId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [retrySend, setRetrySend] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [preview, setPreview] = useState<{ fileId: string; shopId: string } | null>(null);
  const { execute, resetIntent, isSubmitting } = useSubmitIntent();

  const mounted = useRef(false);
  const permissionVersion = useRef(0);
  const shopsRef = useRef<ChatShopItem[]>([]);
  const snapshotRef = useRef(snapshot);
  const dateInitialized = useRef(false);
  const clockOffset = useRef<number | null>(null);
  const pending = useRef(new Set<string>());
  const uploadLock = useRef(false);
  const sendLock = useRef(false);
  const draftVersion = useRef(0);
  const retryPayload = useRef<{ body: SendChatMessageRequest; date: string } | null>(null);
  const viewKey = JSON.stringify([shopId, date, q]);
  const viewRef = useRef({ key: viewKey, shopId, date, q });
  viewRef.current = { key: viewKey, shopId, date, q };
  const targetShopId = shopId === "all" ? sendShopId : shopId;
  const draftLocked = isSubmitting || retrySend || uploading;
  const target = shops.find((shop) => shop.shopId === targetShopId);
  const isReadOnlyDate = !todayBeijing || date !== todayBeijing || (snapshot.date === date && snapshot.isReadOnlyDate);
  const canSend = Boolean(target?.canSend && target.status === "active" && !isReadOnlyDate && (snapshot.date !== date || snapshot.sendableShopIds.includes(targetShopId)));

  const publish = useCallback((value: ChatMessagesResponse, cache = true) => {
    snapshotRef.current = value;
    setSnapshot(value);
    if (cache) {
      const view = viewRef.current;
      queryClient.setQueryData([...MESSAGE_CACHE, view.shopId, view.date, view.q], value);
    }
  }, [queryClient]);

  const clearDraft = useCallback(() => {
    draftVersion.current += 1;
    setText("");
    setFileIds([]);
    setRetrySend(false);
    retryPayload.current = null;
    resetIntent();
  }, [resetIntent]);

  const revoke = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const removed = new Set(ids);
    // Invalidate every pending read/upload/send before touching state. A late success
    // must never restore a revoked shop's messages or protected image preview.
    permissionVersion.current += 1;
    shopsRef.current = shopsRef.current.filter((shop) => !removed.has(shop.shopId));
    setShops(shopsRef.current);
    setPreview((value) => value && removed.has(value.shopId) ? null : value);
    clearDraft();
    const previous = snapshotRef.current;
    publish({ ...previous, items: previous.items.filter((item) => !removed.has(item.shopId)), accessibleShopIds: previous.accessibleShopIds.filter((id) => !removed.has(id)), sendableShopIds: previous.sendableShopIds.filter((id) => !removed.has(id)) }, false);
    // Includes mixed/all-shop caches and historical/search caches, not only the
    // currently selected channel. Do not cache the filtered snapshot until a fresh read.
    void queryClient.cancelQueries({ queryKey: MESSAGE_CACHE });
    queryClient.removeQueries({ queryKey: MESSAGE_CACHE });
    queryClient.removeQueries({ queryKey: ["chat", "shops"] });
    setPermissionNotice(REVOKED_MESSAGE);
    setLoading(false);
    setLoadingEarlier(false);
    toast.error(REVOKED_MESSAGE);
  }, [clearDraft, publish, queryClient]);

  const handleError = useCallback((caught: unknown, scope: string) => {
    if (caught instanceof ApiClientError && caught.status === 403) {
      revoke(scope === "all" ? shopsRef.current.map((shop) => shop.shopId) : [scope]);
      // An initial shops 403 has no known ids to revoke. End the initial loading
      // state and retain the server's precise error so the refresh action works.
      setShopsLoaded(true);
      setError(caught.message);
      return;
    }
    const message = caught instanceof Error ? caught.message : "群聊加载失败，请重试";
    setError(message);
    toast.error(message);
  }, [revoke]);

  const refreshShops = useCallback(async () => {
    const requests = pending.current;
    if (requests.has("shops")) return;
    requests.add("shops");
    const generation = permissionVersion.current;
    try {
      const result = await m3Api.getChatShops();
      if (!mounted.current || generation !== permissionVersion.current) return;
      const allowed = new Set(result.items.map((shop) => shop.shopId));
      const lost = shopsRef.current.filter((shop) => !allowed.has(shop.shopId)).map((shop) => shop.shopId);
      if (lost.length) revoke(lost);
      shopsRef.current = result.items;
      setShops(result.items);
      queryClient.setQueryData(["chat", "shops"], result);
      setShopsLoaded(true);
      clockOffset.current = result.serverNowEpochMs - Date.now();
      setTodayBeijing(result.todayBeijing);
      if (!dateInitialized.current) {
        dateInitialized.current = true;
        setDate(result.todayBeijing);
      }
      // A disabled shop retains the draft's binding. Silently selecting another
      // shop would mix old-shop images/text into a new-shop send attempt.
      setSendShopId((previous) => result.items.some((shop) => shop.shopId === previous) ? previous : result.items.find((shop) => shop.canSend)?.shopId ?? "");
    } catch (caught) {
      if (mounted.current && generation === permissionVersion.current) handleError(caught, "all");
    } finally {
      requests.delete("shops");
    }
  }, [handleError, queryClient, revoke]);

  const loadMessages = useCallback(async (mode: "initial" | "after" | "before" = "initial") => {
    const view = { ...viewRef.current };
    if (!view.date || !shopsRef.current.length || (view.shopId !== "all" && !shopsRef.current.some((shop) => shop.shopId === view.shopId))) return;
    const previous = snapshotRef.current;
    // Empty feeds have no valid positive cursor. Their first non-empty poll is
    // a regular initial page, including its older-history pagination metadata.
    if (mode === "after" && previous.cursor === null) mode = "initial";
    const lock = `${view.key}:${mode}`;
    const requests = pending.current;
    if (requests.has(lock)) return;
    if (mode === "before" && (!previous.hasMore || !previous.oldestCursor)) return;
    requests.add(lock);
    const generation = permissionVersion.current;
    if (mode === "initial") setLoading(true);
    if (mode === "before") setLoadingEarlier(true);
    try {
      const result = await m3Api.getChatMessages({ shopId: view.shopId, date: view.date, q: view.q || undefined, ...(mode === "before" ? { before: previous.oldestCursor } : mode === "after" && previous.cursor ? { after: previous.cursor } : {}) });
      if (!mounted.current || generation !== permissionVersion.current || view.key !== viewRef.current.key) return;
      // A single-channel response only describes that channel; an all-channel
      // response describes all accessible shops and can revoke multiple at once.
      const lost = shopsRef.current.filter((shop) => (view.shopId === "all" || shop.shopId === view.shopId) && !result.accessibleShopIds.includes(shop.shopId)).map((shop) => shop.shopId);
      if (lost.length) revoke(lost);
      const allowed = new Set(shopsRef.current.map((shop) => shop.shopId));
      const current = snapshotRef.current;
      const items = mergeMessages(mode === "initial" ? [] : current.items, result.items).filter((item) => allowed.has(item.shopId));
      publish({ ...result, items, cursor: mode === "before" ? current.cursor : result.cursor ?? current.cursor, oldestCursor: mode === "after" ? current.oldestCursor ?? result.oldestCursor : result.oldestCursor ?? current.oldestCursor, hasMore: mode === "after" ? current.hasMore : result.hasMore });
      setTodayBeijing(result.todayBeijing);
      setError("");
    } catch (caught) {
      // Even a previous channel's 403 revokes that shop. Stale successful reads
      // are discarded above; stale permission denials must still clear caches.
      if (mounted.current && generation === permissionVersion.current) handleError(caught, view.shopId);
    } finally {
      requests.delete(lock);
      if (mounted.current && generation === permissionVersion.current && view.key === viewRef.current.key) {
        if (mode === "initial") setLoading(false);
        if (mode === "before") setLoadingEarlier(false);
      }
    }
  }, [handleError, publish, revoke]);

  useEffect(() => {
    // Also isolate accounts when this hook is reused outside the keyed app shells.
    // Invalidate outstanding work before clearing any state or starting new reads.
    permissionVersion.current += 1;
    pending.current = new Set();
    shopsRef.current = [];
    dateInitialized.current = false;
    clockOffset.current = null;
    uploadLock.current = false;
    sendLock.current = false;
    setShops([]);
    setShopsLoaded(false);
    setShopId("all");
    setDate("");
    setTodayBeijing("");
    setSearch("");
    setQ("");
    publish(emptyMessages(), false);
    clearDraft();
    setSendShopId("");
    setPreview(null);
    setFilterOpen(false);
    setError("");
    setPermissionNotice("");
    setLoading(false);
    setLoadingEarlier(false);
    setUploading(false);
    void queryClient.cancelQueries({ queryKey: ["chat"] });
    queryClient.removeQueries({ queryKey: ["chat"] });
    mounted.current = true;
    if (user?.id) void refreshShops();
    const timer = window.setInterval(() => { if (user?.id) void refreshShops(); }, 3000);
    const clock = window.setInterval(() => {
      if (clockOffset.current !== null) setTodayBeijing(getBeijingTodayYmd(Date.now() + clockOffset.current));
    }, 1000);
    return () => {
      mounted.current = false;
      permissionVersion.current += 1;
      pending.current.clear();
      window.clearInterval(timer);
      window.clearInterval(clock);
      queryClient.removeQueries({ queryKey: ["chat"] });
    };
  }, [user?.id, clearDraft, publish, queryClient, refreshShops]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const accessKey = shops.map((shop) => shop.shopId).join("|");
  useEffect(() => {
    publish(emptyMessages(), false);
    setError("");
    void loadMessages();
  }, [viewKey, accessKey, loadMessages, publish]);

  useEffect(() => {
    if (!date || date !== todayBeijing || search.trim() || !accessKey) return;
    const timer = window.setInterval(() => void loadMessages("after"), 3000);
    return () => window.clearInterval(timer);
  }, [date, todayBeijing, search, accessKey, loadMessages]);

  const changeShop = (value: string) => {
    if (draftLocked || sendLock.current || uploadLock.current) return;
    clearDraft();
    setPreview(null);
    publish(emptyMessages(), false);
    setShopId(value);
  };
  const changeDate = (value: string) => {
    if (draftLocked || sendLock.current || uploadLock.current || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    clearDraft();
    setPreview(null);
    publish(emptyMessages(), false);
    setDate(value);
  };
  const changeSendShop = (value: string) => {
    if (draftLocked || sendLock.current || uploadLock.current) return;
    clearDraft();
    setSendShopId(value);
  };

  const upload = async (files: FileList | File[] | null) => {
    if (!files?.length || !canSend || draftLocked || uploadLock.current) return;
    const selected = Array.from(files);
    if (selected.length + fileIds.length > 3) return toast.error("每条消息最多上传 3 张图片");
    for (const file of selected) {
      const message = validateImageFileClientSide(file);
      if (message) return toast.error(message);
    }
    uploadLock.current = true;
    setUploading(true);
    const accountRequests = pending.current;
    const generation = permissionVersion.current;
    const draft = draftVersion.current;
    try {
      for (const file of selected) {
        const result = await m3Api.uploadChatImage({ shopId: targetShopId, file, date });
        if (!mounted.current || generation !== permissionVersion.current || draft !== draftVersion.current) return;
        resetIntent();
        setFileIds((previous) => [...new Set([...previous, result.fileId])]);
      }
    } catch (caught) {
      if (mounted.current && generation === permissionVersion.current) handleError(caught, targetShopId);
    } finally {
      if (mounted.current && accountRequests === pending.current) {
        uploadLock.current = false;
        setUploading(false);
      }
    }
  };

  const send = async () => {
    // An ambiguous prior send can be replayed with its frozen date/body even
    // after midnight or shop deactivation; the server decides replay vs 4xx.
    // A new send still requires today's active-shop permission.
    if (sendLock.current || isSubmitting || uploading || (!canSend && !retryPayload.current)) return;
    const payload = retryPayload.current ?? { body: { shopId: targetShopId, text: text.trim(), fileIds: [...fileIds] }, date };
    if (!payload.body.text && !payload.body.fileIds?.length) return toast.error("请输入消息或上传图片");
    if ((payload.body.text?.length ?? 0) > 2000) return toast.error("消息不能超过 2000 字");
    const accountRequests = pending.current;
    const generation = permissionVersion.current;
    retryPayload.current = payload;
    sendLock.current = true;
    try {
      const result = await execute((requestId) => m3Api.sendChatMessage(payload.body, requestId, { date: payload.date }));
      if (!mounted.current || generation !== permissionVersion.current) return;
      clearDraft();
      setError("");
      const view = viewRef.current;
      if (!view.q && view.date === result.message.date && (view.shopId === "all" || view.shopId === result.message.shopId)) {
        const current = snapshotRef.current;
        // Keep the polling cursor: messages sent by others while this request was
        // in flight must still be fetched, even when our own response has a newer id.
        publish({ ...current, items: mergeMessages(current.items, [result.message]) });
      }
      toast.success("消息已发送");
    } catch (caught) {
      if (!mounted.current || generation !== permissionVersion.current) return;
      const businessError = caught instanceof ApiClientError && caught.status >= 400 && caught.status < 500;
      if (businessError) {
        retryPayload.current = null;
        setRetrySend(false);
      } else {
        // Freeze the exact request body after an ambiguous network/5xx failure.
        setRetrySend(true);
      }
      handleError(caught, payload.body.shopId);
      if (caught instanceof ApiClientError && caught.code === "CHAT_READ_ONLY") void refreshShops();
    } finally {
      if (accountRequests === pending.current) sendLock.current = false;
      // clearDraft cannot reset an in-flight submit intent; discard it once settled.
      if (generation !== permissionVersion.current) resetIntent();
    }
  };

  return {
    shops, shopsLoaded, shopId, date, todayBeijing, search, messages: snapshot.items,
    hasMore: snapshot.hasMore, loading, loadingEarlier, error, permissionNotice,
    text, fileIds, targetShopId, target, canSend, isReadOnlyDate, uploading, isSubmitting, retrySend, draftLocked,
    retryDate: retryPayload.current?.date,
    filterOpen, setFilterOpen, preview, setPreview,
    changeShop, changeDate, changeSendShop,
    changeDay: (delta: number) => changeDate(addDaysYmd(date, delta)),
    changeSearch: (value: string) => setSearch(value),
    changeText: (value: string) => { if (!draftLocked) { resetIntent(); setText(value); } },
    removeImage: (id: string) => { if (!draftLocked) { resetIntent(); setFileIds((previous) => previous.filter((fileId) => fileId !== id)); } },
    upload, send, loadEarlier: () => loadMessages("before"),
    refresh: async () => {
      const generation = permissionVersion.current;
      await refreshShops();
      if (mounted.current && generation === permissionVersion.current) await loadMessages(date === todayBeijing && !search.trim() ? "after" : "initial");
    },
    getFileUrl: m3Api.getChatFileUrl,
  };
}

export type ShopChatData = ReturnType<typeof useShopChatData>;

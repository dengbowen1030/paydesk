import { useId, useLayoutEffect, useRef } from "react";
import { ArrowUp, Loader2, MessagesSquare, Plus, RotateCw, Store, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { chatRoomsApi } from "@/api/chatRooms";
import { useConversationData } from "@/features/chat/useConversationData";
import { formatBeijingHHmm } from "@/lib/format";
import { cn } from "@/lib/utils";
import "./conversation.css";
import "./composer.css";

function resizeEditor(input: HTMLTextAreaElement | null) {
  if (!input || window.CSS?.supports?.("field-sizing", "content")) return;
  input.style.height = "auto";
  if (input.scrollHeight) input.style.height = input.scrollHeight + "px";
}

export function ConversationPanel({
  conversationId,
  embedded = false,
  employer = false,
}: {
  conversationId?: string;
  embedded?: boolean;
  employer?: boolean;
}) {
  const data = useConversationData(conversationId);
  const fileInput = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const inputId = useId();
  const employee = data.user?.role === "employee";
  const showCount = data.draft.text.length >= 1800;
  const sendLabel = data.draft.sending ? "发送中…" : data.draft.pending ? "重试发送" : "发送";
  const SendIcon = data.draft.sending ? Loader2 : data.draft.pending ? RotateCw : ArrowUp;
  const sendDisabled =
    !data.canSend ||
    data.draft.sending ||
    data.draft.uploading ||
    (!data.draft.text.trim() && !data.draft.files.length);
  const handleFiles = (files: File[]) => {
    if (files.length) void data.upload(files);
  };
  const feed = useRef<HTMLDivElement>(null);
  const previous = useRef({ room: "", last: -1, atBottom: true, top: 0 });
  const anchor = useRef<number>();
  const roomKey = data.conversationId + "/" + data.date;
  const latest = data.messages.at(-1);

  useLayoutEffect(() => {
    resizeEditor(editor.current);
    const el = feed.current;
    if (el && previous.current.atBottom) el.scrollTop = el.scrollHeight;
  }, [roomKey, data.draft.text, data.draft.files.length, data.draft.error]);

  // The workbench keeps chat mounted while the business tab hides its layout.
  useLayoutEffect(() => {
    const el = feed.current;
    if (!embedded || !el || typeof ResizeObserver === "undefined") return;
    let hidden = !el.clientHeight;
    const observer = new ResizeObserver(() => {
      if (!el.clientHeight) {
        hidden = true;
        return;
      }
      resizeEditor(editor.current);
      if (anchor.current !== undefined && !data.loadingEarlier) {
        el.scrollTop = el.scrollHeight - anchor.current;
        anchor.current = undefined;
      } else if (previous.current.atBottom) {
        el.scrollTop = el.scrollHeight;
      } else if (hidden) {
        el.scrollTop = previous.current.top;
      }
      hidden = false;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [embedded, data.loadingEarlier]);

  useLayoutEffect(() => {
    const el = feed.current;
    if (!el) return;
    const prior = previous.current;
    const roomChanged = roomKey !== prior.room;
    if (roomChanged) anchor.current = undefined;
    if (anchor.current !== undefined && !data.loadingEarlier) {
      if (!embedded || el.clientHeight) {
        el.scrollTop = el.scrollHeight - anchor.current;
        anchor.current = undefined;
      }
    } else if (roomChanged || (latest && prior.last !== latest.id &&
      (prior.atBottom || (!embedded && latest.senderId === data.user?.id)))) {
      el.scrollTop = el.scrollHeight;
    }
    previous.current = {
      room: roomKey, last: latest?.id ?? -1, atBottom: roomChanged || prior.atBottom,
      top: el.clientHeight ? el.scrollTop : prior.top,
    };
  }, [data.loadingEarlier, data.user?.id, embedded, latest, roomKey]);

  const historic = data.date !== data.today;
  const inactive = data.conversation?.status === "inactive";
  const readonlyMessage = !data.conversation
    ? "当前会话不可访问"
    : data.conversation.status === "inactive"
      ? "该门店已停用，仅可查阅历史消息"
      : data.date !== data.today
        ? "历史日期归档 · 只读"
        : "当前会话只读";

  return (
    <section
      className={cn(
        "conversation-panel",
        employee && "conversation-employee",
        employer && "conversation-employer",
        embedded && "conversation-embedded",
      )}
      aria-label="群聊面板"
    >
      {!embedded && (
        <aside className="conversation-sidebar" aria-label="门店会话">
          <h2>门店会话</h2>
          {!data.loaded && <p role="status">正在加载会话…</p>}
          {data.loaded && !data.conversations.length && <p>暂无可访问会话</p>}
          <div className="conversation-room-list">
            {data.conversations.map((room) => (
              <button
                key={room.id}
                type="button"
                className={cn(
                  "conversation-room",
                  room.id === data.conversationId && "is-active",
                )}
                aria-pressed={room.id === data.conversationId}
                onClick={() => data.changeConversation(room.id)}
              >
                <span className="conversation-room-icon">
                  {employer ? (
                    <img width="16" height="16" src={import.meta.env.BASE_URL + "figma/employer-ops/active-room.svg"} alt="" />
                  ) : employee ? (
                    <img
                      src={`${import.meta.env.BASE_URL}figma/work/chat-store.svg`}
                      alt=""
                    />
                  ) : (
                    <Store className="size-4" />
                  )}
                </span>
                <span className="min-w-0">
                  <strong>{room.name}</strong>
                  {room.status === "inactive" && <small>已停用 · 只读</small>}
                </span>
              </button>
            ))}
          </div>
        </aside>
      )}
      <div className="conversation-main">
        <header className={embedded ? "sr-only" : "conversation-header"}>
          <h2>{data.conversation?.name ?? "群聊"}</h2>
          {!embedded && <div className="conversation-controls">
            <Input
              type="date"
              aria-label="群聊日期"
              value={data.date}
              max={data.today || undefined}
              onChange={(event) => data.changeDate(event.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void data.refresh()}
            >
              刷新
            </Button>
          </div>}
        </header>
        {data.notice && (
          <p role="status" className="conversation-notice">
            {data.notice}
          </p>
        )}
        {data.error && (
          <p role="alert" className="conversation-error">
            {data.error}
          </p>
        )}
        <div
          className="conversation-feed"
          ref={feed}
          onScroll={(event) => {
            const el = event.currentTarget;
            if (!el.clientHeight) return;
            previous.current.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
            previous.current.top = el.scrollTop;
          }}
        >
          <div className="conversation-date-line">
            {data.hasMore && (
              <Button
                variant="outline"
                disabled={data.loadingEarlier}
                onClick={() => {
                  const el = feed.current;
                  if (el) anchor.current = el.scrollHeight - el.scrollTop;
                  void data.loadEarlier();
                }}
              >
                {data.loadingEarlier ? "加载中…" : "加载更早消息"}
              </Button>
            )}
            {(!embedded || historic) && <span>
              {historic ? "历史" : "今天"} · {employer && data.date ?
                Number(data.date.slice(5,7)) + "月" + Number(data.date.slice(-2)) + "日" : data.date}
            </span>}
            {embedded && historic && <Button variant="outline" onClick={() => data.changeDate(data.today)}>回到今天</Button>}
          </div>
          {data.loading && !data.messages.length && (
            <p role="status" className="conversation-empty">
              正在加载消息…
            </p>
          )}
          {!data.loading && !data.messages.length && (
            <p className="conversation-empty">
              {embedded ? <><MessagesSquare aria-hidden="true" />暂时没有消息</> : employer && !historic ? "今天还没有消息" : "暂无消息"}
            </p>
          )}
          <div
            role="log"
            aria-label="群聊消息"
            aria-live="polite"
            className="conversation-messages"
          >
            {data.messages.map((message) => {
              const mine = message.senderId === data.user?.id;
              return (
                <article
                  key={message.id}
                  className={cn("conversation-message", mine && "is-mine", employer && message.senderRole === "manager" && "is-boss")}
                >
                  <span className="conversation-avatar" aria-hidden="true">
                    {message.senderName.slice(0, 1)}
                  </span>
                  <div className="conversation-message-body">
                    <div className="conversation-sender">
                      <strong>{mine && !embedded ? "我" : message.senderName}</strong>
                      {employer && message.senderRole === "manager" && <span className="pd-boss-label">老板</span>}
                      <time dateTime={message.createdAt}>
                        {formatBeijingHHmm(message.createdAt)}
                      </time>
                    </div>
                    <div className="conversation-bubble">
                      {message.text && <p>{message.text}</p>}
                      {message.fileIds.length > 0 && (
                        <div className="conversation-images">
                          {message.fileIds.map((id, index) => (
                            <button
                              type="button"
                              key={id}
                              aria-label={`查看 ${message.senderName} 的图片 ${index + 1}`}
                              onClick={() =>
                                data.setPreview({
                                  conversationId: message.conversationId,
                                  fileId: id,
                                })
                              }
                            >
                              <img
                                src={chatRoomsApi.fileUrl(id)}
                                alt={`聊天图片 ${index + 1}`}
                                loading="lazy"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
        <div className="conversation-compose-wrap">
          {data.loaded && !data.canSend && (
            <p className="conversation-readonly">
              {!employer || !data.conversation ? readonlyMessage : inactive ? "门店已停用，仅可查看历史消息。" :
                historic ? <>历史日期仅可查看，回到今天后可发送。
                  <button className="pd-ops-link" onClick={() => data.changeDate(data.today)}>回到今天</button></> : readonlyMessage}
            </p>
          )}
          <form
            className="conversation-compose"
            onClick={(event) => {
              if (event.target === event.currentTarget) editor.current?.focus();
            }}
            onSubmit={(event) => {
              event.preventDefault();
              if (sendDisabled) return;
              editor.current?.focus({ preventScroll: true });
              void data.send();
            }}
            onPaste={(event) => {
              const images = Array.from(event.clipboardData.items)
                .filter(
                  (item) =>
                    item.kind === "file" && item.type.startsWith("image/"),
                )
                .map((item) => item.getAsFile())
                .filter((file): file is File => Boolean(file));
              if (images.length) {
                event.preventDefault();
                handleFiles(images);
              }
            }}
            onDragOver={(event) => {
              if (data.canSend && !data.draftLocked) event.preventDefault();
            }}
            onDrop={(event) => {
              event.preventDefault();
              handleFiles(Array.from(event.dataTransfer.files));
            }}
          >
            <label htmlFor={inputId} className="sr-only">
              消息内容
            </label>
            <Textarea
              ref={editor}
              id={inputId}
              rows={1}
              aria-label="消息内容"
              placeholder={data.canSend || !data.loaded ? "输入消息…" :
                inactive ? "当前门店只读" : historic ? "历史消息只读" : "暂无发送权限"}
              title="Enter 发送，Shift+Enter 换行"
              maxLength={2000}
              value={data.draft.text}
              disabled={!data.canSend}
              readOnly={data.draftLocked}
              onChange={(event) => data.changeText(event.target.value)}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onBlur={() => {
                composing.current = false;
              }}
              onKeyDown={(event) => {
                if (
                  event.key !== "Enter" ||
                  event.shiftKey ||
                  event.ctrlKey ||
                  event.altKey ||
                  event.metaKey ||
                  composing.current ||
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229
                )
                  return;
                event.preventDefault();
                if (!event.repeat && !sendDisabled && !data.draftLocked)
                  event.currentTarget.form?.requestSubmit();
              }}
            />
            {data.draft.files.length > 0 && (
              <div className="conversation-images conversation-draft-images">
                {data.draft.files.map((id, index) => (
                  <div key={id}>
                    <button
                      type="button"
                      aria-label={`预览待发送图片 ${index + 1}`}
                      onClick={() =>
                        data.setPreview({
                          conversationId: data.conversationId,
                          fileId: id,
                        })
                      }
                    >
                      <img
                        src={chatRoomsApi.fileUrl(id)}
                        alt={`待发送图片 ${index + 1}`}
                      />
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={data.draftLocked}
                      aria-label={`移除聊天图片 ${index + 1}`}
                      onClick={() => data.removeImage(id)}
                    >
                      <X className="size-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {(data.draft.error || (data.draft.pending && !data.draft.sending)) && (
              <p className="conversation-error" role="alert">
                {data.draft.error}
                {data.draft.pending && !data.draft.sending
                  ? "；发送结果待确认，重试会复用原消息。"
                  : ""}
              </p>
            )}
            <div className="conversation-compose-actions">
              <div className="flex min-w-0 items-center gap-2">
                <input
                  className="sr-only"
                  ref={fileInput}
                  tabIndex={-1}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="上传聊天图片"
                  disabled={
                    !data.canSend ||
                    data.draftLocked ||
                    data.draft.files.length >= 3
                  }
                  onChange={(event) => {
                    editor.current?.focus({ preventScroll: true });
                    void data.upload(event.target.files);
                    event.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="选择图片"
                  title="可粘贴或拖入图片，最多 3 张"
                  disabled={
                    !data.canSend ||
                    data.draftLocked ||
                    data.draft.files.length >= 3
                  }
                  onClick={() => fileInput.current?.click()}
                >
                  <Plus aria-hidden="true" />
                </Button>
                {data.draft.uploading ? (
                  <span role="status">图片上传中…</span>
                ) : (
                  showCount && <span>{data.draft.text.length}/2000</span>
                )}
              </div>
              <Button
                type="submit"
                aria-label={sendLabel}
                title={sendLabel}
                size="icon"
                disabled={sendDisabled}
              >
                <SendIcon aria-hidden="true" className={data.draft.sending ? "animate-spin" : undefined} />
              </Button>
            </div>
          </form>
        </div>
      </div>
      <Dialog
        open={Boolean(data.preview)}
        onOpenChange={(open) => {
          if (!open) data.setPreview(null);
        }}
      >
        <DialogContent className={employer ? "pd-ops-dialog max-w-4xl" : "max-w-4xl"}>
          <DialogTitle>聊天图片</DialogTitle>
          <DialogDescription>当前会话内的图片预览。</DialogDescription>
          {data.preview && (
            <img
              src={chatRoomsApi.fileUrl(data.preview.fileId)}
              alt="聊天图片原图"
              className="max-h-[70vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

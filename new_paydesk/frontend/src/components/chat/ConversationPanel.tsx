import { useId, useRef } from "react";
import { ImagePlus, Store, X } from "lucide-react";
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

export function ConversationPanel({
  conversationId,
  embedded = false,
}: {
  conversationId?: string;
  embedded?: boolean;
}) {
  const data = useConversationData(conversationId);
  const fileInput = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const inputId = useId();
  const employee = data.user?.role === "employee";
  const sendDisabled =
    !data.canSend ||
    data.draft.sending ||
    data.draft.uploading ||
    (!data.draft.text.trim() && !data.draft.files.length);
  const handleFiles = (files: File[]) => {
    if (files.length) void data.upload(files);
  };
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
                  {employee ? (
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
        <header className="conversation-header">
          <h2>{data.conversation?.name ?? "群聊"}</h2>
          <div className="conversation-controls">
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
          </div>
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
        <div className="conversation-feed">
          <div className="conversation-date-line">
            {data.hasMore && (
              <Button
                variant="outline"
                disabled={data.loadingEarlier}
                onClick={() => void data.loadEarlier()}
              >
                {data.loadingEarlier ? "加载中…" : "加载更早消息"}
              </Button>
            )}
            <span>
              {data.date === data.today ? "今天" : "历史"} · {data.date}
            </span>
          </div>
          {data.loading && !data.messages.length && (
            <p role="status" className="conversation-empty">
              正在加载消息…
            </p>
          )}
          {!data.loading && !data.messages.length && (
            <p className="conversation-empty">暂无消息</p>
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
                  className={cn("conversation-message", mine && "is-mine")}
                >
                  <span className="conversation-avatar" aria-hidden="true">
                    {message.senderName.slice(0, 1)}
                  </span>
                  <div className="conversation-message-body">
                    <div className="conversation-sender">
                      <strong>{mine ? "我" : message.senderName}</strong>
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
            <p className="conversation-readonly">{readonlyMessage}</p>
          )}
          <form
            className="conversation-compose"
            onSubmit={(event) => {
              event.preventDefault();
              if (!sendDisabled) void data.send();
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
              id={inputId}
              aria-label="消息内容"
              placeholder="Enter 发送，Shift+Enter 换行"
              maxLength={2000}
              value={data.draft.text}
              disabled={!data.canSend || data.draftLocked}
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
            {(data.draft.error || data.draft.pending) && (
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
                  <ImagePlus className="size-4" />
                </Button>
                {data.draft.uploading ? (
                  <span role="status">图片上传中…</span>
                ) : (
                  data.draft.text.length > 0 && (
                    <span>{data.draft.text.length}/2000</span>
                  )
                )}
              </div>
              <Button
                type="submit"
                className={employee ? "pd-primary" : undefined}
                disabled={sendDisabled}
              >
                {data.draft.sending
                  ? "发送中…"
                  : data.draft.pending
                    ? "重试发送"
                    : "发送"}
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
        <DialogContent className="max-w-4xl">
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

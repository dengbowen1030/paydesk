import * as React from "react";
import { ArrowUp, ListFilter, Loader2, Plus, RotateCw, UserRound } from "lucide-react";
import { toast } from "sonner";
import { parseYuanToCents } from "@/lib/format";
import type { BusinessType } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BUSINESS_TYPE_META, BUSINESS_TYPE_ORDER } from "@/features/handoff/handoffMeta";
import {
  useBusinessEntryEditor,
  type ShiftContextSummary,
} from "@/features/handoff/useBusinessEntryEditor";
import { ErrorNotice, ImageThumbnail, type PreviewHandler } from "./HandoffDetails";

import "@/components/chat/composer.css";
import "./employee-business-composer.css";

type Editor = ReturnType<typeof useBusinessEntryEditor>;

export function EmployeeBusinessForm({
  editor,
  onPreview,
  checkedIn = false,
}: {
  editor: Editor;
  onPreview: PreviewHandler;
  checkedIn?: boolean;
}) {
  const draft = editor.draft;
  const id = React.useId();
  const note = React.useRef<HTMLTextAreaElement>(null);
  const files = React.useRef<HTMLInputElement>(null);

  React.useLayoutEffect(() => {
    const input = note.current;
    if (!input || window.CSS?.supports?.("field-sizing", "content")) return;
    input.style.height = "auto";
    if (input.scrollHeight) input.style.height = input.scrollHeight + "px";
  }, [draft?.note]);

  if (!draft) return null;
  const needsCheckIn = draft.mode === "create" && !checkedIn;
  const amount = parseYuanToCents(draft.amountYuan);
  const invalidAmount = amount === null || amount <= 0 || amount > 99_999_999_999;
  const hasAmount = Boolean(draft.amountYuan.trim());
  const hasInput = hasAmount || draft.fileIds.length > 0 || Boolean(draft.note.trim());
  const reason = needsCheckIn
    ? "请先在本店上班打卡"
    : invalidAmount
      ? hasAmount
        ? "请输入大于 0 的金额，最多 9 位整数、2 位小数"
        : "请填写金额"
      : !draft.fileIds.length
        ? "请添加至少一张业务截图"
        : "";
  const disabled =
    Boolean(reason) ||
    editor.isSaving ||
    editor.isUploadingImage ||
    (editor.isReadOnly && !editor.retryableError);
  const submitLabel = editor.isSaving
    ? "正在提交…"
    : editor.retryableError
      ? "重试提交记录"
      : draft.mode === "edit"
        ? "保存修改"
        : "提交记录";
  const SubmitIcon = editor.isSaving ? Loader2 : editor.retryableError ? RotateCw : ArrowUp;
  const uploadDisabled = editor.isLocked || draft.fileIds.length >= 3;

  const upload = async (selected: FileList | null) => {
    if (!selected?.length || editor.isLocked) return;
    const incoming = Array.from(selected).filter((file) => file.type.startsWith("image/"));
    if (incoming.length !== selected.length) toast.error("业务截图仅支持 PNG、JPEG 或 WebP 图片");
    const available = 3 - draft.fileIds.length;
    if (incoming.length > available) toast.error("每笔分类业务最多附带 3 张截图");
    for (const file of incoming.slice(0, available)) await editor.uploadScreenshot(file);
  };

  const submitShortcut = (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
      return;
    // A bare Enter should never submit a financial record, even from the amount input.
    const shortcut = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey;
    if (!shortcut && event.currentTarget === note.current) return;
    event.preventDefault();
    if (shortcut && !event.repeat && !disabled) event.currentTarget.form?.requestSubmit();
  };

  return (
    <form
      className="pd-work-business-form"
      aria-label="业务截图拖放区域"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
        note.current?.focus({ preventScroll: true });
        void editor.submitBusinessEntry();
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void upload(event.dataTransfer.files);
      }}
      onPaste={(event) => {
        if (event.clipboardData.files?.length) {
          event.preventDefault();
          void upload(event.clipboardData.files);
        }
      }}
    >
      <div className="pd-business-tools">
        <Select
          value={draft.type}
          disabled={editor.isLocked}
          onValueChange={(type) => editor.patchDraft({ type: type as BusinessType })}
        >
          <SelectTrigger aria-label="业务类型">
            <ListFilter aria-hidden="true" />
            <small>业务</small>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BUSINESS_TYPE_ORDER.map((type) => (
              <SelectItem key={type} value={type}>
                {BUSINESS_TYPE_META[type].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={draft.targetEmployeeId}
          onValueChange={editor.selectTargetEmployee}
          disabled={editor.isLocked}
        >
          <SelectTrigger aria-label="计薪员工">
            <UserRound aria-hidden="true" />
            <small>计薪</small>
            <SelectValue placeholder="选择员工" />
          </SelectTrigger>
          <SelectContent>
            {editor.employeeTargets.map((target) => (
              <SelectItem key={target.employeeId} value={target.employeeId}>
                {target.employeeName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="pd-business-amount">
          ¥
          <Input
            aria-label="金额（元）"
            aria-invalid={hasAmount && invalidAmount}
            inputMode="decimal"
            autoComplete="off"
            value={draft.amountYuan}
            disabled={editor.isLocked}
            onChange={(event) => editor.patchDraft({ amountYuan: event.target.value })}
            onKeyDown={submitShortcut}
            placeholder="输入金额"
          />
        </label>
      </div>
      {editor.requiresReason && (
        <div className="mb-2 space-y-1">
          <Label htmlFor={id} className="text-xs">
            修改原因
          </Label>
          <Textarea
            id={id}
            value={draft.reason}
            disabled={editor.isLocked}
            maxLength={500}
            onChange={(event) => editor.patchDraft({ reason: event.target.value })}
            placeholder="必填，1–500 字"
          />
        </div>
      )}
      <div
        className="conversation-compose"
        onClick={(event) => {
          if (event.target === event.currentTarget) note.current?.focus();
        }}
      >
        {!!draft.fileIds.length && (
          <div className="pd-business-attachments">
            {draft.fileIds.map((fileId, index) => (
              <ImageThumbnail
                key={fileId}
                kind="business"
                fileId={fileId}
                title={`业务截图${index + 1}`}
                onPreview={onPreview}
                disabled={editor.isLocked}
                removeAppearance="corner"
                onRemove={() => editor.removeScreenshot(fileId)}
              />
            ))}
          </div>
        )}
        <Textarea
          ref={note}
          rows={1}
          aria-label="业务备注"
          value={draft.note}
          readOnly={editor.isLocked}
          maxLength={2000}
          onChange={(event) => editor.patchDraft({ note: event.target.value })}
          onKeyDown={submitShortcut}
          placeholder="写备注（选填），可粘贴或拖入业务截图…"
          title="Enter 换行，Ctrl + Enter 提交"
        />
        <ErrorNotice error={editor.formError ?? editor.retryableError} />
        <ErrorNotice error={editor.targetsError} />
        {editor.retryableError && (
          <p className="text-xs text-amber-700">提交结果尚未确认，请重试本次记录。</p>
        )}
        {editor.isReadOnly && (
          <p className="text-xs text-rose-700">首次提交已满 24 小时，如需更正请联系店长</p>
        )}
        <div className="conversation-compose-actions">
          <input
            hidden
            ref={files}
            type="file"
            multiple
            aria-label="上传业务截图"
            disabled={uploadDisabled}
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              void upload(event.target.files);
              event.target.value = "";
              note.current?.focus({ preventScroll: true });
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="添加截图"
            title="添加截图，也可粘贴或拖入图片，最多 3 张"
            disabled={uploadDisabled}
            onClick={() => files.current?.click()}
          >
            <Plus aria-hidden="true" />
          </Button>
          <span
            role="status"
            className={!needsCheckIn && hasAmount && invalidAmount ? "text-rose-800" : undefined}
          >
            {editor.isUploadingImage
              ? "正在上传截图…"
              : needsCheckIn || hasInput
                ? reason
                : editor.isLoadingTargets
                  ? "正在加载可选员工…"
                  : ""}
          </span>
          <Button
            type="submit"
            size="icon"
            aria-label={submitLabel}
            title={reason || submitLabel + "（Ctrl + Enter）"}
            disabled={disabled}
          >
            <SubmitIcon
              aria-hidden="true"
              className={editor.isSaving ? "animate-spin" : undefined}
            />
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Each shop owns its draft; switching tabs never replaces an in-flight submission. */
export function EmployeeBusinessComposer({
  shift,
  shopId,
  nowMs,
  checkedIn,
  checkedOut = false,
  onPreview,
  onLockChange,
  onDraftChange,
}: {
  shift: ShiftContextSummary;
  shopId: string;
  nowMs: number;
  checkedIn: boolean;
  checkedOut?: boolean;
  onPreview: PreviewHandler;
  onLockChange: (key: string, locked: boolean) => void;
  onDraftChange?: (key: string, dirty: boolean) => void;
}) {
  const editor = useBusinessEntryEditor({ nowMs, employeeFlow: true });
  const lockKey = shift.id + ":" + shopId;
  const { draft } = editor;
  const dirty = Boolean(
    !checkedOut &&
      editor.open &&
      draft &&
      (draft.note.trim() ||
        draft.amountYuan.trim() ||
        draft.fileIds.length ||
        draft.type !== "refund" ||
        draft.targetEmployeeId !== shift.employeeId),
  );
  React.useEffect(() => {
    onDraftChange?.(lockKey, dirty);
    return () => onDraftChange?.(lockKey, false);
  }, [lockKey, dirty, onDraftChange]);
  const locked =
    editor.isSaving || editor.isUploadingImage || (!checkedOut && Boolean(editor.retryableError));
  React.useEffect(() => {
    if (!checkedOut && !editor.open) editor.openCreate(shift, shopId);
  }, [checkedOut, editor.open, editor.openCreate, shift, shopId]);
  React.useEffect(() => {
    onLockChange(lockKey, locked);
    return () => onLockChange(lockKey, false);
  }, [lockKey, locked, onLockChange]);
  if (checkedOut) {
    return (
      <p className="pd-work-business-form" role="status">
        本店已下班，仅可查看业务记录。
      </p>
    );
  }
  return <EmployeeBusinessForm checkedIn={checkedIn} editor={editor} onPreview={onPreview} />;
}

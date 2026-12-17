import * as React from "react";
import { ArrowUp, CheckCircle2, ChevronUp, ListFilter, Loader2, Plus, RotateCw, UserRound } from "lucide-react";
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
import { BUSINESS_TYPE_META, BUSINESS_TYPE_ORDER, EMPLOYEE_BUSINESS_TYPES } from "@/features/handoff/handoffMeta";
import {
  useBusinessEntryEditor,
  type ShiftContextSummary,
} from "@/features/handoff/useBusinessEntryEditor";
import { ArtifactHistory, ErrorNotice, ImageThumbnail, type PreviewHandler } from "./HandoffDetails";
import { SalaryDirectionTools, SalaryPreview } from "./SalaryTransfer";

import "@/components/chat/composer.css";
import "./employee-business-composer.css";

type Editor = ReturnType<typeof useBusinessEntryEditor>;

export function EmployeeBusinessForm({
  editor,
  onPreview,
  checkedIn = false,
  onWithdraw,
  onCancel,
  onCollapse,
}: {
  editor: Editor;
  onPreview: PreviewHandler;
  checkedIn?: boolean;
  onWithdraw?: () => void;
  onCancel?: () => void;
  onCollapse?: () => void;
}) {
  const draft = editor.draft;
  const id = React.useId();
  const note = React.useRef<HTMLTextAreaElement>(null);
  const files = React.useRef<HTMLInputElement>(null);
  const [paired, setPaired] = React.useState(false);

  React.useLayoutEffect(() => {
    const input = note.current;
    if (!input || window.CSS?.supports?.("field-sizing", "content")) return;
    input.style.height = "auto";
    if (input.scrollHeight) input.style.height = input.scrollHeight + "px";
  }, [draft?.note]);

  if (!draft) return null;
  const transfer = draft.type === "salaryTransfer";
  const editing = draft.mode === "edit";
  // A roster refresh may keep the same colleague but change the linked shift.
  // Require an explicit re-selection for new drafts, even with a single option.
  const selected = editor.employeeTargets.find(target => target.employeeId === draft.targetEmployeeId);
  const shiftChanged = !transfer && selected && selected.targetShiftId !== draft.targetShiftId &&
    draft.targetShiftId !== editor.editingEntry?.targetShiftId;
  const availableTypes = editing ? (transfer ? [draft.type] : BUSINESS_TYPE_ORDER) : EMPLOYEE_BUSINESS_TYPES;
  const types = editor.isAfterShiftSupplement ? availableTypes.filter(type => type !== "afterSales") : availableTypes;
  const needsCheckIn = draft.mode === "create" && !checkedIn;
  const amount = parseYuanToCents(draft.amountYuan);
  const invalidAmount = amount === null || amount <= 0 || amount > 99_999_999_999;
  const hasAmount = Boolean(draft.amountYuan.trim());
  const hasInput = hasAmount || draft.fileIds.length > 0 || Boolean(draft.note.trim());
  const validationMessage = () => {
    if (needsCheckIn) return "请先在本店上班打卡";
    if (shiftChanged) return "同事的班次已变更，请重新选择员工";
    if (editor.salaryTargetIssue) return editor.salaryTargetIssue;
    if (invalidAmount) return hasAmount ? "请输入大于 0 的金额，最多 9 位整数、2 位小数" : "请填写金额";
    if (!draft.fileIds.length) return "请添加至少一张业务截图";
    if (editing && !editor.changed && !editor.editingEntry?.rejectionReason) return "请先修改业务内容";
    if (editor.requiresReason && !draft.reason.trim()) return "请填写修改原因";
    return "";
  };
  const reason = validationMessage();
  const disabled =
    Boolean(editor.withdrawalRetry) ||
    (Boolean(reason) && !editor.retryableError) ||
    editor.isSaving ||
    editor.isUploadingImage ||
    (editor.isReadOnly && !editor.retryableError);
  const submitLabel = editor.isSaving
    ? "正在提交…"
    : editor.retryableError
      ? "重试提交记录"
      : draft.mode === "edit"
        ? editor.editingEntry?.rejectionReason ? "修改并重提" : "保存修改"
        : transfer ? "发送" : "提交记录";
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
        if (!editing) note.current?.focus({ preventScroll: true });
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
          disabled={editor.isLocked || (editing && transfer)}
          onValueChange={(type) => editor.selectType(type as BusinessType)}
        >
          <SelectTrigger aria-label="业务类型">
            <ListFilter aria-hidden="true" />
            <small>业务</small>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {types.map((type) => (
              <SelectItem key={type} value={type}>
                {BUSINESS_TYPE_META[type].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={shiftChanged || (transfer && !selected) ? "" : draft.targetEmployeeId}
          onValueChange={editor.selectTargetEmployee}
          disabled={editor.isLocked || (transfer && !editor.employeeTargets.length)}
        >
          <SelectTrigger aria-label={transfer ? "对方员工" : "计薪员工"}>
            <UserRound aria-hidden="true" />
            <small>{transfer ? "对方" : "计薪"}</small>
            <SelectValue placeholder={transfer ? "选择同事" : "选择员工"} />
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
        {transfer && !paired && <SalaryDirectionTools editor={editor} />}
        {onCollapse && (
          <div className="pd-supplement-controls">
            <span>下班补充</span>
            <button type="button" aria-label="收起下班补充" disabled={editor.isLocked} onClick={onCollapse}>
              收起<ChevronUp size={15} />
            </button>
          </div>
        )}
      </div>
      {transfer && (
        <SalaryPreview editor={editor} paired={paired} amount={invalidAmount ? null : amount}
          onToggle={() => setPaired(!paired)} />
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
          <p className="text-xs text-amber-700">
            {editor.withdrawalRetry ? "撤回结果尚未确认，请重试撤回。" : "提交结果尚未确认，请重试本次记录。"}
          </p>
        )}
        {editor.isReadOnly && !editor.retryableError && (
          <p className="text-xs text-rose-700">
            {editor.stale ? "这笔业务已更新，当前草稿仅供查看。请关闭后重新打开。" : "首次提交已满 24 小时，如需更正请联系店长"}
          </p>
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
              : needsCheckIn || hasInput || transfer
                ? reason
                : editor.isLoadingTargets
                  ? "正在加载可选员工…"
                  : ""}
          </span>
          {!editing && <Button
            type="submit"
            size="icon"
            aria-label={submitLabel}
            className={transfer ? "pd-salary-send" : undefined}
            title={reason || submitLabel + "（Ctrl + Enter）"}
            disabled={disabled}
          >
            {transfer && submitLabel}
            <SubmitIcon
              aria-hidden="true"
              className={editor.isSaving ? "animate-spin" : undefined}
            />
          </Button>}
        </div>
      </div>
      {editor.requiresReason && (
        <div className="mt-4 space-y-2">
          <Label htmlFor={id}>修改原因</Label>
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
      {editing && editor.editingEntry && (
        <div className="mt-4 space-y-4">
          <ArtifactHistory history={editor.editingEntry.history ?? []} kind="business" onPreview={onPreview} />
          <div className="flex flex-wrap justify-end gap-2">
            {editor.canWithdraw && onWithdraw && !editor.retryableError && (
              <Button type="button" variant="outline" className="mr-auto text-rose-700"
                onClick={onWithdraw} disabled={editor.isLocked}>撤回业务</Button>
            )}
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}
                disabled={editor.isSaving || editor.isUploadingImage || Boolean(editor.retryableError)}>
                {editor.changed || draft.reason ? "放弃修改" : "关闭"}
              </Button>
            )}
            {editor.withdrawalRetry ? (
              <Button type="button" variant="destructive" disabled={editor.isSaving}
                onClick={() => void editor.withdrawBusinessEntry(editor.withdrawalRetry!)}>重试撤回</Button>
            ) : <Button type="submit" disabled={disabled}>{submitLabel}</Button>}
          </div>
        </div>
      )}
    </form>
  );
}

interface ComposerProps {
  shift: ShiftContextSummary;
  shopId: string;
  nowMs: number;
  checkedIn: boolean;
  checkedOut?: boolean;
  onPreview: PreviewHandler;
  onLockChange: (key: string, locked: boolean) => void;
  onDraftChange?: (key: string, dirty: boolean) => void;
}

/** 下班打卡后新开补充草稿，不能沿用已放弃的当班业务编号和截图。 */
export function EmployeeBusinessComposer(props: ComposerProps) {
  const key = [props.shift.id, props.shopId, props.checkedOut ? "after" : "work"].join(":");
  return <ComposerSession key={key} {...props} />;
}

function ComposerSession({
  shift,
  shopId,
  nowMs,
  checkedIn,
  checkedOut = false,
  onPreview,
  onLockChange,
  onDraftChange,
}: ComposerProps) {
  const [expanded, setExpanded] = React.useState(false);
  const showForm = !checkedOut || (checkedIn && expanded);
  const editor = useBusinessEntryEditor({ nowMs, employeeFlow: true, createAfterShift: checkedOut });
  const lockKey = shift.id + ":" + shopId;
  const { draft } = editor;
  const dirty = editor.open && [draft, editor.otherDraft].some(item => item && (
    item.note.trim() || item.amountYuan.trim() || item.fileIds.length ||
    (item.type !== "refund" && item.type !== "salaryTransfer") ||
    (item.targetEmployeeId && item.targetEmployeeId !== shift.employeeId)
  ));
  React.useEffect(() => {
    onDraftChange?.(lockKey, dirty);
    return () => onDraftChange?.(lockKey, false);
  }, [lockKey, dirty, onDraftChange]);
  React.useEffect(() => {
    if (showForm && !editor.open) editor.openCreate(shift, shopId);
  }, [showForm, editor.open, editor.openCreate, shift, shopId]);
  React.useEffect(() => {
    onLockChange(lockKey, editor.isLocked);
    return () => onLockChange(lockKey, false);
  }, [lockKey, editor.isLocked, onLockChange]);
  if (!showForm) {
    return (
      <div className="pd-supplement-bar">
        <div className="pd-supplement-status" role="status">
          <span><CheckCircle2 size={16} />本店已下班</span>
          {dirty ? "已保留未提交的补充草稿" : "点击业务卡片可修改原记录"}
        </div>
        {checkedIn && (
          <button type="button" className="pd-supplement-start" onClick={() => setExpanded(true)}>
            <Plus size={17} />{dirty ? "继续下班补充" : "下班补充"}
          </button>
        )}
      </div>
    );
  }
  return (
    <EmployeeBusinessForm
      checkedIn={checkedIn}
      editor={editor}
      onPreview={onPreview}
      onCollapse={checkedOut ? () => setExpanded(false) : undefined}
    />
  );
}

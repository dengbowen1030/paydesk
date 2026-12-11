import * as React from "react";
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
import {
  BUSINESS_TYPE_META,
  BUSINESS_TYPE_ORDER,
} from "@/features/handoff/handoffMeta";
import {
  useBusinessEntryEditor,
  type ShiftContextSummary,
} from "@/features/handoff/useBusinessEntryEditor";
import {
  ErrorNotice,
  ImageThumbnail,
  type PreviewHandler,
} from "./HandoffDetails";

type Editor = ReturnType<typeof useBusinessEntryEditor>;

export function EmployeeBusinessForm({
  editor,
  onPreview,
}: {
  editor: Editor;
  onPreview: PreviewHandler;
}) {
  const draft = editor.draft;
  const id = React.useId();
  if (!draft) return null;
  const uploadFromTransfer = (files: FileList) => {
    if (editor.isLocked || draft.fileIds.length >= 3) return false;
    const file = Array.from(files).find((item) =>
      item.type.startsWith("image/"),
    );
    if (!file) return false;
    void editor.uploadScreenshot(file);
    return true;
  };
  return (
    <form
      className="pd-work-business-form min-w-0 space-y-[5px] bg-white px-[14px] py-[6px]"
      onSubmit={(event) => {
        event.preventDefault();
        void editor.submitBusinessEntry();
      }}
    >
      <fieldset
        disabled={editor.isLocked}
        className="min-w-0 space-y-[5px] disabled:opacity-70"
      >
        <div className="flex flex-wrap gap-[10px]">
          <div className="w-[169px] space-y-1">
            <Label className="text-xs">业务类型</Label>
            <Select
              value={draft.type}
              disabled={editor.isLocked}
              onValueChange={(value) =>
                editor.patchDraft({ type: value as BusinessType })
              }
            >
              <SelectTrigger
                aria-label="业务类型"
                className="pd-work-type-picker h-[38px] rounded-[7px] border-[#E7DFED] text-sm"
              >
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
          </div>
          <div className="w-[137px] space-y-1">
            <Label className="text-xs" htmlFor={`${id}-amount`}>
              金额（元）
            </Label>
            <Input
              id={`${id}-amount`}
              inputMode="decimal"
              value={draft.amountYuan}
              onChange={(event) =>
                editor.patchDraft({ amountYuan: event.target.value })
              }
              placeholder="输入金额"
              className="h-[38px] rounded-[7px] border-[#E7DFED] text-sm tabular-nums"
            />
          </div>
        </div>
        <div
          className="space-y-1 rounded-lg border border-[#E7DFED] px-[9px] py-1"
          aria-label="业务截图拖放区域"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            uploadFromTransfer(event.dataTransfer.files);
          }}
          onPaste={(event) => {
            if (uploadFromTransfer(event.clipboardData.files))
              event.preventDefault();
          }}
        >
          <Textarea
            aria-label="业务备注"
            value={draft.note}
            maxLength={2000}
            onChange={(event) =>
              editor.patchDraft({ note: event.target.value })
            }
            placeholder="写说明（选填），可拖入或粘贴截图"
            className="min-h-[30px] resize-y border-0 px-0 py-1 text-[13px] shadow-none focus-visible:ring-0"
          />
          {!!draft.fileIds.length && (
            <div className="flex flex-wrap gap-2">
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
          {editor.isUploadingImage && <p role="status" className="text-xs text-[#83718E]">正在上传截图…</p>}
        </div>
        {editor.requiresReason && (
          <div className="space-y-1">
            <Label htmlFor={`${id}-reason`} className="text-xs">
              修改原因
            </Label>
            <Textarea
              id={`${id}-reason`}
              value={draft.reason}
              maxLength={500}
              onChange={(event) =>
                editor.patchDraft({ reason: event.target.value })
              }
              placeholder="必填，1–500 字"
            />
          </div>
        )}
      </fieldset>
      <ErrorNotice error={editor.formError ?? editor.retryableError} />
      {editor.retryableError && (
        <p className="text-xs text-amber-700">
          提交结果尚未确认，请重试本次记录。
        </p>
      )}
      {editor.isReadOnly && (
        <p className="text-xs text-rose-700">
          首次提交已满 24 小时，如需更正请联系店长
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="w-[169px] max-w-full">
          <Select
            value={draft.targetEmployeeId}
            onValueChange={editor.selectTargetEmployee}
            disabled={editor.isLocked}
          >
            <SelectTrigger
              aria-label="计薪员工"
              className="h-[38px] rounded-[7px] border-[#E7DFED] text-sm"
            >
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
        </div>
        <Button
          type="submit"
          className="pd-primary h-10 rounded-[10px] px-[14px]"
          disabled={
            editor.isSaving ||
            editor.isUploadingImage ||
            (editor.isReadOnly && !editor.retryableError) ||
            (!editor.retryableError &&
              (!draft.fileIds.length || !draft.amountYuan.trim()))
          }
        >
          {editor.isSaving
            ? "正在提交…"
            : editor.retryableError
              ? "重试提交记录"
              : draft.mode === "edit"
                ? "保存修改"
                : "提交记录"}
        </Button>
      </div>
      {editor.isLoadingTargets && <p role="status" className="text-xs text-[#83718E]">正在加载可选员工…</p>}
      <ErrorNotice error={editor.targetsError} />
    </form>
  );
}

/** Each shop owns its draft; switching tabs never replaces an in-flight submission. */
export function EmployeeBusinessComposer({
  shift,
  shopId,
  nowMs,
  onPreview,
  onLockChange,
}: {
  shift: ShiftContextSummary;
  shopId: string;
  nowMs: number;
  onPreview: PreviewHandler;
  onLockChange: (shopId: string, locked: boolean) => void;
}) {
  const editor = useBusinessEntryEditor({ nowMs, employeeFlow: true });
  const locked =
    editor.isSaving ||
    editor.isUploadingImage ||
    Boolean(editor.retryableError);
  React.useEffect(() => {
    if (!editor.open) editor.openCreate(shift, shopId);
  }, [editor.open, editor.openCreate, shift, shopId]);
  React.useEffect(() => {
    onLockChange(shopId, locked);
    return () => onLockChange(shopId, false);
  }, [shopId, locked, onLockChange]);
  return <EmployeeBusinessForm editor={editor} onPreview={onPreview} />;
}

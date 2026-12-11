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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  BUSINESS_TYPE_META,
  BUSINESS_TYPE_ORDER,
} from "@/features/handoff/handoffMeta";
import type { useBusinessEntryEditor } from "@/features/handoff/useBusinessEntryEditor";
import { SHIFT_META } from "@/lib/format";
import {
  ErrorNotice,
  ImageThumbnail,
  ImageUpload,
  type PreviewHandler,
} from "./HandoffDetails";
import { EmployeeBusinessForm } from "./EmployeeBusinessComposer";

export function BusinessEntryEditor({
  editor,
  onPreview,
}: {
  editor: ReturnType<typeof useBusinessEntryEditor>;
  onPreview: PreviewHandler;
}) {
  const draft = editor.draft;
  const candidates =
    draft?.attributionMode === "manual"
      ? editor.dateShifts
      : editor.windowShifts;
  return (
    <Sheet open={editor.open} onOpenChange={editor.setOpen}>
      <SheetContent side="right" className={`w-full sm:max-w-2xl ${editor.employeeFlow ? "pd-work-dialog" : ""}`}>
        <SheetHeader>
          <SheetTitle>
            {draft?.mode === "edit" ? "编辑分类业务" : "新增分类业务"}
          </SheetTitle>
          <SheetDescription>
            填写业务与计薪归属；保存后保留完整修订历史。
          </SheetDescription>
        </SheetHeader>
        {draft && editor.employeeFlow && (
          <EmployeeBusinessForm editor={editor} onPreview={onPreview} />
        )}
        {draft && !editor.employeeFlow && (
          <form
            className="flex min-w-0 flex-1 flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void editor.submitBusinessEntry();
            }}
          >
            <p className="break-words text-xs text-slate-500 tabular-nums">
              原提交班次：{draft.sourceShiftLabel} · v{draft.version}
            </p>
            <fieldset
              disabled={editor.isLocked}
              className="min-w-0 space-y-4 disabled:opacity-70"
            >
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label>业务类型</Label>
                  <Select
                    value={draft.type}
                    onValueChange={(value) =>
                      editor.patchDraft({
                        type: value as BusinessType,
                      })
                    }
                    disabled={editor.isLocked}
                  >
                    <SelectTrigger
                      aria-label="业务类型"
                      className="min-h-[44px]"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BUSINESS_TYPE_ORDER.map((type) => (
                        <SelectItem
                          key={type}
                          value={type}
                          className="min-h-[44px]"
                        >
                          {BUSINESS_TYPE_META[type].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label>所属门店</Label>
                  <Select
                    value={draft.shopId}
                    onValueChange={editor.selectShop}
                    disabled={editor.isLocked || draft.mode === "edit"}
                  >
                    <SelectTrigger
                      aria-label="所属门店"
                      className="min-h-[44px]"
                    >
                      <SelectValue placeholder="选择门店" />
                    </SelectTrigger>
                    <SelectContent>
                      {draft.availableShops.map((shop) => (
                        <SelectItem
                          className="min-h-[44px]"
                          key={shop.shopId}
                          value={shop.shopId}
                        >
                          {shop.shopName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="business-amount">金额（元）</Label>
                  <Input
                    id="business-amount"
                    inputMode="decimal"
                    value={draft.amountYuan}
                    onChange={(e) =>
                      editor.patchDraft({
                        amountYuan: e.target.value,
                      })
                    }
                    placeholder="例如 12.34"
                    className="min-h-[44px] tabular-nums"
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="business-time">发生时间（北京时间）</Label>
                  <Input
                    id="business-time"
                    type="datetime-local"
                    value={draft.occurredAtInput}
                    onChange={(e) =>
                      editor.patchDraft({
                        occurredAtInput: e.target.value,
                      })
                    }
                    className="min-h-[44px] min-w-0 tabular-nums"
                  />
                </div>
              </div>
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <Label>归属方式</Label>
                <Select
                  value={draft.attributionMode}
                  onValueChange={(value) =>
                    editor.setAttributionMode(value as "window" | "manual")
                  }
                  disabled={editor.isLocked}
                >
                  <SelectTrigger aria-label="归属方式" className="min-h-[44px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="window" className="min-h-[44px]">
                      按打卡窗口自动归属
                    </SelectItem>
                    <SelectItem value="manual" className="min-h-[44px]">
                      手动选择指定日期排班
                    </SelectItem>
                  </SelectContent>
                </Select>
                {draft.attributionMode === "manual" && (
                  <div className="space-y-2">
                    <Label htmlFor="business-target-date">归属日期</Label>
                    <Input
                      id="business-target-date"
                      type="date"
                      className="min-h-[44px] min-w-0 tabular-nums"
                      value={draft.manualDate}
                      onChange={(e) =>
                        editor.patchDraft({
                          manualDate: e.target.value,
                        })
                      }
                    />
                  </div>
                )}
                <Label>计薪归属班次</Label>
                <Select
                  value={draft.targetShiftId}
                  onValueChange={editor.selectTargetShift}
                  disabled={
                    editor.isLocked ||
                    editor.isLoadingTargets ||
                    !candidates.length
                  }
                >
                  <SelectTrigger
                    aria-label="计薪归属班次"
                    className="min-h-[44px] tabular-nums"
                  >
                    <SelectValue placeholder="请选择归属班次" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((shift) => (
                      <SelectItem
                        key={shift.id}
                        value={shift.id}
                        className="min-h-[44px] tabular-nums"
                      >
                        {shift.employeeName} · {shift.date} ·{" "}
                        {SHIFT_META[shift.slot].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {editor.isLoadingTargets && (
                  <p className="text-xs text-slate-500">正在加载可归属班次…</p>
                )}
                {!editor.isLoadingTargets && !candidates.length && (
                  <p className="text-xs text-amber-700">
                    当前没有可选班次，请切换归属方式或日期。
                  </p>
                )}
                <ErrorNotice error={editor.targetsError} />
              </div>
              <div className="space-y-2">
                <Label>
                  凭证截图（必传 <span className="tabular-nums">1–3</span> 张）
                </Label>
                <div className="flex flex-wrap gap-2">
                  {draft.fileIds.map((id, index) => (
                    <ImageThumbnail
                      key={id}
                      kind="business"
                      fileId={id}
                      title={`业务截图${index + 1}`}
                      onPreview={onPreview}
                      disabled={editor.isLocked}
                      onRemove={() => editor.removeScreenshot(id)}
                    />
                  ))}
                </div>
                <ImageUpload
                  label="业务截图"
                  disabled={editor.isLocked || draft.fileIds.length >= 3}
                  onFile={(file) => {
                    void editor.uploadScreenshot(file);
                  }}
                />
                <p className="text-xs text-slate-500">
                  PNG / JPEG / WebP，单张不超过{" "}
                  <span className="tabular-nums">8 MB</span>。
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="business-note">业务备注</Label>
                <Textarea
                  id="business-note"
                  value={draft.note}
                  maxLength={2000}
                  onChange={(e) =>
                    editor.patchDraft({
                      note: e.target.value,
                    })
                  }
                  placeholder="填写业务说明（选填）"
                />
              </div>
              {editor.requiresReason && (
                <div className="space-y-2">
                  <Label htmlFor="business-reason">
                    {draft.mode === "create" ? "代录原因" : "修改原因"}
                  </Label>
                  <Textarea
                    id="business-reason"
                    value={draft.reason}
                    maxLength={500}
                    onChange={(e) =>
                      editor.patchDraft({
                        reason: e.target.value,
                      })
                    }
                    placeholder="必填，1–500 字"
                  />
                  <p className="text-xs text-amber-700">
                    修订后将重新进入待核对状态。
                  </p>
                </div>
              )}
            </fieldset>
            {editor.isReadOnly && (
              <p role="status" className="text-sm text-rose-700">
                当前记录只读；首次提交已满 24 小时，如需更正请联系店长。
              </p>
            )}
            <ErrorNotice error={editor.formError ?? editor.retryableError} />
            {editor.retryableError && (
              <p className="text-xs text-amber-700">
                网络结果尚未确认，请重试完成当前保存。
              </p>
            )}
            <SheetFooter>
              <Button
                type="button"
                size="touch"
                variant="outline"
                disabled={
                  editor.isSaving ||
                  editor.isUploadingImage ||
                  Boolean(editor.retryableError)
                }
                onClick={editor.closeEditor}
              >
                取消
              </Button>
              <Button
                type="submit"
                size="touch"
                disabled={
                  editor.isSaving ||
                  editor.isUploadingImage ||
                  (editor.isReadOnly && !editor.retryableError)
                }
              >
                {editor.isSaving
                  ? "正在保存…"
                  : editor.retryableError
                    ? "重试保存分类业务"
                    : "保存分类业务"}
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}

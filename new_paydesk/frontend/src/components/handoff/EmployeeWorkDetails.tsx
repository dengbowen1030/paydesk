import { useRef, useState } from "react";
import { ArrowUp, ChevronRight, Image, ImageUp, Plus, Sparkles, X } from "lucide-react";
import type { BusinessEntryItem, EmployeeScheduleItem, ProofItem } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import type { useEmployeeWorkData } from "@/features/handoff/useEmployeeWorkData";
import { PROOF_PHASE_META } from "@/features/handoff/handoffMeta";
import { formatBeijingHHmm, SHIFT_META } from "@/lib/format";
import { m3Api } from "@/api/m3";
import { EmployeeBusinessRecord } from "./EmployeeBusinessRecord";
import { SalaryImpact } from "./SalaryTransfer";
import {
  ArtifactHistory,
  ErrorNotice,
  ImageThumbnail,
  ProofReadCard,
  RecordFilters,
  ReviewBadge,
  ShiftHeading,
} from "./HandoffDetails";

type WorkData = ReturnType<typeof useEmployeeWorkData>;

export function EmployeeProofDialog({
  data,
  shopId,
  open,
  onOpenChange,
}: {
  data: WorkData;
  shopId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const card = data.currentPhaseShopCards.find((item) => item.shopId === shopId);
  const phaseLabel = PROOF_PHASE_META[data.activePhase].shortLabel;
  const locked = data.isProofLocked;
  const canvas = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const canAddImage = Boolean(
    card?.isEditable && !locked && (!card.draft.mainFileId || card.draft.extraFileIds.length < 3),
  );
  const addImage = (file: File) => {
    if (!card || !canAddImage) return;
    void data.uploadShopProofImage(shopId, card.draft.mainFileId ? "extra" : "main", file);
  };
  const addTransferredImage = (files: FileList) => {
    if (!canAddImage) return false;
    const image = Array.from(files).find((file) => file.type.startsWith("image/"));
    if (!image) return false;
    addImage(image);
    return true;
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!locked) onOpenChange(value);
      }}
    >
      <DialogContent
        hideCloseButton
        className="pd-work-dialog pd-proof-dialog max-h-[92dvh] gap-[14px] overflow-y-auto border-[#E7DFED]"
        onOpenAutoFocus={(event) => {
          if (canvas.current) {
            event.preventDefault();
            canvas.current.focus();
          }
        }}
        onPaste={(event) => {
          if (addTransferredImage(event.clipboardData.files)) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-[19px] leading-7">
              {card?.serverProof ? (card.isEditable ? "修改" : "查看") : "提交"}
              {phaseLabel}
            </DialogTitle>
            <button
              type="button"
              aria-label="关闭凭证弹窗"
              className="w-icon bg-[#eeeaf1] text-[#493953] disabled:opacity-50"
              disabled={locked}
              onClick={() => onOpenChange(false)}
            >
              <X size={20} />
            </button>
          </div>
          <DialogDescription>
            {card?.shopName} · {data.activeShift?.date} ·{" "}
            {data.activeShift ? SHIFT_META[data.activeShift.slot].label : ""}
          </DialogDescription>
        </DialogHeader>
        <ErrorNotice error={data.shiftProofsError} />
        {card && (
          <>
            {card.serverProof && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <ReviewBadge status={card.serverProof.checkedStatus} />
                <span className="text-[#83718E]">
                  v{card.serverProof.version} · 可修改剩余 {card.editWindow?.countdownText}
                </span>
              </div>
            )}
            {card.isExpiredReadOnly && (
              <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                首次提交已满 24 小时，如需更正请联系店长
              </p>
            )}
            {!card.isEditable && !card.serverProof && (
              <p className="text-sm text-[#83718E]">完成本店上班打卡后可上传</p>
            )}
            <div
              className={"proof-canvas" + (dragging ? " drag" : "")}
              onDragOver={(event) => {
                event.preventDefault();
                if (canAddImage) setDragging(true);
              }}
              onDragLeave={(event) => {
                if (
                  !(event.relatedTarget instanceof Node) ||
                  !event.currentTarget.contains(event.relatedTarget)
                )
                  setDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setDragging(false);
                addTransferredImage(event.dataTransfer.files);
              }}
            >
              <div
                tabIndex={0}
                ref={canvas}
                role="group"
                aria-label="凭证截图区域"
                className="pick-shot"
                onClick={(event) => {
                  if (!(event.target as HTMLElement).closest("button")) event.currentTarget.focus();
                }}
              >
                {card.draft.mainFileId ? (
                  <div className="proof-screens" data-single={!card.draft.extraFileIds.length}>
                    <ImageThumbnail
                      fileId={card.draft.mainFileId}
                      kind="proof"
                      title={`${card.shopName}主图`}
                      onPreview={data.setPreviewImage}
                      removeAppearance="corner"
                      disabled={locked}
                      onRemove={
                        card.isEditable
                          ? () => data.removeShopProofMainImage(shopId, true)
                          : undefined
                      }
                    />
                    {card.draft.extraFileIds.map((id, index) => (
                      <ImageThumbnail
                        key={id}
                        fileId={id}
                        kind="proof"
                        title={`${card.shopName}补充图${index + 1}`}
                        onPreview={data.setPreviewImage}
                        removeAppearance="corner"
                        disabled={locked}
                        onRemove={
                          card.isEditable
                            ? () => data.removeShopProofExtraImage(shopId, id)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <>
                    <span className="pic-emblem" aria-hidden="true">
                      <Image />
                      <ImageUp />
                      <Sparkles />
                    </span>
                    <strong>
                      {data.uploadingProofKey ? "正在上传截图…" : "按 Ctrl + V 粘贴截图"}
                    </strong>
                    <small>也可直接拖入，或点「＋」选择图片</small>
                  </>
                )}
              </div>
              {card.isEditable || data.proofRetryableError ? (
                <div className="w-row">
                  <input
                    type="file"
                    hidden
                    ref={picker}
                    aria-label="选择凭证截图"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!canAddImage}
                    onChange={(event) => {
                      if (event.target.files) addTransferredImage(event.target.files);
                      event.target.value = "";
                      canvas.current?.focus();
                    }}
                  />
                  <button
                    type="button"
                    className="w-icon proof-pick"
                    aria-label="添加凭证截图"
                    disabled={!canAddImage}
                    onClick={() => picker.current?.click()}
                  >
                    <Plus size={22} />
                  </button>
                  <small role="status">
                    {data.uploadingProofKey
                      ? "正在上传图片…"
                      : card.draft.mainFileId
                        ? `已添加 ${1 + card.draft.extraFileIds.length} / 4 张`
                        : "PNG / JPG / WebP · 8 MB 以内"}
                  </small>
                  <button
                    type="button"
                    className="w-icon proof-send"
                    aria-label={data.proofRetryableError ? "重试保存凭证" : "保存凭证"}
                    title={data.proofRetryableError ? "重试保存凭证" : "保存凭证"}
                    disabled={
                      data.isSavingProofs ||
                      Boolean(data.uploadingProofKey) ||
                      (!data.proofRetryableError &&
                        (!card.draft.mainFileId || !card.draft.selectedForSave))
                    }
                    onClick={async () => {
                      if (await data.submitProofBatch(shopId)) onOpenChange(false);
                    }}
                  >
                    <ArrowUp size={22} />
                  </button>
                </div>
              ) : null}
            </div>
            {card.serverProof?.note && (
              <p className="break-words text-sm">{card.serverProof.note}</p>
            )}
            {card.serverProof && card.isEditable && (
              <div className="space-y-[5px]">
                <Label htmlFor="employee-proof-reason" className="text-[13px]">
                  修改原因 · 必填
                </Label>
                <Textarea
                  id="employee-proof-reason"
                  aria-label={`${card.shopName}修改原因`}
                  value={card.draft.reason}
                  disabled={locked}
                  maxLength={500}
                  onChange={(event) => data.updateShopProofReason(shopId, event.target.value)}
                  placeholder="请说明修改原因，1–500 字"
                />
              </div>
            )}
            {card.serverProof && (
              <ArtifactHistory
                history={card.serverProof.history}
                kind="proof"
                onPreview={data.setPreviewImage}
              />
            )}
            {card.draft.dirty && card.serverProof && (
              <Button
                variant="ghost"
                disabled={locked}
                onClick={() => data.resetShopProofDraft(shopId)}
              >
                重新载入该店凭证
              </Button>
            )}
            <ErrorNotice error={data.proofFormError ?? data.proofRetryableError} />
            {data.proofRetryableError && (
              <p className="text-xs text-amber-700">保存结果尚未确认，请重试本次保存。</p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function BusinessRecordBubble({
  entry,
  mine,
  onOpen,
}: {
  entry: BusinessEntryItem;
  mine: boolean;
  onOpen: () => void;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-[6px] ${mine ? "items-end" : "items-start"}`}>
      <time
        dateTime={entry.firstSubmittedAt}
        className={`pd-work-record-time ${mine ? "text-right" : "text-left"}`}
      >
        {entry.isAfterShiftSupplement && <span className="pd-work-supplement-label">下班补充</span>}
        {entry.submitterName}　{formatBeijingHHmm(entry.firstSubmittedAt)}
      </time>
      <button
        type="button"
        aria-label={`查看${entry.typeLabel}记录 ${entry.id}`}
        onClick={onOpen}
        className={`pd-work-record-bubble ${entry.type === "salaryTransfer" ? "pd-work-salary" : ""}`}
      >
        {entry.fileIds[0] && (
          <img
            src={m3Api.getBusinessFileUrl(entry.fileIds[0])}
            alt="业务截图"
            className="pd-work-record-image"
          />
        )}
        <div className="pd-work-record-content">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="pd-work-record-type">{entry.typeLabel}</strong>
            <span className="text-xs text-[#6f5e7b]">
              {entry.withdrawnAt ? "已撤回" : entry.checkedStatus === "confirmed" ? "已核对" : !entry.rejectionReason && "待核对"}
            </span>
          </div>
          {entry.withdrawnAt ? (
            <p className="pd-work-record-employee">不参与计薪</p>
          ) : entry.type === "salaryTransfer" ? (
            <SalaryImpact entry={entry} />
          ) : <p className="pd-work-record-employee">计薪 · {entry.targetShift.employeeName}</p>}
          {!entry.withdrawnAt && entry.rejectionReason && (
            <strong className="text-xs text-rose-700">未通过，查看原因</strong>
          )}
        </div>
        <ChevronRight className="ml-auto size-4 shrink-0 text-[#a893b9]" />
      </button>
    </div>
  );
}

export function EmployeeRecordsDrawer({
  data,
  open,
  onOpenChange,
  onProof,
}: {
  data: WorkData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProof: (shift: EmployeeScheduleItem, proof: ProofItem) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="pd-work-dialog w-full sm:max-w-3xl" aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>本人记录</SheetTitle>
        </SheetHeader>
        <RecordFilters
          date={data.effectiveRecordsDate}
          onDate={data.setRecordsDate}
          onPrevious={() => data.shiftRecordsDateBy(-1)}
          onToday={() => data.setRecordsDate(data.todayBeijing)}
          onNext={() => data.shiftRecordsDateBy(1)}
          shopId={data.recordsShopId}
          onShop={data.setRecordsShopId}
          shops={data.shops}
          mobileOpen={data.mobileFilterOpen}
          onMobileOpen={data.setMobileFilterOpen}
        />
        <ErrorNotice
          error={data.recordsError}
          retry={() => {
            void data.refetchRecords();
          }}
        />
        {data.isLoadingRecords ? (
          <Skeleton className="h-32 w-full" />
        ) : !data.recordBundles.length ? (
          <EmptyState title="该日期暂无本人记录" description="可尝试其他日期或门店。" />
        ) : (
          data.recordBundles.map((bundle) => (
            <section
              key={bundle.shift.id}
              className="min-w-0 space-y-4 rounded-xl border border-[#E7DFED] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <ShiftHeading shift={bundle.shift} />
                <Button
                  variant="outline"
                  disabled={data.isProofLocked}
                  onClick={() => {
                    data.openShiftInWorkbench(bundle.shift);
                    onOpenChange(false);
                  }}
                >
                  打开该班工作区
                </Button>
              </div>
              <section
                aria-label="上下班凭证记录"
                className="space-y-3 rounded-xl border border-[#E7DFED] bg-[#FAF8FC] p-3"
              >
                <h3 className="text-base font-semibold">上下班凭证</h3>
                {bundle.proofs.length ? (
                  <div className={`grid gap-3 ${bundle.proofs.length > 1 ? "sm:grid-cols-2" : ""}`}>
                    {bundle.proofs.map((proof) => (
                      <ProofReadCard
                        key={proof.id}
                        proof={proof}
                        compact
                        onPreview={data.setPreviewImage}
                        action={
                          proof.canEdit &&
                          !data.artifactEditWindow(proof.editExpiresAt).isExpired ? (
                            <Button
                              variant="outline"
                              disabled={data.isProofLocked}
                              onClick={() => onProof(bundle.shift, proof)}
                            >
                              修改{PROOF_PHASE_META[proof.phase].shortLabel}
                            </Button>
                          ) : undefined
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#83718E]">该班暂无上下班凭证</p>
                )}
              </section>
              <section
                aria-label="业务记录"
                className="space-y-3 rounded-xl border border-[#E7DFED] bg-[#FAF8FC] p-3"
              >
                <h3 className="text-base font-semibold">业务记录</h3>
                {bundle.businessEntries.length ? (
                  <div className="divide-y divide-[#E7DFED] overflow-hidden rounded-lg border border-[#E7DFED] bg-white">
                    {bundle.businessEntries.map((entry) => (
                      <EmployeeBusinessRecord
                        key={entry.id}
                        entry={entry}
                        contextShiftId={bundle.shift.id}
                        viewerUserId={data.user?.id}
                        editWindow={data.artifactEditWindow(entry.editExpiresAt)}
                        onPreview={data.setPreviewImage}
                        onEdit={
                          data.canEditBusiness(entry)
                            ? () => {
                                onOpenChange(false);
                                data.businessEditor.openEdit(entry, bundle.shift);
                              }
                            : undefined
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#83718E]">该班暂无业务记录</p>
                )}
              </section>
            </section>
          ))
        )}
      </SheetContent>
    </Sheet>
  );
}

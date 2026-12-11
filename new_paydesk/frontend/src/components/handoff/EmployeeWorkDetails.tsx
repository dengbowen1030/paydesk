import { useRef } from "react";
import type {
  BusinessEntryItem,
  EmployeeScheduleItem,
  ProofItem,
} from "@/api/types";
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
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import type { useEmployeeWorkData } from "@/features/handoff/useEmployeeWorkData";
import { PROOF_PHASE_META } from "@/features/handoff/handoffMeta";
import { formatBeijingDateTime, SHIFT_META } from "@/lib/format";
import { m3Api } from "@/api/m3";
import {
  ArtifactHistory,
  BusinessEntryCard,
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
  const card = data.currentPhaseShopCards.find(
    (item) => item.shopId === shopId,
  );
  const phaseLabel = PROOF_PHASE_META[data.activePhase].shortLabel;
  const locked = data.isProofLocked;
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const canAddImage = Boolean(card?.isEditable && !locked &&
    (!card.draft.mainFileId || card.draft.extraFileIds.length < 3));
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
        className="pd-work-dialog pd-proof-dialog max-h-[90dvh] max-w-[600px] gap-[14px] overflow-y-auto rounded-[15px] border-[#E7DFED] p-[22px]"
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
              className="flex size-[34px] items-center justify-center rounded-[7px] bg-[#F7F6F8] disabled:opacity-50"
              disabled={locked}
              onClick={() => onOpenChange(false)}
            >
              <img src="/figma/work/close.svg" alt="" className="size-[18px]" />
            </button>
          </div>
          <DialogDescription>
            {card?.shopName} · {data.activeShift?.date}{" "}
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
                  v{card.serverProof.version} · 可修改剩余{" "}
                  {card.editWindow?.countdownText}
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
            <div className="pd-proof-composer"
              aria-label={`${card.shopName}凭证截图拖放区域`}
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (!target.closest("button, input, label, textarea") && card.isEditable && !locked) noteRef.current?.focus();
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                addTransferredImage(event.dataTransfer.files);
              }}
              onPaste={(event) => {
                if (addTransferredImage(event.clipboardData.files)) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}>
              <Textarea
                ref={noteRef}
                id="employee-proof-note"
                aria-label={`${card.shopName}凭证备注`}
                value={card.draft.note}
                disabled={!card.isEditable || locked}
                maxLength={2000}
                rows={2}
                onChange={(event) => data.updateShopProofNote(shopId, event.target.value)}
                placeholder="写说明（选填），可拖入或粘贴截图"
                className="pd-proof-composer-note"
              />
              {(card.draft.mainFileId || card.draft.extraFileIds.length > 0) && (
                <div className="pd-proof-composer-images">
                  {card.draft.mainFileId && (
                    <div className="space-y-1">
                      <ImageThumbnail fileId={card.draft.mainFileId} kind="proof"
                        title={`${card.shopName}主图`} onPreview={data.setPreviewImage}
                        removeAppearance="corner" disabled={locked}
                        onRemove={card.isEditable ? () => data.removeShopProofMainImage(shopId, true) : undefined} />
                    </div>
                  )}
                  {card.draft.extraFileIds.map((id, index) => (
                    <div key={id} className="space-y-1">
                      <ImageThumbnail fileId={id} kind="proof"
                        title={`${card.shopName}补充图${index + 1}`} onPreview={data.setPreviewImage}
                        removeAppearance="corner" disabled={locked}
                        onRemove={card.isEditable ? () => data.removeShopProofExtraImage(shopId, id) : undefined} />
                    </div>
                  ))}
                </div>
              )}
            </div>
            {card.serverProof && card.isEditable && (
              <div className="space-y-[5px]">
                <Label htmlFor="employee-proof-reason" className="text-[13px]">修改原因 · 必填</Label>
                <Textarea id="employee-proof-reason" aria-label={`${card.shopName}修改原因`}
                  value={card.draft.reason} disabled={locked} maxLength={500}
                  onChange={(event) => data.updateShopProofReason(shopId, event.target.value)}
                  placeholder="请说明修改原因，1–500 字" />
              </div>
            )}
            {data.uploadingProofKey && (
              <p role="status" className="text-xs text-[#6423C6]">
                正在上传图片…
              </p>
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
            <ErrorNotice
              error={data.proofFormError ?? data.proofRetryableError}
            />
            {data.proofRetryableError && (
              <p className="text-xs text-amber-700">
                保存结果尚未确认，请重试本次保存。
              </p>
            )}
            <div className="pd-proof-actions flex justify-end gap-2">
              <Button
                variant="outline"
                className="h-10 rounded-[10px]"
                disabled={locked}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              {(card.isEditable || data.proofRetryableError) && (
                <Button
                  className="pd-primary h-10 rounded-[10px]"
                  disabled={
                    data.isSavingProofs ||
                    Boolean(data.uploadingProofKey) ||
                    (!data.proofRetryableError &&
                      (!card.draft.mainFileId || !card.draft.selectedForSave))
                  }
                  onClick={async () => {
                    if (await data.submitProofBatch(shopId))
                      onOpenChange(false);
                  }}
                >
                  {data.isSavingProofs
                    ? "正在保存…"
                    : data.proofRetryableError
                      ? "重试保存凭证"
                      : "保存凭证"}
                </Button>
              )}
            </div>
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
        {formatBeijingDateTime(entry.firstSubmittedAt)}
      </time>
      <button
        type="button"
        aria-label={`查看${entry.typeLabel}记录 ${entry.id}`}
        onClick={onOpen}
        className="pd-work-record-bubble"
      >
        {entry.fileIds[0] && (
          <img
            src={m3Api.getBusinessFileUrl(entry.fileIds[0])}
            alt="业务截图"
            className="pd-work-record-image"
          />
        )}
        <div className="pd-work-record-content">
          <strong className="pd-work-record-type">{entry.typeLabel}</strong>
          <p className="pd-work-record-employee">{entry.targetShift.employeeName}</p>
        </div>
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
      <SheetContent className="pd-work-dialog w-full sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>本人记录</SheetTitle>
          <SheetDescription>
            查看本人提交或计薪归属本人的记录；提交人可在首次提交后 24
            小时内修改。
          </SheetDescription>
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
          <EmptyState
            title="该日期暂无本人记录"
            description="可尝试其他日期或门店。"
          />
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
              <section aria-label="上下班凭证记录" className="space-y-3 rounded-xl border border-[#E7DFED] bg-[#FAF8FC] p-3">
                <h3 className="text-base font-semibold">上下班凭证</h3>
                {bundle.proofs.length ? (
                  <div className={`grid gap-3 ${bundle.proofs.length > 1 ? "sm:grid-cols-2" : ""}`}>
                    {bundle.proofs.map((proof) => (
                      <ProofReadCard
                        key={proof.id}
                        proof={proof}
                        onPreview={data.setPreviewImage}
                        action={
                          proof.canEdit &&
                          !data.artifactEditWindow(proof.editExpiresAt)
                            .isExpired ? (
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
                ) : <p className="text-sm text-[#83718E]">该班暂无上下班凭证</p>}
              </section>
              <section aria-label="业务记录" className="space-y-3 rounded-xl border border-[#E7DFED] bg-[#FAF8FC] p-3">
                <h3 className="text-base font-semibold">业务记录</h3>
                {bundle.businessEntries.length ? bundle.businessEntries.map((entry) => (
                  <BusinessEntryCard
                    key={entry.id}
                    entry={entry}
                    editWindow={data.artifactEditWindow(entry.editExpiresAt)}
                    contextShiftId={bundle.shift.id}
                    viewerUserId={data.user?.id}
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
                )) : <p className="text-sm text-[#83718E]">该班暂无业务记录</p>}
              </section>
            </section>
          ))
        )}
      </SheetContent>
    </Sheet>
  );
}

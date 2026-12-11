import * as React from "react";
import { Link } from "react-router-dom";
import type { BusinessEntryItem, ProofPhase } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { BusinessEntryEditor } from "@/components/handoff/BusinessEntryEditor";
import {
  BusinessEntryCard,
  ErrorNotice,
  ImagePreviewDialog,
  ReviewBadge,
} from "@/components/handoff/HandoffDetails";
import { EmployeeBusinessComposer } from "@/components/handoff/EmployeeBusinessComposer";
import { ConversationPanel } from "@/components/chat/ConversationPanel";
import {
  BusinessRecordBubble,
  EmployeeProofDialog,
  EmployeeRecordsDrawer,
} from "@/components/handoff/EmployeeWorkDetails";
import { useEmployeeWorkData } from "@/features/handoff/useEmployeeWorkData";
import { PROOF_PHASE_META } from "@/features/handoff/handoffMeta";
import { formatBeijingHHmm, SHIFT_META } from "@/lib/format";
import "@/styles/work-chat-design.css";

export function EmployeeWorkPage() {
  const data = useEmployeeWorkData();
  const [shopId, setShopId] = React.useState("");
  const [closedShops, setClosedShops] = React.useState<
    Record<string, string[]>
  >({});
  const [view, setView] = React.useState<"business" | "chat">("business");
  const [proofOpen, setProofOpen] = React.useState(false);
  const [recordsOpen, setRecordsOpen] = React.useState(false);
  const [detailEntry, setDetailEntry] =
    React.useState<BusinessEntryItem | null>(null);
  const [composerLocks, setComposerLocks] = React.useState<
    Record<string, boolean>
  >({});
  const onComposerLock = React.useCallback(
    (id: string, locked: boolean) =>
      setComposerLocks((previous) =>
        previous[id] === locked ? previous : { ...previous, [id]: locked },
      ),
    [],
  );
  const shift = data.activeShift;
  const workspaceShift = data.workspaceShifts.find(
    (item) => item.id === shift?.id,
  );
  const startedIds =
    workspaceShift?.startedShopIds ??
    shift?.shopCheckins
      .filter((item) => item.checkedIn)
      .map((item) => item.shopId) ??
    [];
  const hiddenShopIds = shift ? (closedShops[shift.id] ?? []) : [];
  const visibleShopIds =
    shift?.shopIds.filter((id) => !hiddenShopIds.includes(id)) ?? [];
  const workLocked =
    data.isProofLocked ||
    Object.values(composerLocks).some(Boolean) ||
    data.businessEditor.isSaving ||
    data.businessEditor.isUploadingImage ||
    Boolean(data.businessEditor.retryableError);
  const checkInLocked = data.isCheckingIn || Boolean(data.checkInRetryError);
  React.useEffect(() => {
    if (!visibleShopIds.includes(shopId)) setShopId(visibleShopIds[0] ?? "");
  }, [shift?.id, visibleShopIds.join("|"), shopId]);
  React.useEffect(() => {
    if (data.shiftBusinessError) setDetailEntry(null);
  }, [data.shiftBusinessError]);
  const openProof = (phase: ProofPhase) => {
    if (workLocked) return;
    data.setActivePhase(phase);
    setProofOpen(true);
  };
  const closeShop = (id: string) => {
    if (!shift || workLocked) return;
    setClosedShops((previous) => ({
      ...previous,
      [shift.id]: [...(previous[shift.id] ?? []), id],
    }));
  };
  const selectionCount = workspaceShift
    ? (data.checkInSelectionByShift[workspaceShift.id]?.length ?? 0)
    : 0;
  return (
    <div className="pd-work-page min-w-0 space-y-[18px] text-[#200936]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="pd-page-title">当班工作台</h1>
        <div className="flex flex-wrap items-center gap-2">
          {shift && (
            <Select
              value={data.selectedShiftId}
              disabled={workLocked || checkInLocked}
              onValueChange={data.setSelectedShiftId}
            >
              <SelectTrigger
                aria-label="当前工作班次"
                className="pd-work-shift-picker h-10 w-auto min-w-[180px] gap-3 rounded-[10px] border-[#E7DFED] bg-white text-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.workspaceShifts.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.date} · {SHIFT_META[item.slot].label}
                  </SelectItem>
                ))}
                {!workspaceShift && (
                  <SelectItem value={shift.id}>
                    {shift.date} · {SHIFT_META[shift.slot].label} · 本人记录
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          )}
          <Button
            variant="outline"
            className="h-10 rounded-[10px] border-[#E7DFED] bg-white"
            disabled={workLocked}
            onClick={() => setRecordsOpen(true)}
          >
            本人记录
          </Button>
        </div>
      </header>
      <ErrorNotice
        error={data.workspaceError}
        retry={() => {
          void data.refetchWorkspace();
        }}
      />
      {data.isLoadingWorkspace ? (
        <Skeleton className="h-[123px] w-full" />
      ) : shift ? (
        <section
          className="pd-card pd-work-checkin space-y-3 px-5 py-4"
          aria-label="当前班次打卡"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-[10px]">
              <h2 className="text-[19px] font-bold">当前班次</h2>
              <span className="rounded-md bg-[#F2EAFD] px-2 py-1 text-xs font-medium text-[#6423C6]">
                {SHIFT_META[shift.slot].label}
              </span>
              <strong className="pd-work-shift-time tabular-nums">
                {SHIFT_META[shift.slot].timeRange}
              </strong>
              {(shift.isHistorical || shift.status !== "active") && (
                <span className="text-xs text-[#83718E]">
                  {shift.status === "cancelled" ? "已取消" : "历史排班"}
                </span>
              )}
            </div>
            <span className="text-[13px] text-[#83718E]">
              {startedIds.length}/{shift.shopIds.length} 家已打卡
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-[10px]">
              {shift.shopIds.map((id, index) => {
                const started = startedIds.includes(id);
                const checkin = shift.shopCheckins.find(
                  (item) => item.shopId === id,
                );
                const checked =
                  started ||
                  Boolean(
                    workspaceShift &&
                      data.checkInSelectionByShift[workspaceShift.id]?.includes(
                        id,
                      ),
                  );
                return (
                  <Label
                    key={id}
                    className={`pd-work-shop-checkin flex min-h-[49px] cursor-pointer items-center gap-2 rounded-[9px] border border-[#E7DFED] px-3 py-2 text-sm ${checked && !started ? "bg-[#F2EAFD]" : "bg-[#F7F6F8]"}`}
                  >
                    <Checkbox
                      className={started ? "sr-only" : "pd-work-check"}
                      aria-label={`打卡门店${shift.shopNames[index] ?? id}`}
                      checked={checked}
                      disabled={
                        checkInLocked ||
                        !workspaceShift ||
                        !data.canCheckInShift(workspaceShift) ||
                        started ||
                        !data.canCheckInShop(id)
                      }
                      onCheckedChange={() =>
                        workspaceShift &&
                        data.toggleCheckInShop(workspaceShift.id, id)
                      }
                    />
                    {started && (
                      <img src="/figma/work/store.svg" alt="" className="size-4 shrink-0" />
                    )}
                    <span className="pd-work-shop-name">{shift.shopNames[index] ?? id}</span>
                    <span
                      className={`pd-work-checkin-status ${started ? "bg-[#E9F6EE] text-[#206B52]" : "bg-[#FFF2DE] text-[#805017]"}`}
                    >
                      {started
                        ? `已打卡${checkin?.enteredAt ? ` ${formatBeijingHHmm(checkin.enteredAt)}` : ""}`
                        : "待打卡"}
                    </span>
                  </Label>
                );
              })}
            </div>
            {workspaceShift && (
              <Button
                className="pd-primary h-10 rounded-[10px] px-[14px]"
                disabled={
                  data.isCheckingIn ||
                  Boolean(
                    data.checkInRetryError &&
                      data.checkInRetryError.shiftId !== workspaceShift.id,
                  ) ||
                  (!data.checkInRetryError &&
                    (!data.canCheckInShift(workspaceShift) || !selectionCount))
                }
                onClick={() => {
                  void data.submitCheckIn(workspaceShift);
                }}
              >
                {data.isCheckingIn
                  ? "正在打卡…"
                  : data.checkInRetryError?.shiftId === workspaceShift.id
                    ? "重试上班打卡"
                    : `上班打卡 · ${selectionCount} 家`}
              </Button>
            )}
          </div>
          {data.checkInRetryError && (
            <ErrorNotice error={data.checkInRetryError.message} />
          )}
        </section>
      ) : (
        <div className="pd-card p-6">
          <EmptyState
            title="今日暂无可用排班"
            description="可在我的排班中查看后续安排，或从本人记录打开已有班次。"
            action={
              <Button variant="outline" asChild>
                <Link to="/employee/schedules">查看我的排班</Link>
              </Button>
            }
          />
        </div>
      )}
      {shift && (
        <section
          className="pd-card pd-work-workbench overflow-hidden"
          id="shift-workbench"
          aria-label="门店工作区"
        >
          <div
            className="pd-work-shop-tabs flex min-h-[56px] flex-wrap items-end gap-[5px] border-b border-[#E7DFED] bg-[#F2EAFD] px-[14px] pt-[13px]"
            role="tablist"
            aria-label="工作门店"
          >
            {visibleShopIds.map((id) => (
              <div
                key={id}
                className={`pd-work-shop-tab mb-[-1px] flex min-h-[43px] items-center justify-between rounded-t-[10px] border border-[#E7DFED] pl-[3px] pr-[5px] ${shopId === id ? "border-b-white bg-white" : "bg-[#F4F1F6]"}`}
              >
                <button
                  role="tab"
                  aria-selected={shopId === id}
                  disabled={workLocked && shopId !== id}
                  className="flex min-h-10 min-w-0 items-center gap-2 px-3 text-sm font-medium disabled:opacity-50"
                  onClick={() => setShopId(id)}
                >
                  <img
                    src="/figma/work/store.svg"
                    alt=""
                    className="size-4 shrink-0"
                  />
                  {shift.shopNames[shift.shopIds.indexOf(id)] ?? id}
                </button>
                <button
                  type="button"
                  aria-label={`关闭${shift.shopNames[shift.shopIds.indexOf(id)] ?? id}工作标签`}
                  disabled={workLocked}
                  onClick={() => closeShop(id)}
                  className="flex size-[30px] shrink-0 items-center justify-center rounded-md hover:bg-[#F2EAFD] disabled:opacity-50"
                >
                  <img
                    src="/figma/work/close.svg"
                    alt=""
                    className="size-[18px]"
                  />
                </button>
              </div>
            ))}
            {!!hiddenShopIds.length && (
              <Button
                variant="ghost"
                className="mb-1 h-10 text-xs text-[#6423C6]"
                disabled={workLocked}
                onClick={() =>
                  setClosedShops((previous) => ({
                    ...previous,
                    [shift.id]: [],
                  }))
                }
              >
                恢复门店标签
              </Button>
            )}
          </div>
          {shopId ? (
            <div className="pd-work-columns grid min-w-0 items-start gap-[14px] p-5">
              <section
                className="pd-work-proofs space-y-[10px] rounded-xl border border-[#E7DFED] bg-white p-4"
                aria-label="上下班凭证"
              >
                <h2 className="text-[19px] font-bold leading-7">上下班凭证</h2>
                <ErrorNotice error={data.shiftProofsError} />
                {data.isLoadingShiftProofs ? (
                  <Skeleton className="h-48" />
                ) : (
                  (["start", "end"] as const).map((phase) => {
                    const proof = data.shiftProofItems.find(
                      (item) => item.shopId === shopId && item.phase === phase,
                    );
                    const canUpload =
                      startedIds.includes(shopId) &&
                      shift.status === "active" &&
                      !shift.isHistorical;
                    return (
                      <button
                        key={phase}
                        type="button"
                        disabled={workLocked || (!proof && !canUpload)}
                        onClick={() => openProof(phase)}
                        className="pd-work-proof-card block min-h-[96px] w-full space-y-[10px] rounded-[10px] bg-[#F7F6F8] px-[14px] py-3 text-left disabled:cursor-default"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="pd-work-proof-label text-sm font-semibold">
                            {PROOF_PHASE_META[phase].shortLabel}
                          </span>
                          {proof ? (
                            <ReviewBadge status={proof.checkedStatus} />
                          ) : (
                            <span
                              className={`rounded-md px-2 py-1 text-xs ${canUpload ? "bg-[#F2EAFD] text-[#6423C6]" : "bg-[#EDE8F0] text-[#83718E]"}`}
                            >
                              {canUpload ? "待上传" : "上传锁定"}
                            </span>
                          )}
                        </div>
                        {!proof && !canUpload && (
                          <div className="flex items-center gap-2 text-xs text-[#83718E]">
                            <img
                              src="/figma/work/lock.svg"
                              alt=""
                              className="size-[13px] shrink-0"
                            />
                            <span>完成本店上班打卡后可上传</span>
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </section>
              <section className="pd-work-records-panel min-w-0 overflow-hidden rounded-xl border border-[#E7DFED] bg-white">
                <div className="flex min-h-[58px] flex-wrap items-center justify-between gap-2 border-b border-[#E7DFED] px-[14px] py-3">
                  <div
                    className="flex gap-1"
                    role="tablist"
                    aria-label="本店工作视图"
                  >
                    {(["business", "chat"] as const).map((item) => (
                      <button
                        key={item}
                        role="tab"
                        aria-selected={view === item}
                        disabled={workLocked && view !== item}
                        onClick={() => setView(item)}
                        className={`pd-work-view-tab h-[34px] w-[94px] rounded-[7px] border text-sm disabled:opacity-50 ${view === item ? "border-[#E0D1F3] bg-[#F2EAFD] font-bold text-[#6423C6]" : "border-transparent text-[#493953]"}`}
                      >
                        {item === "business" ? "业务记录" : "群聊"}
                      </button>
                    ))}
                  </div>
                  <span className="flex items-center gap-[6px] text-xs text-[#83718E]">
                    <img
                      src="/figma/schedules/calendar.svg"
                      alt=""
                      className="size-5"
                    />
                    {shift.date.slice(5).replace("-", " / ")} ·{" "}
                    {SHIFT_META[shift.slot].label}
                  </span>
                </div>
                {shift.shopIds.map((id) => (
                  <div
                    key={`${shift.id}:${id}`}
                    className="pd-work-business-view"
                    hidden={shopId !== id || view !== "business"}
                  >
                    <div className="pd-work-business-feed flex flex-col gap-[7px] overflow-y-auto bg-[#F7F6F8] px-[15px] py-[5px]">
                      <div className="flex justify-center">
                        <span className="rounded-md bg-[#F4F1F6] px-[10px] py-[3px] text-xs text-[#83718E]">
                          {shift.date}
                        </span>
                      </div>
                      <ErrorNotice error={data.shiftBusinessError} />
                      {data.isLoadingShiftBusiness ? (
                        <Skeleton className="h-32" />
                      ) : data.shiftBusinessItems.filter(
                          (entry) => entry.shopId === id,
                        ).length ? (
                        data.shiftBusinessItems
                          .filter((entry) => entry.shopId === id)
                          .map((entry) => (
                            <BusinessRecordBubble
                              key={entry.id}
                              entry={entry}
                              mine={entry.submitterId === data.user?.id}
                              onOpen={() => setDetailEntry(entry)}
                            />
                          ))
                      ) : (
                        <p className="pd-work-business-empty flex min-h-[112px] items-center justify-center text-center text-base font-semibold text-[#200936]">
                          本班暂无业务记录
                        </p>
                      )}
                    </div>
                    {shift.status === "active" && !shift.isHistorical ? (
                      <div className="border-t border-[#E7DFED]">
                        <EmployeeBusinessComposer
                          shift={shift}
                          shopId={id}
                          nowMs={data.nowMs}
                          onPreview={data.setPreviewImage}
                          onLockChange={onComposerLock}
                        />
                      </div>
                    ) : (
                      <p className="p-4 text-xs text-[#83718E]">
                        历史或已取消班次仅可查看已有记录。
                      </p>
                    )}
                  </div>
                ))}
                <div hidden={view !== "chat"} className="pd-work-chat-view">
                  <ConversationPanel
                    conversationId={`shop:${shopId}`}
                    embedded
                  />
                </div>
              </section>
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-[#83718E]">
              门店标签已收起。恢复标签可继续工作，排班和打卡状态保持不变。
            </div>
          )}
        </section>
      )}
      <EmployeeProofDialog
        data={data}
        shopId={shopId}
        open={proofOpen}
        onOpenChange={setProofOpen}
      />
      <EmployeeRecordsDrawer
        data={data}
        open={recordsOpen}
        onOpenChange={setRecordsOpen}
        onProof={(recordShift, proof) => {
          data.openShiftInWorkbench(recordShift, proof.phase);
          setClosedShops((previous) => ({ ...previous, [recordShift.id]: [] }));
          setShopId(proof.shopId);
          setRecordsOpen(false);
          setProofOpen(true);
        }}
      />
      <Dialog
        open={Boolean(detailEntry)}
        onOpenChange={(open) => {
          if (!open) setDetailEntry(null);
        }}
      >
        <DialogContent className="pd-work-dialog max-h-[90dvh] max-w-2xl overflow-y-auto rounded-[15px]">
          <DialogHeader>
            <DialogTitle>业务记录详情</DialogTitle>
            <DialogDescription>
              查看凭证、计薪归属与修订历史。
            </DialogDescription>
          </DialogHeader>
          {detailEntry && (
            <BusinessEntryCard
              entry={detailEntry}
              contextShiftId={shift?.id ?? detailEntry.sourceShiftId}
              viewerUserId={data.user?.id}
              editWindow={data.artifactEditWindow(detailEntry.editExpiresAt)}
              onPreview={data.setPreviewImage}
              onEdit={
                data.canEditBusiness(detailEntry)
                  ? () => {
                      data.businessEditor.openEdit(
                        detailEntry,
                        shift ?? undefined,
                      );
                      setDetailEntry(null);
                    }
                  : undefined
              }
            />
          )}
        </DialogContent>
      </Dialog>
      <BusinessEntryEditor
        editor={data.businessEditor}
        onPreview={data.setPreviewImage}
      />
      <ImagePreviewDialog
        image={data.previewImage}
        onChange={data.setPreviewImage}
      />
    </div>
  );
}

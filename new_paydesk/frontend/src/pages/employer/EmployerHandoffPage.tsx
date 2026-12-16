import { SalaryImpact } from "@/components/handoff/SalaryTransfer";
import { useMemo, useState } from "react";
import type { HandoffShiftBundle } from "@/api/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/EmptyState";
import { BusinessEntryEditor } from "@/components/handoff/BusinessEntryEditor";
import {
  BusinessEntryCard,
  ErrorNotice,
  ImagePreviewDialog,
  ImageThumbnail,
  ImageUpload,
  ProofReadCard,
  ReviewBadge,
  WindowCards,
} from "@/components/handoff/HandoffDetails";
import { useEmployerHandoffData } from "@/features/handoff/useEmployerHandoffData";
import { PROOF_PHASE_META } from "@/features/handoff/handoffMeta";
import {
  SHIFT_META,
  addDaysYmd,
  formatBeijingHHmm,
  formatCents,
  getWeekMondayYmd,
  listDateRangeYmd,
} from "@/lib/format";
import "@/styles/employer-ops.css";

type HandoffData = ReturnType<typeof useEmployerHandoffData>;
const icons = import.meta.env.BASE_URL + "figma/employer-ops/";

function WeekBar({ data }: { data: HandoffData }) {
  const monday = getWeekMondayYmd(data.date);
  const sunday = addDaysYmd(monday, 6);
  const days = listDateRangeYmd(monday, sunday, 7);
  return (
    <div className="pd-hand-week">
      <div>
        <button aria-label="上一周" onClick={() => data.setDate(addDaysYmd(data.date, -7))}>
          <img className="rotate-180" width="16" src={icons + "arrow.svg"} alt="" />
        </button>
        <label>
          {monday.replace(/-/g, ".")}–{sunday.replace(/-/g, ".")}
          <input
            type="date"
            aria-label="选择日期"
            value={data.date}
            onClick={(e) => e.currentTarget.showPicker?.()}
            onChange={(e) => {
              if (e.target.value) data.setDate(e.target.value);
            }}
          />
        </label>
        <button aria-label="下一周" onClick={() => data.setDate(addDaysYmd(data.date, 7))}>
          <img width="16" src={icons + "arrow.svg"} alt="" />
        </button>
        {!days.includes(data.todayBeijing) && (
          <button className="pd-ops-link" onClick={() => data.setDate("")}>
            今天
          </button>
        )}
      </div>
      {days.map((day, index) => (
        <button key={day} aria-pressed={day === data.date} onClick={() => data.setDate(day)}>
          <span>
            周{"一二三四五六日"[index]}
            {day === data.todayBeijing && " · 今天"}
          </span>
          <strong>{day.slice(-2)}</strong>
        </button>
      ))}
    </div>
  );
}

function ShiftDetail({
  data,
  bundle,
  shopId,
}: {
  data: HandoffData;
  bundle: HandoffShiftBundle;
  shopId: string;
}) {
  const [detail, setDetail] = useState<"proof" | { entryId: string } | null>(null);
  const { shift } = bundle;
  const shop = shift.shopNames[shift.shopIds.indexOf(shopId)] ?? shopId;
  const proofs = bundle.proofs.filter((proof) => proof.shopId === shopId);
  const proofAt = (phase: "start" | "end") => proofs.find((item) => item.phase === phase);
  const checkIn = shift.shopCheckins.find((item) => item.shopId === shopId);
  const end = proofAt("end");
  const confirmed = proofs.length === 2 && proofs.every((p) => p.checkedStatus === "confirmed");
  const entries = bundle.businessEntries.filter((item) => item.shopId === shopId);
  const selected = detail && detail !== "proof" ? entries.find((item) => item.id === detail.entryId) : null;
  const shiftLabel = [shift.employeeName, shop, shift.date, SHIFT_META[shift.slot].label].join(" · ");
  const historical = shift.isHistorical || shift.status === "historical";
  return (
    <div className="pd-hand-content">
      {historical && <small>历史排班 · 仅供查阅</small>}
      {shift.status === "cancelled" && <small>该排班已取消</small>}
      <section className="pd-hand-times">
        <div>
          上班打卡
          <p>
            <strong>{formatBeijingHHmm(checkIn?.enteredAt)}</strong>
            <span data-done={checkIn?.checkedIn}>
              {checkIn?.checkedIn ? "已打卡" : historical ? "无记录" : "未打卡"}
            </span>
          </p>
        </div>
        <div>
          下班凭证
          <p>
            <strong>{formatBeijingHHmm(end?.firstSubmittedAt)}</strong>
            <span data-done={!!end}>{end ? "已提交" : historical ? "无记录" : "未提交"}</span>
          </p>
        </div>
      </section>
      <section>
        <div className="pd-ops-between">
          <h2>
            上下班凭证 <small>{proofs.length} 份</small>
          </h2>
          <small>整组核对</small>
        </div>
        <div className="pd-hand-item">
          <div>
            <p>
              <strong>{shift.employeeName}</strong>上下班凭证
            </p>
            <small>
              {(["start", "end"] as const)
                .map((phase) => {
                  const proof = proofAt(phase);
                  return (
                    (phase === "start" ? "上班 " : "下班 ") +
                    (proof ? formatBeijingHHmm(proof.firstSubmittedAt) + " 提交" : "暂无凭证")
                  );
                })
                .join(" · ")}
            </small>
          </div>
          <button className="pd-ops-link" aria-label="查看上下班凭证详情" onClick={() => setDetail("proof")}>
            查看详情
          </button>
          <span className="pd-ops-status" data-status={confirmed ? "confirmed" : "pending"}>
            {confirmed ? "已确认" : proofs.length < 2 ? "未齐全" : "待核对"}
          </span>
        </div>
      </section>
      <section>
        <div className="pd-ops-between mb-3">
          <h2>
            店内业务 <small>{entries.length} 笔</small>
          </h2>
          {shift.status === "active" && !historical && (
            <button className="pd-ops-link" onClick={() => data.businessEditor.openCreate(shift, shopId)}>
              代录新业务
            </button>
          )}
        </div>
        <div className="pd-ops-between mb-1">
          <small>提交人 / 业务 / 金额</small>
          <small>核对状态</small>
        </div>
        {!entries.length && <p className="pd-muted py-5">本班暂无分类业务</p>}
        {entries.map((entry) => (
          <div key={entry.id} className="pd-hand-item">
            <div>
              <p>
                {entry.type !== "salaryTransfer" && <strong>{entry.submitterName}</strong>}
                {entry.typeLabel}
                {entry.type === "salaryTransfer" ? <SalaryImpact entry={entry} /> : <b>{formatCents(entry.amountCents)}</b>}
              </p>
              <small>
                {formatBeijingHHmm(entry.occurredAt)}
                {entry.type !== "salaryTransfer" && entry.sourceShiftId !== entry.targetShiftId &&
                  " · 计薪归属：" +
                    entry.targetShift.employeeName +
                    " · " +
                    entry.targetShift.date +
                    " " +
                    SHIFT_META[entry.targetShift.slot].label}
                {entry.note && " · " + entry.note}
              </small>
            </div>
            <button
              className="pd-ops-link"
              aria-label={"查看" + entry.typeLabel + "详情"}
              onClick={() => setDetail({ entryId: entry.id })}
            >
              查看详情
            </button>
            <span
              className="pd-ops-status"
              data-status={entry.withdrawnAt ? "withdrawn" : entry.rejectionReason ? "rejected" : entry.checkedStatus}
            >
              {entry.withdrawnAt ? "已撤回" : entry.rejectionReason ? "未通过" : entry.checkedStatus === "confirmed" ? "已确认" : "待核对"}
            </span>
          </div>
        ))}
      </section>
      <Dialog
        open={detail === "proof" || Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent className="pd-ops-dialog pd-hand-dialog">
          <DialogTitle>{detail === "proof" ? "上下班凭证详情" : selected?.typeLabel + "详情"}</DialogTitle>
          <DialogDescription>{shiftLabel}</DialogDescription>
          {detail === "proof" && (
            <div className="pd-hand-proofs">
              {(["start", "end"] as const).map((phase) => {
                const proof = proofAt(phase);
                return proof ? (
                  <ProofReadCard
                    key={phase}
                    proof={proof}
                    onPreview={data.setPreviewImage}
                    action={
                      proof.canEdit && (
                        <Button variant="outline" onClick={() => data.openProofRevision(proof, shiftLabel)}>
                          修订凭证
                        </Button>
                      )
                    }
                  />
                ) : (
                  <article key={phase}>
                    <h4>{PROOF_PHASE_META[phase].shortLabel}</h4>
                    <p className="pd-muted mt-3">{historical ? "暂无凭证" : "待当班员工首次提交"}</p>
                  </article>
                );
              })}
            </div>
          )}
          {selected && (
            <BusinessEntryCard
              entry={selected}
              contextShiftId={shift.id}
              onPreview={data.setPreviewImage}
              manager
              onEdit={selected.canEdit ? () => data.businessEditor.openEdit(selected, shift) : undefined}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HandoffRecords({ data }: { data: HandoffData }) {
  const [selection, setSelection] = useState<{ shopId: string; shiftId: string }>();
  const [expanded, setExpanded] = useState<string[]>();
  const shops = useMemo(() => {
    const grouped = new Map<string, { id: string; name: string; shifts: HandoffShiftBundle[] }>();
    for (const bundle of data.bundles) {
      bundle.shift.shopIds.forEach((id, index) => {
        const shop = grouped.get(id) ?? {
          id,
          name: bundle.shift.shopNames[index] ?? id,
          shifts: [] as HandoffShiftBundle[],
        };
        shop.shifts.push(bundle);
        grouped.set(id, shop);
      });
    }
    return Array.from(grouped.values()).map((shop) => ({
      ...shop,
      shifts: shop.shifts.sort((a, b) => SHIFT_META[a.shift.slot].order - SHIFT_META[b.shift.slot].order),
    }));
  }, [data.bundles]);
  const shop = shops.find((item) => item.id === selection?.shopId) ?? shops[0];
  const bundle = shop?.shifts.find((item) => item.shift.id === selection?.shiftId) ?? shop?.shifts[0];
  const open = expanded ?? shops.slice(0, 1).map((item) => item.id);
  return (
    <>
      {!shop || !bundle ? (
        <EmptyState title="该日期暂无交接班次" description="请切换日期查看其他记录。" />
      ) : (
        <div className="pd-hand-layout">
          <aside aria-label="当班门店">
            {shops.map((item) => {
              const visible = open.includes(item.id);
              return (
                <section key={item.id}>
                  <button
                    className="pd-hand-shop"
                    aria-expanded={visible}
                    onClick={() =>
                      setExpanded(visible ? open.filter((id) => id !== item.id) : [...open, item.id])
                    }
                  >
                    <img src={icons + (visible ? "down.svg" : "arrow.svg")} width="16" alt="" />
                    <img src={icons + "shop.svg"} width="16" alt="" />
                    {item.name}
                  </button>
                  {visible &&
                    item.shifts.map(({ shift }) => (
                      <button
                        className="pd-hand-shift"
                        key={shift.id}
                        aria-pressed={shop.id === item.id && bundle.shift.id === shift.id}
                        onClick={() => setSelection({ shopId: item.id, shiftId: shift.id })}
                      >
                        <span>
                          {SHIFT_META[shift.slot].label}
                          <small>{SHIFT_META[shift.slot].timeRange}</small>
                        </span>
                        <b>{shift.employeeName}</b>
                      </button>
                    ))}
                </section>
              );
            })}
          </aside>
          <ShiftDetail key={shop.id + ":" + bundle.shift.id} data={data} shopId={shop.id} bundle={bundle} />
        </div>
      )}
      {data.windowShops.length > 0 && (
        <details className="pd-panel">
          <summary className="cursor-pointer">查看各店最近打卡顺序</summary>
          <WindowCards shops={data.windowShops} manager />
        </details>
      )}
    </>
  );
}

export function EmployerHandoffPage() {
  const data = useEmployerHandoffData();
  const draft = data.proofRevisionDraft;
  const revisionLocked =
    data.isSavingProofRevision || data.isUploadingProofImg || Boolean(data.proofRevisionRetryError);
  return (
    <div className="pd-ops">
      <WeekBar data={data} />
      <ErrorNotice error={data.error} retry={() => void data.refetch()} />
      {data.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        !data.error && <HandoffRecords key={data.date} data={data} />
      )}
      <Sheet open={data.proofEditorOpen} onOpenChange={data.setProofEditorOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>修订凭证</SheetTitle>
            <SheetDescription>仅修订员工已提交的凭证。修订将使已核对状态回退为待核对。</SheetDescription>
          </SheetHeader>
          {draft && (
            <form
              className="flex min-w-0 flex-1 flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void data.submitProofRevision();
              }}
            >
              <div className="space-y-2">
                <p className="break-words text-sm tabular-nums">{draft.shiftLabel}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    {draft.shopName} · {PROOF_PHASE_META[draft.phase].shortLabel}
                  </span>
                  <ReviewBadge status={draft.checkedStatus} />
                  <span className="text-xs text-slate-500 tabular-nums">v{draft.version}</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label>主图（必传）</Label>
                {draft.mainFileId && (
                  <ImageThumbnail
                    fileId={draft.mainFileId}
                    kind="proof"
                    title={`${draft.shopName}修订主图`}
                    onPreview={data.setPreviewImage}
                    disabled={revisionLocked}
                    onRemove={() =>
                      data.patchProofRevision({
                        mainFileId: "",
                      })
                    }
                  />
                )}
                <ImageUpload
                  label="替换凭证主图"
                  disabled={revisionLocked}
                  onFile={(file) => {
                    void data.uploadRevisionProofImage("main", file);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label>
                  补充图（最多 <span className="tabular-nums">3</span> 张）
                </Label>
                <div className="flex flex-wrap gap-2">
                  {draft.extraFileIds.map((id, index) => (
                    <ImageThumbnail
                      key={id}
                      fileId={id}
                      kind="proof"
                      title={`${draft.shopName}修订补充图${index + 1}`}
                      onPreview={data.setPreviewImage}
                      disabled={revisionLocked}
                      onRemove={() => data.removeRevisionExtraImage(id)}
                    />
                  ))}
                </div>
                <ImageUpload
                  label="上传凭证补充图"
                  disabled={revisionLocked || draft.extraFileIds.length >= 3}
                  onFile={(file) => {
                    void data.uploadRevisionProofImage("extra", file);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="revision-note">凭证备注</Label>
                <Textarea
                  id="revision-note"
                  value={draft.note}
                  maxLength={2000}
                  disabled={revisionLocked}
                  onChange={(e) =>
                    data.patchProofRevision({
                      note: e.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="revision-reason">修订原因</Label>
                <Textarea
                  id="revision-reason"
                  value={draft.reason}
                  maxLength={500}
                  disabled={revisionLocked}
                  placeholder="必填，1–500 字"
                  onChange={(e) =>
                    data.patchProofRevision({
                      reason: e.target.value,
                    })
                  }
                />
              </div>
              <ErrorNotice error={data.proofRevisionError ?? data.proofRevisionRetryError} />
              {data.proofRevisionRetryError && (
                <p className="text-xs text-amber-700">本次修订结果尚未确认，请重试保存。</p>
              )}
              <SheetFooter>
                <Button
                  type="button"
                  size="touch"
                  variant="outline"
                  disabled={revisionLocked}
                  onClick={data.closeProofRevision}
                >
                  取消
                </Button>
                <Button
                  type="submit"
                  size="touch"
                  disabled={data.isSavingProofRevision || data.isUploadingProofImg}
                >
                  {data.isSavingProofRevision
                    ? "正在保存…"
                    : data.proofRevisionRetryError
                      ? "重试保存修订"
                      : "保存凭证修订"}
                </Button>
              </SheetFooter>
            </form>
          )}
        </SheetContent>
      </Sheet>
      <BusinessEntryEditor editor={data.businessEditor} onPreview={data.setPreviewImage} />
      <ImagePreviewDialog image={data.previewImage} onChange={data.setPreviewImage} />
    </div>
  );
}

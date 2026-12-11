import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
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
  RecordFilters,
  ReviewBadge,
  ShiftHeading,
  WindowCards
} from "@/components/handoff/HandoffDetails";
import { useEmployerHandoffData } from "@/features/handoff/useEmployerHandoffData";
import { PROOF_PHASE_META } from "@/features/handoff/handoffMeta";
import { SHIFT_META } from "@/lib/format";

export function EmployerHandoffPage() {
  const data = useEmployerHandoffData();
  const draft = data.proofRevisionDraft;
  const revisionLocked = data.isSavingProofRevision || data.isUploadingProofImg || Boolean(data.proofRevisionRetryError);
  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-xl font-semibold text-slate-900">全店交接查阅与修订</h1>
        <p className="mt-1 text-sm text-slate-500">对照上下班凭证，查阅业务双归属和完整修订记录。</p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>交接记录筛选</CardTitle>
          <CardDescription>按北京时间日期与门店查阅；下方窗口反映各店当前实际打卡顺序。</CardDescription>
        </CardHeader>
        <CardContent>
          <RecordFilters
            date={data.date}
            onDate={data.setDate}
            onPrevious={() => data.shiftDateBy(-1)}
            onToday={data.jumpToToday}
            onNext={() => data.shiftDateBy(1)}
            shopId={data.shopId}
            onShop={data.setShopId}
            shops={data.shops}
            mobileOpen={data.mobileFilterOpen}
            onMobileOpen={data.setMobileFilterOpen}
          />
        </CardContent>
      </Card>
      <WindowCards shops={data.windowShops} manager />
      <ErrorNotice error={data.error} retry={() => {
        void data.refetch();
      }} />
      {data.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !data.bundles.length ? (
        <EmptyState title="该日期暂无交接班次" description="请切换日期或门店查看其他记录。" />
      ) : data.bundles.map(bundle => (
        <Card key={bundle.shift.id} className="min-w-0">
          <CardHeader>
            <ShiftHeading shift={bundle.shift} />
          </CardHeader>
          <CardContent className="min-w-0 space-y-6">
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">上下班凭证对照</h2>
              {bundle.shift.shopIds.map((shopId, index) => (
                <div key={shopId} className="min-w-0 space-y-3 rounded-lg bg-slate-50 p-3">
                  <h3 className="text-sm font-semibold">
                    {bundle.shift.shopNames[index] ?? shopId}
                  </h3>
                  <div className="grid min-w-0 gap-3 lg:grid-cols-2">
                    {(["start", "end"] as const).map(phase => {
                      const proof = bundle.proofs.find(item => item.shopId === shopId && item.phase === phase);
                      return proof ? (
                        <ProofReadCard
                          key={phase}
                          proof={proof}
                          onPreview={data.setPreviewImage}
                          action={proof.canEdit ? (
                            <Button
                              size="touch"
                              variant="outline"
                              onClick={() => data.openProofRevision(proof, `${bundle.shift.employeeName} · ${bundle.shift.date} · ${SHIFT_META[bundle.shift.slot].label}`)}
                            >修订凭证</Button>
                          ) : undefined}
                        />
                      ) : (
                        <div
                          key={phase}
                          className="min-w-0 rounded-lg border border-dashed border-slate-200 bg-white p-4"
                        >
                          <h4 className="text-sm font-semibold">
                            {PROOF_PHASE_META[phase].shortLabel}
                          </h4>
                          <p className="mt-3 text-sm text-slate-500">待当班员工首次提交</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
            <section className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">分类业务与计薪归属</h2>
                {bundle.shift.status === "active" && !bundle.shift.isHistorical && (
                  <Button
                    size="touch"
                    onClick={() => data.businessEditor.openCreate(bundle.shift, data.shopId === "all" ? undefined : data.shopId)}
                  ><Plus />代录新业务</Button>
                )}
              </div>
              {bundle.businessEntries.length ? (
                <div className="grid min-w-0 gap-4 xl:grid-cols-2">
                  {bundle.businessEntries.map(entry => (
                    <BusinessEntryCard
                      key={entry.id}
                      entry={entry}
                      contextShiftId={bundle.shift.id}
                      onPreview={data.setPreviewImage}
                      manager
                      onEdit={entry.canEdit ? () => data.businessEditor.openEdit(entry, bundle.shift) : undefined}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState title="本班暂无分类业务" description="有效排班可代录六类业务，并指定计薪归属班次。" className="py-6" />
              )}
            </section>
          </CardContent>
        </Card>
      ))}
      <Sheet open={data.proofEditorOpen} onOpenChange={data.setProofEditorOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>修订凭证</SheetTitle>
            <SheetDescription>仅修订员工已提交的凭证。修订将使已核对状态回退为待核对。</SheetDescription>
          </SheetHeader>
          {draft && (
            <form
              className="flex min-w-0 flex-1 flex-col gap-4"
              onSubmit={event => {
                event.preventDefault();
                void data.submitProofRevision();
              }}
            >
              <div className="space-y-2">
                <p className="break-words text-sm tabular-nums">
                  {draft.shiftLabel}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{draft.shopName} · {PROOF_PHASE_META[draft.phase].shortLabel}</span>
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
                    onRemove={() => data.patchProofRevision({
                      mainFileId: ""
                    })}
                  />
                )}
                <ImageUpload
                  label="替换凭证主图"
                  disabled={revisionLocked}
                  onFile={file => {
                    void data.uploadRevisionProofImage("main", file);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label>补充图（最多 <span className="tabular-nums">3</span> 张）</Label>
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
                  onFile={file => {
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
                  onChange={e => data.patchProofRevision({
                    note: e.target.value
                  })}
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
                  onChange={e => data.patchProofRevision({
                    reason: e.target.value
                  })}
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
                >取消</Button>
                <Button
                  type="submit"
                  size="touch"
                  disabled={data.isSavingProofRevision || data.isUploadingProofImg}
                >
                  {data.isSavingProofRevision ? "正在保存…" : data.proofRevisionRetryError ? "重试保存修订" : "保存凭证修订"}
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

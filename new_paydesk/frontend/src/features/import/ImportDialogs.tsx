import { useState } from "react";
import { Download } from "lucide-react";
import { AdminDialog, AdminIcon, AdminSteps } from "@/features/admin/AdminUI";
import { Field, Choice, NoteField, MutationNotice } from "@/components/pay/PayShared";
import { FinanceWarnings, HistoricalNote } from "@/components/finance/FinanceShared";
import { LegacyModuleEditor } from "@/components/finance/LegacyModuleEditor";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { MoneyText } from "@/components/shared/MoneyText";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { SHIFT_META, SHIFT_ORDER, formatBeijingDateTime } from "@/lib/format";
import type { ShiftKey } from "@/api/types";
import type { useEmployerImportData } from "./useEmployerImportData";

type ImportData = ReturnType<typeof useEmployerImportData>;
export type ImportPanel = "upload" | "batch" | "download";
const steps = ["上传体检", "关联档案", "处理冲突", "确认导入"];

function Receipt({ d }: { d: ImportData }) {
  if (!d.result) return null;
  return (
    <div className="grid gap-4">
      <p className="text-sm tabular-nums">
        新增 {d.result.importedCount} · 修订 {d.result.revisedCount} · 跳过 {d.result.skippedCount}
        {d.result.duplicate ? " · 本次为重复导入，未重复记账" : ""}
      </p>
      <FinanceWarnings warnings={d.result.warnings} />
      {!!d.accountsWithPasswords.length && (
        <>
          <p className="text-sm text-amber-800">以下新建账号初始密码仅本次展示，请妥善保存并交本人修改。</p>
          <div className="flex flex-wrap gap-2">
            <Button size="touch" variant="outline" onClick={() => d.setShowPasswords(!d.showPasswords)}>
              {d.showPasswords ? "隐藏密码" : "显示初始密码"}
            </Button>
            <Button size="touch" variant="outline" onClick={d.downloadAccounts}>
              <Download />
              下载账号清单
            </Button>
          </div>
          <div className="space-y-2">
            {d.accountsWithPasswords.map((account) => (
              <p key={account.userId} className="break-all rounded-md bg-slate-50 p-2 text-sm">
                {account.name}：
                <span className="font-mono">{d.showPasswords ? account.initialPassword : "••••••••"}</span>
              </p>
            ))}
          </div>
        </>
      )}
      {!!d.accountsNeedingReset.length && (
        <div role="status" className="space-y-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          <p>以下账号已创建，本次回执不含初始密码。请到人员管理重置密码。</p>
          {d.accountsNeedingReset.map((account) => (
            <p key={account.userId} className="break-words">
              {account.name} · 已创建，需重置密码
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function BatchDetails({ d, download }: { d: ImportData; download: boolean }) {
  const p = d.preview;
  if (!p) return null;
  const b = p.batch;
  return (
    <>
      <div className="pda-summary flex items-center gap-3">
        <AdminIcon name="json-detail" />
        <strong>{b.name}</strong>
        <span className="ml-auto">{b.sourceKind === "manual" ? "手工来源" : "v" + b.sourceVersion}</span>
      </div>
      {download ? (
        <p>原档可能包含人员资料、工资和经营数据，请妥善保管。</p>
      ) : (
        <>
          <dl className="pda-facts">
            <div>
              <dt>门店 / 员工</dt>
              <dd>
                {b.counts.shops} 家 / {b.counts.employees} 人
              </dd>
            </div>
            <div>
              <dt>班次输入</dt>
              <dd>
                {b.counts.shifts} 条 · {b.shiftRange.firstDate ?? "无"} – {b.shiftRange.lastDate ?? "无"}
              </dd>
            </div>
            <div>
              <dt>日流水</dt>
              <dd>
                {b.counts.daily} 条 · {b.dailyRange.firstDate ?? "无"} – {b.dailyRange.lastDate ?? "无"}
              </dd>
            </div>
            <div>
              <dt>奖惩 / 其他收支 / 公式</dt>
              <dd>
                {b.counts.adjustments} / {b.counts.expenses} / {b.counts.formulas}
              </dd>
            </div>
          </dl>
          <FinanceWarnings warnings={b.warnings} />
          {d.reconciliation.error ? (
            <ErrorNotice error={d.reconciliation.error} retry={() => void d.reconciliation.refetch()} />
          ) : d.reconciliation.isLoading ? (
            <Skeleton className="h-16" />
          ) : (
            <div className="pda-summary">
              <p>
                旧程序对账：
                {d.reconciliation.data?.status === "passed"
                  ? "已通过"
                  : d.reconciliation.data?.status === "failed"
                    ? "存在差异"
                    : "尚未执行"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {d.reconciliation.data?.message ?? "尚无可显示的对账结果"}
              </p>
              {d.reconciliation.data && (
                <p className="mt-1 tabular-nums">
                  逐班 {d.reconciliation.data.comparedShifts} · 人月{" "}
                  {d.reconciliation.data.comparedEmployeeMonths} · 店月{" "}
                  {d.reconciliation.data.comparedShopMonths} · 差异 {d.reconciliation.data.differenceCount}
                </p>
              )}
            </div>
          )}
        </>
      )}
      <details>
        <summary className="cursor-pointer">文件校验信息</summary>
        <p className="break-all">原始字节 SHA-256：{b.rawSha256 ?? "不适用"}</p>
        <p className="break-all">规范化 SHA-256：{b.normalizedSha256}</p>
      </details>
    </>
  );
}

export function ImportDialog({ panel, d, close }: { panel: ImportPanel; d: ImportData; close: () => void }) {
  const [review, setReview] = useState(false);
  const p = d.preview;
  const locked = d.mutation.locked || d.mutation.conflict;
  const download = panel === "download";
  const mapping = Boolean(
    !download && p && p.batch.status !== "committed" && p.batch.sourceKind === "json" && p.canCommit,
  );
  const uploading = panel === "upload" && !p;
  const title = d.result
    ? "导入结果"
    : download
      ? "下载原档"
      : uploading
        ? "上传旧账"
        : mapping
          ? review
            ? "处理冲突"
            : "关联门店与员工"
          : "导入批次详情";

  return (
    <>
      <AdminDialog title={title} open={!d.commitOpen} close={close} locked={d.mutation.locked} variant="import">
        {d.result ? (
          <>
            <Receipt d={d} />
            <DialogFooter>
              <Button onClick={close}>完成</Button>
            </DialogFooter>
          </>
        ) : uploading ? (
          <>
            <AdminSteps labels={steps} current={0} />
            <div className="pda-summary grid gap-3">
              <Label htmlFor="legacy-json-file" className="flex items-center gap-2">
                <AdminIcon name="json-detail" />
                选择 v1～v6 旧版 JSON 原档（最多 4 MiB）
              </Label>
              <Input
                id="legacy-json-file"
                type="file"
                accept=".json,application/json"
                disabled={locked}
                onChange={(e) => d.setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <p className="pd-muted">体检会留存原档，核对关联和冲突后再确认导入。不会自动公布工资或登记付款。</p>
            <DialogFooter>
              <Button variant="outline" disabled={d.mutation.locked} onClick={close}>
                取消
              </Button>
              <Button disabled={!d.file || locked} onClick={d.prepare}>
                {d.mutation.isSubmitting ? "正在处理…" : "上传并预览"}
              </Button>
            </DialogFooter>
          </>
        ) : !p ? (
          <>
            {d.batch.isLoading && <Skeleton className="h-44" />}
            <ErrorNotice error={d.batch.error} retry={() => void d.batch.refetch()} />
          </>
        ) : !mapping ? (
          <>
            <BatchDetails d={d} download={download} />
            <DialogFooter>
              <Button variant="outline" disabled={d.mutation.locked} onClick={close}>
                关闭
              </Button>
              {p.batch.originalAvailable && (
                <Button disabled={locked} onClick={d.downloadOriginal}>
                  下载原档
                </Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <>
            <AdminSteps labels={steps} current={review ? 2 : 1} />
            {review ? (
              <>
                {p.conflicts.length === 0 && <p className="pda-summary">未发现重叠记录。</p>}
                {p.conflicts.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="font-medium">重叠记录处理</h3>
                    {p.conflicts.map((conflict, index) => (
                      <div
                        key={conflict.key}
                        className="min-w-0 rounded-lg border border-amber-200 bg-amber-50 p-3"
                      >
                        <p className="break-words text-sm">{conflict.message}</p>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          {conflict.kind} · {conflict.legacyId}
                        </p>
                        {conflict.type === "revision" ? (
                          <Choice
                            id={`conflict-${index}`}
                            label="处理方式"
                            value={d.conflicts.find((item) => item.key === conflict.key)?.action ?? "skip"}
                            disabled={locked}
                            onChange={(action) =>
                              d.setConflicts((items) =>
                                items.map((item) =>
                                  item.key === conflict.key
                                    ? { ...item, action: action as "skip" | "revise" }
                                    : item,
                                ),
                              )
                            }
                            options={[
                              { value: "skip", label: "保留现有版本，不重复导入" },
                              { value: "revise", label: "明确修订为本次备份内容（留版本）" },
                            ]}
                          />
                        ) : (
                          <p className="mt-2 text-xs">
                            {conflict.type === "unchanged" ? "相同记录自动跳过" : "保留现有记录，不重复记账"}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <NoteField
                  id="import-reason"
                  label="导入 / 修订原因（必填）"
                  value={d.commitReason}
                  onChange={d.setCommitReason}
                  disabled={locked}
                />
                <DialogFooter>
                  <Button variant="outline" disabled={locked} onClick={() => setReview(false)}>
                    上一步
                  </Button>
                  <Button
                    disabled={!p.canCommit || locked || !d.commitReason.trim()}
                    onClick={() => d.setCommitOpen(true)}
                  >
                    检查并确认导入
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <details className="pda-summary">
                  <summary className="cursor-pointer">
                    {p.batch.name} · {p.batch.counts.shops} 家门店 · {p.batch.counts.employees} 名员工
                  </summary>
                  <BatchDetails d={d} download={false} />
                </details>
                <FinanceWarnings warnings={p.batch.warnings} />
                {(["shops", "employees"] as const).map((kind) => (
                  <div key={kind} className="space-y-3">
                    <h3 className="font-medium">{kind === "shops" ? "店铺关联" : "员工账号关联"}</h3>
                    {p[kind].map((candidate, index) => {
                      const mapping = (kind === "shops" ? d.shopMappings : d.employeeMappings)[index];
                      if (!mapping) return null;
                      const targets = kind === "shops" ? d.shops : d.users;
                      return (
                        <div
                          key={candidate.legacyId}
                          className="grid min-w-0 gap-3 rounded-lg border p-3 md:grid-cols-2"
                        >
                          <Choice
                            id={`mapping-${kind}-${index}`}
                            label={`原档：${candidate.name}`}
                            value={mapping.targetId ?? "create"}
                            onChange={(targetId) =>
                              d.updateMapping(kind, index, {
                                targetId: targetId === "create" ? null : targetId,
                              })
                            }
                            disabled={locked}
                            options={[
                              { value: "create", label: kind === "shops" ? "新建店铺" : "新建员工账号" },
                              ...targets.map((item) => ({ value: item.id, label: `关联 ${item.name}` })),
                            ]}
                          />
                          {mapping.targetId === null && (
                            <Field
                              id={`mapping-name-${kind}-${index}`}
                              label="新建名称（重名时可区分）"
                              value={mapping.name ?? candidate.name}
                              onChange={(name) => d.updateMapping(kind, index, { name })}
                              disabled={locked}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
                <DialogFooter>
                  <Button variant="outline" disabled={d.mutation.locked} onClick={close}>
                    稍后核对
                  </Button>
                  <Button disabled={locked} onClick={() => setReview(true)}>
                    下一步
                  </Button>
                </DialogFooter>
              </>
            )}
          </>
        )}
        {d.mutation.error && <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />}
      </AdminDialog>
      <ConfirmActionDialog
        contentClassName="pda-dialog pda-dialog-import"
        open={d.commitOpen}
        onOpenChange={(open) => {
          if (!d.mutation.locked) d.setCommitOpen(open);
        }}
        title="确认导入旧账"
        description={
          <div className="grid gap-4">
            <AdminSteps labels={steps} current={3} />
            <div className="pda-summary">
              <strong>{p?.batch.name}</strong>
              <p>
                新建 {d.shopMappings.filter((m) => !m.targetId).length} 家门店，
                {d.employeeMappings.filter((m) => !m.targetId).length} 名员工
              </p>
              <p>
                发现 {p?.conflicts.length} 条重叠记录，其中{" "}
                {d.conflicts.filter((c) => c.action === "revise").length} 条选择修订。
              </p>
            </div>
            <p>将按已选关联关系新增或修订历史账目，工资公布与付款状态仍为未知。</p>
            <p className="break-words">操作原因：{d.commitReason}</p>
            <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
          </div>
        }
        isSubmitting={d.mutation.locked}
        onConfirm={d.commit}
      />
    </>
  );
}

export function LegacyShiftDialog({ d }: { d: ImportData }) {
  const draft = d.draft;
  const locked = d.mutation.locked || d.mutation.conflict;
  return (
    <>
      <AdminDialog
        variant="import"
        open={!!draft && !d.revisionOpen}
        title={draft?.id ? "修订历史班次" : "手工补录班次"}
        locked={d.mutation.locked}
        close={d.closeDraft}
      >
        {draft && (
          <div className="space-y-4">
            <HistoricalNote />
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Choice
                id="manual-shop"
                label="门店"
                value={draft.shopId}
                disabled={locked || Boolean(draft.id)}
                onChange={(shopId) => d.patchDraft({ shopId })}
                options={d.shops.map((shop) => ({ value: shop.id, label: shop.name }))}
              />
              <Choice
                id="manual-employee"
                label="员工"
                value={draft.employeeId}
                disabled={locked || Boolean(draft.id)}
                onChange={(employeeId) => d.patchDraft({ employeeId })}
                options={d.users
                  .filter((user) => user.role === "employee" || user.id === draft.employeeId)
                  .map((user) => ({ value: user.id, label: user.name }))}
              />
              <Field
                id="manual-date"
                label="日期"
                type="date"
                value={draft.date}
                disabled={locked || Boolean(draft.id)}
                onChange={(date) => d.patchDraft({ date })}
              />
              <Choice
                id="manual-slot"
                label="班次"
                value={draft.slot}
                disabled={locked || Boolean(draft.id)}
                onChange={(slot) => d.patchDraft({ slot: slot as ShiftKey })}
                options={SHIFT_ORDER.map((slot) => ({ value: slot, label: SHIFT_META[slot].label }))}
              />
              <Field
                id="manual-rate"
                label="冻结提成比例（%）"
                value={draft.rate}
                disabled={locked}
                onChange={(rate) => d.patchDraft({ rate })}
              />
              <Field
                id="manual-ad"
                label="本店本班投流（元）"
                value={draft.adSpend}
                disabled={locked}
                onChange={(adSpend) => d.patchDraft({ adSpend })}
              />
            </div>
            <NoteField
              id="manual-formula"
              label="冻结公式表达式"
              value={draft.formulaExpr}
              disabled={locked}
              maxLength={1000}
              onChange={(formulaExpr) => d.patchDraft({ formulaExpr })}
            />
            <div className="pda-modules">
              <LegacyModuleEditor
                modules={draft.modules}
                disabled={locked}
                update={d.updateCell}
                add={d.addCell}
                remove={d.removeCell}
              />
            </div>
            <NoteField
              id="manual-note"
              label="备注"
              value={draft.note}
              disabled={locked}
              maxLength={2000}
              onChange={(note) => d.patchDraft({ note })}
            />
            <NoteField
              id="manual-reason"
              label="补录 / 修订原因（必填）"
              value={draft.reason}
              disabled={locked}
              onChange={(reason) => d.patchDraft({ reason })}
            />
            <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
            <Button size="touch" disabled={locked} onClick={() => d.saveShift()}>
              {d.mutation.isSubmitting ? "正在保存…" : draft.id ? "保存历史修订" : "保存手工补录"}
            </Button>
            {draft.history.length > 0 && (
              <details className="rounded-md border p-3">
                <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-medium">修订版本</summary>
                <div className="space-y-3">
                  {draft.history.map((version) => (
                    <div key={version.version} className="border-t pt-3 text-sm">
                      <p className="tabular-nums">
                        v{version.version} · {version.actorName} · {formatBeijingDateTime(version.createdAt)}
                      </p>
                      <p className="break-words text-slate-600">{version.reason}</p>
                      <MoneyText cents={version.calculatedCents} signed />
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </AdminDialog>
      <ConfirmActionDialog
        contentClassName="pda-dialog pda-dialog-import"
        open={d.revisionOpen}
        onOpenChange={(open) => {
          if (!d.mutation.locked) d.setRevisionOpen(open);
        }}
        title="确认修订历史班次"
        description={
          <>
            <p>将创建新版本并刷新有效历史计算结果；如涉及已公布工资，继续通过补差处理，原单不覆盖。</p>
            <MutationNotice mutation={d.mutation} />
          </>
        }
        isSubmitting={d.mutation.locked}
        onConfirm={() => d.saveShift(true)}
      />
    </>
  );
}

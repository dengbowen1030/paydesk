import { useState } from "react";
import { PageActions } from "@/components/employer/PageActions";
import { useEmployerBackupsData } from "@/features/backups/useEmployerBackupsData";
import { bytes } from "@/features/finance/shared";
import {
  AdminBadge,
  AdminDialog,
  AdminFilter,
  AdminIcon,
  AdminSteps,
  adminDate,
} from "@/features/admin/AdminUI";
import { NoteField, MutationNotice } from "@/components/pay/PayShared";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { EmptyState } from "@/components/shared/EmptyState";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const offsiteLabels = {
  not_configured: "未配置",
  not_synced: "尚未同步",
  running: "正在同步",
  succeeded: "同步成功",
  failed: "同步失败",
};
const jobLabels = { queued: "排队中", running: "备份中", succeeded: "已成功", failed: "失败" };
const restoreSteps = ["选择文件", "预检结果", "确认恢复"];
type Panel = "create" | "restore" | "diagnostics" | "tables" | "job";
type BackupData = ReturnType<typeof useEmployerBackupsData>;

function RestoreDialog({ d, close }: { d: BackupData; close: () => void }) {
  const p = d.preview;
  const locked = d.mutation.locked;
  return (
    <>
      <AdminDialog
        variant="backup"
        title={!p ? "恢复完整备份" : p.canApply ? "恢复包预检" : "恢复包预检未通过"}
        open={!d.restoreOpen}
        close={close}
        locked={locked}
      >
        <AdminSteps labels={restoreSteps} current={p ? 1 : 0} />
        {!p ? (
          <>
            <div className="pda-summary grid gap-2">
              <Label htmlFor="restore-zip" className="flex items-center gap-2">
                <AdminIcon name="archive" />
                完整 ZIP 恢复包
              </Label>
              <Input
                id="restore-zip"
                type="file"
                accept=".zip,application/zip"
                disabled={locked}
                onChange={(e) => d.setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <p className="pd-muted">
              仅支持 PayDesk 完整 ZIP，最大 8 GiB。预检会检查文件和数据，当前账目不会改变。
            </p>
          </>
        ) : (
          <>
            <div className="pda-summary flex items-center gap-3">
              <AdminIcon name={p.canApply ? "validated" : "failed"} />
              <strong>{p.canApply ? "预检通过" : "预检未通过"}</strong>
              <span className="break-all">{d.file?.name}</span>
            </div>
            <dl className="pda-facts">
              <div>
                <dt>可恢复时间点</dt>
                <dd>{adminDate(p.snapshotAt)}</dd>
              </div>
              <div>
                <dt>备份内容</dt>
                <dd>
                  {p.fileCount} 个文件 · {Object.keys(p.tableCounts).length} 张数据表 · {bytes(p.sizeBytes)}
                </dd>
              </div>
            </dl>
            {p.findings.map((f, i) => (
              <p key={i} className="break-words">
                {f.message}
              </p>
            ))}
            <p className="pd-muted">
              {p.canApply
                ? "当前数据尚未改变。继续后需再次确认恢复范围并填写操作原因。"
                : "当前数据未改变。请重新选择完整的 ZIP 文件。"}
            </p>
          </>
        )}
        {d.mutation.error && <MutationNotice mutation={d.mutation} />}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={locked}
            onClick={() => (p ? d.setFile(null) : close())}
          >
            {p ? "上一步" : "取消"}
          </Button>
          {p ? (
            <Button
              type="button"
              disabled={!p.canApply || locked || d.query.data?.maintenance}
              onClick={() => d.setRestoreOpen(true)}
            >
              核对恢复范围
            </Button>
          ) : (
            <Button type="button" disabled={!d.file || locked} onClick={d.prepareRestore}>
              {d.mutation.isSubmitting ? "预检中…" : "开始预检"}
            </Button>
          )}
        </DialogFooter>
      </AdminDialog>
      <ConfirmActionDialog
        contentClassName="pda-dialog pda-dialog-backup"
        open={d.restoreOpen}
        onOpenChange={(open) => {
          if (!locked) d.setRestoreOpen(open);
        }}
        title={d.mutation.isSubmitting ? "正在恢复数据" : "确认恢复数据"}
        description={
          <div className="grid gap-4">
            <AdminSteps labels={restoreSteps} current={2} />
            <dl className="pda-facts">
              <div>
                <dt>恢复到</dt>
                <dd>{adminDate(p?.snapshotAt ?? null)}</dd>
              </div>
              <div>
                <dt>影响范围</dt>
                <dd>全部门店和账号</dd>
              </div>
            </dl>
            <p>系统将暂停写入，并用备份替换当前数据。恢复前目录将保留以便回退。所有用户都需要重新登录。</p>
            <MutationNotice mutation={d.mutation} />
          </div>
        }
        destructive
        withReason
        reasonRequired
        reasonLabel="恢复原因（必填）"
        reasonPlaceholder="填写本次恢复的原因"
        maxReasonLength={500}
        confirmLabel="进入维护并恢复"
        cancelLabel="返回核对"
        isSubmitting={locked}
        onConfirm={d.restore}
      />
    </>
  );
}

const columns = ["创建时间", "备份类型", "触发方式", "大小", "文件数", "状态", "操作"];

export function EmployerBackupsPage() {
  const d = useEmployerBackupsData();
  const data = d.query.data;
  const [panel, setPanel] = useState<Panel | null>(null);
  const [filter, setFilter] = useState("all");
  const [jobId, setJobId] = useState("");
  const job = data?.jobs?.find((item) => item.id === jobId);
  const jobs = data?.jobs?.filter((item) => filter === "all" || item.kind === filter) ?? [];
  const locked = d.mutation.locked;
  const diagnostics = d.diagnostics;
  const close = () => {
    if (locked) return;
    setPanel(null);
    d.setFile(null);
    d.setCreatedJob(null);
    d.mutation.clear();
  };
  const showCreate = () => {
    d.setReason("手动备份");
    d.setKind(panel === "job" && job ? job.kind : "full");
    d.setCreatedJob(null);
    d.mutation.clear();
    setPanel("create");
  };
  return (
    <div className="pda">
      <PageActions>
        <Button type="button" disabled={locked || data?.maintenance} onClick={showCreate}>
          创建备份
        </Button>
      </PageActions>
      {d.query.error && <ErrorNotice error={d.query.error} retry={() => void d.query.refetch()} />}
      {d.query.isLoading && <Skeleton className="h-40" />}
      {data?.capacity && data.offsite && (
        <>
          <section className="pd-card pda-box">
            <div className="pda-capacity">
              <div>
                <h3>
                  <AdminIcon name="drive" />
                  磁盘空间
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{bytes(data.capacity.usedBytes)}</strong>
                  <span className="pd-muted">/ {bytes(data.capacity.totalBytes)}</span>
                  <span className="pda-highlight ml-auto">{data.capacity.usedPercent}%</span>
                </div>
                <progress
                  aria-label="磁盘使用率"
                  data-level={data.capacity.level}
                  max={100}
                  value={data.capacity.usedPercent}
                />
              </div>
              <div>
                <h3>
                  <AdminIcon name="history" />
                  可恢复时间点
                </h3>
                <strong>{adminDate(data.recoverableAt)}</strong>
                <p className="pd-muted">
                  {data.lastSuccessAt
                    ? "最近备份成功于 " + adminDate(data.lastSuccessAt, true)
                    : "尚无成功备份"}
                </p>
              </div>
              <div>
                <h3>
                  <AdminIcon name="cloud-off" />
                  异地同步
                </h3>
                <strong>{offsiteLabels[data.offsite.status]}</strong>
                <p className="pd-muted">
                  {!data.offsite.configured
                    ? "当前仅在本地保留备份"
                    : data.offsite.error ||
                      (data.offsite.lastSuccessAt
                        ? "最近同步成功于 " + adminDate(data.offsite.lastSuccessAt, true)
                        : "尚无成功同步")}
                </p>
              </div>
            </div>
            {data.alerts
              .filter((item) => item.level !== "info" && item.code !== "OFFSITE_NOT_CONFIGURED")
              .map((alert) => (
                <p key={alert.code} role="alert" className="mt-3 text-red-700">
                  {alert.message}
                </p>
              ))}
          </section>
          <section className="pd-card pda-box">
            <div className="pda-bar">
              <h2>备份任务</h2>
              <AdminBadge tone={data.maintenance ? "warning" : "success"}>
                {data.maintenance ? "维护中，暂停写入" : "服务正常"}
              </AdminBadge>
              <div className="ml-auto">
                <AdminFilter
                  label="备份类型"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    ["all", "全部"],
                    ["full", "完整备份"],
                    ["snapshot", "数据库快照"],
                  ]}
                />
              </div>
            </div>
            {!jobs.length ? (
              <EmptyState title="尚无备份任务" description="可创建完整备份或数据库快照。" />
            ) : (
              <Table className="pda-table pda-backups" aria-label="备份任务">
                <colgroup>
                  {["17.5%", "18%", "13.3%", "11.8%", "10.9%", "13.5%", "15%"].map((w) => (
                    <col key={w} style={{ width: w }} />
                  ))}
                </colgroup>
                <TableHeader>
                  <TableRow>
                    {columns.map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobs.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell data-label={columns[0]}>{adminDate(item.createdAt, true)}</TableCell>
                      <TableCell data-label={columns[1]}>
                        <strong>{item.kind === "full" ? "完整备份" : "数据库快照"}</strong>
                      </TableCell>
                      <TableCell data-label={columns[2]}>
                        {item.trigger === "scheduled" ? "定时" : "手动"}
                      </TableCell>
                      <TableCell data-label={columns[3]}>
                        {item.status === "succeeded" ? bytes(item.sizeBytes) : "—"}
                      </TableCell>
                      <TableCell data-label={columns[4]}>
                        {item.status === "succeeded" ? item.fileCount : "—"}
                      </TableCell>
                      <TableCell data-label={columns[5]}>
                        <AdminBadge
                          tone={
                            item.status === "succeeded"
                              ? "success"
                              : item.status === "failed"
                                ? "error"
                                : "warning"
                          }
                        >
                          {jobLabels[item.status]}
                        </AdminBadge>
                      </TableCell>
                      <TableCell data-label={columns[6]}>
                        <button
                          className={item.downloadable ? "pda-soft" : "pda-link"}
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            setJobId(item.id);
                            setPanel("job");
                          }}
                        >
                          {item.downloadable ? "下载 ZIP" : item.status === "failed" ? "查看原因" : "查看详情"}
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <p className="pd-muted mt-4">
              数据库快照保留 {data.snapshotRetentionDays} 天，完整备份只保留最近 {data.fullArchiveLimit} 份。
            </p>
          </section>
        </>
      )}
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <section className="pd-card pda-box">
          <div className="pda-bar">
            <span className="pda-icon">
              <AdminIcon name="restore" />
            </span>
            <h2>恢复数据</h2>
            <Button
              type="button"
              className="ml-auto"
              variant="outline"
              disabled={locked || data?.maintenance}
              onClick={() => setPanel("restore")}
            >
              上传 ZIP 预检
            </Button>
          </div>
          <p className="pd-muted">先校验完整恢复包，确认后进入维护状态并切换数据。</p>
        </section>
        <section className="pd-card pda-box">
          <div className="pda-bar">
            <span className="pda-icon">
              <AdminIcon name="activity" />
            </span>
            <h2>完整性诊断</h2>
            <button
              className="pda-soft ml-auto"
              type="button"
              disabled={locked}
              onClick={() => {
                setPanel("diagnostics");
                d.diagnose();
              }}
            >
              运行诊断
            </button>
          </div>
          <p className="pd-muted">只检查数据库关联、文件和历史来源，不修改账目。</p>
        </section>
      </div>

      {panel === "restore" && <RestoreDialog d={d} close={close} />}
      <AdminDialog
        variant="backup"
        title={d.createdJob ? "备份任务已创建" : "创建备份"}
        open={panel === "create"}
        close={close}
        locked={locked}
      >
        {d.createdJob ? (
          <>
            <dl className="pda-facts">
              <div>
                <dt>触发方式</dt>
                <dd>{d.createdJob.trigger === "manual" ? "手动" : "定时"}</dd>
              </div>
              <div>
                <dt>任务状态</dt>
                <dd>{jobLabels[d.createdJob.status]}</dd>
              </div>
            </dl>
            <p>任务完成后会更新列表。仅保留最近一份可供下载的完整备份。</p>
            <DialogFooter>
              <Button type="button" disabled={locked} onClick={close}>
                返回任务列表
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="pda-actions grid grid-cols-2 gap-3">
              {(["full", "snapshot"] as const).map((kind) => (
                <Button
                  key={kind}
                  variant="outline"
                  disabled={locked}
                  aria-pressed={d.kind === kind}
                  onClick={() => d.setKind(kind)}
                >
                  {kind === "full" ? "完整备份" : "数据库快照"}
                </Button>
              ))}
            </div>
            <div className="pda-summary flex items-center gap-3">
              <AdminIcon name={d.kind === "full" ? "archive" : "database"} />
              {d.kind === "full"
                ? "完整恢复包 · ZIP，包含数据库、图片、导入原档和校验清单。"
                : "数据库快照与引用清单，需配合清单中的图片和原档恢复。"}
            </div>
            <NoteField
              id="backup-reason"
              label="备份原因（必填）"
              value={d.reason}
              onChange={d.setReason}
              disabled={locked}
            />
            <p className="pd-muted">任务在后台运行，可在备份任务列表中查看进度。</p>
            {d.mutation.error && <MutationNotice mutation={d.mutation} />}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={locked} onClick={close}>
                取消
              </Button>
              <Button type="button" disabled={locked || data?.maintenance} onClick={d.create}>
                创建备份
              </Button>
            </DialogFooter>
          </>
        )}
      </AdminDialog>
      <AdminDialog
        variant="backup"
        open={panel === "job"}
        locked={locked}
        close={close}
        title={
          job?.downloadable
            ? "下载完整备份"
            : job?.status === "failed"
              ? "备份失败"
              : job?.kind === "snapshot"
                ? "数据库快照"
                : "备份详情"
        }
      >
        {job ? (
          <>
            <div className="pda-summary flex items-center gap-3">
              <AdminIcon
                name={job.status === "failed" ? "failed" : job.kind === "full" ? "archive" : "database"}
              />
              {job.kind === "full" ? "完整备份" : "数据库快照"} · {jobLabels[job.status]} ·{" "}
              {adminDate(job.createdAt)}
            </div>
            <dl className="pda-facts">
              <div>
                <dt>大小</dt>
                <dd>{bytes(job.sizeBytes)}</dd>
              </div>
              <div>
                <dt>文件数</dt>
                <dd>{job.fileCount}</dd>
              </div>
              <div>
                <dt>异地同步</dt>
                <dd>{offsiteLabels[job.offsiteStatus]}</dd>
              </div>
            </dl>
            <p>
              {job.error ||
                (job.downloadable
                  ? "包含数据库、图片、导入原档和校验清单，下载后请妥善保管。"
                  : "此任务暂无完整 ZIP 可供下载。")}
            </p>
            {d.mutation.error && <MutationNotice mutation={d.mutation} />}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={locked} onClick={close}>
                关闭
              </Button>
              {job.downloadable && (
                <Button type="button" disabled={locked} onClick={() => d.download(job)}>
                  下载 ZIP
                </Button>
              )}
              {job.status === "failed" && (
                <Button type="button" disabled={locked || data?.maintenance} onClick={showCreate}>
                  重新创建
                </Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <p>此任务已不在最近的备份记录中。</p>
        )}
      </AdminDialog>
      <AdminDialog
        variant="backup"
        open={panel === "diagnostics" || panel === "tables"}
        locked={locked}
        close={close}
        title={panel === "tables" ? "数据表行数" : "完整性诊断"}
      >
        {d.mutation.error && <MutationNotice mutation={d.mutation} />}
        {d.mutation.isSubmitting && <p role="status">正在执行只读诊断…</p>}
        {diagnostics &&
          (panel === "tables" ? (
            <dl className="pda-facts">
              {Object.entries(diagnostics.tableCounts).map(([table, count]) => (
                <div key={table}>
                  <dt>{table}</dt>
                  <dd>{count}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <>
              <dl className="pda-facts">
                <div>
                  <dt>检查时间</dt>
                  <dd>{adminDate(diagnostics.checkedAt)}</dd>
                </div>
                <div>
                  <dt>引用文件</dt>
                  <dd>{diagnostics.fileCount} 个</dd>
                </div>
                <div>
                  <dt>检查结果</dt>
                  <dd>{diagnostics.ok ? "诊断通过" : "发现问题"}</dd>
                </div>
                <div>
                  <dt>异地备份</dt>
                  <dd>{data?.offsite ? offsiteLabels[data.offsite.status] : "—"}</dd>
                </div>
              </dl>
              {diagnostics.findings.map((finding, i) => (
                <p key={i} className="break-words">
                  {finding.message}
                  {finding.count ? `（${finding.count}）` : ""}
                </p>
              ))}
              <p className="pd-muted">只读检查已结束，未更改任何业务记录。</p>
            </>
          ))}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={locked}>
            关闭
          </Button>
          {diagnostics && (
            <Button type="button" onClick={() => setPanel(panel === "tables" ? "diagnostics" : "tables")}>
              {panel === "tables" ? "返回诊断" : "查看表行数"}
            </Button>
          )}
        </DialogFooter>
      </AdminDialog>
    </div>
  );
}

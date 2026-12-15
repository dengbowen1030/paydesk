import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { m5Api, type M5 } from "@/api/m5";
import { PageActions } from "@/components/employer/PageActions";
import { Field, Choice, MutationNotice } from "@/components/pay/PayShared";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { EmptyState } from "@/components/shared/EmptyState";
import { MoneyText } from "@/components/shared/MoneyText";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminBadge, AdminIcon } from "@/features/admin/AdminUI";
import { useEmployerImportData } from "@/features/import/useEmployerImportData";
import { ImportDialog, LegacyShiftDialog, type ImportPanel } from "@/features/import/ImportDialogs";
import { getBeijingTodayYmd, SHIFT_META } from "@/lib/format";

function range({ firstDate, lastDate }: M5["LegacyDateRange"]) {
  if (!firstDate || !lastDate) return "—";
  const start = firstDate.slice(0, 4) === lastDate.slice(0, 4) ? 5 : 0;
  return firstDate.slice(start).replaceAll("-", ".") + " – " + lastDate.slice(start).replaceAll("-", ".");
}

function Reconciliation({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ["m5", "reconciliation", id],
    queryFn: () => m5Api.reconciliation(id),
    staleTime: 30_000,
  });
  if (query.error)
    return (
      <button className="pda-link" onClick={() => void query.refetch()}>
        重试对账查询
      </button>
    );
  if (!query.data) return <Skeleton className="h-5 w-14" />;
  if (query.data.status === "passed") return <span className="text-emerald-700">对账通过</span>;
  if (query.data.status === "failed") return <span className="text-amber-700">存在差异</span>;
  return <span className="pd-muted">尚未执行</span>;
}

const batchColumns = ["原档名称", "班次日期", "门店 / 员工", "导入状态", "对账结果", "操作"];
const shiftColumns = ["日期 / 班次", "门店", "员工", "数据来源", "录入状态", "操作"];

export function EmployerImportPage() {
  const d = useEmployerImportData();
  const [panel, setPanel] = useState<ImportPanel | null>(null);
  const [batchOffset, setBatchOffset] = useState(0);
  const locked = d.mutation.locked || d.reading;
  const batches = d.batches.data?.items ?? [];
  const pendingCount = batches.filter((item) => item.status === "prepared").length;
  const sources = new Map(batches.map((batch) => [batch.id, batch.sourceKind]));
  const showPanel = (next: ImportPanel | null, id = "") => {
    if (locked) return;
    d.chooseBatch(id);
    d.setFile(null);
    setPanel(next);
  };
  const reset = () => {
    d.setMonth(getBeijingTodayYmd().slice(0, 7));
    d.setShopId("all");
    d.setEmployeeId("all");
  };

  return (
    <div className="pda">
      <PageActions>
        <Button disabled={locked} onClick={() => showPanel("upload")}>
          上传旧账
        </Button>
      </PageActions>
      {!panel && !d.draft && d.mutation.error && (
        <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
      )}
      <section className="pd-card pda-box">
        <div className="pda-bar">
          <h2>导入批次</h2>
          {pendingCount > 0 && <AdminBadge tone="warning">{pendingCount} 个待确认</AdminBadge>}
          <span className="pd-muted ml-auto">支持旧版 v1–v6 JSON，单个文件不超过 4 MiB</span>
        </div>
        {d.batches.error && <ErrorNotice error={d.batches.error} retry={() => void d.batches.refetch()} />}
        {d.batches.isLoading ? (
          <Skeleton className="h-44" />
        ) : batches.length === 0 ? (
          !d.batches.error && (
            <EmptyState title="暂无导入批次" description="上传旧版 JSON 进行体检，或直接手工补录班次。" />
          )
        ) : (
          <Table className="pda-table pda-batches" aria-label="导入批次">
            <colgroup>
              {["25.4%", "15.3%", "13.7%", "11%", "14.1%", "20.5%"].map((w) => (
                <col key={w} style={{ width: w }} />
              ))}
            </colgroup>
            <TableHeader>
              <TableRow>
                {batchColumns.map((label) => (
                  <TableHead key={label}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.slice(batchOffset, batchOffset + 10).map((b) => (
                <TableRow key={b.id}>
                  <TableCell data-label={batchColumns[0]}>
                    <div className="pda-person">
                      <span className="pda-icon">
                        <AdminIcon name={b.sourceKind === "manual" ? "history" : "json"} />
                      </span>
                      <strong>{b.name}</strong>
                      {b.sourceVersion != null && <small>v{b.sourceVersion}</small>}
                    </div>
                  </TableCell>
                  <TableCell data-label={batchColumns[1]}>{range(b.shiftRange)}</TableCell>
                  <TableCell data-label={batchColumns[2]}>
                    {b.counts.shops} 家 / {b.counts.employees} 人
                  </TableCell>
                  <TableCell data-label={batchColumns[3]}>
                    <AdminBadge
                      tone={
                        b.status === "prepared" ? "warning" : b.status === "committed" ? "success" : "muted"
                      }
                    >
                      {b.status === "prepared" ? "待确认" : b.status === "committed" ? "已导入" : "重复备份"}
                    </AdminBadge>
                  </TableCell>
                  <TableCell data-label={batchColumns[4]}>
                    <Reconciliation id={b.id} />
                  </TableCell>
                  <TableCell data-label={batchColumns[5]}>
                    <div className="pda-actions">
                      <button
                        className={b.status === "prepared" ? "pda-soft" : "pda-link"}
                        disabled={locked}
                        onClick={() => showPanel("batch", b.id)}
                      >
                        {b.status === "prepared" ? "继续核对" : "查看详情"}
                      </button>
                      {b.originalAvailable && (
                        <button
                          className="pda-link"
                          disabled={locked}
                          onClick={() => showPanel("download", b.id)}
                        >
                          下载原档
                        </button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {(batchOffset > 0 || batches.length > 10) && (
          <div className="pda-actions mt-4">
            <Button
              variant="outline"
              disabled={batchOffset === 0}
              onClick={() => setBatchOffset(batchOffset - 10)}
            >
              上一页
            </Button>
            <Button
              variant="outline"
              disabled={batchOffset + 10 >= batches.length}
              onClick={() => setBatchOffset(batchOffset + 10)}
            >
              下一页
            </Button>
          </div>
        )}
      </section>

      <section className="pd-card pda-box">
        <div className="pda-bar pda-history-filters">
          <h2 className="mr-auto">历史班次</h2>
          <Field id="history-month" label="月份" type="month" value={d.month} onChange={d.setMonth} />
          <Choice
            id="history-shop"
            label="门店"
            value={d.shopId}
            onChange={d.setShopId}
            options={[
              { value: "all", label: "全部门店" },
              ...d.shops.map((shop) => ({ value: shop.id, label: shop.name })),
            ]}
          />
          <Choice
            id="history-employee"
            label="员工"
            value={d.employeeId}
            onChange={d.setEmployeeId}
            options={[
              { value: "all", label: "全部员工" },
              ...d.users.map((user) => ({ value: user.id, label: user.name })),
            ]}
          />
          <button className="pda-soft" disabled={locked} onClick={() => void d.openShift()}>
            手工补录
          </button>
        </div>
        {d.shifts.error && <ErrorNotice error={d.shifts.error} retry={() => void d.shifts.refetch()} />}
        {d.shifts.isLoading ? (
          <Skeleton className="h-48" />
        ) : !d.shifts.data?.items.length ? (
          !d.shifts.error && (
            <EmptyState title="该范围没有历史班次" description="可调整月份，或直接手工补录，无需先上传旧档。" />
          )
        ) : (
          <Table className="pda-table pda-history" aria-label="历史班次">
            <colgroup>
              {["21.2%", "15.9%", "14.8%", "16.6%", "15%", "16.5%"].map((w) => (
                <col key={w} style={{ width: w }} />
              ))}
            </colgroup>
            <TableHeader>
              <TableRow>
                {shiftColumns.map((label) => (
                  <TableHead key={label}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.shifts.data.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell data-label={shiftColumns[0]}>
                    <strong className="mr-3">{item.date.slice(5).replace("-", ".")}</strong>
                    {SHIFT_META[item.slot].label}
                    {item.isFuture && <small>未来班次</small>}
                  </TableCell>
                  <TableCell data-label={shiftColumns[1]}>{item.shopName}</TableCell>
                  <TableCell data-label={shiftColumns[2]}>
                    <strong>{item.employeeName}</strong>
                  </TableCell>
                  <TableCell data-label={shiftColumns[3]}>
                    <span className="pd-muted">
                      {sources.get(item.importId) === "manual"
                        ? "手工补录"
                        : sources.get(item.importId) === "json"
                          ? "旧账导入"
                          : "—"}
                    </span>
                  </TableCell>
                  <TableCell data-label={shiftColumns[4]}>
                    <AdminBadge
                      tone={
                        item.inputState === "recorded"
                          ? "success"
                          : item.inputState === "partial"
                            ? "warning"
                            : "muted"
                      }
                    >
                      {item.inputState === "recorded"
                        ? "已录入"
                        : item.inputState === "partial"
                          ? "部分录入"
                          : "空白输入"}
                    </AdminBadge>
                    {item.isFuture && <small>完成状态未知</small>}
                  </TableCell>
                  <TableCell data-label={shiftColumns[5]}>
                    {item.isFuture && (
                      <>
                        <MoneyText cents={item.calculatedCents} signed />
                        <small>上方为旧口径计算值；公布和付款状态未知。</small>
                      </>
                    )}
                    <button className="pda-link" disabled={locked} onClick={() => void d.openShift(item)}>
                      查看与修订
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <div className="pda-bar mt-3">
          <p className="pd-muted">录入状态仅反映旧账内容，历史工资是否公布、是否发放仍未知。</p>
          <button className="pda-link ml-auto" onClick={reset}>
            重置筛选
          </button>
        </div>
        {(d.shifts.data?.total ?? 0) > 50 && d.shifts.data && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm tabular-nums">
              共 {d.shifts.data.total} 条，当前 {d.offset + 1}～{Math.min(d.offset + 50, d.shifts.data.total)}
            </p>
            <div className="flex gap-2">
              <Button
                size="touch"
                variant="outline"
                disabled={d.offset === 0}
                onClick={() => d.setOffset(Math.max(0, d.offset - 50))}
              >
                上一页
              </Button>
              <Button
                size="touch"
                variant="outline"
                disabled={d.offset + 50 >= d.shifts.data.total}
                onClick={() => d.setOffset(d.offset + 50)}
              >
                下一页
              </Button>
            </div>
          </div>
        )}
      </section>
      {panel && <ImportDialog panel={panel} d={d} close={() => showPanel(null)} />}
      {d.draft && <LegacyShiftDialog d={d} />}
    </div>
  );
}

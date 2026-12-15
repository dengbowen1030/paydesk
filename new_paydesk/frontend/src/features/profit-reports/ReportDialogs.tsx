import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m5Api } from "@/api/m5";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { FinanceChart } from "@/components/finance/FinanceChart";
import { HistoricalNote, FinanceWarnings } from "@/components/finance/FinanceShared";
import { Field, NoteField, MutationNotice } from "@/components/pay/PayShared";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cents } from "@/features/finance/shared";
import { beforeWages, money, projected, ratio, type ReportData, type Report } from "./reportValues";

const basis = [
  ["实际营收", "闲鱼流水 ＋ 转账收入 − 退款"],
  ["毛利", "实际营收 − 经营成本"],
  ["流水利润", "毛利 − 经营投流"],
  ["扣薪前经营利润", "流水利润 ＋ 其他收入 − 其他支出 − 月度闲鱼抽成"],
  ["应发工资", "按归属期汇总班次提成 ＋ 奖金 − 扣款"],
  ["净利润", "扣薪前经营利润 − 应发工资"],
  ["经营比率", "毛利、投流、抽成或净利润 ÷ 实际营收，分母为零时留空"],
];

function History({ data }: { data: Report }) {
  const batches = useQuery({ queryKey: ["m5", "imports"], queryFn: m5Api.imports });
  const [id, setId] = useState("");
  const options =
    batches.data?.items.filter((item) => item.sourceKind === "json" && item.status === "committed") ?? [];
  const current = options.find((item) => item.id === id) ?? options[0];
  const results = useQuery({
    queryKey: ["m5", "reconciliation", current?.id],
    queryFn: () => m5Api.reconciliation(current.id),
    enabled: !!current,
  });
  const r = results.data;
  return (
    <>
      {data.totals.legacyCalculatedNetCents != null && (
        <p className="pdr-note">
          本期旧程序计算值　{money(data.totals.legacyCalculatedNetCents)}
          。仅用于同份备份核对，无法证明历史付款状态。
        </p>
      )}
      {batches.isLoading && <Skeleton className="h-32" />}
      {batches.error && <ErrorNotice error={batches.error} retry={() => void batches.refetch()} />}
      {batches.data && !current && <p>暂无已导入的旧版 JSON 批次。</p>}
      {current && (
        <>
          <select aria-label="历史导入批次" value={current.id} onChange={(e) => setId(e.target.value)}>
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <p>
            原档班次范围　{current.shiftRange.firstDate ?? "—"} 至 {current.shiftRange.lastDate ?? "—"}
          </p>
          <div className="pdr-archive">
            {[
              ["门店日账", current.counts.daily],
              ["原始班次", current.counts.shifts],
              ["员工档案", current.counts.employees],
              ["门店档案", current.counts.shops],
              ["公式", current.counts.formulas],
            ].map(([label, count]) => (
              <div key={label}>
                {label}
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          <FinanceWarnings warnings={current.warnings} />
          {results.error && <ErrorNotice error={results.error} retry={() => void results.refetch()} />}
          {results.isLoading && <Skeleton className="h-20" />}
          {r && (
            <>
              {!!r.months?.length && (
                <>
                  <p className="pd-muted">
                    下表按首次导入批次汇总未作废记录的当前版本，体检时的原档数量见上方。
                  </p>
                  <div className="pdr-history-grid">
                    <table>
                      <thead>
                        <tr>
                          {[
                            "月份",
                            "门店日账",
                            "原班次行",
                            "排班",
                            "跨店班次",
                            "奖惩",
                            "其他收支",
                            "月度抽成",
                            "负工资测算",
                          ].map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {r.months.map((row) => (
                          <tr key={row.month}>
                            <td>{row.month}</td>
                            <td data-warning={!row.daily}>{row.daily || "—"}</td>
                            <td>{row.shifts}</td>
                            <td>{row.schedules}</td>
                            <td>{row.crossShopShifts}</td>
                            <td>{row.adjustments}</td>
                            <td>{row.expenses}</td>
                            <td>{row.monthFees}</td>
                            <td data-warning={row.negativeWages > 0}>{row.negativeWages}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {r.months.some((row) => !row.daily) && (
                    <p className="text-amber-800">缺少日账的月份，营收和净利润留空。</p>
                  )}
                  <p>
                    原班次按门店保存。按员工、日期和班次合并后共{" "}
                    {r.months.reduce((sum, row) => sum + row.schedules, 0)} 个排班， 其中{" "}
                    {r.months.reduce((sum, row) => sum + row.crossShopShifts, 0)} 个跨店班次。旧公式负工资测算共{" "}
                    {r.months.reduce((sum, row) => sum + row.negativeWages, 0)} 条。
                  </p>
                </>
              )}
              <h3>
                {r.status === "passed" ? "对账通过" : r.status === "failed" ? "存在差异" : "尚未执行对账"}
              </h3>
              <p>{r.message}</p>
              <p>
                逐班 {r.comparedShifts} · 人月 {r.comparedEmployeeMonths} · 店月 {r.comparedShopMonths} · 差异{" "}
                {r.differenceCount}
              </p>
              {r.details?.map((item, index) => (
                <pre key={index} className="whitespace-pre-wrap break-words text-xs">
                  {JSON.stringify(item, null, 2)}
                </pre>
              ))}
            </>
          )}
          <HistoricalNote />
        </>
      )}
    </>
  );
}

function FeeHistory({ d }: { d: ReportData }) {
  const history = useInfiniteQuery({
    queryKey: ["audit-logs", "finance.month_fee.update"],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      m1Api.listAuditLogs({ action: "finance.month_fee.update", cursor: pageParam ?? undefined, limit: 50 }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const records = history.data?.pages
    .flatMap((page) => page.items)
    .flatMap((log) => {
      const target = d.fees.data?.items.find((i) => i.shopId + "/" + i.month === log.targetId);
      const fee = log.after?.fee;
      if (
        !target ||
        !fee ||
        typeof fee !== "object" ||
        !("amountCents" in fee) ||
        typeof fee.amountCents !== "number"
      )
        return [];
      return [
        <div key={log.id}>
          <dt>{target.shopName}</dt>
          <dd>{log.reason || "—"}</dd>
          <dd>
            {typeof log.before?.amountCents === "number" ? money(log.before.amountCents) : "未录入"} →{" "}
            {money(fee.amountCents)}
          </dd>
        </div>,
      ];
    });
  return (
    <>
      <h3>修改记录</h3>
      {history.error && <ErrorNotice error={history.error} retry={() => void history.refetch()} />}
      {history.data && (!records?.length ? <p>已加载的记录中没有当月抽成修改。</p> : <dl>{records}</dl>)}
      {history.hasNextPage && (
        <Button
          variant="outline"
          disabled={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        >
          加载更多
        </Button>
      )}
    </>
  );
}

function Fees({ d, data }: { d: ReportData; data: Report }) {
  const report = useQuery({
    queryKey: ["m5", "profit", d.month, "month", d.shopId],
    enabled: d.mode === "year",
    queryFn: () =>
      m5Api.profit({ year: Number(d.year), month: d.month, shopId: d.shopId === "all" ? undefined : d.shopId }),
  });
  const shops = d.mode === "year" ? report.data?.shops : data.shops;
  const current = d.fee,
    locked = d.mutation.locked || d.mutation.conflict;
  if (current) {
    const shop = shops?.find((item) => item.shopId === current.item.shopId);
    const matches = shop && shop.monthFeeCents === current.item.amountCents;
    const pre = shop && matches ? beforeWages(shop) : null;
    const net = matches ? (shop?.netProfitCents ?? null) : null;
    let next: number | null = null;
    try {
      next = cents(current.amount);
    } catch {
      /* Incomplete amounts have no projection. */
    }
    return (
      <>
        <p>
          {current.item.shopName} · {current.item.month}　当前抽成 {money(current.item.amountCents)}
        </p>
        {current.item.isHistorical && <HistoricalNote>历史抽成更正会保留版本并更新经营汇总。</HistoricalNote>}
        <Field
          id="fee-amount"
          label="抽成金额（元）"
          value={current.amount}
          onChange={(amount) => d.patchFee({ amount })}
          disabled={locked}
        />
        <NoteField
          id="fee-reason"
          label="修改原因（必填）"
          value={current.reason}
          onChange={(reason) => d.patchFee({ reason })}
          disabled={locked}
        />
        {!matches && <p>请先核对该店账目与当期已录抽成，暂不能试算利润变化。</p>}
        <dl className="pdr-note">
          <div>
            <dt>扣薪前经营利润</dt>
            <dd>
              {money(pre)} → {money(projected(pre, current.item.amountCents, next))}
            </dd>
          </div>
          <div>
            <dt>净利润</dt>
            <dd>
              {money(net)} → {money(projected(net, current.item.amountCents, next))}
            </dd>
          </div>
        </dl>
        <MutationNotice mutation={d.mutation} refresh={() => void d.reloadFee()} />
        <DialogFooter>
          <Button variant="outline" disabled={d.mutation.locked} onClick={d.closeFee}>
            返回抽成明细
          </Button>
          <Button disabled={locked || next == null || !current.reason.trim()} onClick={() => d.saveFee()}>
            保存抽成
          </Button>
        </DialogFooter>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong>{d.month}</strong>
        <strong>本月合计　{money(d.fees.data?.totalCents)}</strong>
      </div>
      {d.mode === "year" && (
        <>
          <p>全年合计　{money(data.totals.monthFeeCents)}　选择月份查看门店明细</p>
          <div className="flex flex-wrap gap-2">
            {data.periods.map((row) => (
              <Button
                key={row.period}
                variant={d.month === row.period ? "default" : "outline"}
                disabled={row.period > d.today}
                onClick={() => d.setMonth(row.period)}
              >
                {row.period.slice(5)} 月 · {money(row.monthFeeCents)}
              </Button>
            ))}
          </div>
        </>
      )}
      {d.fees.error && <ErrorNotice error={d.fees.error} retry={() => void d.fees.refetch()} />}
      {report.error && <ErrorNotice error={report.error} retry={() => void report.refetch()} />}
      {d.fees.isLoading && <Skeleton className="h-24" />}
      {d.fees.data?.items.map((item) => {
        const shop = shops?.find((s) => s.shopId === item.shopId);
        return (
          <div className="pdr-fee" key={item.shopId}>
            <div>
              <strong>{item.shopName}</strong>
              <p>实际营收　{money(shop?.recordedDays ? shop.actualRevenueCents : null)}</p>
            </div>
            <div>
              闲鱼抽成<strong>{money(item.amountCents)}</strong>
            </div>
            <div>
              抽成占比<strong>{ratio(item.amountCents, shop?.actualRevenueCents ?? 0)}</strong>
            </div>
            <Button variant="outline" disabled={locked || item.month > d.today} onClick={() => d.openFee(item)}>
              {item.isHistorical ? "修订历史抽成" : "修改试算"}
            </Button>
          </div>
        );
      })}
      <FeeHistory d={d} />
    </>
  );
}

export type ReportPanel = "历史对账" | "月度门店抽成" | "待补日账" | "计算口径" | "分项图表";
export function ReportDialogs({
  d,
  data,
  panel,
  open,
  inspect,
}: {
  d: ReportData;
  data: Report;
  panel: ReportPanel;
  open: (panel: ReportPanel | null) => void;
  inspect: (shop: string) => void;
}) {
  const title = d.fee ? "修改抽成试算" : panel;
  const close = () => {
    if (!d.mutation.locked) {
      d.closeFee();
      open(null);
    }
  };
  const gaps = d.ledgers.data?.missingDays.filter((entry) => entry.date <= d.today);
  return (
    <>
      <Dialog
        open={!d.historicalConfirm}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent className="pdr-dialog" aria-describedby={undefined} hideCloseButton data-view={title}>
          <DialogHeader className="flex-row items-center justify-between">
            <DialogTitle>{title}</DialogTitle>
            <DialogClose className="pdr-close" disabled={d.mutation.locked}>
              关闭
            </DialogClose>
          </DialogHeader>
          {panel === "历史对账" && <History data={data} />}
          {panel === "月度门店抽成" && <Fees d={d} data={data} />}
          {panel === "待补日账" && (
            <>
              {d.ledgers.isLoading && <Skeleton className="h-24" />}
              {d.ledgers.error && (
                <ErrorNotice error={d.ledgers.error} retry={() => void d.ledgers.refetch()} />
              )}
              {gaps && !gaps.length && <p>本期没有缺失的日账。</p>}
              <div className="max-h-72 overflow-y-auto">
                {gaps?.map((item) => (
                  <div className="pdr-gap" key={item.shopId + item.date}>
                    <strong>{item.shopName}</strong>
                    <span>{item.date}</span>
                    <Button variant="outline" onClick={() => inspect(item.shopId)}>
                      查看门店明细
                    </Button>
                  </div>
                ))}
              </div>
              <p>本期只合计已录金额，补齐日账并完成工资核对后才能计算净利润和净利率。</p>
              <FinanceWarnings warnings={data.warnings} />
            </>
          )}
          {panel === "计算口径" && (
            <>
              <dl>
                {basis.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p>每店每月扣一次抽成，按日查看时归在当月 1 日。租号分成只作参考。</p>
              <p>计薪投流已计入提成公式，发放登记与历史工资测算均不重复扣减。</p>
              <p>缺少日账或工资待核对时，净利润与净利率留空。</p>
              <Button variant="outline" onClick={() => open("分项图表")}>
                查看分项图表
              </Button>
            </>
          )}
          {panel === "分项图表" && (
            <div className="grid min-w-0 gap-4 xl:grid-cols-2">
              <FinanceChart
                title="实际营收趋势"
                type="line"
                labels={data.periods.map((item) => item.period)}
                series={[
                  {
                    name: "实际营收",
                    data: data.periods.map((item) => (item.recordedDays ? item.actualRevenueCents : null)),
                  },
                ]}
              />
              <FinanceChart
                title="净利润趋势"
                type="line"
                labels={data.periods.map((item) => item.period)}
                series={[{ name: "净利润", data: data.periods.map((item) => item.netProfitCents) }]}
              />
              <FinanceChart
                title="经营成本与投流"
                stacked
                labels={data.periods.map((item) => item.period)}
                series={[
                  {
                    name: "成本",
                    data: data.periods.map((item) => (item.recordedDays ? item.costCents : null)),
                  },
                  {
                    name: "投流",
                    data: data.periods.map((item) => (item.recordedDays ? item.adSpendCents : null)),
                  },
                ]}
              />
              <FinanceChart
                title="门店营收与利润"
                labels={data.shops.map((item) => item.shopName ?? "全部门店")}
                series={[
                  {
                    name: "营收",
                    data: data.shops.map((item) => (item.recordedDays ? item.actualRevenueCents : null)),
                  },
                  { name: "净利润", data: data.shops.map((item) => item.netProfitCents) },
                ]}
              />
              <FinanceChart
                title="工资与其他收支"
                labels={data.periods.map((item) => item.period)}
                series={[
                  { name: "应发工资", data: data.periods.map((item) => item.wagesCents) },
                  { name: "其他支出", data: data.periods.map((item) => item.otherExpenseCents) },
                  { name: "其他收入", data: data.periods.map((item) => item.otherIncomeCents) },
                ]}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog
        contentClassName="pda-dialog"
        open={d.historicalConfirm}
        onOpenChange={(value) => {
          if (!d.mutation.locked) d.setHistoricalConfirm(value);
        }}
        title="确认修订历史抽成"
        description={
          <>
            <p>
              {d.fee?.item.shopName} · {d.fee?.item.month} · {d.fee?.amount} 元
            </p>
            <p>将更新有效历史抽成并保留版本，原始 JSON 不变。</p>
            <MutationNotice mutation={d.mutation} refresh={() => void d.reloadFee()} />
          </>
        }
        isSubmitting={d.mutation.locked}
        onConfirm={() => d.saveFee(true)}
      />
    </>
  );
}

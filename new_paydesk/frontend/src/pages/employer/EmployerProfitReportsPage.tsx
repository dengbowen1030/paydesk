import { useState } from "react";
import { useEmployerProfitReportsData } from "@/features/profit-reports/useEmployerProfitReportsData";
import {
  beforeWages,
  combined,
  days,
  money,
  ratio,
  type Report,
  type ReportData,
} from "@/features/profit-reports/reportValues";
import { detailNames, ReportDetails, type Detail } from "@/features/profit-reports/ReportDetails";
import { ReportDialogs, type ReportPanel } from "@/features/profit-reports/ReportDialogs";
import { AdminFilter, AdminIcon } from "@/features/admin/AdminUI";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { FinanceChart } from "@/components/finance/FinanceChart";
import { FinanceWarnings } from "@/components/finance/FinanceShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import "@/styles/employer-report.css";

const trends = ["营收与净利", "成本与投流", "工资与收支"] as const;
type Trend = (typeof trends)[number];
function TrendChart({ data, today, inspect }: { data: Report; today: string; inspect: () => void }) {
  const [trend, setTrend] = useState<Trend>("营收与净利");
  const periods = data.periods.filter((row) => row.period <= today);
  const series =
    trend === "营收与净利"
      ? [
          { name: "实际营收", data: periods.map((p) => (p.recordedDays ? p.actualRevenueCents : null)) },
          { name: "净利润", data: periods.map((p) => p.netProfitCents) },
        ]
      : trend === "成本与投流"
        ? [
            { name: "经营成本", data: periods.map((p) => (p.recordedDays ? p.costCents : null)) },
            { name: "经营投流", data: periods.map((p) => (p.recordedDays ? p.adSpendCents : null)) },
          ]
        : [
            { name: "应发工资", data: periods.map((p) => p.wagesCents) },
            { name: "其他收入", data: periods.map((p) => p.otherIncomeCents) },
            { name: "其他支出", data: periods.map((p) => p.otherExpenseCents) },
          ];
  return (
    <section className="pdr-chart">
      <div className="pdr-head">
        <h2 className="mr-auto">经营趋势</h2>
        {trends.map((item) => (
          <button key={item} aria-pressed={item === trend} onClick={() => setTrend(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="pdr-plot">
        <FinanceChart
          title={trend}
          type={trend === "营收与净利" ? "line" : "bar"}
          labels={periods.map((row) => row.period.slice(-2))}
          series={series}
        />
        <span>元</span>
      </div>
      <div className="pdr-status">
        {data.totals.netProfitCents == null ? (
          <span>数据未齐，暂不形成完整净利润</span>
        ) : (
          <span>已录入 {data.totals.recordedDays} 店日</span>
        )}
        <button onClick={inspect}>{data.totals.missingDays ? "查看缺账" : "查看日账"}</button>
      </div>
    </section>
  );
}

function Dashboard({
  d,
  data,
  open,
  detail,
  setDetail,
}: {
  d: ReportData;
  data: Report;
  open: (panel: ReportPanel) => void;
  detail: Detail;
  setDetail: (item: Detail) => void;
}) {
  const t = data.totals,
    revenue = t.actualRevenueCents;
  const shareCents = d.ledgers.data?.items
    .filter((row) => !row.voided && row.date <= d.today)
    .map((row) => row.shareCents);
  const pending = t.netProfitCents == null;
  const missing = t.missingDays > 0;
  const metric = (value: number) => (t.recordedDays ? money(value) : "—");
  const figures = [
    { title: "实际营收", value: metric(revenue), note: "闲鱼流水＋转账−退款" },
    { title: "毛利", value: metric(t.grossProfitCents), note: "毛利率  " + ratio(t.grossProfitCents, revenue) },
    { title: "流水利润", value: metric(t.ledgerProfitCents), note: "已扣经营成本和投流" },
    {
      title: "应发工资",
      value: money(t.wagesCents),
      note: "工资占营收  " + ratio(t.wagesCents, revenue),
      click: () => setDetail("工资排行"),
    },
    {
      title: "净利润",
      value: pending ? (missing ? "待补账" : "待核对") : money(t.netProfitCents),
      note: missing ? "缺 " + t.missingDays + " 店日流水" : "净利率  " + ratio(t.netProfitCents, revenue),
      click: () => open(pending ? "待补日账" : "计算口径"),
    },
  ];
  const signed = (value: number, minus = true) =>
    value === 0 ? "0" : (value < 0 === minus ? "+ " : "− ") + money(Math.abs(value), false);
  const rows: { title: string; value: string; emphasis?: boolean; percent?: string; click?: () => void }[] = [
    { title: "闲鱼流水", value: metric(t.revenueCents) },
    { title: "转账收入", value: t.recordedDays ? signed(t.transferCents, false) : "—" },
    { title: "退款", value: t.recordedDays ? signed(t.refundCents) : "—" },
    { title: "实际营收", value: metric(revenue), emphasis: true },
    { title: "经营成本", value: t.recordedDays ? signed(t.costCents) : "—" },
    {
      title: "毛利",
      value: metric(t.grossProfitCents),
      emphasis: true,
      percent: ratio(t.grossProfitCents, revenue),
    },
    {
      title: "经营投流",
      value: t.recordedDays ? signed(t.adSpendCents) : "—",
      percent: ratio(t.adSpendCents, revenue),
    },
    { title: "流水利润", value: metric(t.ledgerProfitCents), emphasis: true },
    { title: "其他收入", value: signed(t.otherIncomeCents, false), click: () => setDetail("其他收支") },
    { title: "其他支出", value: signed(t.otherExpenseCents), click: () => setDetail("其他收支") },
    {
      title: "闲鱼抽成",
      value: signed(t.monthFeeCents),
      percent: ratio(t.monthFeeCents, revenue),
      click: () => open("月度门店抽成"),
    },
    { title: "扣薪前经营利润", value: money(beforeWages(t)), emphasis: true },
    {
      title: "应发工资",
      value: signed(t.wagesCents),
      percent: ratio(t.wagesCents, revenue),
      click: () => setDetail("工资排行"),
    },
    {
      title: "净利润",
      value: pending ? "数据未齐" : money(t.netProfitCents),
      emphasis: true,
      percent: ratio(t.netProfitCents, revenue),
      click: () => open(pending ? "待补日账" : "计算口径"),
    },
  ];
  return (
    <>
      <div className="pdr-metrics" data-pending={pending}>
        {figures.map((item) => {
          const body = (
            <>
              {item.title}
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </>
          );
          return item.click ? (
            <button key={item.title} onClick={item.click}>
              {body}
            </button>
          ) : (
            <div key={item.title}>{body}</div>
          );
        })}
      </div>
      <div className="pdr-body">
        <div className="pdr-left">
          <TrendChart data={data} today={d.today} inspect={() => open("待补日账")} />
          <section className="pdr-details">
            <div className="pdr-head">
              {detailNames.map((item) => (
                <button key={item} aria-pressed={detail === item} onClick={() => setDetail(item)}>
                  {item}
                </button>
              ))}
              <button className="pdr-basis" onClick={() => open("计算口径")}>
                计算口径
              </button>
            </div>
            <ReportDetails detail={detail} d={d} data={data} />
          </section>
        </div>
        <section className="pdr-breakdown">
          <div className="pdr-head">
            <h2>利润构成</h2>
            <button className="ml-auto" data-missing={missing} onClick={() => open("待补日账")}>
              {days(t)} 店日
            </button>
          </div>
          <div className="pdr-rows" data-pending={pending}>
            {rows.map((row) => {
              const body = (
                <>
                  {row.title}
                  <small>{row.percent}</small>
                  <span>{row.value}</span>
                </>
              );
              return row.click ? (
                <button key={row.title} data-emphasis={row.emphasis} onClick={row.click}>
                  {body}
                </button>
              ) : (
                <div key={row.title} data-emphasis={row.emphasis}>
                  {body}
                </div>
              );
            })}
          </div>
          <p className="pd-muted mt-4 flex justify-between px-2 text-xs">
            租号分成（参考）<span>{money(shareCents?.length ? combined(...shareCents) : null)}</span>
          </p>
        </section>
      </div>
      {t.legacyCalculatedNetCents != null && (
        <button className="pdr-legacy" onClick={() => open("历史对账")}>
          <span>旧程序计算值（仅同份备份对账）</span>
          <strong>{money(t.legacyCalculatedNetCents)}</strong>
          <span>该值不代表缺失数据已补齐，也不证明历史实际发薪。</span>
        </button>
      )}
      {data.warnings.length > 0 && (
        <details className="pdr-warnings">
          <summary>报表提示（{data.warnings.length}）</summary>
          <FinanceWarnings warnings={data.warnings} />
        </details>
      )}
    </>
  );
}

export function EmployerProfitReportsPage() {
  const d = useEmployerProfitReportsData();
  const [panel, open] = useState<ReportPanel | null>(null);
  const [detail, setDetail] = useState<Detail>("门店对比");
  const data = d.query.data;
  return (
    <div className="pda pdr">
      <div className="pda-bar">
        <AdminFilter
          value={d.mode}
          onChange={d.setMode}
          label="汇总范围"
          options={[
            ["month", "月度"],
            ["year", "年度"],
          ]}
        />
        {d.mode === "month" ? (
          <div className="pdr-month">
            <Input
              aria-label="月份"
              type="month"
              value={d.month}
              min="1900-01"
              max="2100-12"
              onChange={(event) => {
                if (event.target.value && event.target.validity.valid) d.setMonth(event.target.value);
              }}
            />
            <AdminIcon name="chevron" />
          </div>
        ) : (
          <select
            aria-label="年份"
            value={d.year}
            onChange={(event) => d.setMonth(event.target.value + d.month.slice(4))}
          >
            {Array.from({ length: 201 }, (_, i) => (
              <option key={i} value={2100 - i}>
                {2100 - i} 年
              </option>
            ))}
          </select>
        )}
        <div className="pdr-branches" role="group" aria-label="门店">
          <button aria-pressed={d.shopId === "all"} onClick={() => d.setShopId("all")}>
            全部门店
          </button>
          {d.shops.map((item) => (
            <button key={item.id} aria-pressed={d.shopId === item.id} onClick={() => d.setShopId(item.id)}>
              {item.name}
            </button>
          ))}
        </div>
        <Button variant="outline" className="ml-auto" disabled={!data} onClick={() => open("历史对账")}>
          历史对账
        </Button>
        <Button disabled={!data} onClick={() => open("月度门店抽成")}>
          月度门店抽成
        </Button>
      </div>
      {[d.shopsQuery, d.query, d.ledgers].map(
        (q, index) => q.error && <ErrorNotice key={index} error={q.error} retry={() => void q.refetch()} />,
      )}
      {d.query.isLoading && <Skeleton className="h-64" />}
      {data && <Dashboard d={d} data={data} open={open} detail={detail} setDetail={setDetail} />}
      {panel && data && (
        <ReportDialogs
          d={d}
          data={data}
          panel={panel}
          open={open}
          inspect={(shop) => {
            d.setShopId(shop);
            setDetail("经营明细");
            open(null);
          }}
        />
      )}
    </div>
  );
}

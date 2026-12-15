import { useQuery } from "@tanstack/react-query";
import { m5Api } from "@/api/m5";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { Skeleton } from "@/components/ui/skeleton";
import { SHIFT_META, SHIFT_ORDER } from "@/lib/format";
import type { ShiftKey } from "@/api/types";
import { combined, days, money, ratio, type ReportData, type Report } from "./reportValues";

export const detailNames = ["门店对比", "经营明细", "工资排行", "班次分析", "其他收支"] as const;
export type Detail = (typeof detailNames)[number];

function ReportTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  if (!rows.length) return <p className="pd-muted py-8 text-center">当前范围暂无记录</p>;
  return (
    <div className="pdr-scroll" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((value, j) => (
                <td key={headers[j]} data-missing={value.startsWith("待")}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExpenseRows({ d }: { d: ReportData }) {
  const q = useQuery({
    queryKey: ["m5", "expenses", d.mode === "year" ? "" : d.month, d.shopId, false],
    queryFn: () =>
      m5Api.expenses({
        month: d.mode === "month" ? d.month : undefined,
        shopId: d.shopId === "all" ? undefined : d.shopId,
        includeVoided: false,
      }),
  });
  if (q.error) return <ErrorNotice error={q.error} retry={() => void q.refetch()} />;
  if (!q.data) return <Skeleton className="h-28" />;
  const items = q.data.items.filter(
    (item) => !item.voided && item.date.startsWith(d.year) && item.date <= d.today,
  );
  return (
    <>
      <ReportTable
        headers={["日期", "门店", "性质", "分类", "金额"]}
        rows={items.map((item) => [
          item.date.slice(5).replace("-", "/"),
          item.shopName,
          item.nature === "income" ? "其他收入" : "其他支出",
          item.type,
          (item.nature === "income" ? "+ " : "− ") + money(item.amountCents, false),
        ])}
      />
      {d.query.data && (
        <p className="mt-3 flex justify-between font-medium">
          其他收支净额
          <span>
            {money(combined(d.query.data.totals.otherIncomeCents, -d.query.data.totals.otherExpenseCents))}
          </span>
        </p>
      )}
    </>
  );
}

const moduleLabels = [
  ["commuteCents", "上下班差额"],
  ["refundCents", "退款"],
  ["transferCents", "转账"],
  ["commissionCents", "佣金"],
  ["depositCents", "存款"],
  ["costCents", "成本"],
  ["afterSalesCents", "售后"],
] as const;

function ShiftAnalysis({ data }: { data: Report }) {
  const rows = [...(data.shifts ?? [])].sort(
    (a, b) => SHIFT_ORDER.indexOf(a.key as ShiftKey) - SHIFT_ORDER.indexOf(b.key as ShiftKey),
  );
  const ads = rows.map((row) => row.adCents);
  const totalAds =
    ads.length && ads.every((amount): amount is number => amount != null) ? combined(...ads) : null;
  const handoff = data.handoff;
  const total = handoff ? combined(...moduleLabels.map(([key]) => handoff[key])) : null;
  return (
    <>
      <div className="pdr-shifts">
        <section>
          <h3>班次与计薪投流</h3>
          {rows.length ? (
            <>
              {rows.map((row) => (
                <div key={row.key}>
                  <span>{SHIFT_META[row.key as ShiftKey]?.label ?? row.label}</span>
                  <span>
                    {row.shifts} 班{row.pending ? " · " + row.pending + " 待核对" : ""}
                  </span>
                  <strong>{money(row.adCents)}</strong>
                </div>
              ))}
              <div>
                <strong>合计</strong>
                <strong>{rows.reduce((sum, row) => sum + row.shifts, 0)} 班</strong>
                <strong>{money(totalAds)}</strong>
              </div>
            </>
          ) : (
            <p className="pd-muted mt-4">暂无班次统计</p>
          )}
        </section>
        <section>
          <h3>交接班业绩构成</h3>
          {handoff ? (
            moduleLabels.map(([key, label]) => {
              const amount = handoff[key];
              const percent = total && total > 0 ? Math.max(0, Math.min(100, (amount * 100) / total)) : 0;
              return (
                <div key={key}>
                  <span>{label}</span>
                  <span className="pdr-share">
                    <i style={{ width: percent + "%" }} />
                  </span>
                  <span>{ratio(amount, total ?? 0)}</span>
                  <strong>{money(amount, false)}</strong>
                </div>
              );
            })
          ) : (
            <p className="pd-muted mt-4">暂无已核算的交接班数据</p>
          )}
        </section>
      </div>
      <p className="pd-muted mt-2 text-xs">按现系统工资快照汇总，计薪投流不重复扣减。</p>
    </>
  );
}

export function ReportDetails({ d, data, detail }: { d: ReportData; data: Report; detail: Detail }) {
  const t = data.totals;
  const plain = (value: number | null) => money(value, false);
  if (detail === "其他收支") return <ExpenseRows d={d} />;
  if (detail === "班次分析") return <ShiftAnalysis data={data} />;
  if (detail === "工资排行") {
    const rows = [...(data.employees ?? [])].sort((a, b) =>
      a.totalCents == null
        ? b.totalCents == null
          ? 0
          : 1
        : b.totalCents == null
          ? -1
          : b.totalCents - a.totalCents,
    );
    return (
      <>
        <div className="pdr-ranking">
          <ReportTable
            headers={["员工", "门店", "班次", "班次提成", "奖金", "扣款", "应发工资"]}
            rows={rows.map((row) => [
              row.label,
              row.shopNames?.join("、") || "—",
              String(row.shifts),
              plain(row.commissionCents),
              plain(row.bonusCents),
              plain(row.deductionCents),
              row.totalCents == null ? "待核对" : plain(row.totalCents),
            ])}
          />
        </div>
        <p className="pd-muted mt-3 text-xs">
          班次提成来自现系统核算快照，未计入旧账工资测算。应发工资包含奖惩。
        </p>
      </>
    );
  }
  const ledgers = d.ledgers.data?.items.filter((row) => !row.voided && row.date <= d.today);
  if (detail === "经营明细") {
    const items = data.periods.filter((row) => row.period <= d.today).reverse();
    return (
      <ReportTable
        headers={[
          d.mode === "year" ? "月份" : "日期",
          "状态",
          "实际营收",
          "流水利润",
          "应发工资",
          "净利润",
          "闲鱼流水",
          "转账",
          "退款",
          "经营成本",
          "经营投流",
          "其他收入",
          "其他支出",
          "闲鱼抽成",
          "毛利",
          "租号分成（参考）",
          "扣工资后流水利润",
        ]}
        rows={items.map((item) => {
          const recorded = (v: number | null) => (item.recordedDays ? plain(v) : "—");
          const shares = ledgers
            ?.filter((entry) => entry.date.startsWith(item.period))
            .map((entry) => entry.shareCents);
          return [
            item.period.slice(5).replace("-", "/"),
            item.missingDays ? "待补账" : item.recordedDays ? "已录" : "—",
            recorded(item.actualRevenueCents),
            recorded(item.ledgerProfitCents),
            plain(item.wagesCents),
            plain(item.netProfitCents),
            recorded(item.revenueCents),
            recorded(item.transferCents),
            recorded(item.refundCents),
            recorded(item.costCents),
            recorded(item.adSpendCents),
            plain(item.otherIncomeCents),
            plain(item.otherExpenseCents),
            plain(item.monthFeeCents),
            recorded(item.grossProfitCents),
            shares?.length ? plain(combined(...shares)) : "—",
            recorded(combined(item.ledgerProfitCents, -item.wagesCents)),
          ];
        })}
      />
    );
  }
  const costs = [
    ["经营成本", t.costCents],
    ["投流", t.adSpendCents],
    ["工资", t.wagesCents],
    ["抽成", t.monthFeeCents],
  ] as const;
  return (
    <>
      <ReportTable
        headers={["门店", "日账", "实际营收", "经营成本", "流水利润", "应发工资", "净利润"]}
        rows={data.shops.map((item) => [
          item.shopName ?? "全部门店",
          days(item),
          item.recordedDays ? plain(item.actualRevenueCents) : "—",
          item.recordedDays ? plain(item.costCents) : "—",
          item.recordedDays ? plain(item.ledgerProfitCents) : "—",
          plain(item.wagesCents),
          item.netProfitCents == null ? (item.missingDays ? "待补账" : "待核对") : plain(item.netProfitCents),
        ])}
      />
      <h3>费用占营收</h3>
      <div className="pdr-costs">
        {costs.map(([name, value]) => (
          <div key={name}>
            <div>
              {name}
              <strong>{ratio(value, t.actualRevenueCents)}</strong>
            </div>
            <span>
              <i
                style={{
                  width:
                    t.actualRevenueCents > 0
                      ? Math.max(0, Math.min(100, (value / t.actualRevenueCents) * 100)) + "%"
                      : 0,
                }}
              />
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

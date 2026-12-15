import { useQueries } from "@tanstack/react-query";
import type { WageDetail } from "@/api/m4";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { money } from "@/components/pay/ManagerPay";
import { Skeleton } from "@/components/ui/skeleton";
import { monthAt } from "@/features/pay/shared";
import { monthQuery } from "./useEmployerWagesData";
import { annualAmounts, hasWageData, type PeriodAmount } from "./wageView";
import "./wage-comparison.css";

export function yearMonths(month: string, today: string) {
  const start = month.slice(0, 4) + "-01";
  return Array.from({ length: 12 }, (_, i) => monthAt(start, i)).filter((m) => m <= today.slice(0, 7));
}

export function useWageMonths(months: string[]) {
  const queries = useQueries({
    queries: months.map((month) => ({ ...monthQuery(month), staleTime: 60_000 })),
  });
  const error = queries.find((q) => q.error)?.error;
  const loading = queries.some((q) => q.isLoading);
  return {
    data: error || loading ? [] : queries.flatMap((q) => (q.data ? [q.data] : [])),
    loading,
    error,
    retry: () =>
      queries.forEach((q) => {
        if (q.error) void q.refetch();
      }),
  };
}

export function MonthlyChart({
  items,
  current,
  annual = false,
}: {
  items: PeriodAmount[];
  current?: string;
  annual?: boolean;
}) {
  const scale = Math.max(1, ...items.map(({ row }) => Math.abs(row.latestTotalCents)));
  return (
    <section className="wage-compare">
      <h3>{annual ? "各月应发" : "近 6 个月应发"}</h3>
      {items.map(({ month, row }) => (
        <div className="wc-bar" key={month}>
          <span>
            {Number(month.slice(5))} 月{row.issues.length > 0 && <small> 暂计</small>}
          </span>
          <span className="wc-track">
            <i
              data-current={current === month}
              data-negative={row.latestTotalCents < 0}
              style={{ width: (Math.abs(row.latestTotalCents) / scale) * 100 + "%" }}
            />
          </span>
          <b>{money(row.latestTotalCents)}</b>
        </div>
      ))}
      <small>{items.length ? "仅展示有工资记录的月份" : "暂无工资记录"}</small>
    </section>
  );
}

export function AnnualAmounts({ items }: { items: PeriodAmount[] }) {
  const stats = annualAmounts(items);
  return (
    <div className="wage-compare">
      <div className="wc-total">
        <small>年度应发{stats.provisional ? "（暂计）" : ""}</small>
        <strong>{money(stats.total)}</strong>
        <div>
          {[
            ["班次工资", money(stats.base)],
            ["奖惩净额", money(stats.net, true)],
            ["月均应发", money(stats.average)],
          ].map(([label, value]) => (
            <span key={label}>
              <small>{label}</small>
              <b>{value}</b>
            </span>
          ))}
        </div>
      </div>
      {stats.total === null && <p role="alert">全年金额超出安全范围，无法显示。</p>}
      {stats.historical && <small>包含历史计算值，历史公布与付款状态未知。</small>}
      {stats.provisional && <small>部分月份的工资来源尚未齐全，当前合计仅供核对。</small>}
      <MonthlyChart items={items} annual />
    </div>
  );
}

export function WageComparison({
  detail,
  today,
  annual = false,
}: {
  detail: WageDetail;
  today: string;
  annual?: boolean;
}) {
  const periods = annual
    ? yearMonths(detail.month, today)
    : Array.from({ length: 6 }, (_, i) => monthAt(detail.month, i - 5)).filter(
        (m) => m >= "0001-01" && m <= today.slice(0, 7),
      );
  const history = useWageMonths(periods.filter((m) => m !== detail.month));
  if (history.error) return <ErrorNotice error={history.error} retry={history.retry} />;
  if (history.loading) return <Skeleton className="h-40" />;
  const items: PeriodAmount[] = [];
  for (const month of periods) {
    const row =
      month === detail.month
        ? detail
        : history.data.find((o) => o.month === month)?.items.find((r) => r.employeeId === detail.employeeId);
    if (row && hasWageData(row)) items.push({ month, row });
  }
  if (annual) return <AnnualAmounts items={items} />;
  return <MonthlyChart items={items} current={detail.month} />;
}

import { Link } from "react-router-dom";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useEmployerOverviewData } from "@/features/overview/useEmployerOverviewData";
import { ShopMultiSelect, WeekScheduleGrid } from "@/components/employer/WeekScheduleGrid";
import { formatCents } from "@/lib/format";
import "@/styles/employer-home.css";

const amount = (v?: number) => (v == null ? "—" : formatCents(v).replace(/\.00$/, ""));

export function EmployerOverviewPage() {
  const { today, dates, month, setMonth, report, week, directory, shops, visible, ids, setSelection, byCell } =
    useEmployerOverviewData();
  const data = report.data?.totals;
  const totals = data?.recordedDays ? data : undefined;
  const last =
    month === today.slice(0, 7)
      ? Number(today.slice(-2))
      : new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const m = Number(month.slice(5));
  return (
    <div className="pd-manager-home">
      <section className="pd-month-summary">
        <div className="pd-summary-heading">
          <h2>月度经营概况</h2>
          <span>全部门店</span>
          <span className="pd-summary-range">
            {m}月1日–{m}月{last}日
          </span>
          <label className="pd-summary-picker">
            <CalendarDays size={16} />
            {month.slice(0, 4)}年{m}月<ChevronDown size={16} />
            <input
              aria-label="经营月份"
              type="month"
              value={month}
              max={today.slice(0, 7)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              onChange={(e) => {
                if (e.target.validity.valid) setMonth(e.target.value);
              }}
            />
          </label>
        </div>
        {report.isError ? (
          <button onClick={() => void report.refetch()}>经营数据读取失败，点击重试</button>
        ) : (
          <div className="pd-summary-amounts" aria-busy={report.isPending}>
            <div>
              实际营收<strong>{amount(totals?.actualRevenueCents)}</strong>
              <small>闲鱼 + 转账 − 退款</small>
            </div>
            <dl>
              {(
                [
                  ["已录成本", totals?.costCents],
                  ["投流支出", totals?.adSpendCents],
                  ["暂计流水利润", totals?.ledgerProfitCents],
                ] as const
              ).map(([title, value]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{amount(value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {!!data?.missingDays && (
          <Link className="pd-home-missing" to="/employer/daily-ledgers">
            {data.missingDays} 个店日待补录，当前只统计已录流水
          </Link>
        )}
      </section>
      <section className="pd-card pd-home-calendar">
        <div className="pd-toolbar justify-between">
          <div>
            <h2>本周排班</h2>
            <p>
              {dates[0].replaceAll("-", "年").replace(/年(\d{2})年/, "年$1月")}日–
              {dates[6].slice(5).replace("-", "月")}日
            </p>
          </div>
          <ShopMultiSelect shops={shops} value={ids} onChange={setSelection} />
        </div>
        {directory.isError || week.isError ? (
          <button
            className="pd-jump"
            onClick={() => {
              void directory.refetch();
              void week.refetch();
            }}
          >
            排班读取失败，点击重试
          </button>
        ) : directory.isPending || week.isPending ? (
          <p role="status">正在读取排班…</p>
        ) : !shops.length ? (
          <Link className="pd-jump" to="/employer/shops">
            暂无在营门店，前往门店管理
          </Link>
        ) : (
          <WeekScheduleGrid
            shops={visible}
            dates={dates}
            today={today}
            renderCell={(id, day, slot) => {
              const names = byCell.get(JSON.stringify([id, day, slot]));
              return (
                <Link
                  className="pd-home-name"
                  to={"/employer/schedules?date=" + day}
                  aria-label={day + " " + (names?.join("、") ?? "空班")}
                >
                  {names?.join("、") || "—"}
                </Link>
              );
            }}
          />
        )}
      </section>
    </div>
  );
}

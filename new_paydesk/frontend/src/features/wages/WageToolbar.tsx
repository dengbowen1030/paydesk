import { useState, type ReactNode } from "react";
import {
  ChartNoAxesCombined,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  HandCoins,
  LayoutList,
} from "lucide-react";
import { money } from "@/components/pay/ManagerPay";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { monthAt } from "@/features/pay/shared";
import type { ManagerWages } from "@/api/m4";
import { annualAmounts, hasWageData, wageStage, type AnnualEmployee } from "./wageView";

export const views = [
  ["list", "月度明细", LayoutList],
  ["pay", "发放记录", HandCoins],
  ["annual", "年度汇总", ChartNoAxesCombined],
] as const;
export type WageView = (typeof views)[number][0];
export const monthLabel = (m: string) => m.slice(0, 4) + "年" + Number(m.slice(5)) + "月";

export function WageToolbar({
  month,
  today,
  view,
  pick,
  switchView,
}: {
  month: string;
  today: string;
  view: WageView;
  pick: (m: string) => void;
  switchView: (v: WageView) => void;
}) {
  const [year, setYear] = useState<number | null>(null);
  const annual = view === "annual";
  const unit = annual ? "年" : "月";
  const current = today.slice(0, 7);
  const step = annual ? 12 : 1;
  const min = "1000-01",
    max = "9999-12";
  function choose(value: string) {
    if (value.length !== 7 || value < min || value > max) return;
    setYear(null);
    pick(value);
  }
  return (
    <>
      <section className="panel bar row" aria-label="账期和视图">
        <div className="row calendar">
          <button
            className="bare"
            aria-label={annual ? "上一年" : "上个月"}
            disabled={monthAt(month, -step) < min}
            onClick={() => choose(monthAt(month, -step))}
          >
            <ChevronLeft />
          </button>
          <button
            className="picker"
            aria-label={annual ? "选择年份" : "选择月份"}
            onClick={() => setYear(+month.slice(0, 4))}
          >
            {annual ? month.slice(0, 4) + "年" : monthLabel(month)} <ChevronDown />
          </button>
          <button
            className="bare"
            aria-label={annual ? "下一年" : "下个月"}
            disabled={monthAt(month, step).length > 7}
            onClick={() => choose(monthAt(month, step))}
          >
            <ChevronRight />
          </button>
          {!annual && (
            <input
              type="month"
              className="sr-only"
              tabIndex={-1}
              min={min}
              max={max}
              aria-label="结算月份"
              value={month}
              onChange={(e) => choose(e.target.value)}
            />
          )}
        </div>
        <button className="soft" onClick={() => choose(current)}>
          本{unit}
        </button>
        <span className="grow" />
        <div className="row segment" role="group" aria-label="工资视图">
          {views.map(([key, name, Icon]) => (
            <button key={key} aria-pressed={view === key} onClick={() => switchView(key)}>
              <Icon />
              {name}
            </button>
          ))}
        </div>
      </section>
      {year != null && (
        <ReviewDialog
          className="wg-popup"
          title={annual ? "选择年份" : "选择月份"}
          close={() => setYear(null)}
          footer={
            <button className="soft" onClick={() => choose(current)}>
              回到本{unit}
            </button>
          }
        >
          <div className="year row">
            <button
              className="bare"
              aria-label={annual ? "前八年" : "上一年"}
              disabled={year <= (annual ? 1004 : 1000)}
              onClick={() => setYear(year - (annual ? 8 : 1))}
            >
              <ChevronLeft />
            </button>
            <h3>{annual ? year - 4 + " – " + (year + 3) : year + " 年"}</h3>
            <button
              className="bare"
              aria-label={annual ? "后八年" : "下一年"}
              disabled={year >= (annual ? 9996 : 9999)}
              onClick={() => setYear(year + (annual ? 8 : 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="months">
            {Array.from({ length: annual ? 8 : 12 }, (_, i) => {
              const value = annual
                ? year - 4 + i + month.slice(4)
                : year + "-" + String(i + 1).padStart(2, "0");
              return (
                <button
                  key={value}
                  disabled={value.length !== 7 || value < min || value > max}
                  aria-pressed={value === month}
                  onClick={() => choose(value)}
                >
                  {annual ? year - 4 + i : i + 1} {unit}
                </button>
              );
            })}
          </div>
        </ReviewDialog>
      )}
    </>
  );
}

function Metric({
  name,
  value,
  note,
  tone = "",
  help,
}: {
  name: string;
  value?: number | null;
  note: ReactNode;
  tone?: string;
  help?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="metric">
      <div className="row">
        {name}
        {help && (
          <button className="hint" aria-label={"了解" + name} onClick={() => setOpen(true)}>
            <CircleHelp />
          </button>
        )}
      </div>
      <strong className={"num " + tone}>{money(value)}</strong>
      <small>{note}</small>
      {open && (
        <ReviewDialog
          className="wg-popup"
          title={name}
          close={() => setOpen(false)}
          footer={
            <button className="soft" onClick={() => setOpen(false)}>
              知道了
            </button>
          }
        >
          <p>{help}</p>
        </ReviewDialog>
      )}
    </div>
  );
}
function countHint(total: number, issues: number) {
  return issues ? <span className="warm">{issues} 人待核算，金额暂计</span> : total + " 名员工";
}
export function WageSummary({ data }: { data: ManagerWages }) {
  const { summary: s, items } = data;
  const blocked = items.filter((row) => hasWageData(row) && wageStage(row) === "issue").length;
  const published = items.filter((row) => row.hasPublished);
  const remaining = published.filter((row) => row.positiveRemainingCents > 0).length;
  const progress = s.paidTotalCents
    ? Math.floor((100 * s.paidTotalCents) / (s.paidTotalCents + s.positiveRemainingCents))
    : 0;
  return (
    <section className="panel metrics" aria-label="月度工资汇总">
      <Metric
        name="全员应发"
        value={s.latestTotalCents}
        note={countHint(items.length, blocked)}
        help="按自然月汇总各门店的班次工资，加有效奖金、减有效扣款。班次按开班日期归属，奖惩按归属日期计算。来源不齐的员工以现有金额暂计。"
      />
      <Metric
        name="已公布"
        tone="purple"
        value={s.publishedTotalCents}
        note={published.length + " / " + items.length + " 人已公布"}
      />
      <Metric
        name="已登记发放"
        tone="pos"
        value={s.paidTotalCents}
        note={
          <>
            <progress value={progress} max={100} aria-label="发放进度" />
            {progress}%
          </>
        }
      />
      <Metric
        name="剩余待发"
        tone={remaining ? "warm" : ""}
        value={s.positiveRemainingCents}
        note={
          remaining +
          " 人待发放" +
          (s.negativeRecoveryCents ? " · 待回收 " + money(Math.abs(s.negativeRecoveryCents)) : "")
        }
        help="仅统计已公布正数工资单中尚未登记发放的余额。未公布的金额不计入待发，负差额单独列为待回收。"
      />
    </section>
  );
}
export function AnnualSummary({ rows }: { rows: AnnualEmployee[] }) {
  const stats = annualAmounts(rows.flatMap((row) => row.items));
  return (
    <section className="panel metrics" aria-label="年度工资汇总">
      <Metric
        name="年度应发"
        value={stats.total}
        note={countHint(rows.length, rows.filter((r) => r.provisional).length)}
        help="统计所选年度截至本月的最新应发工资。月均应发只计算有工资记录的月份。请在月度明细中操作工资单。"
      />
      <Metric name="班次工资" value={stats.base} note={stats.months + " 个月有记录"} />
      <Metric
        name="奖惩净额"
        value={stats.net}
        tone={stats.net ? (stats.net > 0 ? "pos" : "neg") : ""}
        note="按归属月份汇总"
      />
      <Metric name="月均应发" value={stats.average} note="按有记录的月份计算" />
    </section>
  );
}

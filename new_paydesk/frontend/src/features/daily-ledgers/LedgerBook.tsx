import {
  ArrowDownRight,
  CalendarDays,
  ChartLine,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Equal,
  Minus,
  ReceiptText,
  Rows3,
  Store,
} from "lucide-react";
import type { ReactNode } from "react";
import { useRef, useEffect } from "react";
import { formatCents, getWeekMondayYmd, addDaysYmd } from "@/lib/format";
import { monthRange } from "@/features/finance/shared";
import type { Grain, LedgerRow } from "./ledgerReport";
import type { LedgerView } from "./useEmployerDailyLedgersData";
import { LedgerTrend } from "./LedgerTrend";

export type Shop = { id: string; name: string; status?: string };
export type BookView = "list" | "calendar" | "trend";
export type Filter = "all" | "missing" | "down" | "unpaid" | "voided";
export const md = (key: string) => key.slice(5).replace("-", "/");
export const scopeLabel = (shops: Shop[], total: number) =>
  shops.length === 1
    ? shops[0].name
    : shops.length === total
      ? "全部门店"
      : "已选 " + shops.length + " 家门店";
export function Money({ amount, symbol = true }: { amount: number | null; symbol?: boolean }) {
  return (
    <span className={"num" + (amount != null && amount < 0 ? " neg" : "")}>
      {amount == null ? "—" : formatCents(amount, { showSymbol: symbol })}
    </span>
  );
}
function Segment<T extends string>({
  name,
  options,
  value,
  onSelect,
}: {
  name: string;
  options: [T, string, ReactNode?][];
  value: T;
  onSelect: (key: T) => void;
}) {
  return (
    <div className="row segment" role="group" aria-label={name}>
      {options.map(([key, label, icon]) => (
        <button key={key} aria-pressed={value === key} onClick={() => onSelect(key)}>
          {icon}
          {label}
        </button>
      ))}
    </div>
  );
}
export function LedgerOverview({
  shops,
  shopCount,
  total,
  period,
  date,
  today,
  move,
  change,
  open,
  goToday,
}: {
  shops: Shop[];
  shopCount: number;
  total: LedgerRow;
  period: LedgerView;
  date: string;
  today: string;
  move: (step: number) => void;
  change: (period: LedgerView) => void;
  open: (type: "shops" | "date" | "queue" | "rule") => void;
  goToday: () => void;
}) {
  const monday = getWeekMondayYmd(date);
  const title =
    period === "year"
      ? date.slice(0, 4) + " 年"
      : period === "month"
        ? date.slice(0, 4) + " 年 " + Number(date.slice(5, 7)) + " 月"
        : md(monday) + " – " + md(addDaysYmd(monday, 6));
  const size = total.count + total.missing,
    unit = shops.length > 1 ? "笔" : "天";
  const metrics = [
    ["actual", "实际营收"],
    ["cost", "经营成本"],
    ["ad", "投流费用"],
    ["profit", "流水利润"],
  ] as const;
  return (
    <section className="panel overview" aria-label="经营概览">
      <div className="row topbar">
        <div className="row scope">
          <button
            onClick={() => open("shops")}
            className="shopBtn"
            aria-label="切换门店"
            aria-haspopup="dialog"
            title={shops.map((s) => s.name).join("、")}
          >
            <Store />
            <b>{scopeLabel(shops, shopCount)}</b>
            {shops.length > 1 && shops.length === shopCount && (
              <span className="scopeCount">{shopCount} 家</span>
            )}
            <ChevronDown />
          </button>
          <Segment<LedgerView>
            name="统计周期"
            options={[
              ["week", "周"],
              ["month", "月"],
              ["year", "年"],
            ]}
            value={period}
            onSelect={change}
          />
        </div>
        <div className="row dates">
          <button
            className="bare"
            onClick={() => move(-1)}
            disabled={total.key <= "1900-01-01"}
            aria-label="上一周期"
          >
            <ChevronLeft />
          </button>
          <button className="periodName" onClick={() => open("date")} aria-label="选择日期">
            {title}
            <ChevronDown />
          </button>
          <button
            className="bare"
            onClick={() => move(1)}
            disabled={total.end >= today}
            aria-label="下一周期"
          >
            <ChevronRight />
          </button>
          {total.end < today && (
            <button className="btn today" onClick={goToday}>
              今天
            </button>
          )}
        </div>
        <span className="grow" />
        <div className="row progress">
          <div>
            <span>
              已录 <b className="num">{total.count}</b> / {size} {unit}
            </span>
            <span className="bar">
              <i style={{ width: (size ? (100 * total.count) / size : 0) + "%" }} />
            </span>
          </div>
          {!size ? (
            <span className="muted">暂无流水</span>
          ) : total.missing ? (
            <button className="btn queue" onClick={() => open("queue")}>
              <ClipboardList />
              待补录 {total.missing} {unit}
              <ChevronRight />
            </button>
          ) : (
            <span className="done">
              <CheckCircle2 />
              流水已齐
            </span>
          )}
        </div>
      </div>
      <div className="metrics">
        {metrics.map(([key, label], i) => (
          <div className="metric" key={key}>
            {i > 0 && <span className="math">{i === 3 ? <Equal /> : <Minus />}</span>}
            <div>
              <div className="row caption">
                {label}
                {i === 3 && (
                  <button className="bare" onClick={() => open("rule")} aria-label="查看计算规则">
                    <CircleHelp />
                  </button>
                )}
              </div>
              <strong className="num">
                <Money amount={total.filled[key]} />
              </strong>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
const filters: [Filter, string, (row: LedgerRow) => boolean][] = [
  ["all", "全部", () => true],
  ["missing", "待补录", (r) => !!r.missing],
  ["down", "利润下滑", (r) => r.delta !== null && r.delta < 0],
  ["unpaid", "工资待核对", (r) => r.pay == null],
  ["voided", "已作废", (r) => !!r.voids],
];
export function matches(key: Filter, row: LedgerRow) {
  return filters.find(([id]) => key === id)![2](row);
}
type RowsProps = {
  rows: LedgerRow[];
  selected: string;
  period: LedgerView;
  today: string;
  multi: boolean;
  onSelect: (key: string) => void;
  filter: Filter;
};
function LedgerTable({ rows, selected, period, today, multi, onSelect, filter }: RowsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const visible = rows.filter((row) => matches(filter, row)).reverse();
  useEffect(() => {
    const parent = scroller.current,
      row = parent?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && parent && parent.scrollHeight > parent.clientHeight) {
      const a = row.getBoundingClientRect(),
        b = parent.getBoundingClientRect();
      if (a.top < b.top || a.bottom > b.bottom) parent.scrollTop += a.top - b.top - 5;
    }
  }, [selected, filter]);
  if (!visible.length)
    return (
      <div className="empty">
        <CheckCircle2 />
        本期没有符合条件的流水
      </div>
    );
  return (
    <div className="ledgerTable">
      <div className="columns gridHead">
        <span>{period === "year" ? "月份" : "日期"}</span>
        <span>实际营收</span>
        <span>流水利润</span>
        <span>员工工资</span>
        <span>扣薪后利润</span>
        <span />
      </div>
      <div className="scrollRows" ref={scroller}>
        {visible.map((row) => {
          const voided = !multi && period !== "year" && !!row.voids;
          return (
            <button
              key={row.key}
              data-date={row.key}
              aria-pressed={row.key === selected}
              onClick={() => onSelect(row.key)}
              className={"columns ledgerRow" + (row.missing ? " gap" : "")}
            >
              <span className="day">
                <b>{row.label}</b>
                {period !== "year" && <small>{today === row.key ? "今天" : row.subtitle}</small>}
              </span>
              <span>
                {row.missing ? (
                  <span className={"tag " + (voided ? "gray" : "amber")}>
                    {voided
                      ? "已作废"
                      : multi || row.missing > 1
                        ? "待补 " + row.missing + (multi ? " 笔" : " 天")
                        : "待补录"}
                  </span>
                ) : (
                  <Money amount={row.actual} symbol={false} />
                )}
              </span>
              <span className="profit">
                {row.delta != null && row.delta < 0 && (
                  <span className="fall" title={"较上一期下降 " + formatCents(-row.delta)}>
                    <ArrowDownRight />
                  </span>
                )}
                <Money amount={row.profit} symbol={false} />
              </span>
              <span>
                {row.pay === null ? (
                  <span className="muted">待核对</span>
                ) : (
                  <Money amount={row.pay} symbol={false} />
                )}
              </span>
              <span className="after">
                <Money amount={row.after} symbol={false} />
              </span>
              <ChevronRight />
            </button>
          );
        })}
      </div>
    </div>
  );
}
function LedgerCalendar({ rows, period, selected, filter, onSelect, today }: RowsProps) {
  const yearly = period === "year",
    weekly = period === "week",
    start = rows[0].key;
  const offset = yearly ? 0 : (new Date(start + "T00:00:00Z").getUTCDay() + 6) % 7;
  const count = yearly ? 12 : weekly ? 7 - offset : Number(monthRange(start.slice(0, 7)).dateTo.slice(8));
  return (
    <>
      <div className={"calGrid" + (yearly ? " byMonth" : "")}>
        {!yearly && Array.from("一二三四五六日", (n) => <small key={n}>周{n}</small>)}
        {Array.from({ length: offset }, (_, i) => (
          <div key={"blank" + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const row = rows[i],
            label = yearly ? i + 1 + "月" : weekly ? Number(addDaysYmd(start, i).slice(-2)) : i + 1;
          if (!row)
            return (
              <div className="future" key={i}>
                {label}
              </div>
            );
          const value =
            row.profit == null
              ? row.gapLabel || "—"
              : formatCents(row.profit, { showSymbol: false }).replace(/\.00$/, "");
          const caption = row.gapLabel ? (row.gapLabel === "已作废" ? "已作废" : "待补录") : value;
          return (
            <button
              key={row.key}
              aria-label={row.key + " " + (row.gapLabel || "流水利润 " + value)}
              title={row.gapLabel || "流水利润 " + value}
              className={"calDay" + (row.missing ? " gap" : row.count ? "" : " unrecorded")}
              disabled={!matches(filter, row)}
              aria-pressed={selected === row.key}
              onClick={() => onSelect(row.key)}
            >
              <span>
                {label}
                {today === row.key && <i />}
              </span>
              <b className={"num" + (row.profit != null && row.profit < 0 ? " neg" : "")}>{caption}</b>
            </button>
          );
        })}
      </div>
      <small className="calHint">显示流水利润 · 选择{yearly ? "月份查看汇总" : "日期查看或补录"}</small>
    </>
  );
}
export function LedgerBook(
  props: RowsProps & {
    mode: BookView;
    grain: Grain;
    onMode: (k: BookView) => void;
    onFilter: (key: Filter) => void;
    onGrain: (k: Grain) => void;
    onMissing: () => void;
  },
) {
  const { mode, grain, rows, filter, period, multi } = props;
  return (
    <section className="panel book" aria-label="门店流水">
      <div className="row heading">
        <h2>
          <ReceiptText />
          {grain === "month" ? "月" : grain === "week" ? "周" : "日"}流水
        </h2>
        <small>单位 · 元</small>
        <span className="grow" />
        <Segment<BookView>
          name="查看方式"
          options={[
            ["list", "明细", <Rows3 />],
            ["calendar", "日历", <CalendarDays />],
            ["trend", "趋势", <ChartLine />],
          ]}
          value={mode}
          onSelect={props.onMode}
        />
      </div>
      <div className="filterbar">
        {mode === "trend" ? (
          <div className="chartTools row">
            <div className="legend row">
              <span>实际营收</span>
              <span>流水利润</span>
            </div>
            <span className="grow" />
            <small>{grain === "week" ? "虚线表示不足 7 天" : "缺账处留空"}</small>
            <Segment<Grain>
              name="趋势汇总方式"
              options={[
                ["day", "按日"],
                ["week", "按周"],
                ["month", "按月"],
              ]}
              value={grain}
              onSelect={props.onGrain}
            />
          </div>
        ) : (
          <div className="filterline">
            {filters.map(([key, label, test]) => {
              const n = rows.filter(test).length;
              return key === "voided" && !n ? null : (
                <button key={key} aria-pressed={filter === key} onClick={() => props.onFilter(key)}>
                  {label}{" "}
                  <b className="num">
                    {n}
                    {key === "missing" && multi ? (period === "year" ? " 个月" : " 天") : ""}
                  </b>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {mode === "trend" ? (
        <LedgerTrend
          rows={rows}
          selected={props.selected}
          grain={grain}
          onSelect={props.onSelect}
          onMissing={props.onMissing}
        />
      ) : mode === "calendar" ? (
        <LedgerCalendar {...props} />
      ) : (
        <LedgerTable {...props} />
      )}
    </section>
  );
}

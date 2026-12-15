import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Ban, ChevronRight, Clock3 } from "lucide-react";
import { formatCents } from "@/lib/format";
import type { Grain, LedgerRow } from "./ledgerReport";
import "./ledger-trend.css";

export type LedgerTrendRow = Pick<
  LedgerRow,
  "key" | "label" | "title" | "subtitle" | "actual" | "profit" | "missing" | "voids" | "partial" | "gapLabel"
>;

type Props = {
  rows: readonly LedgerTrendRow[];
  selected: string;
  grain: Grain;
  onSelect: (key: string) => void;
  onMissing: () => void;
};
type Amounts = LedgerTrendRow & { actual: number; profit: number };
const series = [
  { key: "actual", name: "实际营收", color: "#7228d6" },
  { key: "profit", name: "流水利润", color: "#138768" },
] as const;

function recorded(row?: LedgerTrendRow): row is Amounts {
  return !!row && !row.missing && row.actual != null && row.profit != null;
}

function Delta({ value }: { value: number }) {
  const direction = value > 0 ? "up" : value < 0 ? "down" : "flat";
  return (
    <span className={"pdl-delta pdl-num pdl-" + direction}>
      {value > 0 ? (
        <ArrowUpRight aria-label="增加" />
      ) : value < 0 ? (
        <ArrowDownRight aria-label="减少" />
      ) : null}
      {value === 0 ? "持平" : formatCents(Math.abs(value), { showSymbol: false })}
    </span>
  );
}

function Preview({
  row,
  previous,
  grain,
  scale,
  x,
  top,
  bottom,
  edge,
}: {
  row: LedgerTrendRow;
  previous?: LedgerTrendRow;
  grain: Grain;
  scale: number;
  x: number;
  top: number;
  bottom: number;
  edge: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const comparison =
    recorded(row) &&
    recorded(previous) &&
    !row.partial &&
    !previous.partial &&
    series.every(({ key }) => Number.isSafeInteger(row[key] - previous[key]))
      ? previous
      : null;
  const prior = { day: "前一日", week: "上周", month: "上月" }[grain];
  const hint = comparison ? "较" + prior : recorded(row) && previous?.missing ? prior + "缺账" : "";
  const wide =
    grain !== "day" || (recorded(row) && series.some(({ key }) => formatCents(row[key]).length > 9));
  const variant = !recorded(row) ? "gap" : !comparison ? "simple" : wide ? "wide" : "normal";

  // Measure after the currency strings have been laid out. Keep the active points unobscured.
  useLayoutEffect(() => {
    const tip = ref.current;
    if (!tip?.parentElement) return;
    const width = tip.parentElement.clientWidth;
    const px = x * width;
    const room = Math.max(px, width - px) - 22;
    tip.classList.remove("pdl-stacked", "pdl-tight");
    tip.style.width = "";
    if (room >= (wide ? 276 : 244) && tip.offsetWidth > room) tip.style.width = Math.floor(room) + "px";
    if (tip.offsetWidth < (wide ? 310 : 280)) tip.classList.add("pdl-tight");
    if (Array.from(tip.querySelectorAll<HTMLElement>(".pdl-num")).some((el) => el.offsetHeight > 28)) {
      tip.classList.add("pdl-tight", "pdl-stacked");
    }
    const w = tip.offsetWidth,
      h = tip.offsetHeight;
    const beside = w <= room;
    const left = beside
      ? width - px >= w + 22
        ? px + 20
        : px - 20 - w
      : Math.max(0, Math.min(width - w, px - w / 2));
    const y = beside
      ? Math.max(2, Math.min(edge * width - h - 2, bottom * width + 24))
      : top > edge - bottom
        ? top * width - h - 16
        : bottom * width + 16;
    tip.style.left = Math.round(left) + "px";
    tip.style.top = Math.round(y) + "px";
  });

  return (
    <div className={"pdl-tip pdl-" + variant} ref={ref} role="tooltip">
      <div className="pdl-tip-date">
        <b>{row.title}</b>
        {row.subtitle && <span>{row.subtitle}</span>}
        <small>{hint}</small>
      </div>
      {recorded(row) ? (
        series.map(({ key, name, color }) => (
          <div key={key} className="pdl-tip-item">
            <span className="pdl-key">
              <i style={{ backgroundColor: color }} />
              {name}
            </span>
            <span className="pdl-num" data-loss={row[key] < 0}>
              {formatCents(row[key])}
            </span>
            {comparison && <Delta value={row[key] - comparison[key]} />}
            <span className="pdl-tip-bar" aria-hidden="true">
              <i
                style={{
                  width: (Math.abs(row[key]) / scale) * 100 + "%",
                  backgroundColor: row[key] < 0 ? "var(--red)" : color,
                  marginLeft: row[key] < 0 ? "auto" : undefined,
                }}
              />
            </span>
          </div>
        ))
      ) : (
        <div className="pdl-gap-label">
          {row.voids ? <Ban /> : <Clock3 />}
          {row.gapLabel || "暂无完整流水"}
        </div>
      )}
    </div>
  );
}

export function LedgerTrend({ rows, selected, grain, onSelect, onMissing }: Props) {
  const plot = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [width, setWidth] = useState(640);
  const values = rows.filter(recorded).flatMap((row) => [row.actual, row.profit]);
  const empty = !values.length;
  useLayoutEffect(() => {
    const el = plot.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 640);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [empty]);
  if (empty)
    return (
      <div className="pdl-chart-empty">
        <Clock3 />
        本期尚无完整{{ day: "日", week: "周", month: "月" }[grain]}流水
        {rows.some((row) => row.missing > 0) && (
          <button type="button" onClick={onMissing}>
            查看待补录
            <ChevronRight />
          </button>
        )}
      </div>
    );

  const compact = width < 440;
  const W = compact ? 335 : 640,
    H = compact ? 216 : 255,
    T = 20,
    B = 36,
    R = 20;
  const max = Math.max(0, ...values),
    min = Math.min(0, ...values);
  const scale = Math.max(1, max, -min);
  const quantum = scale < 100 ? 1 : scale < 10000 ? 100 : 10000;
  const step = Math.max(1, Math.ceil((max - min) / (4 * quantum))) * quantum;
  const low = Math.floor(min / step) * step;
  const high = Math.max(low + step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
  const labels = ticks.map((tick) => (tick / 100).toLocaleString("en-US"));
  const L = Math.max(compact ? 54 : 68, ...labels.map((label) => 10 + label.length * 7));
  const x = (i: number) => (rows.length > 1 ? L + ((W - L - R) * i) / (rows.length - 1) : W / 2);
  const y = (value: number) => T + ((high - value) * (H - T - B)) / (high - low);
  const index = rows.findIndex((row) => row.key === hover);
  const active = rows[index];
  const summary = rows.find((row) => row.key === selected) ?? rows[rows.length - 1];
  const tagX = Math.max(27, Math.min(W - 27, x(index)));
  const ys = recorded(active) ? [y(active.actual), y(active.profit)] : [];
  const edge = H - 28;

  return (
    <>
      <div className="pdl-chart" ref={plot}>
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="实际营收和流水利润趋势">
          {ticks.map((v, i) => (
            <g key={v}>
              <path d={`M${L} ${y(v)}H${W - R}`} stroke="#e9e3ee" strokeDasharray="4 4" />
              <text x={L - 10} y={y(v) + 4} textAnchor="end">
                {labels[i]}
              </text>
            </g>
          ))}
          {series.map(({ key, color }) => (
            <g key={key} fill={color}>
              {rows.map((row, i) => {
                const prev = rows[i - 1];
                if (!recorded(row) || !recorded(prev)) return null;
                const dashed = grain === "week" && (row.partial || prev.partial);
                return (
                  <line
                    key={row.key}
                    x1={x(i - 1)}
                    y1={y(prev[key])}
                    x2={x(i)}
                    y2={y(row[key])}
                    stroke={color}
                    strokeWidth={dashed ? 2.2 : 2.6}
                    strokeDasharray={dashed ? "5 4" : undefined}
                    opacity={dashed ? 0.62 : 1}
                  />
                );
              })}
              {rows.map(
                (row, i) =>
                  recorded(row) && (
                    <circle
                      key={row.key}
                      cx={x(i)}
                      cy={y(row[key])}
                      r={!active && selected === row.key ? 5 : 3}
                      stroke="white"
                      strokeWidth="1"
                    />
                  ),
              )}
            </g>
          ))}
          {rows.map((row, i) => {
            const left = i ? (x(i - 1) + x(i)) / 2 : L - 8;
            const right = i < rows.length - 1 ? (x(i) + x(i + 1)) / 2 : W - R + 8;
            const showTick = i % Math.ceil(rows.length / (compact ? 5 : 8)) === 0;
            const description = recorded(row)
              ? "实际营收 " + formatCents(row.actual) + "，流水利润 " + formatCents(row.profit)
              : row.gapLabel || "暂无完整流水";
            return (
              <g key={row.key}>
                {showTick && (!active || Math.abs(x(i) - tagX) >= 47) && (
                  <text x={x(i)} y={H - 10} textAnchor="middle">
                    {row.label}
                  </text>
                )}
                <rect
                  tabIndex={0}
                  role="button"
                  aria-label={row.title + "，" + description}
                  aria-pressed={selected === row.key}
                  data-point={row.key}
                  x={left}
                  y={T - 8}
                  width={right - left}
                  height={H - T - B + 16}
                  fill={!active && selected === row.key ? "#7228d60d" : "transparent"}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "touch") setHover(row.key);
                  }}
                  onPointerLeave={() => setHover(null)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) setHover(row.key);
                  }}
                  onBlur={() => setHover(null)}
                  onClick={() => onSelect(row.key)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setHover(null);
                    } else if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(row.key);
                    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault();
                      const next = i + (e.key === "ArrowRight" ? 1 : -1);
                      plot.current
                        ?.querySelectorAll<SVGRectElement>("rect[data-point]")
                        [next]?.focus({ preventScroll: true });
                    }
                  }}
                />
              </g>
            );
          })}
          {active && (
            <g pointerEvents="none" aria-hidden="true" key={active.key + "-guide"}>
              <line
                x1={x(index)}
                x2={x(index)}
                y1={9}
                y2={H - 27}
                stroke="#9055d6"
                strokeWidth={1.35}
                strokeDasharray="4 4"
              />
              {ys.map((v, i) => (
                <g key={i} className="pdl-peak" fill={series[i].color}>
                  <circle cx={x(index)} cy={v} r={11} opacity={0.16} />
                  <circle cx={x(index)} cy={v} r={5.4} stroke="white" strokeWidth={2.2} />
                </g>
              ))}
              <rect x={tagX - 25} y={H - 25} width={50} height={23} rx={7} fill="var(--cta)" />
              <text className="pdl-tag" x={tagX} y={H - 9} textAnchor="middle">
                {active.label}
              </text>
            </g>
          )}
        </svg>
        {active && (
          <Preview
            row={active}
            previous={rows[index - 1]}
            grain={grain}
            scale={scale}
            x={x(index) / W}
            edge={edge / W}
            top={(ys.length ? Math.min(...ys) : edge / 2) / W}
            bottom={(ys.length ? Math.max(...ys) : edge / 2) / W}
          />
        )}
      </div>
      <button type="button" className="pdl-summary" onClick={() => onSelect(summary.key)}>
        <b>{grain === "week" ? summary.title : summary.label}</b>
        {recorded(summary)
          ? series.map(({ key, name }) => (
              <span key={key}>
                {name}{" "}
                <span className="pdl-num" data-loss={summary[key] < 0}>
                  {formatCents(summary[key])}
                </span>
              </span>
            ))
          : summary.gapLabel || "暂无完整流水"}
        <ChevronRight />
      </button>
    </>
  );
}

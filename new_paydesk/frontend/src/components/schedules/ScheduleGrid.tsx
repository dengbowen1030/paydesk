import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Store } from "lucide-react";
import { SHIFT_META, SHIFT_ORDER, addDaysYmd, formatYmdWithWeekday } from "@/lib/format";
import type { ShiftKey } from "@/api/types";
import "@/styles/schedule-grid.css";

type Shop = { id: string; name: string };

interface RangeProps {
  daily: boolean;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  resetLabel?: string;
  selectedDate: string;
  mondayYmd: string;
  sundayYmd: string;
  setSelectedDate: (date: string) => void;
  setViewMode: (mode: "week" | "daily") => void;
  children: ReactNode;
}

export function ScheduleRangeControls({
  daily,
  minDate,
  maxDate,
  disabled,
  resetLabel,
  selectedDate,
  mondayYmd,
  sundayYmd,
  setSelectedDate,
  setViewMode,
  children,
}: RangeProps) {
  const step = (direction: number) => {
    const date = addDaysYmd(selectedDate, (daily ? 1 : 7) * direction);
    // The first and last weeks of a grab plan can be partial weeks.
    setSelectedDate(minDate && date < minDate ? minDate : maxDate && date > maxDate ? maxDate : date);
  };
  const atStart = minDate != null && (daily ? selectedDate : mondayYmd) <= minDate;
  const atEnd = maxDate != null && (daily ? selectedDate : sundayYmd) >= maxDate;
  return (
    <div className="pd-card pd-toolbar pd-roster-tools">
      <label className="pd-roster-date">
        {daily
          ? formatYmdWithWeekday(selectedDate)
          : mondayYmd.replaceAll("-", ".") +
            "—" +
            (mondayYmd.slice(0, 4) === sundayYmd.slice(0, 4) ? sundayYmd.slice(5) : sundayYmd).replaceAll(
              "-",
              ".",
            )}
        <ChevronDown size={16} />
        <input
          type="date"
          aria-label="选择排班日期"
          min={minDate}
          max={maxDate}
          disabled={disabled}
          value={selectedDate}
          onClick={(event) => {
            try {
              event.currentTarget.showPicker?.();
            } catch {
              // The native input remains keyboard-accessible if the browser blocks the picker.
            }
          }}
          onChange={(event) => {
            if (event.target.value && event.target.validity.valid) setSelectedDate(event.target.value);
          }}
        />
      </label>
      <div className="pd-roster-step">
        <button disabled={disabled || atStart} onClick={() => step(-1)}>
          {daily ? "前一天" : "上一周"}
        </button>
        <button disabled={disabled} onClick={() => setSelectedDate("")}>
          {resetLabel ?? (daily ? "今天" : "本周")}
        </button>
        <button disabled={disabled || atEnd} onClick={() => step(1)}>
          {daily ? "后一天" : "下一周"}
        </button>
      </div>
      <div className="pd-roster-mode">
        <button disabled={disabled} aria-pressed={!daily} onClick={() => setViewMode("week")}>
          周视图
        </button>
        <button disabled={disabled} aria-pressed={daily} onClick={() => setViewMode("daily")}>
          日视图
        </button>
      </div>
      {children}
    </div>
  );
}

interface GridProps {
  shops: Shop[];
  dates: string[];
  today: string;
  initialShopId?: string;
  onDate?: (date: string) => void;
  isDateDisabled?: (date: string) => boolean;
  renderCell: (shopId: string, date: string, slot: ShiftKey) => ReactNode;
  renderSummary?: (shopId: string) => ReactNode;
}

export function WeekScheduleGrid({
  shops,
  dates,
  today,
  initialShopId,
  onDate,
  isDateDisabled,
  renderCell,
  renderSummary,
}: GridProps) {
  const [expanded, setExpanded] = useState<string[]>();
  const open =
    expanded && (!expanded.length || expanded.some((id) => shops.some((s) => s.id === id)))
      ? expanded
      : initialShopId && shops.some((shop) => shop.id === initialShopId)
        ? [initialShopId]
        : shops.slice(0, 1).map((s) => s.id);
  const cols = 1 + dates.length;
  return (
    <div className="pd-grid-scroll" tabIndex={0} aria-label="门店排班表">
      <table
        className="pd-week-grid"
        style={{ minWidth: `var(--pd-week-min-width, ${Math.max(320, cols * 108)}px)` }}
      >
        <thead>
          <tr>
            <th>班次 / 时间</th>
            {dates.map((day) => {
              const label = (
                <>
                  周{"日一二三四五六"[new Date(day).getUTCDay()]}
                  {day === today && " · 今天"}
                  <b>{day.slice(-2)}</b>
                </>
              );
              return (
                <th key={day} data-today={day === today}>
                  {onDate ? (
                    <button type="button" disabled={isDateDisabled?.(day)} onClick={() => onDate(day)}>
                      {label}
                    </button>
                  ) : (
                    label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        {shops.map((shop) => {
          const active = open.includes(shop.id);
          const Arrow = active ? ChevronDown : ChevronRight;
          return (
            <tbody key={shop.id}>
              <tr>
                <th colSpan={cols} scope="rowgroup">
                  <button
                    type="button"
                    aria-expanded={active}
                    className="pd-week-shop"
                    onClick={() =>
                      setExpanded(active ? open.filter((id) => id !== shop.id) : [...open, shop.id])
                    }
                  >
                    <Arrow size={16} />
                    <Store size={18} />
                    {shop.name}
                    {renderSummary?.(shop.id)}
                  </button>
                </th>
              </tr>
              {active &&
                Object.values(SHIFT_META).map(({ key, label, timeRange }) => (
                  <tr key={key}>
                    <th scope="row">
                      {label}
                      <small>{timeRange}</small>
                    </th>
                    {dates.map((day) => (
                      <td key={day} data-today={day === today}>
                        {renderCell(shop.id, day, key)}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

export function DayScheduleGrid({
  shops,
  date,
  renderCell,
}: Pick<GridProps, "shops" | "renderCell"> & { date: string }) {
  return (
    <>
      {shops.map((shop) => (
        <section className="pd-roster-day" key={shop.id}>
          <h3>{shop.name}</h3>
          {SHIFT_ORDER.map((slot) => (
            <div className="pd-ops-between" key={slot}>
              <span>
                {SHIFT_META[slot].label}
                <small className="block">{SHIFT_META[slot].timeRange}</small>
              </span>
              {renderCell(shop.id, date, slot)}
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

import { useId, useState } from "react";
import { DesignIcon } from "@/components/employee/PayDeskUI";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getHoursRange, type HoursPeriod } from "@/features/schedules/useEmployeeHomeData";
import { addDaysYmd } from "@/lib/format";
import { cn } from "@/lib/utils";

export function formatHomeDate(value: string, includeYear = false) {
  const [year, month, day] = value.split("-").map(Number);
  return `${includeYear ? `${year}年` : ""}${month}月${day}日`;
}

/** Recent-period list from Figma, with a native field for dates outside the list. */
export function HomeHoursDateControl({
  period,
  anchor,
  displayValue,
  onChange,
}: {
  period: HoursPeriod;
  anchor: string;
  displayValue: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const title = period === "week" ? "选择周次" : period === "month" ? "选择月份" : "选择日期";
  const selectedRange = getHoursRange(anchor, period);
  const options = Array.from({ length: 12 }, (_, index) => {
    const date = period === "month"
      ? new Date(Date.UTC(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)) - 1 - index, 1)).toISOString().slice(0, 10)
      : addDaysYmd(selectedRange.startDate, -index * (period === "week" ? 7 : 1));
    const range = getHoursRange(date, period);
    return {
      value: date,
      label: period === "week"
        ? formatHomeWeekRange(range.startDate, range.endDate)
        : period === "month"
          ? `${date.slice(0, 4)}年${Number(date.slice(5, 7))}月`
          : formatHomeDate(date, date.slice(0, 4) !== anchor.slice(0, 4)),
    };
  });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="pd-home-date-control pd-home-hours-date" aria-label={`排班时长统计日期：${displayValue}`}>
          <DesignIcon name="d8511" />
          <span className="pd-home-date-value">{displayValue}</span>
          <DesignIcon name="b0229" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="pd-home-period-popover" aria-labelledby={titleId}>
        <button type="button" className="pd-home-period-heading" onClick={() => setOpen(false)}>
          <span id={titleId}>{title}</span>
          <DesignIcon name="b0229" />
        </button>
        <div className="pd-home-period-options" role="listbox" aria-labelledby={titleId}
          onKeyDown={(event) => {
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=option]"));
            const current = buttons.indexOf(event.target as HTMLButtonElement);
            const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
              : (current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
            buttons[next]?.focus();
          }}>
          {options.map((option) => (
            <button key={option.value} type="button" role="option"
              aria-selected={option.value === selectedRange.startDate}
              onClick={() => { onChange(option.value); setOpen(false); }}>
              {option.label}
            </button>
          ))}
        </div>
        <label className="pd-home-period-custom">
          <span>{period === "month" ? "其他月份" : "其他日期"}</span>
          <input type={period === "month" ? "month" : "date"}
            aria-label="排班时长统计日期"
            value={period === "month" ? anchor.slice(0, 7) : anchor}
            onChange={(event) => {
              if (event.target.value) onChange(period === "month" ? `${event.target.value}-01` : event.target.value);
            }} />
        </label>
      </PopoverContent>
    </Popover>
  );
}

export function formatHomeWeekRange(startDate: string, endDate: string) {
  const includeYear = startDate.slice(0, 4) !== endDate.slice(0, 4);
  return `${formatHomeDate(startDate, includeYear)} — ${formatHomeDate(endDate, includeYear)}`;
}

/** Keep the native, keyboard-accessible picker beneath the Figma date field. */
export function HomeDateControl({
  label,
  value,
  displayValue,
  type = "date",
  onChange,
  className,
}: {
  label: string;
  value: string;
  displayValue: string;
  type?: "date" | "month";
  onChange: (value: string) => void;
  className?: string;
}) {
  const descriptionId = useId();
  return (
    <label className={cn("pd-home-date-control", className)}>
      <DesignIcon name="d8511" />
      <span id={descriptionId} className="pd-home-date-value">{displayValue}</span>
      <DesignIcon name="b0229" />
      <input
        type={type}
        aria-label={label}
        aria-describedby={descriptionId}
        value={value}
        onClick={(event) => {
          // The whole styled field opens the browser picker, not only its icon.
          try { event.currentTarget.showPicker?.(); } catch { /* Native input remains usable. */ }
        }}
        onChange={(event) => {
          if (event.target.value) onChange(event.target.value);
        }}
      />
    </label>
  );
}

import { useState } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import { Link } from "react-router-dom";
import { MoneyText } from "@/components/shared/MoneyText";
import {
  summarizeScheduleHours,
  type useEmployeeHomeData,
} from "@/features/schedules/useEmployeeHomeData";
import { SHIFT_META, addDaysYmd, getWeekMondayYmd, listDateRangeYmd } from "@/lib/format";
import { HomeHoursDateControl, formatHomeDate, formatHomeWeekRange } from "./HomeDateControl";
import { SectionState } from "./PayDeskUI";
import "@/styles/employee-home-metrics.css";

type Home = ReturnType<typeof useEmployeeHomeData>;
const periods = [
  ["day", "日"],
  ["week", "周"],
  ["month", "月"],
] as const;

function hoursBars({ hoursQuery, hoursRange, hoursPeriod, todayYmd }: Home) {
  const items = hoursQuery.data ?? [];
  if (hoursPeriod === "day") {
    return Object.values(SHIFT_META).map(({ key, label }) => {
      const { hours } = summarizeScheduleHours(items.filter((item) => item.slot === key));
      return { label: label.replace("班", ""), title: label, hours, highlight: hours > 0 };
    });
  }

  // Clip the first and last calendar weeks to the selected month.
  const { startDate, endDate } = hoursRange;
  const weekly = hoursPeriod === "week";
  const starts = listDateRangeYmd(startDate, endDate).filter(
    (date) => weekly || date === startDate || date === getWeekMondayYmd(date),
  );
  return starts.map((start, index) => {
    const end = starts[index + 1] ? addDaysYmd(starts[index + 1], -1) : endDate;
    const { hours } = summarizeScheduleHours(items.filter((item) => item.date >= start && item.date <= end));
    return {
      label: weekly ? "一二三四五六日"[index] : `${index + 1}周`,
      title: start === end ? formatHomeDate(start) : formatHomeWeekRange(start, end),
      highlight: start <= todayYmd && todayYmd <= end,
      hours,
    };
  });
}

function HoursChart({ home }: { home: Home }) {
  const bars = hoursBars(home);
  const maximum = Math.max(home.hoursPeriod === "month" ? 1 : 7, ...bars.map((bar) => bar.hours));
  return (
    <div className="hours-chart">
      {bars.map(({ label, title, hours, highlight }) => (
        <div
          key={label}
          className="hours-bar"
          role="img"
          tabIndex={0}
          aria-label={`${title} · ${Number(hours.toFixed(2))} 小时`}
          data-highlight={highlight}
        >
          <span className={hours ? undefined : "empty"} style={{ height: `${(hours / maximum) * 65}%` }} />
          {label}
        </div>
      ))}
    </div>
  );
}

function HoursRange({ home }: { home: Home }) {
  const { hoursRange, hoursPeriod, periodAnchor, setHoursAnchor } = home;
  const { startDate, endDate } = hoursRange;
  const display =
    hoursPeriod === "week"
      ? formatHomeWeekRange(startDate, endDate)
      : hoursPeriod === "month"
        ? `${periodAnchor.slice(0, 4)}年${Number(periodAnchor.slice(5, 7))}月`
        : formatHomeDate(periodAnchor);

  function move(direction: -1 | 1) {
    if (hoursPeriod === "month") {
      const adjacent = addDaysYmd(direction < 0 ? startDate : endDate, direction);
      setHoursAnchor(adjacent.slice(0, 7) + "-01");
    } else {
      setHoursAnchor(addDaysYmd(periodAnchor, direction * (hoursPeriod === "week" ? 7 : 1)));
    }
  }

  return (
    <div className="hours-range">
      <button type="button" aria-label="上一周期" onClick={() => move(-1)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <HomeHoursDateControl
        period={hoursPeriod}
        anchor={periodAnchor}
        displayValue={display}
        onChange={setHoursAnchor}
      />
      <button type="button" aria-label="下一周期" onClick={() => move(1)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}

export function HomeMetrics({ home }: { home: Home }) {
  const [masked, setMasked] = useState(false);
  const { hoursPeriod, hoursQuery, hoursSummary, wagesQuery } = home;
  const hours = Number(hoursSummary.hours.toFixed(2));
  const wage = wagesQuery.data;
  return (
    <div className="numbers">
      <section className="card hours" aria-label="排班时长">
        <div className="head">
          <h2>排班时长</h2>
          <div className="hours-tabs" role="group" aria-label="统计周期">
            {periods.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === hoursPeriod}
                onClick={() => home.setHoursPeriod(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <SectionState
          loading={hoursQuery.isLoading}
          error={hoursQuery.error}
          retry={() => void hoursQuery.refetch()}
        >
          <div className="hours-measure">
            <div>
              <div className="hours-total" role="status" aria-label={`${hours} 小时`}>
                <b>{hours}</b>小时
              </div>
              <small>{hoursSummary.count} 个班次</small>
            </div>
            <HoursChart home={home} />
          </div>
          <HoursRange home={home} />
        </SectionState>
      </section>
      <section className="card salary" aria-label="本月工资">
        <SectionState
          loading={wagesQuery.isLoading}
          error={wagesQuery.error}
          retry={() => void wagesQuery.refetch()}
        >
          <Link to="/employee/wages" className="salary-link">
            <span className="salary-label">
              <b>{Number(home.month.slice(5))} 月工资</b>
              {wage && <span className="badge mint">已公布</span>}
            </span>
            {wage ? (
              <strong>
                <span className="sr-only">本月应发总额</span>
                {masked ? (
                  "¥ ••••••"
                ) : (
                  <MoneyText
                    cents={wage.totalAmountCents}
                    className={wage.totalAmountCents < 0 ? undefined : "text-inherit"}
                  />
                )}
              </strong>
            ) : (
              <small>本月暂无已公布工资</small>
            )}
            <ChevronRight aria-hidden="true" />
          </Link>
          {wage && (
            <button
              type="button"
              className="icon"
              aria-label={masked ? "显示工资" : "隐藏工资"}
              onClick={() => setMasked((value) => !value)}
            >
              {masked ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          )}
        </SectionState>
      </section>
    </div>
  );
}

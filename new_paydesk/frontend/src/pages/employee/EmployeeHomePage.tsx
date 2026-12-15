import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarOff,
  ChevronRight,
  CircleCheck,
  Clock,
  Coffee,
  Moon,
  MoonStar,
  RotateCcw,
  Store,
  Sun,
  Sunrise,
} from "lucide-react";
import type { EmployeeScheduleItem, ShiftKey } from "@/api/types";
import { EmployeeHomeTools } from "@/components/employee/EmployeeHomeTools";
import { HomeMetrics } from "@/components/employee/HomeMetrics";
import { HomeReminders } from "@/components/employee/HomeReminders";
import { useScheduleNotices } from "@/components/employee/ScheduleNotices";
import { formatHomeDate } from "@/components/employee/HomeDateControl";
import { SectionState } from "@/components/employee/PayDeskUI";
import { summarizeScheduleHours, useEmployeeHomeData } from "@/features/schedules/useEmployeeHomeData";
import { SHIFT_META, addDaysYmd, formatBeijingHHmm, formatYmdWithWeekday } from "@/lib/format";
import "@/styles/employee-home.css";

type Home = ReturnType<typeof useEmployeeHomeData>;
const shiftIcons = { morning: Sunrise, afternoon: Sun, evening: Moon, overnight: MoonStar };

// 插画跟随北京时间，班次名称与打卡入口始终来自排班。未到班时两者可能不同。
function timeOfDay(nowMs: number): { period: ShiftKey; greeting: string } {
  const hour = Number(formatBeijingHHmm(nowMs).slice(0, 2));
  if (hour < 6 || hour >= 23) return { period: "overnight", greeting: "夜班辛苦了" };
  if (hour < 13) return { period: "morning", greeting: hour < 11 ? "早上好" : "中午好" };
  if (hour < 18) return { period: "afternoon", greeting: "下午好" };
  return { period: "evening", greeting: "晚上好" };
}

function ShiftTime({ slot }: { slot: ShiftKey }) {
  const { timeRange, crossesMidnight } = SHIFT_META[slot];
  const [start, end] = timeRange.split("–");
  return (
    <>
      {start}
      <span className="separator">–</span>
      {crossesMidnight && <small>次日</small>}
      {end}
    </>
  );
}

function ShiftLabel({ slot, withIcon = false }: { slot: ShiftKey; withIcon?: boolean }) {
  const Icon = shiftIcons[slot];
  return (
    <span className={`slot ${slot}`}>
      {withIcon && <Icon aria-hidden="true" />}
      {SHIFT_META[slot].label}
    </span>
  );
}

function workUrl(shift: EmployeeScheduleItem, shopId?: string) {
  const params = new URLSearchParams({ shiftId: shift.id });
  if (shopId && shift.shopIds.length > 1) params.set("shopId", shopId);
  return "/employee/work?" + params;
}

function NoShift({ next }: { next?: EmployeeScheduleItem }) {
  return (
    <>
      <div className="banner">
        <h2>今日班次</h2>
        <p className="rest-title">今天暂无排班</p>
      </div>
      <div className="next-shift">
        {next ? (
          <Link to={`/employee/schedules?date=${next.date}`} className="nearline">
            <span className="tile">
              <Coffee aria-hidden="true" />
            </span>
            <span>
              <b>
                下一班 · {formatHomeDate(next.date)} {SHIFT_META[next.slot].label}
              </b>
              <span className="next-info">
                <ShiftTime slot={next.slot} /> · {next.shopNames.join("、")}
              </span>
            </span>
            <ChevronRight aria-hidden="true" />
          </Link>
        ) : (
          <div className="nearline">
            <span className="tile">
              <CalendarOff aria-hidden="true" />
            </span>
            <b>近期暂无排班</b>
            <Link className="link" to="/employee/grab">
              进入抢班中心
              <ChevronRight aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

function CurrentShift({ home }: { home: Home }) {
  const shift = home.currentShift;
  if (!shift) return <NoShift next={home.recentSchedules.find((item) => item.date > home.todayYmd)} />;
  const pending = home.nowMs < Date.parse(shift.startsAt);
  const ended = home.nowMs >= Date.parse(shift.endsAt);
  const { hours } = summarizeScheduleHours([shift]);
  const checkins = new Map(shift.shopCheckins.map((item) => [item.shopId, item]));
  const checked = shift.shopIds.filter((id) => checkins.get(id)?.checkedIn).length;
  const count = shift.shopIds.length;
  return (
    <>
      <div className="banner">
        <div className="shiftname">
          <h2>{shift.date === home.todayYmd ? "今日班次" : "当前跨夜班次"}</h2>
          <ShiftLabel slot={shift.slot} withIcon />
        </div>
        <p className="time">
          <ShiftTime slot={shift.slot} />
        </p>
        <div className="meta">
          <i className={pending ? "upcoming" : ended ? "ended" : "live"} aria-hidden="true" />
          {pending ? "未开始" : ended ? "已结束" : "进行中"}
          <span />共 {Number(hours.toFixed(2))} 小时
          <span />
          {count} 家门店
        </div>
      </div>
      <div className="shoparea">
        <div className="head">
          <div className="group">
            <h3>门店打卡</h3>
            <div className="meter" aria-label={`已打卡 ${checked} / ${count} 家`}>
              <b>{checked}</b> / {count}
              <span className="progress" aria-hidden="true">
                <span style={{ width: `${(100 * checked) / Math.max(1, count)}%` }} />
              </span>
            </div>
          </div>
          <Link to={workUrl(shift)} className="link">
            {checked === count ? "进入工作台" : "当班工作台"}
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
        {shift.shopIds.map((id, index) => {
          const check = checkins.get(id);
          const status = check?.checkedOut ? "已下班" : check?.checkedIn ? "已打卡" : "未打卡";
          const timestamp = check?.checkedOut ? check.exitedAt : check?.checkedIn ? check.enteredAt : null;
          const punch = !check?.checkedIn && !pending && !ended;
          const name = shift.shopNames[index] ?? check?.shopName ?? id;
          return (
            <div className="shop" key={id}>
              <div className="shopname">
                <span className={`tile ${index % 2 ? "mint" : "peach"}`}>
                  <Store aria-hidden="true" />
                </span>
                <span className="shop-label" title={name}>
                  {name}
                </span>
              </div>
              <span className={`state ${check?.checkedOut ? "dim" : check?.checkedIn ? "" : "wait"}`}>
                {check?.checkedIn ? <CircleCheck aria-hidden="true" /> : <Clock aria-hidden="true" />}
                {status}
                {timestamp && " " + formatBeijingHHmm(timestamp)}
              </span>
              <Link className={punch ? "punch" : "record"} to={workUrl(shift, id)}>
                {punch ? (
                  <>
                    去打卡
                    <ArrowRight aria-hidden="true" />
                  </>
                ) : (
                  <>
                    {check?.checkedIn || ended ? "查看记录" : "查看班次"}
                    <ChevronRight aria-hidden="true" />
                  </>
                )}
              </Link>
            </div>
          );
        })}
      </div>
    </>
  );
}

function RecentSchedule({ home }: { home: Home }) {
  const { todayYmd, rangeEndYmd, selectedYmd, selectedSchedules, schedulesQuery, selectedDayQuery } = home;
  const days = Array.from({ length: 7 }, (_, i) => addDaysYmd(todayYmd, i));
  const outside = selectedYmd < todayYmd || selectedYmd > rangeEndYmd;
  return (
    <section className="card recent" aria-label="近期排班">
      <div className="head">
        <div className="group">
          <h2>近期排班</h2>
          <small>
            {todayYmd.slice(5).replace("-", "/")} – {rangeEndYmd.slice(5).replace("-", "/")}
          </small>
        </div>
        {selectedYmd === todayYmd ? (
          <Link className="link" to="/employee/schedules">
            全部排班
            <ChevronRight aria-hidden="true" />
          </Link>
        ) : (
          <button type="button" className="link" onClick={() => home.selectDate(null)}>
            回到今天
            <RotateCcw aria-hidden="true" />
          </button>
        )}
      </div>
      <SectionState
        loading={schedulesQuery.isLoading}
        error={schedulesQuery.error}
        retry={() => void schedulesQuery.refetch()}
      >
        <div className="week" role="group" aria-label="选择排班日期">
          {days.map((date) => {
            const shifts = home.recentSchedules.filter((item) => item.date === date);
            const label = formatYmdWithWeekday(date);
            return (
              <button
                type="button"
                key={date}
                className="day"
                aria-label={label}
                aria-pressed={selectedYmd === date}
                onClick={() => home.selectDate(date)}
              >
                <span>{date === todayYmd ? "今天" : label.slice(-2)}</span>
                <strong>{Number(date.slice(-2))}</strong>
                {shifts.length === 1 ? (
                  <ShiftLabel slot={shifts[0].slot} />
                ) : (
                  <span className={shifts.length ? "slot multiple" : "slot rest"}>
                    {shifts.length ? `${shifts.length} 班` : "无班"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {outside && <h3 className="other-date">{formatYmdWithWeekday(selectedYmd)}</h3>}
        <SectionState
          loading={selectedDayQuery.isLoading}
          error={selectedDayQuery.error}
          retry={() => void selectedDayQuery.refetch()}
        >
          {selectedSchedules.length ? (
            selectedSchedules.map((item) => (
              <Link key={item.id} className="nearline" to={`/employee/schedules?date=${item.date}`}>
                <ShiftLabel slot={item.slot} withIcon />
                <b>
                  <ShiftTime slot={item.slot} />
                </b>
                <span className="shops">
                  <Store aria-hidden="true" />
                  {item.shopNames.join("、")}
                </span>
                <ChevronRight aria-hidden="true" />
              </Link>
            ))
          ) : (
            <div className="nearline">
              <span className="shops">
                <CalendarOff aria-hidden="true" />
                这天暂无排班
              </span>
              {selectedYmd >= todayYmd && (
                <Link className="link" to="/employee/grab">
                  看看可抢班次
                  <ChevronRight aria-hidden="true" />
                </Link>
              )}
            </div>
          )}
        </SectionState>
      </SectionState>
    </section>
  );
}

export function EmployeeHomePage() {
  const home = useEmployeeHomeData();
  const inbox = useScheduleNotices();
  const [open, setOpen] = useState(false);
  if (!home.user) return null;
  const { period, greeting } = timeOfDay(home.nowMs);
  return (
    <div className="pd-employee-overview" data-time={period}>
      <header>
        <h1>
          {greeting}，{home.user.name}
        </h1>
        <EmployeeHomeTools home={home} inbox={inbox} open={open} onOpenChange={setOpen} />
      </header>
      <div className="grid">
        <section className="card current" aria-label="今日班次">
          <SectionState
            loading={home.schedulesQuery.isLoading}
            error={home.schedulesQuery.error}
            retry={() => void home.schedulesQuery.refetch()}
          >
            <CurrentShift home={home} />
          </SectionState>
        </section>
        <HomeReminders home={home} inbox={inbox} onOpenInbox={() => setOpen(true)} />
        <RecentSchedule home={home} />
        <HomeMetrics home={home} />
      </div>
    </div>
  );
}

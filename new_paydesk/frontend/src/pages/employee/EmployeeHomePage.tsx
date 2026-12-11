import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/shared/MoneyText";
import {
  HomeDateControl,
  HomeHoursDateControl,
  formatHomeDate,
  formatHomeWeekRange,
} from "@/components/employee/HomeDateControl";
import {
  DesignIcon,
  MonthLabel,
  SectionState,
} from "@/components/employee/PayDeskUI";
import {
  useEmployeeHomeData,
  type HoursPeriod,
} from "@/features/schedules/useEmployeeHomeData";
import {
  SHIFT_META,
  addDaysYmd,
  formatBeijingDateTime,
  formatYmdWithWeekday,
} from "@/lib/format";
import "@/styles/employee-home.css";
export function EmployeeHomePage() {
  const d = useEmployeeHomeData();
  if (!d.user) return null;
  const shift = d.currentShift;
  const nextShift = d.recentSchedules.find((item) => item.date > d.todayYmd);
  const checked =
    shift?.shopCheckins.filter((item) => item.checkedIn).length ?? 0;
  const days = Array.from({ length: 7 }, (_, index) =>
    addDaysYmd(d.todayYmd, index),
  );
  const timeOffsets = {
    morning: [0, 7],
    afternoon: [7, 5],
    evening: [12, 5],
    overnight: [17, 7],
  };
  const offset = shift ? timeOffsets[shift.slot] : [0, 0];
  return (
    <div className="pd-home-page">
      <header className="pd-page-heading">
        <div>
          <h1 className="pd-page-title">首页</h1>
          <p className="pd-home-greeting">你好，{d.user.name}</p>
        </div>
        <HomeDateControl
          label="查看排班日期"
          value={d.selectedYmd}
          displayValue={`${formatHomeDate(d.selectedYmd, true)} ${formatYmdWithWeekday(d.selectedYmd).slice(-2)}`}
          onChange={d.selectDate}
          className="pd-home-heading-date"
        />
      </header>
      <div className="pd-home-layout">
        <div className="pd-home-left">
          <section className={`pd-home-current${shift ? "" : " is-empty"}`} aria-label="今日班次">
            <SectionState
              loading={d.schedulesQuery.isLoading}
              error={d.schedulesQuery.error}
              retry={() => void d.schedulesQuery.refetch()}
            >
              {shift ? (
                <>
                  <div className="pd-home-shift">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="!text-white text-[17px] font-bold">
                        {shift.date === d.todayYmd
                          ? "今日班次"
                          : "当前跨夜班次"}
                      </h2>
                      <span className="pd-badge">
                        {SHIFT_META[shift.slot].label}
                      </span>
                    </div>
                    <p className="pd-home-time">
                      {SHIFT_META[shift.slot].timeRange}
                    </p>
                    <div className="pd-home-shift-axis">
                      <p>班次时段</p>
                      <div className="pd-shift-timeline">
                        <span
                          style={{
                            marginLeft: `${(offset[0] / 24) * 100}%`,
                            width: `${(offset[1] / 24) * 100}%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between">
                        <span>06:00</span>
                        <span>12:00</span>
                        <span>18:00</span>
                        <span>24:00</span>
                      </div>
                    </div>
                  </div>
                  <div className="pd-checkin-panel">
                    <div className="pd-home-checkin-heading flex justify-between items-center min-h-[26px]">
                      <span>打卡进度</span>
                      <span className="text-[#6423c6]">
                        {checked} / {shift.shopIds.length} 家
                      </span>
                    </div>
                    <div className="flex gap-[5px]">
                      {shift.shopIds.map((id) => (
                        <span
                          key={id}
                          className={`h-[5px] flex-1 rounded-full ${shift.shopCheckins.some((item) => item.shopId === id && item.checkedIn) ? "bg-[#7c2ee6]" : "bg-[#f2eafd]"}`}
                        />
                      ))}
                    </div>
                    {shift.shopIds.map((id, index) => {
                      const check = shift.shopCheckins.find(
                        (item) => item.shopId === id,
                      );
                      return (
                        <div key={id} className="pd-checkin-shop">
                          <span>
                            <DesignIcon name="a5d81" />
                            <span className="truncate">
                              {shift.shopNames[index]}
                            </span>
                          </span>
                          <span
                            className={`pd-badge ${check?.checkedIn ? "pd-badge-success" : "pd-badge-warning"}`}
                          >
                            {check?.checkedIn
                              ? `已打卡 ${formatBeijingDateTime(check.enteredAt).split(" ")[1]?.slice(0, 5) ?? ""}`
                              : "未打卡"}
                          </span>
                        </div>
                      );
                    })}
                    <Button
                      className="pd-primary self-end mt-auto h-10"
                      asChild
                    >
                      <Link
                        to={`/employee/work?shiftId=${encodeURIComponent(shift.id)}`}
                      >
                        {checked === shift.shopIds.length
                          ? "进入工作台"
                          : "去打卡"}
                      </Link>
                    </Button>
                  </div>
                </>
              ) : (
                <div className="pd-home-empty-shift">
                  <h2><span className="pd-home-section-icon"><DesignIcon name="d8511" /></span>今日班次</h2>
                  <p className="pd-home-empty-title">今天暂无排班</p>
                  {nextShift ? (
                    <Link className="pd-home-next-shift" to="/employee/schedules">
                      <DesignIcon name="d5310" />
                      <span>
                        <strong>下一班 · {formatHomeDate(nextShift.date)} {SHIFT_META[nextShift.slot].label}</strong>
                        <span>{SHIFT_META[nextShift.slot].timeRange} · {nextShift.shopNames.join("、")}</span>
                      </span>
                    </Link>
                  ) : (
                    <div className="pd-home-next-shift">
                      <span><strong>近期暂无排班</strong><span>可以查看近期排班，或前往抢班中心。</span></span>
                      <Button variant="outline" className="text-[#6423c6]" asChild><Link to="/employee/grab">进入抢班中心</Link></Button>
                    </div>
                  )}
                </div>
              )}
            </SectionState>
          </section>
          <section className="pd-card pd-recent">
            <div className="flex justify-between items-center gap-2">
              <h2 className="text-[19px] font-bold flex gap-2 items-center">
                <span className="pd-home-section-icon"><DesignIcon name="d8511" /></span>
                近期排班
              </h2>
              <span className="text-xs text-[#67576e]">
                {d.todayYmd.slice(5).replace("-", " / ")} -{" "}
                {d.rangeEndYmd.slice(5).replace("-", " / ")}
              </span>
            </div>
            <SectionState
              loading={d.schedulesQuery.isLoading}
              error={d.schedulesQuery.error}
              retry={() => void d.schedulesQuery.refetch()}
            >
              <div className="pd-recent-days">
                {days.map((date, index) => {
                  const count = d.recentSchedules.filter(
                    (s) => s.date === date,
                  ).length;
                  return (
                    <button
                      key={date}
                      aria-pressed={d.selectedYmd === date}
                      onClick={() => d.selectDate(date)}
                      aria-label={formatYmdWithWeekday(date)}
                    >
                      <span>
                        {index === 0
                          ? "今天"
                          : formatYmdWithWeekday(date).slice(-2)}
                      </span>
                      <strong>{Number(date.slice(8))}</strong>
                      <span>{count ? `${count} 班` : "无排班"}</span>
                    </button>
                  );
                })}
              </div>
            </SectionState>
            <div className="border-t border-[var(--pd-border)] pt-4">
              <h3 className="font-bold text-sm mb-4">
                {formatYmdWithWeekday(d.selectedYmd)}
              </h3>
              <SectionState
                loading={d.selectedDayQuery.isLoading}
                error={d.selectedDayQuery.error}
                retry={() => void d.selectedDayQuery.refetch()}
              >
                <div className="space-y-2">
                  {d.selectedSchedules.length ? (
                    d.selectedSchedules.map((item) => (
                      <Link
                        key={item.id}
                        to="/employee/schedules"
                        className="pd-schedule-row"
                      >
                        <strong>{SHIFT_META[item.slot].label}</strong>
                        <span>{SHIFT_META[item.slot].timeRange}</span>
                        <span className="flex items-center gap-2 text-xs text-[#67576e]">
                          <DesignIcon name="a5d81" />
                          {item.shopNames.join("、")}
                        </span>
                      </Link>
                    ))
                  ) : (
                    <p className="pd-home-empty-day"><DesignIcon name="d8511" />这天暂无排班</p>
                  )}
                </div>
              </SectionState>
            </div>
          </section>
        </div>
        <div className="pd-home-right">
          <section className="pd-card pd-home-card pd-home-reminders">
            <h2>提醒</h2>
            <SectionState
              loading={d.shiftChangesQuery.isLoading}
              error={d.shiftChangesQuery.error}
              retry={() => void d.shiftChangesQuery.refetch()}
            >
              <Link
                to="/employee/schedules?tab=changes"
                className={`pd-reminder-primary${d.pendingForMe.length ? "" : " is-empty"}`}
              >
                <span className="pd-reminder-icon">
                  <DesignIcon name="11457" />
                </span>
                <span className="flex-1 min-w-0">
                  <strong className="text-sm text-[var(--pd-ink)]">
                    调班待确认
                  </strong>
                  <span className="block text-xs text-[#67576e] mt-1">
                    {d.pendingForMe.length
                      ? "有同事的调班申请等待你处理"
                      : "暂无待确认事项"}
                  </span>
                </span>
                <strong className="text-[#7c2ee6] text-base">
                  {d.pendingForMe.length} 项
                </strong>
                <DesignIcon name="a83da" />
              </Link>
            </SectionState>
            <SectionState
              loading={d.grabPlansQuery.isLoading}
              error={d.grabPlansQuery.error}
              retry={() => void d.grabPlansQuery.refetch()}
            >
              <Link
                to="/employee/grab"
                className="flex items-center gap-2.5 mb-4"
              >
                <span className="pd-reminder-icon">
                  <DesignIcon name="75ec7" />
                </span>
                <span className="flex-1 min-w-0">
                  <strong className="text-[15px] block truncate text-[var(--pd-ink)]">
                    {d.featuredGrabPlan?.name ?? "暂无抢班计划"}
                  </strong>
                  <span className="block text-xs mt-1">
                    {d.featuredGrabStatus?.countdownText
                      ? `${d.featuredGrabStatus.countdownLabel} ${d.featuredGrabStatus.countdownText}`
                      : "进入抢班中心查看"}
                  </span>
                </span>
                {d.featuredGrabStatus && (
                  <span className="pd-badge pd-badge-neutral">
                    {d.featuredGrabStatus.employeeBadgeLabel}
                  </span>
                )}
              </Link>
            </SectionState>
            {!d.shiftChangesQuery.error && (
              <div className="flex justify-between gap-3 border-t border-[var(--pd-border)] pt-3 text-xs">
                <span>我发起的调班</span>
                <span className="text-[#67576e]">
                  {d.myPendingOutgoing.length} 项待对方确认
                </span>
              </div>
            )}
          </section>
          <section className="pd-card pd-home-card pd-hours-card" aria-label="排班时长">
            <div className="flex justify-between items-center gap-2">
              <h2>排班时长</h2>
              <div className="pd-hours-tabs">
                {(["day", "week", "month"] as HoursPeriod[]).map(
                  (period, index) => (
                    <button
                      key={period}
                      aria-pressed={d.hoursPeriod === period}
                      onClick={() => d.setHoursPeriod(period)}
                    >
                      {["日", "周", "月"][index]}
                    </button>
                  ),
                )}
              </div>
            </div>
            <SectionState
              loading={d.hoursQuery.isLoading}
              error={d.hoursQuery.error}
              retry={() => void d.hoursQuery.refetch()}
            >
              <div className="pd-home-hours-body">
                <div>
                  <p className="pd-home-metric">
                    {Number(d.hoursSummary.hours.toFixed(2))} / h
                  </p>
                  <p className="text-xs text-[#67576e]">
                    {d.hoursSummary.count} 个班次
                  </p>
                </div>
                <HomeHoursDateControl
                  period={d.hoursPeriod}
                  anchor={d.periodAnchor}
                  displayValue={
                    d.hoursPeriod === "week"
                      ? formatHomeWeekRange(d.hoursRange.startDate, d.hoursRange.endDate)
                      : d.hoursPeriod === "month"
                        ? `${d.periodAnchor.slice(0, 4)}年${Number(d.periodAnchor.slice(5, 7))}月`
                        : formatHomeDate(d.periodAnchor)
                  }
                  onChange={d.setHoursAnchor}
                />
              </div>
            </SectionState>
          </section>
          <section className="pd-card pd-home-card min-h-[148px]">
            <div className="flex justify-between items-center">
              <h2>工资</h2>
              <span className="pd-badge pd-badge-neutral">
                <MonthLabel month={d.month} />
              </span>
            </div>
            <SectionState
              loading={d.wagesQuery.isLoading}
              error={d.wagesQuery.error}
              retry={() => void d.wagesQuery.refetch()}
            >
              {d.wagesQuery.data ? (
                <Link to="/employee/wages" className="block">
                  <div className="flex justify-between gap-2 items-center my-2">
                    <MoneyText
                      cents={d.wagesQuery.data.totalAmountCents}
                      className="pd-home-metric"
                    />
                    <span className="pd-badge pd-badge-success">已公布</span>
                  </div>
                  <p className="text-xs text-[#67576e]">本月应发总额</p>
                </Link>
              ) : (
                <p className="text-sm pd-muted mt-5">本月暂无已公布工资</p>
              )}
            </SectionState>
          </section>
        </div>
      </div>
    </div>
  );
}

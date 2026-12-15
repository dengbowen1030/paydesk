import { Fragment, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronRight, Store } from "lucide-react";
import { m2Api } from "@/api/m2";
import type { ManagerScheduleItem, ManagerShop, UserPublic } from "@/api/types";
import { useManagerToday } from "@/components/employer/useManagerToday";
import { AdminDialog } from "./AdminUI";
import {
  SHIFT_META,
  addDaysYmd,
  formatYmdWithWeekday,
  getWeekMondayYmd,
  listDateRangeYmd,
} from "@/lib/format";

export function useStaffWeek(enabled: boolean) {
  const monday = getWeekMondayYmd(useManagerToday());
  const days = listDateRangeYmd(monday, addDaysYmd(monday, 6), 7);
  const roster = useQuery({
    queryKey: ["schedules", "manager-cells", "week", monday],
    queryFn: async () => {
      const result = await m2Api.getWeekSchedules({ date: monday });
      if (result.role !== "manager") throw new Error("当前账号无权查看店长排班");
      return result.items;
    },
    enabled,
  });
  const byEmployee = useMemo(() => {
    const grouped = new Map<string, ManagerScheduleItem[]>();
    // 一个有效排班已包含当班负责的全部门店，不能按门店数累加班次。
    for (const shift of roster.data ?? []) {
      if (shift.status !== "active" || shift.isHistorical) continue;
      const rows = grouped.get(shift.employeeId) ?? [];
      rows.push(shift);
      grouped.set(shift.employeeId, rows);
    }
    for (const rows of grouped.values()) {
      rows.sort(
        (a, b) => a.date.localeCompare(b.date) || SHIFT_META[a.slot].order - SHIFT_META[b.slot].order,
      );
    }
    return grouped;
  }, [roster.data]);

  function label(person: UserPublic) {
    if (person.role === "manager") return "—";
    if (roster.error) return "加载失败";
    if (roster.isLoading) return "…";
    const count = byEmployee.get(person.id)?.length;
    return count ? `${count} 班` : "—";
  }
  return { days, byEmployee, label, roster };
}

type Week = ReturnType<typeof useStaffWeek>;

export function StaffWeekStrip({
  person,
  week,
  onOpen,
}: {
  person: UserPublic;
  week: Week;
  onOpen: () => void;
}) {
  const shifts = week.byEmployee.get(person.id) ?? [];
  const { roster } = week;
  return (
    <div className="section">
      <div className="row">
        <h3>
          <CalendarDays />
          本周排班
        </h3>
        <span className="space" />
        {shifts.some((shift) => shift.shopIds.length > 1) && <small className="multi">含跨店班次</small>}
        {shifts.length > 0 && (
          <button type="button" className="quiet" aria-label="查看本周班次" onClick={onOpen}>
            {shifts.length} 班<ChevronRight />
          </button>
        )}
      </div>
      {roster.error ? (
        <button type="button" className="link" onClick={() => void roster.refetch()}>
          排班加载失败，点击重试
        </button>
      ) : roster.isLoading ? (
        <p className="muted">正在加载排班…</p>
      ) : !shifts.length ? (
        <p className="muted">本周暂无排班</p>
      ) : (
        <div className="strip">
          {week.days.map((day, i) => {
            const rows = shifts.filter((shift) => shift.date === day);
            const names = rows.map((r) => SHIFT_META[r.slot].label + " " + r.shopNames.join("、")).join("，");
            const tip = `周${"一二三四五六日"[i]} · ${names || "未排班"}`;
            return (
              <button type="button" key={day} className="day" title={tip} aria-label={tip} onClick={onOpen}>
                <small>{"一二三四五六日"[i]}</small>
                {rows.length ? (
                  rows.map((r) => (
                    <span key={r.id} className={"s" + SHIFT_META[r.slot].order}>
                      {"早午晚凌"[SHIFT_META[r.slot].order]}
                    </span>
                  ))
                ) : (
                  <span className="off">—</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StaffWeekDialog({
  person,
  week,
  shops,
  close,
  openShop,
}: {
  person: UserPublic;
  week: Week;
  shops: ManagerShop[];
  close: () => void;
  openShop: (id: string) => void;
}) {
  const shifts = week.byEmployee.get(person.id) ?? [];
  return (
    <AdminDialog open title={person.name + " · 本周排班"} close={close}>
      <div className="pd-team">
        <div className="muted">
          {week.days[0].replaceAll("-", ".")} – {week.days[6].replaceAll("-", ".")}　共 {shifts.length} 班
        </div>
        {shifts.map((shift) => {
          const meta = SHIFT_META[shift.slot];
          return (
            <Fragment key={shift.id}>
              <div className="shiftRow">
                <b>{formatYmdWithWeekday(shift.date, true).replace("-", ".")}</b>
                <span className={"s" + meta.order}>{meta.label}</span>
                <small>{meta.timeRange.replace("–", meta.crossesMidnight ? " – 次日 " : " – ")}</small>
              </div>
              <div className="shopsOnDay">
                {shift.shopIds.map((id, i) => (
                  <button type="button" key={id} className="link" onClick={() => openShop(id)}>
                    <Store />
                    {shift.shopNames[i]}
                    {shops.some((s) => s.id === id && s.status === "inactive") && "（已停用）"}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </Fragment>
          );
        })}
        <p className="note">同一时段负责多家门店，排班计为一班，计薪时分店核算。</p>
      </div>
    </AdminDialog>
  );
}

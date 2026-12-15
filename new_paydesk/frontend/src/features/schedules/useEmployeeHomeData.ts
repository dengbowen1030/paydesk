import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m2Api } from "@/api/m2";
import { m4Api } from "@/api/m4";
import { verifySessionIdentity } from "@/api/client";
import type { EmployeeScheduleItem } from "@/api/types";
import { useAuth } from "@/contexts/AuthContext";
import {
  computeGrabPlanRuntimeStatus,
  useCalibratedNowMs,
} from "@/features/grab/grabClock";
import { SHIFT_META, addDaysYmd, getBeijingTodayYmd } from "@/lib/format";

export type HoursPeriod = "day" | "week" | "month";
export function getHoursRange(anchor: string, period: HoursPeriod) {
  const value = new Date(anchor + "T12:00:00+08:00");
  if (period === "day") return { startDate: anchor, endDate: anchor };
  if (period === "week") {
    const weekday = new Date(anchor + "T00:00:00Z").getUTCDay();
    const startDate = addDaysYmd(anchor, -((weekday + 6) % 7));
    return { startDate, endDate: addDaysYmd(startDate, 6) };
  }
  const startDate = anchor.slice(0, 7) + "-01";
  const nextMonth = new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 1),
  )
    .toISOString()
    .slice(0, 10);
  return { startDate, endDate: addDaysYmd(nextMonth, -1) };
}
export function summarizeScheduleHours(items: EmployeeScheduleItem[]) {
  const unique = [
    ...new Map(
      items
        .filter((item) => item.status !== "cancelled")
        .map((item) => [item.id, item]),
    ).values(),
  ];
  const milliseconds = unique.reduce((sum, item) => {
    const duration = Date.parse(item.endsAt) - Date.parse(item.startsAt);
    return sum + (Number.isFinite(duration) && duration > 0 ? duration : 0);
  }, 0);
  return { count: unique.length, hours: milliseconds / 3600000 };
}
function employeeSchedules(
  data: Awaited<ReturnType<typeof m2Api.getSchedules>>,
) {
  if (data.role !== "employee")
    throw new Error("当前会话角色已变更，请重新登录");
  return data.items
    .filter((item) => item.status !== "cancelled")
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        SHIFT_META[a.slot].order - SHIFT_META[b.slot].order,
    );
}
export function useEmployeeHomeData() {
  const { user } = useAuth();
  const grabPlansQuery = useQuery({
    queryKey: ["grab-plans"],
    queryFn: () => m2Api.getGrabPlans(),
    refetchInterval: 30_000,
  });
  const serverNowEpochMs =
    grabPlansQuery.data?.role === "employee"
      ? grabPlansQuery.data.serverNowEpochMs
      : undefined;
  const nowMs = useCalibratedNowMs(serverNowEpochMs);
  const todayYmd = getBeijingTodayYmd(nowMs);
  const rangeEndYmd = addDaysYmd(todayYmd, 6);
  const month = todayYmd.slice(0, 7);
  const [selectedDate, selectDate] = React.useState<string | null>(null);
  const [hoursAnchor, setHoursAnchor] = React.useState<string | null>(null);
  const [hoursPeriod, setHoursPeriod] = React.useState<HoursPeriod>("week");
  const selectedYmd = selectedDate ?? todayYmd;
  const periodAnchor = hoursAnchor ?? todayYmd;
  const hoursRange = getHoursRange(periodAnchor, hoursPeriod);
  const schedulesQuery = useQuery({
    queryKey: ["schedules", "employee-home", user?.id, todayYmd, rangeEndYmd],
    queryFn: async () =>
      employeeSchedules(
        await m2Api.getSchedules({
          startDate: addDaysYmd(todayYmd, -1),
          endDate: rangeEndYmd,
          includeHistorical: false,
        }),
      ),
  });
  const selectedDayQuery = useQuery({
    queryKey: ["schedules", "employee-home-day", user?.id, selectedYmd],
    enabled: selectedYmd < todayYmd || selectedYmd > rangeEndYmd,
    queryFn: async () =>
      employeeSchedules(
        await m2Api.getSchedules({
          startDate: selectedYmd,
          endDate: selectedYmd,
          includeHistorical: true,
        }),
      ),
  });
  const hoursQuery = useQuery({
    queryKey: [
      "schedules",
      "employee-home-hours",
      user?.id,
      hoursRange.startDate,
      hoursRange.endDate,
    ],
    queryFn: async () =>
      employeeSchedules(
        await m2Api.getSchedules({ ...hoursRange, includeHistorical: true }),
      ),
  });
  const wagesQuery = useQuery({
    queryKey: ["m4", "employee-wages", user?.id, "home", month],
    queryFn: async () => {
      const verified = await verifySessionIdentity();
      if (
        !verified ||
        verified.id !== user?.id ||
        verified.role !== "employee" ||
        verified.status !== "approved"
      )
        throw new Error("登录账号已变化，请等待界面同步");
      const result = await m4Api.wages(month);
      if (result.role !== "employee")
        throw new Error("当前会话角色已变更，请重新登录");
      const item = result.items.find((item) => item.month === month);
      return item
        ? {
            month: item.month,
            totalAmountCents: item.totalAmountCents,
            lastPublishedAt: item.lastPublishedAt,
          }
        : null;
    },
    enabled: user?.role === "employee",
  });
  const shiftChangesQuery = useQuery({
    queryKey: ["shift-changes", { status: "pending" }],
    queryFn: () => m2Api.getShiftChanges({ status: "pending" }),
    refetchInterval: 30_000,
  });
  const recentSchedules = (schedulesQuery.data ?? []).filter(
    (item) => item.date >= todayYmd,
  );
  const todaySchedules = recentSchedules.filter(
    (item) => item.date === todayYmd,
  );
  const currentShift =
    schedulesQuery.data?.find(
      (item) =>
        Date.parse(item.startsAt) <= nowMs && Date.parse(item.endsAt) > nowMs,
    ) ??
    todaySchedules.find((item) => Date.parse(item.startsAt) > nowMs) ??
    todaySchedules.at(-1) ??
    null;
  const grabPlans =
    grabPlansQuery.data?.role === "employee" ? grabPlansQuery.data.items : [];
  const featuredGrabPlan =
    grabPlans.find((p) => !p.closed && p.currentRound !== null) ??
    grabPlans.find(
      (p) =>
        !p.closed &&
        ["upcoming", "waiting_next"].includes(
          computeGrabPlanRuntimeStatus(p, nowMs).phase,
        ),
    ) ??
    grabPlans[0] ??
    null;
  const featuredGrabStatus = featuredGrabPlan
    ? computeGrabPlanRuntimeStatus(featuredGrabPlan, nowMs)
    : null;
  const pendingChanges =
    shiftChangesQuery.data?.role === "employee"
      ? shiftChangesQuery.data.items.filter((item) => item.status === "pending")
      : [];
  const selectedDayOutsideRange =
    selectedYmd < todayYmd || selectedYmd > rangeEndYmd;
  return {
    user,
    todayYmd,
    rangeEndYmd,
    month,
    nowMs,
    currentShift,
    todaySchedules,
    recentSchedules,
    selectedYmd,
    selectDate,
    selectedSchedules: (selectedDayOutsideRange
      ? (selectedDayQuery.data ?? [])
      : recentSchedules
    ).filter((item) => item.date === selectedYmd),
    selectedDayQuery: selectedDayOutsideRange
      ? selectedDayQuery
      : schedulesQuery,
    periodAnchor,
    setHoursAnchor,
    hoursPeriod,
    setHoursPeriod,
    hoursRange,
    hoursSummary: summarizeScheduleHours(hoursQuery.data ?? []),
    schedulesQuery,
    grabPlansQuery,
    shiftChangesQuery,
    hoursQuery,
    wagesQuery,
    featuredGrabPlan,
    featuredGrabStatus,
    pendingForMe: pendingChanges.filter(
      (item) => item.recipientId === user?.id,
    ),
    myPendingOutgoing: pendingChanges.filter(
      (item) => item.applicantId === user?.id,
    ),
  };
}

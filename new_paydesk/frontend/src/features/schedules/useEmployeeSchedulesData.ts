import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import { schedulePublicationApi } from "@/api/m55";
import type { EmployeeScheduleItem, EmployeeShop } from "@/api/types";
import {
  SHIFT_META,
  addDaysYmd,
  getBeijingTodayYmd,
  getWeekMondayYmd,
  listDateRangeYmd,
} from "@/lib/format";

export function useEmployeeSchedulesData() {
  const todayYmd = React.useMemo(() => getBeijingTodayYmd(), []);
  const [anchorDate, setAnchorDate] = React.useState<string>(todayYmd);
  const [shopFilter, setShopFilter] = React.useState<string>("all");

  const [historyOpen, setHistoryOpen] = React.useState<boolean>(false);
  const [historyDate, setHistoryDate] = React.useState<string>(todayYmd);

  const mondayYmd = React.useMemo(
    () => getWeekMondayYmd(anchorDate),
    [anchorDate],
  );
  const sundayYmd = React.useMemo(() => addDaysYmd(mondayYmd, 6), [mondayYmd]);
  const weekDates = React.useMemo(
    () => listDateRangeYmd(mondayYmd, sundayYmd, 7),
    [mondayYmd, sundayYmd],
  );

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listShops(),
  });

  const weekQuery = useQuery({
    queryKey: [
      "schedules",
      "employee-week",
      mondayYmd,
      shopFilter === "all" ? null : shopFilter,
    ],
    queryFn: () =>
      m2Api.getWeekSchedules({
        date: mondayYmd,
        shopId: shopFilter === "all" ? undefined : shopFilter,
      }),
  });

  const historyQuery = useQuery({
    queryKey: ["schedules", "history", historyDate],
    queryFn: () => m2Api.getScheduleHistory({ date: historyDate }),
    enabled: historyOpen && Boolean(historyDate),
  });

  const publicWeekQuery = useQuery({
    queryKey: ["schedules", "public-week", mondayYmd, shopFilter],
    queryFn: () =>
      schedulePublicationApi.getWeek(
        mondayYmd,
        shopFilter === "all" ? undefined : shopFilter,
      ),
    refetchInterval: 15_000,
  });

  const shops: EmployeeShop[] = React.useMemo(
    () => shopsQuery.data?.items ?? [],
    [shopsQuery.data],
  );

  const weekItems: EmployeeScheduleItem[] = React.useMemo(() => {
    if (!weekQuery.data || weekQuery.data.role !== "employee") {
      return [];
    }
    return [...weekQuery.data.items].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (
        (SHIFT_META[a.slot]?.order ?? 99) - (SHIFT_META[b.slot]?.order ?? 99)
      );
    });
  }, [weekQuery.data]);

  const itemsByDate = React.useMemo(() => {
    const map = new Map<string, EmployeeScheduleItem[]>();
    for (const d of weekDates) {
      map.set(d, []);
    }
    for (const item of weekItems) {
      const arr = map.get(item.date);
      if (arr) {
        arr.push(item);
      } else {
        map.set(item.date, [item]);
      }
    }
    return map;
  }, [weekDates, weekItems]);

  const goPrevWeek = React.useCallback(() => {
    setAnchorDate((prev) => addDaysYmd(getWeekMondayYmd(prev), -7));
  }, []);

  const goThisWeek = React.useCallback(() => {
    setAnchorDate(todayYmd);
  }, [todayYmd]);

  const goNextWeek = React.useCallback(() => {
    setAnchorDate((prev) => addDaysYmd(getWeekMondayYmd(prev), 7));
  }, []);

  const openHistoryDrawer = React.useCallback((date?: string) => {
    if (date) {
      setHistoryDate(date);
    }
    setHistoryOpen(true);
  }, []);

  return {
    publicItems: publicWeekQuery.data?.published
      ? publicWeekQuery.data.items
      : [],
    published: publicWeekQuery.data?.published ?? false,
    isLoadingPublic: publicWeekQuery.isLoading,
    publicError: publicWeekQuery.error,
    weekError: weekQuery.error,
    refetch: () =>
      Promise.all([weekQuery.refetch(), publicWeekQuery.refetch()]),
    setAnchorDate,
    todayYmd,
    mondayYmd,
    sundayYmd,
    weekDates,
    shops,
    shopFilter,
    setShopFilter,
    isLoadingWeek: weekQuery.isLoading,
    weekItems,
    itemsByDate,
    goPrevWeek,
    goThisWeek,
    goNextWeek,
    historyOpen,
    setHistoryOpen,
    historyDate,
    setHistoryDate,
    openHistoryDrawer,
    isLoadingHistory: historyQuery.isLoading,
    historyItems: historyQuery.data?.items ?? [],
  };
}

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import { schedulePublicationApi } from "@/api/m55";
import type { EmployeeScheduleItem, EmployeeShop } from "@/api/types";
import { SHIFT_META, addDaysYmd, getBeijingTodayYmd, getWeekMondayYmd, listDateRangeYmd } from "@/lib/format";

export function useEmployeeSchedulesData(date: string) {
  const todayYmd = React.useMemo(() => getBeijingTodayYmd(), []);
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && addDaysYmd(date, 0) === date ? date : todayYmd;
  const [shopFilter, setShopFilter] = React.useState<string>("all");

  const [historyOpen, setHistoryOpen] = React.useState<boolean>(false);
  const [historyDate, setHistoryDate] = React.useState<string>(todayYmd);

  const mondayYmd = React.useMemo(() => getWeekMondayYmd(selectedDate), [selectedDate]);
  const sundayYmd = React.useMemo(() => addDaysYmd(mondayYmd, 6), [mondayYmd]);
  const weekDates = React.useMemo(() => listDateRangeYmd(mondayYmd, sundayYmd, 7), [mondayYmd, sundayYmd]);

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listShops(),
  });

  const weekQuery = useQuery({
    queryKey: ["schedules", "employee-week", mondayYmd, shopFilter === "all" ? null : shopFilter],
    refetchInterval: 15_000,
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
    queryFn: () => schedulePublicationApi.getWeek(mondayYmd, shopFilter === "all" ? undefined : shopFilter),
    refetchInterval: 15_000,
  });

  const shops: EmployeeShop[] = React.useMemo(() => shopsQuery.data?.items ?? [], [shopsQuery.data]);

  const weekItems: EmployeeScheduleItem[] = React.useMemo(() => {
    if (!weekQuery.data || weekQuery.data.role !== "employee") {
      return [];
    }
    return weekQuery.data.items
      .filter((item) => item.status !== "cancelled")
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (SHIFT_META[a.slot]?.order ?? 99) - (SHIFT_META[b.slot]?.order ?? 99);
      });
  }, [weekQuery.data]);

  const openHistoryDrawer = React.useCallback((date?: string) => {
    if (date) {
      setHistoryDate(date);
    }
    setHistoryOpen(true);
  }, []);

  return {
    publicItems: !publicWeekQuery.isError && publicWeekQuery.data?.published ? publicWeekQuery.data.items : [],
    published: publicWeekQuery.data?.published ?? false,
    isLoadingPublic: publicWeekQuery.isLoading,
    publicError: publicWeekQuery.error,
    weekError: weekQuery.error,
    shopsError: shopsQuery.error,
    refetch: () => Promise.all([weekQuery.refetch(), publicWeekQuery.refetch(), shopsQuery.refetch()]),
    selectedDate,
    todayYmd,
    mondayYmd,
    sundayYmd,
    weekDates,
    shops,
    shopFilter,
    setShopFilter,
    isLoadingWeek: weekQuery.isLoading,
    weekItems,
    historyOpen,
    setHistoryOpen,
    historyDate,
    setHistoryDate,
    openHistoryDrawer,
    isLoadingHistory: historyQuery.isLoading,
    historyItems: historyQuery.data?.items ?? [],
  };
}

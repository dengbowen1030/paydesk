import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import { schedulePublicationApi } from "@/api/m55";
import { saveScheduleCell } from "@/api/scheduleCells";
import type { ManagerScheduleItem, ShiftKey } from "@/api/types";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { useManagerToday } from "@/components/employer/useManagerToday";
import { SHIFT_META, addDaysYmd, getWeekMondayYmd, listDateRangeYmd } from "@/lib/format";

export type EmployerScheduleViewMode = "daily" | "week";
export interface ScheduleCell {
  date: string;
  slot: ShiftKey;
  shopId: string;
  shopName: string;
  previous?: ManagerScheduleItem;
  cancel?: boolean;
}

export function useEmployerSchedulesData() {
  const [viewMode, setViewMode] = useState<EmployerScheduleViewMode>(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "daily" : "week",
  );
  const [params, setParams] = useSearchParams();
  const dateParam = params.get("date") ?? "";
  const selected =
    /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && addDaysYmd(dateParam, 0) === dateParam ? dateParam : "";
  const setSelectedDate = (date: string) => {
    const next = new URLSearchParams(params);
    if (date) next.set("date", date);
    else next.delete("date");
    setParams(next, { replace: true });
  };
  const [shopIds, setShopIds] = useState<string[]>([]);
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDate, setHistoryDate] = useState("");
  const [cell, setCell] = useState<ScheduleCell | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<{ employeeId: string | null; reason?: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const intent = useSubmitIntent();
  const client = useQueryClient();
  const todayYmd = useManagerToday();
  const selectedDate = selected || todayYmd;
  const mondayYmd = getWeekMondayYmd(selectedDate);
  const sundayYmd = addDaysYmd(mondayYmd, 6);
  const weekDates = useMemo(() => listDateRangeYmd(mondayYmd, sundayYmd, 7), [mondayYmd, sundayYmd]);
  const shopsQuery = useQuery({ queryKey: ["shops"], queryFn: m1Api.listManagerShops });
  const usersQuery = useQuery({ queryKey: ["users", "schedules-lookup"], queryFn: () => m1Api.listUsers() });
  const employees = (usersQuery.data?.items ?? []).filter(
    (u) => u.role === "employee" && u.status === "approved",
  );
  const publication = useQuery({
    queryKey: ["schedules", "publication", mondayYmd],
    queryFn: () => schedulePublicationApi.getWeek(mondayYmd),
  });
  // Keep the entire roster in memory. A filtered-out assignment is not a vacancy.
  const daily = viewMode === "daily";
  const roster = useQuery({
    queryKey: ["schedules", "manager-cells", viewMode, daily ? selectedDate : mondayYmd],
    queryFn: async () => {
      const result = daily
        ? await m2Api.getSchedules({ date: selectedDate })
        : await m2Api.getWeekSchedules({ date: mondayYmd });
      if (result.role !== "manager") throw new Error("当前账号无权查看店长排班");
      return result.items;
    },
  });
  const history = useQuery({
    queryKey: ["schedules", "history", historyDate],
    queryFn: () => m2Api.getScheduleHistory({ date: historyDate }),
    enabled: historyOpen && Boolean(historyDate),
  });
  const bySlot = useMemo(() => {
    const result = new Map<string, ManagerScheduleItem[]>();
    for (const item of roster.data ?? []) {
      const key = item.date + ":" + item.slot;
      const list = result.get(key) ?? [];
      list.push(item);
      result.set(key, list);
    }
    return result;
  }, [roster.data]);
  const allShops = (shopsQuery.data?.items ?? []).filter(
    (shop) => shop.status === "active" || roster.data?.some((item) => item.shopIds.includes(shop.id)),
  );
  const visibleShops = allShops.filter((shop) => !shopIds.length || shopIds.includes(shop.id));
  const loadError = roster.error ?? shopsQuery.error ?? usersQuery.error;
  const reload = () => Promise.all([roster.refetch(), shopsQuery.refetch(), usersQuery.refetch()]);
  const openCell = (next: ScheduleCell | null) => {
    if (intent.isSubmitting || retry) return;
    intent.resetIntent();
    setCell(next);
    setError("");
    setConflict(false);
  };
  const refresh = () =>
    Promise.all(
      [
        "schedules",
        "grab-plans",
        "shift-changes",
        "handoff",
        "m4",
        "m5",
        "audit-logs",
        "schedule-notifications",
      ].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
  const submit = async (employeeId: string | null, reason?: string) => {
    if (!cell || conflict || intent.isSubmitting) return;
    const target = retry ?? { employeeId, reason: reason?.trim() };
    if (!target.employeeId && (!target.reason || target.reason.length > 500)) {
      setError("请输入 1–500 字取消原因");
      return;
    }
    const { previous, shopId, date, slot, shopName } = cell;
    const next = employees.find((employee) => employee.id === target.employeeId);
    setError("");
    try {
      const result = await intent.execute((id) =>
        saveScheduleCell(
          {
            shopId,
            date,
            slot,
            employeeId: target.employeeId,
            ...(target.reason ? { reason: target.reason } : {}),
            ...(previous ? { previousId: previous.id, previousVersion: previous.version! } : {}),
          },
          id,
        ),
      );
      setCell(null);
      setRetry(null);
      const names = [previous?.employeeName, next?.name].filter(Boolean);
      const notice = !result.published
        ? "未公开，仅保存排班"
        : result.notified === names.length && result.notified > 0
          ? "已通知" + names.join("、")
          : "已发送 " + result.notified + " 条通知";
      toast.success(
        target.employeeId ? (previous ? "已更换为" : "已添加") + (next?.name ?? "员工") : "已取消班次",
        {
          description: shopName + " · " + date + " " + SHIFT_META[slot].label + "，" + notice,
        },
      );
      await refresh();
    } catch (caught) {
      if (caught instanceof Error && caught.message === "SUBMIT_ALREADY_IN_FLIGHT") return;
      setError(caught instanceof Error ? caught.message : "排班提交失败，请重试");
      if (caught instanceof ApiClientError && caught.status >= 400 && caught.status < 500) {
        setRetry(null);
        intent.resetIntent();
        if (caught.status === 409) {
          setConflict(true);
          await refresh();
        }
      } else {
        setRetry(target);
      }
    }
  };
  return {
    todayYmd,
    selectedDate,
    setSelectedDate,
    mondayYmd,
    sundayYmd,
    weekDates,
    viewMode,
    setViewMode,
    employees,
    employeeFilter,
    setEmployeeFilter,
    allShops,
    visibleShops,
    shopIds,
    setShopIds,
    publication,
    daily,
    bySlot,
    loadError,
    reload,
    isLoading: roster.isLoading || shopsQuery.isLoading || usersQuery.isLoading,
    cell,
    openCell,
    submit,
    error,
    retry,
    conflict,
    isSaving: intent.isSubmitting,
    historyOpen,
    setHistoryOpen,
    historyDate,
    setHistoryDate,
    history,
    openHistoryDrawer: () => {
      setHistoryDate(selectedDate);
      setHistoryOpen(true);
    },
  };
}

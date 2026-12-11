import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import {
  isManagerSchedulesResponse,
  isManagerWeekScheduleResponse,
  type ManagerScheduleItem,
  type ManagerShop,
  type ShiftKey,
  type UserPublic,
} from "@/api/types";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import {
  SHIFT_META,
  addDaysYmd,
  getBeijingTodayYmd,
  getWeekMondayYmd,
  listDateRangeYmd,
} from "@/lib/format";

export type EmployerScheduleViewMode = "daily" | "week";

export function useEmployerSchedulesData() {
  const queryClient = useQueryClient();
  const todayYmd = React.useMemo(() => getBeijingTodayYmd(), []);

  const [viewMode, setViewMode] = React.useState<EmployerScheduleViewMode>(
    () =>
      typeof window !== "undefined" && window.innerWidth < 768
        ? "daily"
        : "week"
  );
  const [selectedDate, setSelectedDate] = React.useState<string>(todayYmd);
  const [shopFilter, setShopFilter] = React.useState<string>("all");
  const [employeeFilter, setEmployeeFilter] = React.useState<string>("all");
  const [slotFilter, setSlotFilter] = React.useState<"all" | ShiftKey>("all");
  const [includeHistorical, setIncludeHistorical] =
    React.useState<boolean>(true);
  const [mobileFilterOpen, setMobileFilterOpen] =
    React.useState<boolean>(false);

  // 新增 / 编辑排班弹窗状态
  const [editorOpen, setEditorOpen] = React.useState<boolean>(false);
  const [editingItem, setEditingItem] =
    React.useState<ManagerScheduleItem | null>(null);
  const [formDate, setFormDateState] = React.useState<string>(todayYmd);
  const [formSlot, setFormSlotState] = React.useState<ShiftKey>("morning");
  const [formEmployeeId, setFormEmployeeIdState] = React.useState<string>("");
  const [formShopIds, setFormShopIds] = React.useState<string[]>([]);
  const [formReason, setFormReasonState] = React.useState<string>("");
  const [formError, setFormError] = React.useState<string | null>(null);

  // 取消排班确认弹窗状态
  const [cancellingItem, setCancellingItem] =
    React.useState<ManagerScheduleItem | null>(null);

  // 变更历史抽屉状态
  const [historyOpen, setHistoryOpen] = React.useState<boolean>(false);
  const [historyDate, setHistoryDate] = React.useState<string>(todayYmd);

  const saveIntent = useSubmitIntent();
  const {
    resetIntent: resetSaveIntent,
    execute: executeSave,
    isSubmitting: isSaving,
  } = saveIntent;

  const cancelIntent = useSubmitIntent();
  const {
    resetIntent: resetCancelIntent,
    execute: executeCancel,
    isSubmitting: isCancelling,
  } = cancelIntent;

  const editingId = editingItem?.id ?? null;
  const editingVersion = editingItem?.version ?? null;
  const cancellingId = cancellingItem?.id ?? null;

  // 受控表单防坑铁律：仅依赖弹窗开关与业务实体 ID/version + 稳定的 resetIntent
  React.useEffect(() => {
    if (!editorOpen) {
      resetSaveIntent();
    }
  }, [editorOpen, editingId, editingVersion, resetSaveIntent]);

  React.useEffect(() => {
    resetCancelIntent();
  }, [cancellingId, resetCancelIntent]);

  const mondayYmd = React.useMemo(
    () => getWeekMondayYmd(selectedDate),
    [selectedDate]
  );
  const sundayYmd = React.useMemo(() => addDaysYmd(mondayYmd, 6), [mondayYmd]);
  const weekDates = React.useMemo(
    () => listDateRangeYmd(mondayYmd, sundayYmd, 7),
    [mondayYmd, sundayYmd]
  );

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listManagerShops(),
  });

  const usersQuery = useQuery({
    queryKey: ["users", "schedules-lookup"],
    queryFn: () => m1Api.listUsers(),
  });

  const dailyQuery = useQuery({
    queryKey: [
      "schedules",
      "employer-daily",
      {
        date: selectedDate,
        shopId: shopFilter === "all" ? null : shopFilter,
        employeeId: employeeFilter === "all" ? null : employeeFilter,
        slot: slotFilter === "all" ? null : slotFilter,
        includeHistorical,
      },
    ],
    queryFn: () =>
      m2Api.getSchedules({
        date: selectedDate,
        shopId: shopFilter === "all" ? undefined : shopFilter,
        employeeId: employeeFilter === "all" ? undefined : employeeFilter,
        slot: slotFilter === "all" ? undefined : slotFilter,
        includeHistorical,
      }),
    enabled: viewMode === "daily",
  });

  const weekQuery = useQuery({
    queryKey: [
      "schedules",
      "employer-week",
      {
        date: mondayYmd,
        shopId: shopFilter === "all" ? null : shopFilter,
        employeeId: employeeFilter === "all" ? null : employeeFilter,
      },
    ],
    queryFn: () =>
      m2Api.getWeekSchedules({
        date: mondayYmd,
        shopId: shopFilter === "all" ? undefined : shopFilter,
        employeeId: employeeFilter === "all" ? undefined : employeeFilter,
      }),
    enabled: viewMode === "week",
  });

  const historyQuery = useQuery({
    queryKey: ["schedules", "history", historyDate],
    queryFn: () => m2Api.getScheduleHistory({ date: historyDate }),
    enabled: historyOpen && Boolean(historyDate),
  });

  const allShops: ManagerShop[] = React.useMemo(
    () => shopsQuery.data?.items ?? [],
    [shopsQuery.data]
  );

  const activeShops = React.useMemo(
    () => allShops.filter((s) => s.status === "active"),
    [allShops]
  );

  const allUsers: UserPublic[] = React.useMemo(
    () => usersQuery.data?.items ?? [],
    [usersQuery.data]
  );

  const approvedEmployees = React.useMemo(
    () =>
      allUsers.filter((u) => u.status === "approved" && u.role === "employee"),
    [allUsers]
  );

  const dailyItems: ManagerScheduleItem[] = React.useMemo(() => {
    if (!dailyQuery.data || !isManagerSchedulesResponse(dailyQuery.data)) {
      return [];
    }
    return [...dailyQuery.data.items]
      .filter((item) => (includeHistorical ? true : !item.isHistorical))
      .filter((item) =>
        slotFilter === "all" ? true : item.slot === slotFilter
      )
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        const orderDiff =
          (SHIFT_META[a.slot]?.order ?? 99) - (SHIFT_META[b.slot]?.order ?? 99);
        if (orderDiff !== 0) return orderDiff;
        return a.employeeName.localeCompare(b.employeeName, "zh-CN");
      });
  }, [dailyQuery.data, includeHistorical, slotFilter]);

  const weekItems: ManagerScheduleItem[] = React.useMemo(() => {
    if (!weekQuery.data || !isManagerWeekScheduleResponse(weekQuery.data)) {
      return [];
    }
    return [...weekQuery.data.items]
      .filter((item) => (includeHistorical ? true : !item.isHistorical))
      .filter((item) =>
        slotFilter === "all" ? true : item.slot === slotFilter
      )
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        const orderDiff =
          (SHIFT_META[a.slot]?.order ?? 99) - (SHIFT_META[b.slot]?.order ?? 99);
        if (orderDiff !== 0) return orderDiff;
        return a.employeeName.localeCompare(b.employeeName, "zh-CN");
      });
  }, [weekQuery.data, includeHistorical, slotFilter]);

  // 周视图二维查找表: `${date}__${slot}` -> ManagerScheduleItem[]
  const weekCellMap = React.useMemo(() => {
    const map = new Map<string, ManagerScheduleItem[]>();
    for (const item of weekItems) {
      const key = `${item.date}__${item.slot}`;
      const list = map.get(key);
      if (list) {
        list.push(item);
      } else {
        map.set(key, [item]);
      }
    }
    return map;
  }, [weekItems]);

  const weekItemsByDate = React.useMemo(() => {
    const map = new Map<string, ManagerScheduleItem[]>();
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

  // 翻页快捷操作
  const stepPrev = React.useCallback(() => {
    setSelectedDate((prev) =>
      viewMode === "daily" ? addDaysYmd(prev, -1) : addDaysYmd(prev, -7)
    );
  }, [viewMode]);

  const stepNext = React.useCallback(() => {
    setSelectedDate((prev) =>
      viewMode === "daily" ? addDaysYmd(prev, 1) : addDaysYmd(prev, 7)
    );
  }, [viewMode]);

  const jumpToday = React.useCallback(() => {
    setSelectedDate(todayYmd);
  }, [todayYmd]);

  const jumpTomorrow = React.useCallback(() => {
    setSelectedDate(addDaysYmd(todayYmd, 1));
  }, [todayYmd]);

  const resetFilters = React.useCallback(() => {
    setShopFilter("all");
    setEmployeeFilter("all");
    setSlotFilter("all");
    setIncludeHistorical(true);
  }, []);

  // 打开新建排班弹窗
  const openCreateDialog = React.useCallback(
    (preset?: { date?: string; slot?: ShiftKey }) => {
      setEditingItem(null);
      setFormDateState(preset?.date ?? selectedDate);
      setFormSlotState(preset?.slot ?? "morning");
      setFormEmployeeIdState(approvedEmployees[0]?.id ?? "");
      setFormShopIds(activeShops[0] ? [activeShops[0].id] : []);
      setFormReasonState("");
      setFormError(null);
      resetSaveIntent();
      setEditorOpen(true);
    },
    [activeShops, approvedEmployees, resetSaveIntent, selectedDate]
  );

  // 打开编辑排班弹窗
  const openEditDialog = React.useCallback(
    (item: ManagerScheduleItem) => {
      if (item.isHistorical || item.workStarted || item.status !== "active") {
        return;
      }
      setEditingItem(item);
      setFormDateState(item.date);
      setFormSlotState(item.slot);
      setFormEmployeeIdState(item.employeeId);
      setFormShopIds([...item.shopIds]);
      setFormReasonState("");
      setFormError(null);
      resetSaveIntent();
      setEditorOpen(true);
    },
    [resetSaveIntent]
  );

  const handleEditorOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (isSaving) return;
      setEditorOpen(nextOpen);
      if (!nextOpen) {
        setEditingItem(null);
        setFormError(null);
        resetSaveIntent();
      }
    },
    [isSaving, resetSaveIntent]
  );

  const setFormDate = React.useCallback(
    (val: string) => {
      setFormDateState(val);
      if (formError) setFormError(null);
      resetSaveIntent();
    },
    [formError, resetSaveIntent]
  );

  const setFormSlot = React.useCallback(
    (val: ShiftKey) => {
      setFormSlotState(val);
      if (formError) setFormError(null);
      resetSaveIntent();
    },
    [formError, resetSaveIntent]
  );

  const setFormEmployeeId = React.useCallback(
    (val: string) => {
      setFormEmployeeIdState(val);
      if (formError) setFormError(null);
      resetSaveIntent();
    },
    [formError, resetSaveIntent]
  );

  const toggleFormShopId = React.useCallback(
    (shopId: string) => {
      setFormShopIds((prev) =>
        prev.includes(shopId)
          ? prev.filter((id) => id !== shopId)
          : [...prev, shopId]
      );
      if (formError) setFormError(null);
      resetSaveIntent();
    },
    [formError, resetSaveIntent]
  );

  const setFormReason = React.useCallback(
    (val: string) => {
      setFormReasonState(val);
      if (formError) setFormError(null);
      resetSaveIntent();
    },
    [formError, resetSaveIntent]
  );

  const handleSaveSchedule = React.useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(formDate.trim())) {
        setFormError("请选择有效的排班日期（YYYY-MM-DD）");
        return;
      }
      if (!formEmployeeId) {
        setFormError("请选择值班员工");
        return;
      }
      if (formShopIds.length === 0) {
        setFormError("请至少勾选 1 家负责门店");
        return;
      }
      const trimmedReason = formReason.trim();
      if (!trimmedReason || trimmedReason.length > 500) {
        setFormError("请填写 1~500 字的操作原因");
        return;
      }

      try {
        if (editingItem) {
          if (editingItem.version === null) {
            setFormError("历史投影排班不可修改");
            return;
          }
          await executeSave((reqId) =>
            m2Api.updateSchedule(
              editingItem.id,
              {
                date: formDate.trim(),
                slot: formSlot,
                employeeId: formEmployeeId,
                shopIds: formShopIds,
                reason: trimmedReason,
                version: editingItem.version!,
              },
              reqId
            )
          );
          toast.success("排班已更新");
        } else {
          await executeSave((reqId) =>
            m2Api.createSchedule(
              {
                date: formDate.trim(),
                slot: formSlot,
                employeeId: formEmployeeId,
                shopIds: formShopIds,
                reason: trimmedReason,
              },
              reqId
            )
          );
          toast.success("新排班已创建");
        }

        setEditorOpen(false);
        setEditingItem(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["schedules"] }),
          queryClient.invalidateQueries({ queryKey: ["grab-plans"] }),
        ]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "保存排班失败");
      }
    },
    [
      editingItem,
      executeSave,
      formDate,
      formEmployeeId,
      formReason,
      formShopIds,
      formSlot,
      queryClient,
    ]
  );

  const handleConfirmCancel = React.useCallback(
    async (reasonText?: string) => {
      if (!cancellingItem || cancellingItem.version === null) return;
      const trimmed = (reasonText ?? "").trim();
      if (!trimmed) return;

      try {
        await executeCancel((reqId) =>
          m2Api.cancelSchedule(
            cancellingItem.id,
            {
              version: cancellingItem.version!,
              reason: trimmed,
            },
            reqId
          )
        );
        toast.success("已取消该排班，关联抢班席位已同步释放");
        setCancellingItem(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["schedules"] }),
          queryClient.invalidateQueries({ queryKey: ["grab-plans"] }),
        ]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "取消排班失败");
      }
    },
    [cancellingItem, executeCancel, queryClient]
  );

  const openHistoryDrawer = React.useCallback(
    (date?: string) => {
      setHistoryDate(date ?? selectedDate);
      setHistoryOpen(true);
    },
    [selectedDate]
  );

  // 编辑时可选员工列表（在职员工 + 若当前编辑对象不在其中则兜底保留）
  const selectableEmployees = React.useMemo(() => {
    if (!editingItem) return approvedEmployees;
    const exists = approvedEmployees.some(
      (u) => u.id === editingItem.employeeId
    );
    if (exists) return approvedEmployees;
    const matched = allUsers.find((u) => u.id === editingItem.employeeId);
    return matched ? [matched, ...approvedEmployees] : approvedEmployees;
  }, [allUsers, approvedEmployees, editingItem]);

  // 编辑时可选门店列表（在营门店 + 已勾选的停用门店兜底）
  const selectableShops = React.useMemo(() => {
    if (!editingItem) return activeShops;
    const activeIds = new Set(activeShops.map((s) => s.id));
    const extras = allShops.filter(
      (s) => !activeIds.has(s.id) && editingItem.shopIds.includes(s.id)
    );
    return [...activeShops, ...extras];
  }, [activeShops, allShops, editingItem]);

  return {
    todayYmd,
    viewMode,
    setViewMode,
    selectedDate,
    setSelectedDate,
    mondayYmd,
    sundayYmd,
    weekDates,
    shopFilter,
    setShopFilter,
    employeeFilter,
    setEmployeeFilter,
    slotFilter,
    setSlotFilter,
    includeHistorical,
    setIncludeHistorical,
    mobileFilterOpen,
    setMobileFilterOpen,
    resetFilters,

    allShops,
    activeShops,
    allUsers,
    approvedEmployees,
    selectableEmployees,
    selectableShops,

    isLoading:
      viewMode === "daily" ? dailyQuery.isLoading : weekQuery.isLoading,
    dailyItems,
    weekItems,
    weekCellMap,
    weekItemsByDate,

    stepPrev,
    stepNext,
    jumpToday,
    jumpTomorrow,

    // 新增 / 编辑表单
    editorOpen,
    editingItem,
    openCreateDialog,
    openEditDialog,
    handleEditorOpenChange,
    formDate,
    setFormDate,
    formSlot,
    setFormSlot,
    formEmployeeId,
    setFormEmployeeId,
    formShopIds,
    toggleFormShopId,
    formReason,
    setFormReason,
    formError,
    isSaving,
    handleSaveSchedule,

    // 取消排班
    cancellingItem,
    setCancellingItem,
    resetCancelIntent,
    isCancelling,
    handleConfirmCancel,

    // 变更历史
    historyOpen,
    setHistoryOpen,
    historyDate,
    setHistoryDate,
    openHistoryDrawer,
    isLoadingHistory: historyQuery.isLoading,
    historyItems: historyQuery.data?.items ?? [],
  };
}

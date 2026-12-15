import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import {
  isManagerGrabPlansResponse,
  type GrabCellInput,
  type GrabRound,
  type ManagerGrabPlanItem,
  type ManagerShop,
  type ShiftKey,
} from "@/api/types";
import { computeGrabPlanRuntimeStatus, useCalibratedNowMs } from "@/features/grab/grabClock";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import {
  SHIFT_ORDER,
  addDaysYmd,
  formatBeijingDateTime,
  getBeijingTodayYmd,
  listDateRangeYmd,
  parseBeijingDateTimeMs,
} from "@/lib/format";

function normalizeMinuteInput(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 16);
  }
  return trimmed;
}

function buildDefaultPlanWindow(nowMs: number) {
  const baseToday = getBeijingTodayYmd(nowMs);
  const roundDay = addDaysYmd(baseToday, 1);
  const startDate = addDaysYmd(baseToday, 2);
  const endDate = addDaysYmd(baseToday, 4);

  const rounds: [GrabRound, GrabRound, GrabRound] = [
    { opens: `${roundDay}T10:00`, closes: `${roundDay}T12:00`, quota: 2 },
    { opens: `${roundDay}T14:00`, closes: `${roundDay}T16:00`, quota: 2 },
    { opens: `${roundDay}T18:00`, closes: `${roundDay}T20:00`, quota: 3 },
  ];

  return { startDate, endDate, rounds };
}

// 补发或排明天的班时，默认约五分钟后开抢，临近日期边界时缩短三轮时间。
function buildRefillRounds(nowMs: number, firstDate: string, rounds: GrabRound[]) {
  const minute = 60_000;
  const deadline = parseBeijingDateTimeMs(`${firstDate}T00:00`) / minute;
  const first = Math.min(Math.floor(nowMs / minute) + 5, deadline - 3);
  const duration = Math.min(60, Math.floor((deadline - first) / 3));
  const boundary = (index: number) =>
    formatBeijingDateTime((first + index * duration) * minute).slice(0, 16).replace(" ", "T");
  return rounds.map(({ quota }, i) => ({ opens: boundary(i), closes: boundary(i + 1), quota }));
}

export function useEmployerGrabPlansData() {
  const queryClient = useQueryClient();

  const [selectedPlanId, setSelectedPlanId] = React.useState<string | null>(null);

  // 新建 / 编辑计划弹窗受控状态
  const [planDialogOpen, setPlanDialogOpen] = React.useState<boolean>(false);
  const [editingPlan, setEditingPlan] = React.useState<ManagerGrabPlanItem | null>(null);
  const [refillPlan, setRefillPlan] = React.useState<ManagerGrabPlanItem | null>(null);

  const [name, setNameState] = React.useState<string>("");
  const [startDate, setStartDateState] = React.useState<string>("");
  const [endDate, setEndDateState] = React.useState<string>("");
  const [rounds, setRoundsState] = React.useState<GrabRound[]>([
    { opens: "", closes: "", quota: 1 },
    { opens: "", closes: "", quota: 1 },
    { opens: "", closes: "", quota: 1 },
  ]);
  const customRoundTimes = React.useRef(false);
  const [capacityChanges, setCapacityChanges] = React.useState(new Map<string, number>());
  const [reason, setReasonState] = React.useState<string>("");
  const [formError, setFormError] = React.useState<string | null>(null);

  // 批量生成名额格辅助工具状态
  const [batchShopIds, setBatchShopIds] = React.useState<string[]>([]);

  // 提前关闭计划弹窗状态
  const [closingPlan, setClosingPlan] = React.useState<ManagerGrabPlanItem | null>(null);

  const savePlanIntent = useSubmitIntent();
  const {
    resetIntent: resetSavePlanIntent,
    execute: executeSavePlan,
    isSubmitting: isSavingPlan,
  } = savePlanIntent;

  const closePlanIntent = useSubmitIntent();
  const {
    resetIntent: resetClosePlanIntent,
    execute: executeClosePlan,
    isSubmitting: isClosingPlan,
  } = closePlanIntent;

  const editingPlanId = editingPlan?.id ?? null;
  const editingPlanVersion = editingPlan?.version ?? null;
  const closingPlanId = closingPlan?.id ?? null;

  // 受控表单防坑铁律：严禁把整个 submitIntent 放入依赖数组！
  React.useEffect(() => {
    if (!planDialogOpen) {
      resetSavePlanIntent();
    }
  }, [planDialogOpen, editingPlanId, editingPlanVersion, resetSavePlanIntent]);

  React.useEffect(() => {
    resetClosePlanIntent();
  }, [closingPlanId, resetClosePlanIntent]);

  const grabPlansQuery = useQuery({
    queryKey: ["grab-plans"],
    queryFn: () => m2Api.getGrabPlans(),
    refetchInterval: 20_000,
  });

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listManagerShops(),
  });

  const serverNowEpochMs =
    grabPlansQuery.data && isManagerGrabPlansResponse(grabPlansQuery.data)
      ? grabPlansQuery.data.serverNowEpochMs
      : undefined;
  const nowMs = useCalibratedNowMs(serverNowEpochMs);

  const allShops: ManagerShop[] = React.useMemo(() => shopsQuery.data?.items ?? [], [shopsQuery.data]);

  const activeShops = React.useMemo(() => allShops.filter((s) => s.status === "active"), [allShops]);

  const shopNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const s of allShops) {
      map.set(s.id, s.name);
    }
    return map;
  }, [allShops]);

  const plans: ManagerGrabPlanItem[] = React.useMemo(() => {
    if (!grabPlansQuery.data || !isManagerGrabPlansResponse(grabPlansQuery.data)) {
      return [];
    }
    return grabPlansQuery.data.items;
  }, [grabPlansQuery.data]);

  const selectedPlan: ManagerGrabPlanItem | null = React.useMemo(() => {
    if (plans.length === 0) return null;
    if (selectedPlanId) {
      const found = plans.find((p) => p.id === selectedPlanId);
      if (found) return found;
    }
    return plans[0];
  }, [plans, selectedPlanId]);

  const plansWithStatus = React.useMemo(
    () =>
      plans.map((plan) => {
        const status = computeGrabPlanRuntimeStatus(plan, nowMs);
        const totalCapacity = plan.cells.reduce((acc, c) => acc + c.capacity, 0);
        const totalUsed = plan.cells.reduce((acc, c) => acc + c.used, 0);
        const canEdit = !plan.closed && status.phase === "upcoming";
        return {
          plan,
          status,
          totalCapacity,
          totalUsed,
          canEdit,
        };
      }),
    [plans, nowMs],
  );

  const selectedPlanMeta = React.useMemo(
    () => (selectedPlan ? (plansWithStatus.find((x) => x.plan.id === selectedPlan.id) ?? null) : null),
    [plansWithStatus, selectedPlan],
  );

  // 开抢至少在下一分钟，三轮各需一分钟，且不能跨过排班首日零点。
  const earliestDate = addDaysYmd(getBeijingTodayYmd(nowMs + 3 * 60_000), 1);
  const finished = selectedPlanMeta?.status.phase === "closed" || selectedPlanMeta?.status.phase === "ended";
  const refillCells = React.useMemo(() => {
    if (!selectedPlan || !finished) return [];
    const active = new Set(activeShops.map((s) => s.id));
    return selectedPlan.cells.filter(
      (cell) => cell.capacity > 0 && cell.date >= earliestDate && active.has(cell.shopId),
    );
  }, [selectedPlan, finished, activeShops, earliestDate]);

  // Fetch once at each opening or closing boundary. The server determines the active round.
  const boundaryPlan = selectedPlanMeta?.status.boundaryCrossed ? selectedPlanMeta.plan.id : null;
  const currentRound = selectedPlan?.currentRound;
  const { refetch } = grabPlansQuery;
  React.useEffect(() => {
    if (boundaryPlan) void refetch();
  }, [boundaryPlan, currentRound, refetch]);

  // 打开新建计划弹窗
  const openCreatePlanDialog = React.useCallback(() => {
    const defaults = buildDefaultPlanWindow(nowMs);
    const defaultShopIds = activeShops.map((s) => s.id);
    setEditingPlan(null);
    setRefillPlan(null);
    setNameState("");
    setStartDateState(defaults.startDate);
    setEndDateState(defaults.endDate);
    customRoundTimes.current = false;
    setRoundsState(defaults.rounds);
    setBatchShopIds(defaultShopIds);
    setCapacityChanges(new Map());
    setReasonState("");
    setFormError(null);
    resetSavePlanIntent();
    setPlanDialogOpen(true);
  }, [activeShops, nowMs, resetSavePlanIntent]);

  const openRefillPlanDialog = () => {
    if (!selectedPlan || !refillCells.length) return;
    const dates = refillCells.map((cell) => cell.date).sort();
    const baseName = selectedPlan.name.replace(/^(?:补发(?: \d+)? · )+/, "");
    const existingNames = new Set(plans.map((plan) => plan.name));
    let name = ("补发 · " + baseName).slice(0, 80);
    for (let n = 2; existingNames.has(name); n++) {
      name = (`补发 ${n} · ` + baseName).slice(0, 80);
    }
    setEditingPlan(null);
    setRefillPlan(selectedPlan);
    setNameState(name);
    setStartDateState(dates[0]);
    setEndDateState(dates[dates.length - 1]);
    setRoundsState(buildRefillRounds(nowMs, dates[0], selectedPlan.rounds));
    setBatchShopIds(Array.from(new Set(refillCells.map((c) => c.shopId))));
    setCapacityChanges(new Map());
    setReasonState("补发剩余空班");
    setFormError(null);
    resetSavePlanIntent();
    setPlanDialogOpen(true);
  };

  // 打开编辑计划弹窗
  const openEditPlanDialog = React.useCallback(
    (plan: ManagerGrabPlanItem) => {
      const distinctShops = Array.from(new Set(plan.cells.map((c) => c.shopId)));
      setEditingPlan(plan);
      setRefillPlan(null);
      setNameState(plan.name);
      setStartDateState(plan.startDate);
      setEndDateState(plan.endDate);
      setRoundsState(
        plan.rounds.map((r) => ({
          opens: normalizeMinuteInput(r.opens),
          closes: normalizeMinuteInput(r.closes),
          quota: r.quota,
        })),
      );
      setBatchShopIds(distinctShops.length > 0 ? distinctShops : activeShops.map((s) => s.id));
      setCapacityChanges(new Map());
      setReasonState("");
      setFormError(null);
      resetSavePlanIntent();
      setPlanDialogOpen(true);
    },
    [activeShops, resetSavePlanIntent],
  );

  const handlePlanDialogOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (isSavingPlan) return;
      setPlanDialogOpen(nextOpen);
      if (!nextOpen) {
        setEditingPlan(null);
        setRefillPlan(null);
        setFormError(null);
        resetSavePlanIntent();
      }
    },
    [isSavingPlan, resetSavePlanIntent],
  );

  const setName = React.useCallback(
    (val: string) => {
      setNameState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent],
  );

  const setStartDate = React.useCallback(
    (val: string) => {
      setStartDateState(val);
      if (!editingPlan && !refillPlan && !customRoundTimes.current && val >= earliestDate) {
        const defaults = buildDefaultPlanWindow(nowMs);
        setRoundsState((previous) =>
          val < defaults.startDate
            ? buildRefillRounds(nowMs, val, previous)
            : defaults.rounds.map((round, index) => ({ ...round, quota: previous[index].quota })),
        );
      }
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [editingPlan, refillPlan, earliestDate, nowMs, formError, resetSavePlanIntent],
  );

  const setEndDate = React.useCallback(
    (val: string) => {
      setEndDateState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent],
  );

  const updateRoundField = React.useCallback(
    (index: number, field: "opens" | "closes" | "quota", value: string) => {
      if (field !== "quota") customRoundTimes.current = true;
      setRoundsState((prev) =>
        prev.map((r, idx) => {
          if (idx !== index) return r;
          if (field === "quota") {
            const parsed = Number.parseInt(value, 10);
            return {
              ...r,
              quota: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
            };
          }
          return {
            ...r,
            [field]: normalizeMinuteInput(value),
          };
        }),
      );
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent],
  );

  const formShops = React.useMemo(() => {
    if (!refillPlan) return allShops.filter((s) => s.status === "active" || batchShopIds.includes(s.id));
    const scope = new Set(refillPlan.cells.filter((c) => c.capacity && c.date >= earliestDate).map((c) => c.shopId));
    return activeShops.filter((shop) => scope.has(shop.id));
  }, [activeShops, allShops, batchShopIds, earliestDate, refillPlan]);

  const selectShops = (ids: string[]) => {
    setBatchShopIds(ids.length ? ids : formShops.filter((s) => s.status === "active").map((s) => s.id));
    setFormError(null);
    resetSavePlanIntent();
  };

  const dates = React.useMemo(() => listDateRangeYmd(startDate, endDate, 32), [startDate, endDate]);
  let rangeError: string | null = null;
  if (!dates.length || dates.length > 31) {
    rangeError = "请选择 1 至 31 天的排班日期";
  } else if (startDate < earliestDate) {
    rangeError = `三轮须在排班首日零点前结束，最早可排 ${earliestDate}`;
  } else if (refillPlan && (startDate < refillPlan.startDate || endDate > refillPlan.endDate)) {
    rangeError = "补发日期须在原计划范围内";
  } else if (!refillPlan && dates.length * SHIFT_ORDER.length * batchShopIds.length > 2000) {
    rangeError = "请缩小范围，最多 2000 格";
  }
  const roster = useQuery({
    queryKey: ["schedules", "grab-vacancies", startDate, endDate],
    queryFn: async () => {
      const result = await m2Api.getSchedules({ startDate, endDate, includeHistorical: false });
      if (result.role !== "manager") throw new Error("当前账号无权查看店长排班");
      return result.items;
    },
    enabled: planDialogOpen && !rangeError,
    refetchInterval: 20_000,
  });
  const assigned = React.useMemo(() => {
    const names = new Map<string, string>();
    for (const item of roster.data ?? []) {
      if (item.status !== "active" || item.isHistorical) continue;
      for (const shopId of item.shopIds) {
        const key = item.date + item.slot + shopId;
        const previous = names.get(key);
        names.set(key, previous ? previous + "、" + item.employeeName : item.employeeName);
      }
    }
    return names;
  }, [roster.data]);

  const cells = React.useMemo(() => {
    if (rangeError || !roster.data || roster.error) return [];
    const draft: GrabCellInput[] = [];
    const existing = new Map((editingPlan ?? refillPlan)?.cells.map((c) => [c.date + c.slot + c.shopId, c.capacity]));
    const existingShops = new Set(editingPlan?.cells.map((c) => c.shopId));
    for (const date of dates) {
      for (const slot of SHIFT_ORDER) {
        for (const shopId of batchShopIds) {
          const key = date + slot + shopId;
          if (refillPlan && !existing.get(key)) continue;
          // Preserve previously excluded shifts when editing a sparse plan.
          const priorScope =
            editingPlan &&
            date >= editingPlan.startDate &&
            date <= editingPlan.endDate &&
            existingShops.has(shopId);
          const initial = refillPlan ? 1 : existing.get(key) ?? (priorScope ? 0 : 1);
          const capacity = assigned.has(key) ? 0 : capacityChanges.get(key) ?? initial;
          draft.push({ date, slot, shopId, capacity });
        }
      }
    }
    return draft;
  }, [dates, rangeError, roster.data, roster.error, batchShopIds, editingPlan, refillPlan, capacityChanges, assigned]);

  const openCount = cells.filter((c) => c.capacity > 0).length;
  const assignedCount = cells.filter((c) => assigned.has(c.date + c.slot + c.shopId)).length;
  const overlap = plansWithStatus.find(({ plan, status }) =>
    plan.id !== editingPlanId && status.phase !== "ended" && status.phase !== "closed" &&
    plan.startDate <= endDate && plan.endDate >= startDate,
  );
  let scopeError = rangeError;
  if (!scopeError) {
    if (roster.isError) scopeError = "排班读取失败，请重试";
    else if (roster.isPending) scopeError = "正在核对排班…";
    else if (overlap) scopeError = `与未结束的计划「${overlap.plan.name}」日期重叠`;
    else if (assignedCount === cells.length) scopeError = "所选范围内没有空缺班次";
    else if (!openCount) scopeError = "请至少选择一个空班";
  }

  const updateCellCapacity = (date: string, slot: ShiftKey, shopId: string, enabled: boolean) => {
    setCapacityChanges((previous) => new Map(previous).set(date + slot + shopId, enabled ? 1 : 0));
    setFormError(null);
    resetSavePlanIntent();
  };

  const setReason = React.useCallback(
    (val: string) => {
      setReasonState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent],
  );

  const handleSavePlan = React.useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (scopeError || isSavingPlan) return;
      const trimmedName = name.trim();
      if (!trimmedName || trimmedName.length > 80) {
        setFormError("请填写 1~80 字的抢班计划名称");
        return;
      }
      if (rounds.length !== 3) {
        setFormError("必须完整配置三轮抢班时间窗口");
        return;
      }

      const normalizedRounds: GrabRound[] = rounds.map((r) => ({
        opens: normalizeMinuteInput(r.opens),
        closes: normalizeMinuteInput(r.closes),
        quota: r.quota,
      }));

      for (let i = 0; i < 3; i += 1) {
        const r = normalizedRounds[i];
        if (
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(r.opens) ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(r.closes)
        ) {
          setFormError(`请填写第 ${i + 1} 轮完整的起止时间（精确到分钟）`);
          return;
        }
        const openMs = parseBeijingDateTimeMs(r.opens);
        const closeMs = parseBeijingDateTimeMs(r.closes);
        if (!Number.isFinite(openMs) || !Number.isFinite(closeMs) || openMs >= closeMs) {
          setFormError(`第 ${i + 1} 轮开始时间必须早于结束时间`);
          return;
        }
        if (i > 0) {
          const prevCloseMs = parseBeijingDateTimeMs(normalizedRounds[i - 1].closes);
          if (openMs < prevCloseMs) {
            setFormError(`第 ${i + 1} 轮不得与第 ${i} 轮时间重叠`);
            return;
          }
        }
        if (r.quota < 0 || r.quota > 1000) {
          setFormError(`第 ${i + 1} 轮每人限额须为 0~1000 之间的整数`);
          return;
        }
      }

      const startDayMidnightMs = parseBeijingDateTimeMs(`${startDate}T00:00`);
      const round3CloseMs = parseBeijingDateTimeMs(normalizedRounds[2].closes);
      if (
        Number.isFinite(startDayMidnightMs) &&
        Number.isFinite(round3CloseMs) &&
        round3CloseMs > startDayMidnightMs
      ) {
        setFormError("第 3 轮结束时间不得晚于排班首日 00:00");
        return;
      }

      if (cells.some((cell) => cell.capacity > 1)) {
        setFormError("旧计划包含多人名额，请在「开放班次」中将每班调整为 0 或 1 人后保存");
        return;
      }

      const trimmedReason = reason.trim();
      if (!trimmedReason || trimmedReason.length > 500) {
        setFormError("请填写 1~500 字的操作原因");
        return;
      }

      try {
        if (editingPlan) {
          const res = await executeSavePlan((reqId) =>
            m2Api.updateGrabPlan(
              editingPlan.id,
              {
                name: trimmedName,
                startDate,
                endDate,
                rounds: normalizedRounds,
                cells,
                reason: trimmedReason,
                version: editingPlan.version,
              },
              reqId,
            ),
          );
          setSelectedPlanId(res.plan.id);
          toast.success(`抢班计划「${res.plan.name}」已更新`);
        } else {
          const res = await executeSavePlan((reqId) =>
            m2Api.createGrabPlan(
              {
                name: trimmedName,
                startDate,
                endDate,
                rounds: normalizedRounds,
                cells,
                reason: trimmedReason,
              },
              reqId,
            ),
          );
          setSelectedPlanId(res.plan.id);
          toast.success(`抢班计划「${res.plan.name}」已创建发布`);
        }

        setPlanDialogOpen(false);
        setEditingPlan(null);
        setRefillPlan(null);
        await queryClient.invalidateQueries({ queryKey: ["grab-plans"] });
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 409) {
          resetSavePlanIntent();
          void queryClient.invalidateQueries({ queryKey: ["schedules", "grab-vacancies"] });
          void queryClient.invalidateQueries({ queryKey: ["grab-plans"] });
        }
        toast.error(err instanceof Error ? err.message : "保存抢班计划失败");
      }
    },
    [cells, editingPlan, endDate, executeSavePlan, isSavingPlan, name, queryClient, reason, resetSavePlanIntent, rounds, scopeError, startDate],
  );

  const handleConfirmClosePlan = React.useCallback(
    async (closeReason?: string) => {
      if (!closingPlan) return;
      const trimmed = (closeReason ?? "").trim();
      if (!trimmed) return;

      try {
        await executeClosePlan((reqId) =>
          m2Api.closeGrabPlan(
            closingPlan.id,
            {
              version: closingPlan.version,
              reason: trimmed,
            },
            reqId,
          ),
        );
        toast.success(`已提前关闭抢班计划「${closingPlan.name}」`);
        setClosingPlan(null);
        await queryClient.invalidateQueries({ queryKey: ["grab-plans"] });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "关闭抢班计划失败");
      }
    },
    [closingPlan, executeClosePlan, queryClient],
  );

  return {
    nowMs,
    error: grabPlansQuery.error ?? shopsQuery.error,
    refetch: () => Promise.all([grabPlansQuery.refetch(), shopsQuery.refetch()]),
    isLoading: grabPlansQuery.isLoading || shopsQuery.isLoading,
    allShops,
    activeShops,
    shopNameMap,
    plansWithStatus,
    selectedPlan,
    selectedPlanMeta,
    setSelectedPlanId,

    // 新建 / 编辑计划表单
    planDialogOpen,
    editingPlan,
    refillPlan,
    canRefill: refillCells.length > 0,
    openRefillPlanDialog,
    openCreatePlanDialog,
    openEditPlanDialog,
    handlePlanDialogOpenChange,
    name,
    setName,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    rounds,
    updateRoundField,
    batchShopIds,
    formShops,
    selectShops,
    cells,
    assigned,
    assignedCount,
    openCount,
    scopeError,
    rosterFailed: roster.isError,
    refreshRoster: roster.refetch,
    updateCellCapacity,
    reason,
    setReason,
    formError,
    isSavingPlan,
    handleSavePlan,

    // 提前关闭计划
    closingPlan,
    setClosingPlan,
    resetClosePlanIntent,
    isClosingPlan,
    handleConfirmClosePlan,
  };
}

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
import {
  computeGrabPlanRuntimeStatus,
  useCalibratedNowMs,
} from "@/features/grab/grabClock";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import {
  SHIFT_META,
  SHIFT_ORDER,
  addDaysYmd,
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

export function useEmployerGrabPlansData() {
  const queryClient = useQueryClient();

  const [selectedPlanId, setSelectedPlanId] = React.useState<string | null>(
    null
  );

  // 新建 / 编辑计划弹窗受控状态
  const [planDialogOpen, setPlanDialogOpen] = React.useState<boolean>(false);
  const [editingPlan, setEditingPlan] =
    React.useState<ManagerGrabPlanItem | null>(null);

  const [name, setNameState] = React.useState<string>("");
  const [startDate, setStartDateState] = React.useState<string>("");
  const [endDate, setEndDateState] = React.useState<string>("");
  const [rounds, setRoundsState] = React.useState<GrabRound[]>([
    { opens: "", closes: "", quota: 1 },
    { opens: "", closes: "", quota: 1 },
    { opens: "", closes: "", quota: 1 },
  ]);
  const [cells, setCellsState] = React.useState<GrabCellInput[]>([]);
  const [reason, setReasonState] = React.useState<string>("");
  const [formError, setFormError] = React.useState<string | null>(null);

  // 批量生成名额格辅助工具状态
  const [batchShopIds, setBatchShopIds] = React.useState<string[]>([]);
  const [batchDefaultCapacity, setBatchDefaultCapacity] =
    React.useState<string>("1");

  // 提前关闭计划弹窗状态
  const [closingPlan, setClosingPlan] =
    React.useState<ManagerGrabPlanItem | null>(null);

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

  const allShops: ManagerShop[] = React.useMemo(
    () => shopsQuery.data?.items ?? [],
    [shopsQuery.data]
  );

  const activeShops = React.useMemo(
    () => allShops.filter((s) => s.status === "active"),
    [allShops]
  );

  const shopNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const s of allShops) {
      map.set(s.id, s.name);
    }
    return map;
  }, [allShops]);

  const plans: ManagerGrabPlanItem[] = React.useMemo(() => {
    if (
      !grabPlansQuery.data ||
      !isManagerGrabPlansResponse(grabPlansQuery.data)
    ) {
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
        const totalCapacity = plan.cells.reduce(
          (acc, c) => acc + c.capacity,
          0
        );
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
    [plans, nowMs]
  );

  const selectedPlanMeta = React.useMemo(
    () =>
      selectedPlan
        ? plansWithStatus.find((x) => x.plan.id === selectedPlan.id) ?? null
        : null,
    [plansWithStatus, selectedPlan]
  );

  // 选中计划详情按 日期 -> 班次 分组
  const selectedPlanGroups = React.useMemo(() => {
    if (!selectedPlan) return [];
    const map = new Map<
      string,
      {
        key: string;
        date: string;
        slot: ShiftKey;
        cells: ManagerGrabPlanItem["cells"];
      }
    >();
    for (const cell of selectedPlan.cells) {
      const key = `${cell.date}__${cell.slot}`;
      let g = map.get(key);
      if (!g) {
        g = { key, date: cell.date, slot: cell.slot, cells: [] };
        map.set(key, g);
      }
      g.cells.push(cell);
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (
        (SHIFT_META[a.slot]?.order ?? 99) - (SHIFT_META[b.slot]?.order ?? 99)
      );
    });
  }, [selectedPlan]);

  // 打开新建计划弹窗
  const openCreatePlanDialog = React.useCallback(() => {
    const defaults = buildDefaultPlanWindow(nowMs);
    const defaultShopIds = activeShops.map((s) => s.id);
    const dates = listDateRangeYmd(defaults.startDate, defaults.endDate, 31);
    const initialCells: GrabCellInput[] = [];
    for (const d of dates) {
      for (const slot of SHIFT_ORDER) {
        for (const sid of defaultShopIds) {
          initialCells.push({
            date: d,
            slot,
            shopId: sid,
            capacity: 1,
          });
        }
      }
    }

    setEditingPlan(null);
    setNameState("");
    setStartDateState(defaults.startDate);
    setEndDateState(defaults.endDate);
    setRoundsState(defaults.rounds);
    setBatchShopIds(defaultShopIds);
    setBatchDefaultCapacity("1");
    setCellsState(initialCells.slice(0, 2000));
    setReasonState("");
    setFormError(null);
    resetSavePlanIntent();
    setPlanDialogOpen(true);
  }, [activeShops, nowMs, resetSavePlanIntent]);

  // 打开编辑计划弹窗
  const openEditPlanDialog = React.useCallback(
    (plan: ManagerGrabPlanItem) => {
      const distinctShops = Array.from(
        new Set(plan.cells.map((c) => c.shopId))
      );
      setEditingPlan(plan);
      setNameState(plan.name);
      setStartDateState(plan.startDate);
      setEndDateState(plan.endDate);
      setRoundsState(
        plan.rounds.map((r) => ({
          opens: normalizeMinuteInput(r.opens),
          closes: normalizeMinuteInput(r.closes),
          quota: r.quota,
        }))
      );
      setBatchShopIds(
        distinctShops.length > 0 ? distinctShops : activeShops.map((s) => s.id)
      );
      setBatchDefaultCapacity("1");
      setCellsState(
        plan.cells.map((c) => ({
          date: c.date,
          slot: c.slot,
          shopId: c.shopId,
          capacity: c.capacity,
        }))
      );
      setReasonState("");
      setFormError(null);
      resetSavePlanIntent();
      setPlanDialogOpen(true);
    },
    [activeShops, resetSavePlanIntent]
  );

  const handlePlanDialogOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (isSavingPlan) return;
      setPlanDialogOpen(nextOpen);
      if (!nextOpen) {
        setEditingPlan(null);
        setFormError(null);
        resetSavePlanIntent();
      }
    },
    [isSavingPlan, resetSavePlanIntent]
  );

  const setName = React.useCallback(
    (val: string) => {
      setNameState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent]
  );

  const setStartDate = React.useCallback(
    (val: string) => {
      setStartDateState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent]
  );

  const setEndDate = React.useCallback(
    (val: string) => {
      setEndDateState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent]
  );

  const updateRoundField = React.useCallback(
    (index: number, field: "opens" | "closes" | "quota", value: string) => {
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
        })
      );
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent]
  );

  const toggleBatchShop = React.useCallback((shopId: string) => {
    setBatchShopIds((prev) =>
      prev.includes(shopId)
        ? prev.filter((id) => id !== shopId)
        : [...prev, shopId]
    );
  }, []);

  // 一键按所选在营门店 × 日期范围 × 4 标准班次生成名额格
  const generateBatchCells = React.useCallback(() => {
    if (!startDate || !endDate || startDate > endDate) {
      setFormError("请先填写合法的排班起止日期（开始日期不晚于结束日期）");
      return;
    }
    const dates = listDateRangeYmd(startDate, endDate, 32);
    if (dates.length < 1 || dates.length > 31) {
      setFormError("抢班计划覆盖日期跨度须在 1 ~ 31 天之间");
      return;
    }
    if (batchShopIds.length === 0) {
      setFormError("请至少勾选 1 家门店用于生成名额矩阵");
      return;
    }
    const parsedCap = Number.parseInt(batchDefaultCapacity.trim(), 10);
    if (!Number.isFinite(parsedCap) || parsedCap < 0 || parsedCap > 1000) {
      setFormError("默认名额须为 0 ~ 1000 之间的整数");
      return;
    }

    const nextCells: GrabCellInput[] = [];
    for (const d of dates) {
      for (const slot of SHIFT_ORDER) {
        for (const sid of batchShopIds) {
          nextCells.push({
            date: d,
            slot,
            shopId: sid,
            capacity: parsedCap,
          });
        }
      }
    }

    if (nextCells.length > 2000) {
      setFormError("名额格总数不能超过 2000 格，请缩小日期范围或门店数");
      return;
    }

    setCellsState(nextCells);
    setFormError(null);
    resetSavePlanIntent();
    toast.success(`已生成 ${nextCells.length} 个班次名额格，可逐格微调`);
  }, [
    batchDefaultCapacity,
    batchShopIds,
    endDate,
    resetSavePlanIntent,
    startDate,
  ]);

  const updateCellCapacity = React.useCallback(
    (date: string, slot: ShiftKey, shopId: string, rawVal: string) => {
      const parsed = rawVal.trim() === "" ? 0 : Number.parseInt(rawVal, 10);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000) return;

      setCellsState((prev) =>
        prev.map((c) =>
          c.date === date && c.slot === slot && c.shopId === shopId
            ? { ...c, capacity: parsed }
            : c
        )
      );
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent]
  );

  const setReason = React.useCallback(
    (val: string) => {
      setReasonState(val);
      if (formError) setFormError(null);
      resetSavePlanIntent();
    },
    [formError, resetSavePlanIntent]
  );

  const handleSavePlan = React.useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const trimmedName = name.trim();
      if (!trimmedName || trimmedName.length > 80) {
        setFormError("请填写 1~80 字的抢班计划名称");
        return;
      }
      if (!startDate || !endDate || startDate > endDate) {
        setFormError("请填写合法的排班起止日期");
        return;
      }
      const rangeDates = listDateRangeYmd(startDate, endDate, 35);
      if (rangeDates.length < 1 || rangeDates.length > 31) {
        setFormError("排班日期范围须为 1 ~ 31 天");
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
          const prevCloseMs = parseBeijingDateTimeMs(
            normalizedRounds[i - 1].closes
          );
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

      // 过滤掉超出当前 startDate ~ endDate 范围的残留名额格
      const validCells = cells.filter(
        (c) => c.date >= startDate && c.date <= endDate
      );
      if (validCells.length < 1 || validCells.length > 2000) {
        setFormError(
          "当前日期范围内至少需包含 1 个名额格（最多 2000 格），请点击「一键生成名额格」生成矩阵"
        );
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
                cells: validCells,
                reason: trimmedReason,
                version: editingPlan.version,
              },
              reqId
            )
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
                cells: validCells,
                reason: trimmedReason,
              },
              reqId
            )
          );
          setSelectedPlanId(res.plan.id);
          toast.success(`抢班计划「${res.plan.name}」已创建发布`);
        }

        setPlanDialogOpen(false);
        setEditingPlan(null);
        await queryClient.invalidateQueries({ queryKey: ["grab-plans"] });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "保存抢班计划失败");
      }
    },
    [
      cells,
      editingPlan,
      endDate,
      executeSavePlan,
      name,
      queryClient,
      reason,
      rounds,
      startDate,
    ]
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
            reqId
          )
        );
        toast.success(`已提前关闭抢班计划「${closingPlan.name}」`);
        setClosingPlan(null);
        await queryClient.invalidateQueries({ queryKey: ["grab-plans"] });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "关闭抢班计划失败");
      }
    },
    [closingPlan, executeClosePlan, queryClient]
  );

  // 编辑弹窗内按 date+slot 聚合 cells 便于表格渲染
  const draftCellsInRange = React.useMemo(
    () => cells.filter((c) => (!startDate || c.date >= startDate) && (!endDate || c.date <= endDate)),
    [cells, endDate, startDate]
  );

  return {
    isLoading: grabPlansQuery.isLoading || shopsQuery.isLoading,
    allShops,
    activeShops,
    shopNameMap,
    plansWithStatus,
    selectedPlan,
    selectedPlanMeta,
    selectedPlanGroups,
    setSelectedPlanId,

    // 新建 / 编辑计划表单
    planDialogOpen,
    editingPlan,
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
    toggleBatchShop,
    batchDefaultCapacity,
    setBatchDefaultCapacity,
    generateBatchCells,
    draftCellsInRange,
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

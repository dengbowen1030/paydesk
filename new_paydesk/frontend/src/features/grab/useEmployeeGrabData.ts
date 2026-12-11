import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m2Api } from "@/api/m2";
import type {
  EmployeeGrabCell,
  EmployeeGrabPlanItem,
  ShiftKey,
} from "@/api/types";
import {
  computeGrabPlanRuntimeStatus,
  useCalibratedNowMs,
} from "@/features/grab/grabClock";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { SHIFT_META } from "@/lib/format";

export interface GrabShiftGroup {
  key: string;
  date: string;
  slot: ShiftKey;
  cells: EmployeeGrabCell[];
}

export interface ActiveGrabSelection {
  planId: string;
  date: string;
  slot: ShiftKey;
  shopIds: string[];
}

export function useEmployeeGrabData() {
  const queryClient = useQueryClient();
  const claimIntent = useSubmitIntent();
  const {
    resetIntent: resetClaimIntent,
    execute: executeClaim,
    isSubmitting,
    requestId: activeRequestId,
  } = claimIntent;

  const [selectedPlanId, setSelectedPlanId] = React.useState<string | null>(
    null,
  );
  const [dateFilter, setDateFilter] = React.useState<string>("all");
  const [slotFilter, setSlotFilter] = React.useState<"all" | ShiftKey>("all");
  const [selection, setSelection] = React.useState<ActiveGrabSelection | null>(
    null,
  );
  const [retryableError, setRetryableError] = React.useState<string | null>(
    null,
  );
  const pendingClaim = React.useRef<{
    planId: string;
    body: { version: number; date: string; slot: ShiftKey; shopIds: string[] };
  } | null>(null);

  const grabPlansQuery = useQuery({
    queryKey: ["grab-plans"],
    queryFn: () => m2Api.getGrabPlans(),
    refetchInterval: 15_000,
  });

  const serverNowEpochMs =
    grabPlansQuery.data?.role === "employee"
      ? grabPlansQuery.data.serverNowEpochMs
      : undefined;
  const nowMs = useCalibratedNowMs(serverNowEpochMs);

  const plans: EmployeeGrabPlanItem[] = React.useMemo(() => {
    if (!grabPlansQuery.data || grabPlansQuery.data.role !== "employee") {
      return [];
    }
    return grabPlansQuery.data.items;
  }, [grabPlansQuery.data]);

  const activePlan: EmployeeGrabPlanItem | null = React.useMemo(() => {
    if (plans.length === 0) return null;
    if (selectedPlanId) {
      const matched = plans.find((p) => p.id === selectedPlanId);
      if (matched) return matched;
    }
    const openPlan = plans.find((p) => !p.closed && p.currentRound !== null);
    if (openPlan) return openPlan;
    const upcomingPlan = plans.find((p) => {
      if (p.closed) return false;
      const st = computeGrabPlanRuntimeStatus(p, nowMs);
      return st.phase === "upcoming" || st.phase === "waiting_next";
    });
    return upcomingPlan ?? plans[0];
  }, [plans, selectedPlanId, nowMs]);

  const activePlanId = activePlan?.id ?? null;

  React.useEffect(() => {
    setSelection((prev) =>
      prev && prev.planId === activePlanId ? prev : null,
    );
    setRetryableError(null);
    resetClaimIntent();
  }, [activePlanId, resetClaimIntent]);

  const runtimeStatus = React.useMemo(
    () => (activePlan ? computeGrabPlanRuntimeStatus(activePlan, nowMs) : null),
    [activePlan, nowMs],
  );

  const lastBoundaryRefetchRef = React.useRef<number>(0);
  React.useEffect(() => {
    if (!runtimeStatus?.boundaryCrossed) return;
    const now = Date.now();
    if (now - lastBoundaryRefetchRef.current > 4000) {
      lastBoundaryRefetchRef.current = now;
      void grabPlansQuery.refetch();
    }
  }, [runtimeStatus?.boundaryCrossed, grabPlansQuery]);

  const availableDates = React.useMemo(() => {
    if (!activePlan) return [];
    const set = new Set<string>();
    for (const c of activePlan.cells) {
      set.add(c.date);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activePlan]);

  React.useEffect(() => {
    if (dateFilter !== "all" && !availableDates.includes(dateFilter)) {
      setDateFilter("all");
    }
  }, [availableDates, dateFilter]);

  const roundQuotaSummaries = React.useMemo(() => {
    if (!activePlan) return [];
    return ([0, 1, 2] as const).map((idx) => {
      const roundNumber = (idx + 1) as 1 | 2 | 3;
      const roundCfg = activePlan.rounds[idx];
      const quota = roundCfg?.quota ?? 0;
      const used = activePlan.myUsedByRound[idx] ?? 0;
      const remaining = Math.max(0, quota - used);
      return {
        roundNumber,
        opens: roundCfg?.opens ?? "",
        closes: roundCfg?.closes ?? "",
        quota,
        used,
        remaining,
        isCurrent:
          activePlan.currentRound === roundNumber && !activePlan.closed,
      };
    });
  }, [activePlan]);

  const shiftGroups: GrabShiftGroup[] = React.useMemo(() => {
    if (!activePlan) return [];
    const map = new Map<string, GrabShiftGroup>();
    for (const cell of activePlan.cells) {
      if (dateFilter !== "all" && cell.date !== dateFilter) continue;
      if (slotFilter !== "all" && cell.slot !== slotFilter) continue;
      const key = `${cell.date}__${cell.slot}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          date: cell.date,
          slot: cell.slot,
          cells: [],
        };
        map.set(key, group);
      }
      group.cells.push(cell);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (
        (SHIFT_META[a.slot]?.order ?? 99) - (SHIFT_META[b.slot]?.order ?? 99)
      );
    });
  }, [activePlan, dateFilter, slotFilter]);

  const handleSelectPlan = React.useCallback(
    (planId: string) => {
      setSelectedPlanId(planId);
      setDateFilter("all");
      setSelection(null);
      setRetryableError(null);
      resetClaimIntent();
    },
    [resetClaimIntent],
  );

  const toggleShopSelection = React.useCallback(
    (date: string, slot: ShiftKey, cell: EmployeeGrabCell) => {
      if (!activePlan || isSubmitting) return;
      if (
        cell.mine ||
        !cell.shopActive ||
        cell.capacity <= 0 ||
        cell.remaining <= 0
      ) {
        return;
      }

      setSelection((prev) => {
        if (
          !prev ||
          prev.planId !== activePlan.id ||
          prev.date !== date ||
          prev.slot !== slot
        ) {
          return {
            planId: activePlan.id,
            date,
            slot,
            shopIds: [cell.shopId],
          };
        }
        const exists = prev.shopIds.includes(cell.shopId);
        const nextShopIds = exists
          ? prev.shopIds.filter((id) => id !== cell.shopId)
          : [...prev.shopIds, cell.shopId];
        if (nextShopIds.length === 0) {
          return null;
        }
        return {
          ...prev,
          shopIds: nextShopIds,
        };
      });

      setRetryableError(null);
      resetClaimIntent();
    },
    [activePlan, isSubmitting, resetClaimIntent],
  );

  const clearSelection = React.useCallback(() => {
    if (isSubmitting) return;
    setSelection(null);
    setRetryableError(null);
    resetClaimIntent();
  }, [isSubmitting, resetClaimIntent]);

  const submitClaim = React.useCallback(async () => {
    if (!activePlan || !selection || selection.shopIds.length === 0) {
      return;
    }

    try {
      // Preserve the exact original request across clock/plan refreshes until its outcome is known.
      const attempt = pendingClaim.current ?? {
        planId: activePlan.id,
        body: {
          version: activePlan.version,
          date: selection.date,
          slot: selection.slot,
          shopIds: [...selection.shopIds],
        },
      };
      pendingClaim.current = attempt;
      setSelectedPlanId(attempt.planId);
      const res = await executeClaim((reqId) =>
        m2Api.claimGrabShift(attempt.planId, attempt.body, reqId),
      );
      setRetryableError(null);
      pendingClaim.current = null;
      setSelection(null);
      const slotLabel = SHIFT_META[selection.slot]?.label ?? selection.slot;
      const joinedShops = res.schedule.shopNames.join("、");
      toast.success(
        `第 ${res.roundNumber} 轮抢班成功：${selection.date} ${slotLabel}（${joinedShops}）`,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["grab-plans"] }),
        queryClient.invalidateQueries({ queryKey: ["schedules"] }),
      ]);
    } catch (err) {
      const isBusiness4xx =
        err instanceof ApiClientError && err.status >= 400 && err.status < 500;
      const msg =
        err instanceof Error ? err.message : "抢班提交失败，请检查网络后重试";

      if (isBusiness4xx) {
        pendingClaim.current = null;
        setRetryableError(null);
        toast.error(msg);
        await queryClient.invalidateQueries({ queryKey: ["grab-plans"] });
      } else {
        // 网络错误或 5xx：保留原 selection 与同一 requestId 供用户安全重试重放
        setRetryableError(msg);
        toast.error(msg, {
          description: "已为您锁定本次抢班请求编号，点击重试不会重复扣减额度",
        });
      }
    }
  }, [activePlan, executeClaim, queryClient, selection]);

  const selectedShopNames = React.useMemo(() => {
    if (!activePlan || !selection) return [];
    const nameMap = new Map<string, string>();
    for (const c of activePlan.cells) {
      if (c.date === selection.date && c.slot === selection.slot) {
        nameMap.set(c.shopId, c.shopName);
      }
    }
    return selection.shopIds.map((id) => nameMap.get(id) ?? id);
  }, [activePlan, selection]);

  return {
    isLoading: grabPlansQuery.isLoading,
    isError: grabPlansQuery.isError,
    error: grabPlansQuery.error,
    refetch: grabPlansQuery.refetch,
    plans,
    activePlan,
    handleSelectPlan,
    runtimeStatus,
    roundQuotaSummaries,
    availableDates,
    dateFilter,
    setDateFilter,
    slotFilter,
    setSlotFilter,
    shiftGroups,
    selection,
    selectedShopNames,
    toggleShopSelection,
    clearSelection,
    submitClaim,
    isSubmitting,
    activeRequestId,
    retryableError,
  };
}

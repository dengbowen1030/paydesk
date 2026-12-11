import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { m2Api } from "@/api/m2";
import type {
  ColleagueSummary,
  CreateShiftChangeRequest,
  EmployeeScheduleItem,
  ShiftChangeItem,
  ShiftChangeKind,
  ShiftChangeStatus,
} from "@/api/types";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";

export interface PendingRespondState {
  mode: "accept" | "reject" | "cancel";
  item: ShiftChangeItem;
}

export interface InvalidAcceptNotice {
  id: string;
  message: string;
}

export function useEmployeeShiftChangesData() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = React.useState<
    "all" | ShiftChangeStatus
  >("all");
  const [kindFilter, setKindFilter] = React.useState<"all" | ShiftChangeKind>(
    "all"
  );
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>(
    {}
  );
  const [invalidNotice, setInvalidNotice] =
    React.useState<InvalidAcceptNotice | null>(null);

  // 发起退/转/换班表单状态
  const [createOpen, setCreateOpen] = React.useState(false);
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = React.useState(false);
  const [kind, setKindState] = React.useState<ShiftChangeKind>("withdraw");
  const [sourceId, setSourceIdState] = React.useState<string>("");
  const [selectedShopIds, setSelectedShopIds] = React.useState<string[]>([]);
  const [recipientId, setRecipientIdState] = React.useState<string>("");
  const [targetId, setTargetIdState] = React.useState<string>("");
  const [targetShopIds, setTargetShopIds] = React.useState<string[]>([]);
  const [reason, setReasonState] = React.useState<string>("");
  const [formError, setFormError] = React.useState<string | null>(null);

  // 同意 / 拒绝 / 撤回弹窗状态
  const [respondTarget, setRespondTarget] =
    React.useState<PendingRespondState | null>(null);

  const createIntent = useSubmitIntent();
  const {
    resetIntent: resetCreateIntent,
    execute: executeCreate,
    isSubmitting: isCreating,
  } = createIntent;

  const respondIntent = useSubmitIntent();
  const {
    resetIntent: resetRespondIntent,
    execute: executeRespond,
    isSubmitting: isResponding,
  } = respondIntent;

  const respondTargetId = respondTarget?.item.id ?? null;
  const respondTargetMode = respondTarget?.mode ?? null;

  React.useEffect(() => {
    resetRespondIntent();
  }, [respondTargetId, respondTargetMode, resetRespondIntent]);

  const listQuery = useQuery({
    queryKey: [
      "shift-changes",
      {
        status: statusFilter === "all" ? null : statusFilter,
        kind: kindFilter === "all" ? null : kindFilter,
      },
    ],
    queryFn: () =>
      m2Api.getShiftChanges({
        status: statusFilter === "all" ? undefined : statusFilter,
        kind: kindFilter === "all" ? undefined : kindFilter,
      }),
  });

  const colleagueShiftsQuery = useQuery({
    queryKey: ["shift-changes", "colleague-shifts", recipientId],
    queryFn: () => m2Api.getColleagueEligibleShifts(recipientId),
    enabled: createOpen && kind === "swap" && Boolean(recipientId),
  });

  const employeeData =
    listQuery.data && listQuery.data.role === "employee"
      ? listQuery.data
      : null;

  const myEligibleShifts: EmployeeScheduleItem[] = React.useMemo(
    () => employeeData?.myEligibleShifts ?? [],
    [employeeData]
  );

  const colleagues: ColleagueSummary[] = React.useMemo(
    () => employeeData?.colleagues ?? [],
    [employeeData]
  );

  const colleagueEligibleShifts: EmployeeScheduleItem[] = React.useMemo(
    () =>
      (colleagueShiftsQuery.data?.items ?? []).filter(
        (s) => s.id !== sourceId
      ),
    [colleagueShiftsQuery.data, sourceId]
  );

  const allItems: ShiftChangeItem[] = React.useMemo(
    () => employeeData?.items ?? [],
    [employeeData]
  );

  // 置顶待我确认的申请
  const pendingForMeItems = React.useMemo(
    () =>
      allItems.filter(
        (item) => item.status === "pending" && item.recipientId === user?.id
      ),
    [allItems, user?.id]
  );

  const otherItems = React.useMemo(
    () =>
      allItems.filter(
        (item) => !(item.status === "pending" && item.recipientId === user?.id)
      ),
    [allItems, user?.id]
  );

  const selectedSourceShift = React.useMemo(
    () => myEligibleShifts.find((s) => s.id === sourceId) ?? null,
    [myEligibleShifts, sourceId]
  );

  const selectedTargetShift = React.useMemo(
    () => colleagueEligibleShifts.find((s) => s.id === targetId) ?? null,
    [colleagueEligibleShifts, targetId]
  );

  const eligibleShiftIdSet = React.useMemo(
    () => new Set(myEligibleShifts.map((s) => s.id)),
    [myEligibleShifts]
  );

  const openCreateDialog = React.useCallback(
    (preselected?: EmployeeScheduleItem) => {
      const initialShift =
        (preselected &&
          myEligibleShifts.find((s) => s.id === preselected.id)) ??
        preselected ??
        myEligibleShifts[0] ??
        null;

      setKindState("withdraw");
      setSourceIdState(initialShift?.id ?? "");
      setSelectedShopIds(initialShift ? [...initialShift.shopIds] : []);
      setRecipientIdState("");
      setTargetIdState("");
      setTargetShopIds([]);
      setReasonState("");
      setFormError(null);
      setWithdrawConfirmOpen(false);
      resetCreateIntent();
      setCreateOpen(true);
    },
    [myEligibleShifts, resetCreateIntent]
  );

  const handleCreateOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (isCreating) return;
      setCreateOpen(nextOpen);
      if (!nextOpen) {
        setWithdrawConfirmOpen(false);
        setFormError(null);
        resetCreateIntent();
      }
    },
    [isCreating, resetCreateIntent]
  );

  const setKind = React.useCallback(
    (nextKind: ShiftChangeKind) => {
      setKindState(nextKind);
      if (nextKind === "withdraw") {
        setRecipientIdState("");
        setTargetIdState("");
        setTargetShopIds([]);
      } else if (nextKind === "transfer") {
        setTargetIdState("");
        setTargetShopIds([]);
      }
      setFormError(null);
      resetCreateIntent();
    },
    [resetCreateIntent]
  );

  const setSourceId = React.useCallback(
    (nextSourceId: string) => {
      setSourceIdState(nextSourceId);
      const found = myEligibleShifts.find((s) => s.id === nextSourceId);
      setSelectedShopIds(found ? [...found.shopIds] : []);
      if (targetId === nextSourceId) {
        setTargetIdState("");
        setTargetShopIds([]);
      }
      setFormError(null);
      resetCreateIntent();
    },
    [myEligibleShifts, resetCreateIntent, targetId]
  );

  const toggleSourceShop = React.useCallback(
    (shopId: string) => {
      setSelectedShopIds((prev) =>
        prev.includes(shopId)
          ? prev.filter((id) => id !== shopId)
          : [...prev, shopId]
      );
      setFormError(null);
      resetCreateIntent();
    },
    [resetCreateIntent]
  );

  const setRecipientId = React.useCallback(
    (nextRecipientId: string) => {
      setRecipientIdState(nextRecipientId);
      setTargetIdState("");
      setTargetShopIds([]);
      setFormError(null);
      resetCreateIntent();
    },
    [resetCreateIntent]
  );

  const setTargetId = React.useCallback(
    (nextTargetId: string) => {
      setTargetIdState(nextTargetId);
      const found = colleagueEligibleShifts.find((s) => s.id === nextTargetId);
      setTargetShopIds(found ? [...found.shopIds] : []);
      setFormError(null);
      resetCreateIntent();
    },
    [colleagueEligibleShifts, resetCreateIntent]
  );

  const toggleTargetShop = React.useCallback(
    (shopId: string) => {
      setTargetShopIds((prev) =>
        prev.includes(shopId)
          ? prev.filter((id) => id !== shopId)
          : [...prev, shopId]
      );
      setFormError(null);
      resetCreateIntent();
    },
    [resetCreateIntent]
  );

  const setReason = React.useCallback(
    (val: string) => {
      setReasonState(val);
      if (formError) setFormError(null);
      resetCreateIntent();
    },
    [formError, resetCreateIntent]
  );

  const buildValidatedCreatePayload =
    React.useCallback((): CreateShiftChangeRequest | null => {
      if (!selectedSourceShift || selectedSourceShift.version === null) {
        setFormError("请选择本人未开班且未锁定的排班");
        return null;
      }
      if (selectedShopIds.length === 0) {
        setFormError("请至少勾选 1 家要退出或转出的负责门店");
        return null;
      }
      const trimmedReason = reason.trim();
      if (!trimmedReason || trimmedReason.length > 500) {
        setFormError("请填写 1~500 字的申请原因");
        return null;
      }

      if (kind === "withdraw") {
        return {
          kind: "withdraw",
          sourceId: selectedSourceShift.id,
          sourceVersion: selectedSourceShift.version,
          shopIds: selectedShopIds,
          reason: trimmedReason,
        };
      }

      if (!recipientId) {
        setFormError("请选择接收班次的同事");
        return null;
      }

      if (kind === "transfer") {
        return {
          kind: "transfer",
          sourceId: selectedSourceShift.id,
          sourceVersion: selectedSourceShift.version,
          shopIds: selectedShopIds,
          recipientId,
          reason: trimmedReason,
        };
      }

      if (!selectedTargetShift || selectedTargetShift.version === null) {
        setFormError("请选择对方同事用于交换的可换班次");
        return null;
      }
      if (targetShopIds.length === 0) {
        setFormError("请至少勾选 1 家对方要转出的门店");
        return null;
      }

      return {
        kind: "swap",
        sourceId: selectedSourceShift.id,
        sourceVersion: selectedSourceShift.version,
        shopIds: selectedShopIds,
        recipientId,
        targetId: selectedTargetShift.id,
        targetVersion: selectedTargetShift.version,
        targetShopIds,
        reason: trimmedReason,
      };
    }, [
      kind,
      reason,
      recipientId,
      selectedShopIds,
      selectedSourceShift,
      selectedTargetShift,
      targetShopIds,
    ]);

  const executeCreateSubmission = React.useCallback(
    async (payload: CreateShiftChangeRequest) => {
      try {
        const res = await executeCreate((reqId) =>
          m2Api.createShiftChange(payload, reqId)
        );
        setWithdrawConfirmOpen(false);
        setCreateOpen(false);
        if (payload.kind === "withdraw") {
          toast.success(
            "退班已即时生效，对应门店抢班席位与个人额度已同步释放"
          );
        } else {
          toast.success(
            res.request.kind === "swap"
              ? "换班申请已发出，等待同事确认"
              : "转班申请已发出，等待同事确认"
          );
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["shift-changes"] }),
          queryClient.invalidateQueries({ queryKey: ["schedules"] }),
          queryClient.invalidateQueries({ queryKey: ["grab-plans"] }),
        ]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "提交申请失败");
      }
    },
    [executeCreate, queryClient]
  );

  const handleRequestSubmit = React.useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const payload = buildValidatedCreatePayload();
      if (!payload) return;

      if (payload.kind === "withdraw") {
        setWithdrawConfirmOpen(true);
        return;
      }

      await executeCreateSubmission(payload);
    },
    [buildValidatedCreatePayload, executeCreateSubmission]
  );

  const handleConfirmWithdraw = React.useCallback(async () => {
    const payload = buildValidatedCreatePayload();
    if (!payload) {
      setWithdrawConfirmOpen(false);
      return;
    }
    await executeCreateSubmission(payload);
  }, [buildValidatedCreatePayload, executeCreateSubmission]);

  const handleConfirmRespond = React.useCallback(
    async (respondReason?: string) => {
      if (!respondTarget) return;
      const trimmed = (respondReason ?? "").trim();
      if (!trimmed) return;

      const { mode, item } = respondTarget;
      try {
        const res = await executeRespond((reqId) => {
          const body = { version: item.version, reason: trimmed };
          if (mode === "accept") {
            return m2Api.acceptShiftChange(item.id, body, reqId);
          }
          if (mode === "reject") {
            return m2Api.rejectShiftChange(item.id, body, reqId);
          }
          return m2Api.cancelShiftChange(item.id, body, reqId);
        });

        setRespondTarget(null);

        if (mode === "accept" && res.request.status === "invalid") {
          const invalidReasonText =
            res.request.responseReason?.trim() ||
            res.request.staleReason?.trim() ||
            "原排班或目标排班已发生变动或已过开班时间，该申请已自动置为失效，未改动任何排班。";
          setInvalidNotice({
            id: res.request.id,
            message: invalidReasonText,
          });
          toast.warning("该调班申请已自动失效，未改动排班", {
            description: invalidReasonText,
          });
        } else if (mode === "accept") {
          setInvalidNotice(null);
          toast.success("已同意并完成班次交接");
        } else if (mode === "reject") {
          toast.success("已拒绝该调班申请");
        } else {
          toast.success("已撤回申请");
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["shift-changes"] }),
          queryClient.invalidateQueries({ queryKey: ["schedules"] }),
          queryClient.invalidateQueries({ queryKey: ["grab-plans"] }),
        ]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "处理申请失败");
      }
    },
    [executeRespond, queryClient, respondTarget]
  );

  const toggleExpanded = React.useCallback((id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  return {
    user,
    isLoading: listQuery.isLoading,
    statusFilter,
    setStatusFilter,
    kindFilter,
    setKindFilter,
    myEligibleShifts,
    eligibleShiftIdSet,
    colleagues,
    colleagueEligibleShifts,
    isLoadingColleagueShifts: colleagueShiftsQuery.isLoading,
    pendingForMeItems,
    otherItems,
    allItems,
    expandedIds,
    toggleExpanded,
    invalidNotice,
    clearInvalidNotice: () => setInvalidNotice(null),

    // 发起申请表单
    createOpen,
    openCreateDialog,
    handleCreateOpenChange,
    withdrawConfirmOpen,
    setWithdrawConfirmOpen,
    kind,
    setKind,
    sourceId,
    setSourceId,
    selectedSourceShift,
    selectedShopIds,
    toggleSourceShop,
    recipientId,
    setRecipientId,
    targetId,
    setTargetId,
    selectedTargetShift,
    targetShopIds,
    toggleTargetShop,
    reason,
    setReason,
    formError,
    isCreating,
    handleRequestSubmit,
    handleConfirmWithdraw,

    // 处理/撤回弹窗
    respondTarget,
    setRespondTarget,
    resetRespondIntent,
    isResponding,
    handleConfirmRespond,
  };
}

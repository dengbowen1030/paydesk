import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m3Api } from "@/api/m3";
import type {
  AttributionMode,
  BusinessEntryItem,
  BusinessEmployeeTarget,
  BusinessType,
  ShiftBrief,
  ShiftKey,
} from "@/api/types";
import {
  computeArtifactEditWindow,
  beijingDatetimeInputToIso8601,
  formatNowBeijingDatetimeInput,
  generateDraftBusinessEntryId,
  isoToBeijingDatetimeInput,
  validateImageFileClientSide,
} from "@/features/handoff/handoffMeta";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { useAuth } from "@/contexts/AuthContext";
import { centsToYuanInput, parseYuanToCents } from "@/lib/format";

export interface ShiftContextSummary {
  id: string;
  date: string;
  slot: ShiftKey;
  employeeId: string;
  employeeName: string;
  shopIds: string[];
  shopNames: string[];
}

export interface BusinessEntryDraftState {
  mode: "create" | "edit";
  entryId: string;
  version: number;
  sourceShiftId: string;
  sourceShiftLabel: string;
  availableShops: Array<{ shopId: string; shopName: string }>;
  shopId: string;
  type: BusinessType;
  amountYuan: string;
  occurredAtInput: string;
  attributionMode: AttributionMode;
  manualDate: string;
  targetEmployeeId: string;
  targetEmployeeName: string;
  targetShiftId: string;
  fileIds: string[];
  note: string;
  reason: string;
}

export interface UseBusinessEntryEditorOptions {
  nowMs: number;
  onSaved?: (saved: BusinessEntryItem) => void;
  employeeFlow?: boolean;
}

/**
 * 6 类分类业务双归属录入/修订 Headless 子 Hook
 * - 新建打开时一次性生成稳定 entryId，打字过程中绝不重新生成或被 useEffect 清空；
 * - 金额严格使用 parseYuanToCents 精确转为正整数分，杜绝浮点乘法误差；
 * - 保存走 PUT /api/v1/business-entries/{entryId} + useSubmitIntent 幂等保护。
 */
export function useBusinessEntryEditor({
  nowMs,
  onSaved,
  employeeFlow = false,
}: UseBusinessEntryEditorOptions) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [editingEntry, setEditingEntry] =
    React.useState<BusinessEntryItem | null>(null);
  const [sourceContext, setSourceContext] =
    React.useState<ShiftContextSummary | null>(null);
  const saveIntent = useSubmitIntent();
  const {
    resetIntent: resetSaveIntent,
    execute: executeSave,
    isSubmitting: isSaving,
    requestId: activeSaveRequestId,
  } = saveIntent;

  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<BusinessEntryDraftState | null>(
    null,
  );
  const [isUploadingImage, setIsUploadingImage] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [retryableError, setRetryableError] = React.useState<string | null>(
    null,
  );
  const isReadOnly = Boolean(
    editingEntry &&
      (!editingEntry.canEdit ||
        (user?.role !== "manager" &&
          computeArtifactEditWindow(editingEntry.editExpiresAt, nowMs)
            .isExpired)),
  );
  const isLocked =
    isSaving || isUploadingImage || Boolean(retryableError) || isReadOnly;
  const requiresReason = Boolean(
    draft && (draft.version >= 1 || user?.role === "manager"),
  );

  // Candidate refreshes may change attribution after a definite rejection.
  // Reset only the intent, never controlled input fields; uncertain retries stay frozen.
  React.useEffect(() => {
    if (!retryableError) resetSaveIntent();
  }, [draft?.targetShiftId, draft?.targetEmployeeId, resetSaveIntent]);

  const openCreate = React.useCallback(
    (shift: ShiftContextSummary, preferredShopId?: string) => {
      if (isSaving || isUploadingImage || retryableError) return;
      setEditingEntry(null);
      setSourceContext(shift);
      const shops = shift.shopIds.map((id, idx) => ({
        shopId: id,
        shopName: shift.shopNames[idx] ?? id,
      }));
      const initialShopId =
        preferredShopId && shift.shopIds.includes(preferredShopId)
          ? preferredShopId
          : (shops[0]?.shopId ?? "");

      setDraft({
        mode: "create",
        entryId: generateDraftBusinessEntryId(),
        version: 0,
        sourceShiftId: shift.id,
        sourceShiftLabel: `${shift.date} · ${shift.employeeName}`,
        availableShops: shops,
        shopId: initialShopId,
        type: "refund",
        amountYuan: "",
        occurredAtInput: employeeFlow
          ? ""
          : formatNowBeijingDatetimeInput(nowMs),
        attributionMode: employeeFlow ? "recent" : "window",
        manualDate: shift.date,
        targetEmployeeId: shift.employeeId,
        targetEmployeeName: shift.employeeName,
        targetShiftId: shift.id,
        fileIds: [],
        note: "",
        reason: "",
      });
      setFormError(null);
      setRetryableError(null);
      resetSaveIntent();
      setOpen(true);
    },
    [
      nowMs,
      resetSaveIntent,
      isSaving,
      isUploadingImage,
      retryableError,
      employeeFlow,
    ],
  );

  const openEdit = React.useCallback(
    (entry: BusinessEntryItem, shiftContext?: ShiftContextSummary) => {
      if (isSaving || isUploadingImage || retryableError || !entry.canEdit)
        return;
      if (
        user?.role !== "manager" &&
        computeArtifactEditWindow(entry.editExpiresAt, nowMs).isExpired
      )
        return;
      setEditingEntry(entry);
      setSourceContext(entry.sourceShift);
      const shopsFromShift = shiftContext
        ? shiftContext.shopIds.map((id, idx) => ({
            shopId: id,
            shopName: shiftContext.shopNames[idx] ?? id,
          }))
        : [];
      const hasEntryShop = shopsFromShift.some(
        (s) => s.shopId === entry.shopId,
      );
      const availableShops = hasEntryShop
        ? shopsFromShift
        : [
            { shopId: entry.shopId, shopName: entry.shopName },
            ...shopsFromShift,
          ];

      setDraft({
        mode: "edit",
        entryId: entry.id,
        version: entry.version,
        sourceShiftId: entry.sourceShiftId,
        sourceShiftLabel: `${entry.sourceShift.date} · ${entry.sourceShift.employeeName}`,
        availableShops,
        shopId: entry.shopId,
        type: entry.type,
        amountYuan: centsToYuanInput(entry.amountCents),
        occurredAtInput: isoToBeijingDatetimeInput(entry.occurredAt),
        attributionMode: employeeFlow ? "recent" : entry.attributionMode === "recent" ? "manual" : entry.attributionMode,
        manualDate: entry.targetShift.date,
        targetEmployeeId: entry.targetShift.employeeId,
        targetEmployeeName: entry.targetShift.employeeName,
        targetShiftId: entry.targetShiftId,
        fileIds: [...entry.fileIds],
        note: entry.note,
        reason: "",
      });
      setFormError(null);
      setRetryableError(null);
      resetSaveIntent();
      setOpen(true);
    },
    [
      resetSaveIntent,
      isSaving,
      isUploadingImage,
      retryableError,
      user?.role,
      nowMs,
      employeeFlow,
    ],
  );

  const closeEditor = React.useCallback(() => {
    if (isSaving || isUploadingImage || retryableError) return;
    setOpen(false);
    setFormError(null);
    setRetryableError(null);
    resetSaveIntent();
  }, [isSaving, isUploadingImage, retryableError, resetSaveIntent]);

  const targetsQueryShiftId = open && draft ? draft.sourceShiftId : "";
  const targetsQueryShopId = open && draft ? draft.shopId : "";
  const targetsQueryDate = open && draft ? draft.manualDate : "";
  const targetsQueryEntryId =
    open && draft && draft.mode === "edit" ? draft.entryId : undefined;

  const targetsQuery = useQuery({
    queryKey: [
      "handoff",
      "business-targets",
      targetsQueryShiftId,
      targetsQueryShopId,
      targetsQueryDate,
      targetsQueryEntryId ?? "new",
    ],
    queryFn: () =>
      m3Api.getBusinessTargets(targetsQueryShiftId, {
        shopId: targetsQueryShopId,
        date: targetsQueryDate,
        entryId: targetsQueryEntryId,
      }),
    enabled: Boolean(
      open &&
        targetsQueryShiftId &&
        targetsQueryShopId &&
        /^\d{4}-\d{2}-\d{2}$/.test(targetsQueryDate),
    ),
  });

  const windowShifts: ShiftBrief[] = React.useMemo(
    () => targetsQuery.data?.windowShifts ?? [],
    [targetsQuery.data],
  );
  const dateShifts: ShiftBrief[] = React.useMemo(
    () => targetsQuery.data?.dateShifts ?? [],
    [targetsQuery.data],
  );

  const recentEmployeeTargets = targetsQuery.data?.recentEmployeeTargets ?? [];
  const employeeTargets: BusinessEmployeeTarget[] = React.useMemo(() => {
    if (!sourceContext || !draft) return [];
    const options = new Map<string, BusinessEmployeeTarget>();
    options.set(sourceContext.employeeId, {
      employeeId: sourceContext.employeeId,
      employeeName: sourceContext.employeeName,
      targetShiftId: sourceContext.id,
    });
    for (const target of targetsQuery.data?.recentEmployeeTargets ?? []) {
      if (!options.has(target.employeeId)) options.set(target.employeeId, target);
    }
    // Retain the visible selection even if async refresh removes it. Submission
    // validates the actual shift again; refreshing must never reassign wages.
    if (draft.targetEmployeeId && !options.has(draft.targetEmployeeId)) {
      options.set(draft.targetEmployeeId, {
        employeeId: draft.targetEmployeeId,
        employeeName: draft.targetEmployeeName,
        targetShiftId: draft.targetShiftId,
      });
    }
    return [...options.values()];
  }, [draft, sourceContext, targetsQuery.data]);

  // 当候选班次加载完成且当前选中的 targetShiftId 不在候选列表中时，仅局部对齐 targetShiftId/targetEmployeeId，绝不触碰用户输入字段
  React.useEffect(() => {
    // 员工主动选中的归属（包括旧记录的归属）不能被候选异步刷新改写。
    if (employeeFlow || !open || !targetsQuery.data || isLocked) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const candidates =
        prev.attributionMode === "window"
          ? targetsQuery.data.windowShifts
          : targetsQuery.data.dateShifts;

      if (candidates.length === 0) {
        return !prev.targetShiftId
          ? prev
          : { ...prev, targetShiftId: "", targetEmployeeId: "" };
      }

      const matched = candidates.find((c) => c.id === prev.targetShiftId);
      if (matched) {
        if (
          prev.attributionMode === "window" &&
          prev.targetEmployeeId !== matched.employeeId
        ) {
          return {
            ...prev,
            targetEmployeeId: matched.employeeId,
          };
        }
        return prev;
      }

      const preferred =
        candidates.find((c) => c.id === prev.sourceShiftId) ?? candidates[0];
      return {
        ...prev,
        targetShiftId: preferred.id,
        targetEmployeeId: preferred.employeeId,
      };
    });
  }, [open, targetsQuery.data, isLocked, employeeFlow]);

  const patchDraft = React.useCallback(
    (
      updater:
        | Partial<BusinessEntryDraftState>
        | ((prev: BusinessEntryDraftState) => BusinessEntryDraftState),
    ) => {
      if (isLocked) return;
      setDraft((prev) => {
        if (!prev) return prev;
        return typeof updater === "function"
          ? updater(prev)
          : { ...prev, ...updater };
      });
      setFormError(null);
      setRetryableError(null);
      resetSaveIntent();
    },
    [resetSaveIntent, isLocked],
  );

  const selectShop = React.useCallback(
    (nextShopId: string) => {
      if (draft?.mode === "edit") return;
      patchDraft((prev) => ({
        ...prev,
        shopId: nextShopId,
        // 切换门店后草稿图片需重新绑定该门店上传（新建模式下清空未关联其他店的图片以防门店不匹配）
        fileIds: [],
        targetEmployeeId: employeeFlow ? (sourceContext?.employeeId ?? "") : "",
        targetEmployeeName: employeeFlow ? (sourceContext?.employeeName ?? "") : "",
        targetShiftId: employeeFlow ? prev.sourceShiftId : "",
      }));
    },
    [patchDraft, draft?.mode, employeeFlow, sourceContext],
  );

  const setAttributionMode = React.useCallback(
    (mode: AttributionMode) => {
      patchDraft((prev) => {
        const candidates = mode === "window" ? windowShifts : dateShifts;
        const matched =
          candidates.find((c) => c.id === prev.targetShiftId) ??
          candidates.find((c) => c.id === prev.sourceShiftId) ??
          candidates[0];
        return {
          ...prev,
          attributionMode: mode,
          targetShiftId: matched?.id ?? "",
          targetEmployeeId: matched?.employeeId ?? "",
        };
      });
    },
    [dateShifts, patchDraft, windowShifts],
  );

  const selectTargetShift = React.useCallback(
    (shiftId: string) => {
      patchDraft((prev) => {
        const candidates =
          prev.attributionMode === "window" ? windowShifts : dateShifts;
        const matched = candidates.find((c) => c.id === shiftId);
        return {
          ...prev,
          targetShiftId: shiftId,
          targetEmployeeId: matched?.employeeId ?? prev.targetEmployeeId,
        };
      });
    },
    [dateShifts, patchDraft, windowShifts],
  );

  const selectTargetEmployee = React.useCallback((employeeId: string) => {
    const selected = employeeTargets.find((target) => target.employeeId === employeeId);
    if (!selected) return;
    patchDraft({ attributionMode: "recent", targetEmployeeId: selected.employeeId,
      targetEmployeeName: selected.employeeName, targetShiftId: selected.targetShiftId });
  }, [employeeTargets, patchDraft]);

  const uploadScreenshot = React.useCallback(
    async (file: File) => {
      if (!draft || isLocked) return;
      if (draft.fileIds.length >= 3) {
        toast.error("每笔分类业务最多附带 3 张截图");
        return;
      }
      if (!draft.shopId) {
        toast.error("请先选择所属门店后再上传截图");
        return;
      }
      const validationMsg = validateImageFileClientSide(file);
      if (validationMsg) {
        toast.error(validationMsg);
        return;
      }

      setIsUploadingImage(true);
      try {
        const res = await m3Api.uploadBusinessImage({
          entryId: draft.entryId,
          sourceShiftId: draft.sourceShiftId,
          shopId: draft.shopId,
          file,
        });
        setDraft((prev) => {
          if (
            !prev ||
            prev.entryId !== draft.entryId ||
            prev.shopId !== draft.shopId
          )
            return prev;
          if (prev.fileIds.includes(res.fileId)) {
            return prev;
          }
          return {
            ...prev,
            fileIds: [...prev.fileIds, res.fileId].slice(0, 3),
          };
        });
        setFormError(null);
        setRetryableError(null);
        resetSaveIntent();
        toast.success("业务截图上传成功");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "上传业务截图失败，请重试",
        );
      } finally {
        setIsUploadingImage(false);
      }
    },
    [draft, resetSaveIntent, isLocked],
  );

  const removeScreenshot = React.useCallback(
    (fileId: string) => {
      patchDraft((prev) => ({
        ...prev,
        fileIds: prev.fileIds.filter((id) => id !== fileId),
      }));
    },
    [patchDraft],
  );

  const submitBusinessEntry = React.useCallback(async () => {
    if (!draft || isSaving || isUploadingImage) return;
    if (isReadOnly && !retryableError) {
      setFormError("首次提交已满 24 小时，如需更正请联系店长");
      return;
    }

    if (!draft.shopId) {
      setFormError("请选择所属门店");
      return;
    }

    const amountCents = parseYuanToCents(draft.amountYuan);
    if (
      amountCents === null ||
      amountCents <= 0 ||
      amountCents > 99_999_999_999
    ) {
      setFormError("请输入大于 0 的有效金额（元，最多两位小数）");
      return;
    }

    const occurredAt = employeeFlow
      ? editingEntry?.occurredAt
      : beijingDatetimeInputToIso8601(draft.occurredAtInput);
    if (!employeeFlow && !occurredAt) {
      setFormError("请填写有效的业务发生时间");
      return;
    }

    if (draft.fileIds.length < 1 || draft.fileIds.length > 3) {
      setFormError("每笔分类业务必须上传 1 ~ 3 张凭证截图");
      return;
    }

    if (!draft.targetShiftId) {
      setFormError(employeeFlow ? "请选择计薪员工" : "请选择计薪归属班次");
      return;
    }
    const candidates =
      draft.attributionMode === "window" ? windowShifts : dateShifts;
    const retainedEmployeeTarget =
      employeeFlow &&
      (draft.targetShiftId === draft.sourceShiftId ||
        draft.targetShiftId === editingEntry?.targetShiftId);
    if (
      !retryableError &&
      !retainedEmployeeTarget &&
      (targetsQuery.isFetching ||
        targetsQuery.isError ||
        !(employeeFlow
          ? recentEmployeeTargets.some((target) => target.targetShiftId === draft.targetShiftId && target.employeeId === draft.targetEmployeeId)
          : candidates.some((shift) => shift.id === draft.targetShiftId)))
    ) {
      setFormError(employeeFlow ? "员工列表已变化或尚未加载，请刷新后重新选择计薪员工" : "请等待可用归属班次加载完成，再选择计薪归属班次");
      return;
    }

    if (draft.attributionMode === "window" && !draft.targetEmployeeId) {
      setFormError("当前打卡窗口暂无可选归属员工，请切换为手动选择排班");
      return;
    }

    if (draft.note.length > 2000) {
      setFormError("备注不能超过 2000 字");
      return;
    }

    const trimmedReason = draft.reason.trim();
    if (requiresReason) {
      if (!trimmedReason) {
        setFormError("修改或店长代录分类业务时必须填写原因（1~500 字）");
        return;
      }
      if (trimmedReason.length > 500) {
        setFormError("修改原因不能超过 500 字");
        return;
      }
    }

    setFormError(null);

    try {
      const res = await executeSave((reqId) =>
        m3Api.saveBusinessEntry(
          draft.entryId,
          {
            version: draft.version,
            sourceShiftId: draft.sourceShiftId,
            shopId: draft.shopId,
            type: draft.type,
            amountCents,
            ...(occurredAt ? { occurredAt } : {}),
            attributionMode: employeeFlow ? "recent" : draft.attributionMode,
            targetEmployeeId:
              employeeFlow || draft.attributionMode === "window"
                ? draft.targetEmployeeId
                : null,
            targetShiftId: draft.targetShiftId,
            fileIds: draft.fileIds,
            note: draft.note,
            reason: requiresReason ? trimmedReason : "",
          },
          reqId,
        ),
      );

      setRetryableError(null);
      setOpen(false);
      toast.success(
        draft.version === 0 ? "分类业务已录入保存" : "分类业务已修订更新",
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["handoff"] }),
        queryClient.invalidateQueries({ queryKey: ["schedules"] }),
        queryClient.invalidateQueries({ queryKey: ["m4"] }),
      ]);
      onSaved?.(res.entry);
    } catch (err) {
      const isBusiness4xx =
        err instanceof ApiClientError && err.status >= 400 && err.status < 500;
      const msg =
        err instanceof Error ? err.message : "保存分类业务失败，请稍后重试";

      if (isBusiness4xx) {
        setRetryableError(null);
        setFormError(msg);
        toast.error(msg);
        if (
          err instanceof ApiClientError &&
          (err.code === "VERSION_CONFLICT" || err.code === "BUSINESS_CONFLICT")
        ) {
          await queryClient.invalidateQueries({ queryKey: ["handoff"] });
        }
      } else {
        setRetryableError(msg);
        toast.error(msg, {
          description: "已锁定同一请求编号，点击重试不会重复入账",
        });
      }
    }
  }, [
    draft,
    executeSave,
    onSaved,
    queryClient,
    isSaving,
    isUploadingImage,
    isReadOnly,
    retryableError,
    windowShifts,
    dateShifts,
    targetsQuery.isFetching,
    recentEmployeeTargets,
    targetsQuery.isError,
    requiresReason,
    employeeFlow,
    editingEntry,
  ]);

  return {
    isReadOnly,
    employeeFlow,
    sourceContext,
    editingEntry,
    isLocked,
    requiresReason,
    open,
    setOpen: (next: boolean) => {
      if (!next) {
        closeEditor();
      } else {
        setOpen(true);
      }
    },
    draft,
    patchDraft,
    selectShop,
    setAttributionMode,
    selectTargetShift,
    selectTargetEmployee,
    openCreate,
    openEdit,
    closeEditor,
    isLoadingTargets: targetsQuery.isLoading,
    targetsError: targetsQuery.error,
    windowShifts,
    dateShifts,
    isUploadingImage,
    employeeTargets,
    uploadScreenshot,
    removeScreenshot,
    submitBusinessEntry,
    isSaving,
    activeSaveRequestId,
    formError,
    retryableError,
  };
}

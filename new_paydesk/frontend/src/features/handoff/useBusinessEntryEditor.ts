import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidatePayViews } from "@/features/pay/invalidatePayViews";
import { ApiClientError } from "@/api/client";
import { m3Api } from "@/api/m3";
import type {
  AttributionMode,
  BusinessEntryItem,
  BusinessEmployeeTarget,
  BusinessType,
  ShiftBusinessEntriesResponse,
  ShiftBrief,
  ShiftKey,
} from "@/api/types";
import {
  computeArtifactEditWindow,
  beijingDatetimeInputToIso8601,
  formatNowBeijingDatetimeInput,
  generateDraftBusinessEntryId,
  isoToBeijingDatetimeInput,
  salaryPeerOf,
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
  salaryDirection: NonNullable<BusinessEntryItem["salaryDirection"]>;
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
  createAfterShift?: boolean;
  currentEntries?: BusinessEntryItem[];
}

type EmployeeOption = NonNullable<BusinessEntryItem["salaryPeer"]> & { targetShiftId?: string };

/**
 * 分类业务和换号调薪录入与修订
 * - 新建打开时一次性生成稳定 entryId，打字过程中绝不重新生成或被 useEffect 清空；
 * - 金额严格使用 parseYuanToCents 精确转为正整数分，杜绝浮点乘法误差；
 * - 保存走 PUT /api/v1/business-entries/{entryId} + useSubmitIntent 幂等保护。
 */
export function useBusinessEntryEditor({
  nowMs,
  onSaved,
  employeeFlow = false,
  createAfterShift = false,
  currentEntries,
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
  // 普通业务和换号调薪使用各自的 entryId，截图不会被误带到另一笔业务。
  const [otherDraft, setOtherDraft] = React.useState<BusinessEntryDraftState | null>(null);
  const [withdrawalRetry, setWithdrawalRetry] = React.useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [retryableError, setRetryableError] = React.useState<string | null>(
    null,
  );
  const usesEmployeePicker = employeeFlow || editingEntry?.type === "salaryTransfer";
  // 只有下班后主动新建的业务携带补充标记，修订时由服务端保留原记录的来源。
  const newSupplement = employeeFlow && createAfterShift && draft?.mode === "create";
  const isAfterShiftSupplement = newSupplement || Boolean(employeeFlow && editingEntry?.isAfterShiftSupplement);
  const editWindow = computeArtifactEditWindow(editingEntry?.editExpiresAt, nowMs);
  const current = editingEntry && currentEntries?.find(item => item.id === editingEntry.id);
  // 后台刷新不覆盖正在输入的内容。版本或核对状态发生变化时，阻止按旧版本修改和撤回。
  const stale = !!current && !!editingEntry && (
    current.version !== editingEntry.version || !current.canEdit || !!current.withdrawnAt ||
    current.checkedStatus !== editingEntry.checkedStatus
  );
  const isReadOnly = Boolean(
    stale || editingEntry &&
      (!editingEntry.canEdit ||
        editingEntry.withdrawnAt ||
        (editingEntry.type === "salaryTransfer" && editingEntry.checkedStatus === "confirmed") ||
        (user?.role !== "manager" && (editingEntry.submitterId !== user?.id || editWindow.isExpired))),
  );
  const canWithdraw = Boolean(employeeFlow && !isReadOnly && editingEntry?.canWithdraw && current?.canWithdraw !== false &&
    editingEntry.checkedStatus !== "confirmed" && editingEntry.submitterId === user?.id);
  const changed = !!draft && !!editingEntry && (
    draft.type !== editingEntry.type ||
    parseYuanToCents(draft.amountYuan) !== editingEntry.amountCents ||
    (draft.type === "salaryTransfer"
      ? draft.targetEmployeeId !== salaryPeerOf(editingEntry).employeeId
      : draft.targetShiftId !== editingEntry.targetShiftId) ||
    draft.note !== editingEntry.note ||
    (draft.type === "salaryTransfer" && draft.salaryDirection !== editingEntry.salaryDirection) ||
    draft.fileIds.length !== editingEntry.fileIds.length ||
    draft.fileIds.some((id, i) => id !== editingEntry.fileIds[i])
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

      const transfer = employeeFlow && !!otherDraft && otherDraft.type !== "salaryTransfer";
      setDraft({
        mode: "create",
        entryId: generateDraftBusinessEntryId(),
        version: 0,
        sourceShiftId: shift.id,
        sourceShiftLabel: `${shift.date} · ${shift.employeeName}`,
        availableShops: shops,
        shopId: initialShopId,
        type: transfer ? "salaryTransfer" : "refund",
        salaryDirection: "senderPlus",
        amountYuan: "",
        occurredAtInput: employeeFlow
          ? ""
          : formatNowBeijingDatetimeInput(nowMs),
        attributionMode: transfer ? "employee" : employeeFlow ? "recent" : "window",
        manualDate: shift.date,
        targetEmployeeId: transfer ? "" : shift.employeeId,
        targetEmployeeName: transfer ? "" : shift.employeeName,
        targetShiftId: transfer ? "" : shift.id,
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
      otherDraft,
    ],
  );

  const openEdit = React.useCallback(
    (entry: BusinessEntryItem, shiftContext?: ShiftContextSummary) => {
      if (isSaving || isUploadingImage || retryableError || !entry.canEdit || entry.withdrawnAt ||
        (entry.type === "salaryTransfer" && entry.checkedStatus === "confirmed") ||
        (employeeFlow && entry.submitterId !== user?.id))
        return;
      if (
        user?.role !== "manager" &&
        computeArtifactEditWindow(entry.editExpiresAt, nowMs).isExpired
      )
        return;
      setEditingEntry(entry);
      const transfer = entry.type === "salaryTransfer";
      const employee = transfer ? salaryPeerOf(entry) : entry.targetShift;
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
        salaryDirection: entry.salaryDirection ?? "senderPlus",
        amountYuan: centsToYuanInput(entry.amountCents),
        occurredAtInput: isoToBeijingDatetimeInput(entry.occurredAt),
        attributionMode: transfer ? "employee" : employeeFlow ? "recent" : entry.attributionMode === "recent" ? "manual" : entry.attributionMode,
        manualDate: transfer ? entry.sourceShift.date : entry.targetShift.date,
        targetEmployeeId: employee.employeeId,
        targetEmployeeName: employee.employeeName,
        targetShiftId: transfer ? "" : entry.targetShiftId,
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
      user?.id,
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

  const discardInaccessibleEntry = React.useCallback(() => {
    setOpen(false);
    setEditingEntry(null);
    setSourceContext(null);
    setDraft(null);
    setFormError(null);
    setRetryableError(null);
    setWithdrawalRetry(null);
    resetSaveIntent();
  }, [resetSaveIntent]);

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
  const salaryTargets = React.useMemo(() => {
    const employees = new Map<string, NonNullable<BusinessEntryItem["salaryPeer"]>>();
    for (const person of targetsQuery.data?.salaryEmployeeTargets ?? []) {
      if (person.employeeId !== sourceContext?.employeeId &&
          person.employeeId !== (editingEntry?.submitterId ?? user?.id)) {
        employees.set(person.employeeId, person);
      }
    }
    return employees;
  }, [targetsQuery.data, sourceContext?.employeeId, editingEntry?.submitterId, user?.id]);
  // 只有调薪按员工 ID 选择。员工名册变化时保留草稿和金额，绝不自动改为其他人。
  const salaryTargetIssue = (() => {
    if (draft?.type !== "salaryTransfer" || retryableError) return "";
    if (targetsQuery.isFetching) return "正在加载可选员工…";
    if (targetsQuery.isError) return "员工列表加载失败，请刷新后重试";
    if (!salaryTargets.size) return "暂无可选的其他员工";
    if (!draft.targetEmployeeId) return "请选择对方员工";
    return salaryTargets.has(draft.targetEmployeeId) ? "" : "对方员工已不可选，请重新选择";
  })();
  const employeeTargets = React.useMemo<EmployeeOption[]>(() => {
    if (!sourceContext || !draft) return [];
    if (draft.type === "salaryTransfer") {
      return Array.from(salaryTargets.values());
    }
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
  }, [draft, sourceContext, targetsQuery.data, salaryTargets]);

  // 当候选班次加载完成且当前选中的 targetShiftId 不在候选列表中时，仅局部对齐 targetShiftId/targetEmployeeId，绝不触碰用户输入字段
  React.useEffect(() => {
    // 员工主动选中的归属（包括旧记录的归属）不能被候选异步刷新改写。
    if (usesEmployeePicker || !open || !targetsQuery.data || isLocked) return;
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
  }, [open, targetsQuery.data, isLocked, usesEmployeePicker]);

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

  function selectType(type: BusinessType) {
    if (!draft || !sourceContext || isLocked || draft.type === type) return;
    const transfer = type === "salaryTransfer";
    if (transfer === (draft.type === "salaryTransfer")) {
      patchDraft({ type });
      return;
    }
    // 已提交的普通业务与调薪不可相互转换。
    if (draft.mode !== "create" || !employeeFlow) return;
    setOtherDraft(draft);
    patchDraft({
      ...(otherDraft ?? {
        entryId: generateDraftBusinessEntryId(),
        attributionMode: transfer ? "employee" : "recent",
        amountYuan: "", fileIds: [], note: "", salaryDirection: "senderPlus",
        targetEmployeeId: transfer ? "" : sourceContext.employeeId,
        targetEmployeeName: transfer ? "" : sourceContext.employeeName,
        targetShiftId: transfer ? "" : sourceContext.id,
      }),
      type,
    });
  }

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
    patchDraft({ attributionMode: draft?.type === "salaryTransfer" ? "employee" : "recent", targetEmployeeId: selected.employeeId,
      targetEmployeeName: selected.employeeName, targetShiftId: selected.targetShiftId ?? "" });
  }, [draft?.type, employeeTargets, patchDraft]);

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
          ...(newSupplement && { isAfterShiftSupplement: true }),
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
    [draft, resetSaveIntent, isLocked, newSupplement],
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

  const applySaved = React.useCallback((entry: BusinessEntryItem) => {
    setRetryableError(null);
    setWithdrawalRetry(null);
    setOpen(false);
    // 只将服务端已接受的记录写回工作台，随后刷新关联的班次、核对和工资。
    if (employeeFlow && entry?.sourceShiftId) {
      queryClient.setQueryData<ShiftBusinessEntriesResponse>(
        ["handoff", "shift-business", entry.sourceShiftId],
        (prev) => {
          if (!prev) return prev;
          const items = prev.items.some(row => row.id === entry.id)
            ? prev.items.map(row => row.id === entry.id ? entry : row)
            : [entry, ...prev.items];
          return { ...prev, items };
        },
      );
    }
    void invalidatePayViews(queryClient);
    onSaved?.(entry);
  }, [employeeFlow, queryClient, onSaved]);

  async function withdrawBusinessEntry(reason: string) {
    if (!editingEntry || isSaving || isUploadingImage || (!withdrawalRetry && (!canWithdraw || retryableError))) return;
    const trimmed = withdrawalRetry ?? reason.trim();
    if (!trimmed || trimmed.length > 500) return;
    setFormError(null);
    try {
      const result = await executeSave(requestId => m3Api.withdrawBusinessEntry(
        editingEntry.id, { version: editingEntry.version, reason: trimmed }, requestId,
      ));
      applySaved(result.entry);
      toast.success("业务已撤回，保留记录，不参与核对和计薪");
    } catch (error) {
      const message = error instanceof Error ? error.message : "撤回失败，请重试";
      if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
        setWithdrawalRetry(null);
        setRetryableError(null);
        setFormError(message);
        resetSaveIntent();
        void queryClient.invalidateQueries({ queryKey: ["handoff"] });
      } else {
        // 网络不确定时，冻结原版本、原因及请求编号，不能将撤回重试误发为保存。
        setWithdrawalRetry(trimmed);
        setRetryableError(message);
      }
      toast.error(message);
    }
  }

  const submitBusinessEntry = React.useCallback(async () => {
    if (!draft || isSaving || isUploadingImage || withdrawalRetry) return;
    if (isReadOnly && !retryableError) {
      setFormError("这笔业务当前不可编辑，请关闭后重新查看");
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

    const occurredAt = usesEmployeePicker
      ? editingEntry?.occurredAt
      : beijingDatetimeInputToIso8601(draft.occurredAtInput);
    if (!usesEmployeePicker && !occurredAt) {
      setFormError("请填写有效的业务发生时间");
      return;
    }

    if (draft.fileIds.length < 1 || draft.fileIds.length > 3) {
      setFormError("每笔分类业务必须上传 1 ~ 3 张凭证截图");
      return;
    }

    if (draft.type === "salaryTransfer") {
      if (salaryTargetIssue) {
        setFormError(salaryTargetIssue);
        return;
      }
    } else {
      if (!draft.targetShiftId) {
        setFormError(employeeFlow ? "请选择计薪员工" : "请选择计薪归属班次");
        return;
      }
      const candidates =
        draft.attributionMode === "window" ? windowShifts : dateShifts;
      const retainedEmployeeTarget =
        employeeFlow &&
        (draft.targetShiftId === draft.sourceShiftId ||
          (draft.targetShiftId === editingEntry?.targetShiftId &&
            draft.targetEmployeeId === editingEntry.targetShift.employeeId));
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
            ...(newSupplement && { isAfterShiftSupplement: true }),
            ...(draft.type === "salaryTransfer" ? {
              salaryDirection: draft.salaryDirection,
              attributionMode: "employee" as const,
              targetEmployeeId: draft.targetEmployeeId,
            } : {
              attributionMode: employeeFlow ? "recent" as const : draft.attributionMode,
              targetEmployeeId: employeeFlow || draft.attributionMode === "window" ? draft.targetEmployeeId : null,
              targetShiftId: draft.targetShiftId,
            }),
            amountCents,
            ...(occurredAt ? { occurredAt } : {}),
            fileIds: draft.fileIds,
            note: draft.note,
            reason: requiresReason ? trimmedReason : "",
          },
          reqId,
        ),
      );

      applySaved(res.entry);
      toast.success(
        draft.type === "salaryTransfer" ? "已提交店长核对，双方工资暂未变动" :
          newSupplement ? "已补充到本班业务记录，等待店长核对" :
          draft.version === 0 ? "分类业务已录入保存" : "分类业务已修订更新",
      );
    } catch (err) {
      const isBusiness4xx =
        err instanceof ApiClientError && err.status >= 400 && err.status < 500;
      const msg =
        err instanceof Error ? err.message : "保存分类业务失败，请稍后重试";

      if (isBusiness4xx) {
        resetSaveIntent();
        setRetryableError(null);
        setFormError(msg);
        toast.error(msg);
        if (
          err instanceof ApiClientError &&
          (err.code === "VERSION_CONFLICT" || err.code === "BUSINESS_CONFLICT")
        ) {
          await queryClient.invalidateQueries({ queryKey: ["handoff"] });
        } else if (draft.type === "salaryTransfer" && err.status === 422) {
          // 录入到发送之间员工可能已停用，更新名单后由提交人自行重选。
          await queryClient.invalidateQueries({
            queryKey: ["handoff", "business-targets", draft.sourceShiftId, draft.shopId],
          });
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
    applySaved,
    resetSaveIntent,
    usesEmployeePicker,
    salaryTargetIssue,
    withdrawalRetry,
    sourceContext,
    user?.id,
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
    newSupplement,
    editingEntry,
  ]);

  return {
    stale,
    discardInaccessibleEntry,
    editWindow,
    canWithdraw,
    changed,
    otherDraft,
    withdrawalRetry,
    withdrawBusinessEntry,
    selectType,
    isReadOnly,
    employeeFlow,
    isAfterShiftSupplement,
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
    salaryTargetIssue,
    uploadScreenshot,
    removeScreenshot,
    submitBusinessEntry,
    isSaving,
    activeSaveRequestId,
    formError,
    retryableError,
  };
}

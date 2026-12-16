import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidatePayViews } from "@/features/pay/invalidatePayViews";
import { ApiClientError } from "@/api/client";
import { m1Api } from "@/api/m1";
import { m3Api } from "@/api/m3";
import type {
  BusinessEntryItem,
  EmployeeHandoffShiftItem,
  EmployeeScheduleItem,
  EmployeeShopWindowItem,
  HandoffShiftBundle,
  ProofItem,
  ProofPhase,
  SaveProofShopItem,
  SaveProofBatchRequest,
} from "@/api/types";
import {
  isEmployeeHandoffRecordsResponse,
  isEmployeeHandoffWorkspaceResponse,
} from "@/api/types";
import { useAuth } from "@/contexts/AuthContext";
import { useCalibratedNowMs } from "@/features/grab/grabClock";
import {
  computeArtifactEditWindow,
  validateImageFileClientSide,
} from "@/features/handoff/handoffMeta";
import { useBusinessEntryEditor } from "@/features/handoff/useBusinessEntryEditor";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { addDaysYmd, getBeijingTodayYmd } from "@/lib/format";

export interface ShopProofDraft {
  shopId: string;
  shopName: string;
  baseVersion: number;
  mainFileId: string;
  extraFileIds: string[];
  note: string;
  reason: string;
  dirty: boolean;
  selectedForSave: boolean;
}

export interface PreviewImageState {
  url: string;
  title: string;
}

function makeProofDraftKey(
  shiftId: string,
  phase: ProofPhase,
  shopId: string,
): string {
  return `${shiftId}__${phase}__${shopId}`;
}

export function useEmployeeWorkData(requestedShiftId?: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // 凭证提交失败后，重试沿用同一请求编号和内容。
  const proofBatchIntent = useSubmitIntent();
  const {
    resetIntent: resetProofBatchIntent,
    execute: executeProofBatch,
    isSubmitting: isSavingProofs,
    requestId: activeProofBatchRequestId,
  } = proofBatchIntent;

  const workspaceQuery = useQuery({
    queryKey: ["handoff", "workspace"],
    queryFn: () => m3Api.getHandoffWorkspace(),
    refetchInterval: 30_000,
  });

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listShops(),
  });

  const workspaceData =
    workspaceQuery.data &&
    isEmployeeHandoffWorkspaceResponse(workspaceQuery.data)
      ? workspaceQuery.data
      : null;

  const serverNowEpochMs = workspaceData?.serverNowEpochMs;
  const nowMs = useCalibratedNowMs(serverNowEpochMs);
  const todayBeijing = getBeijingTodayYmd(nowMs);
  const [mobileFilterOpen, setMobileFilterOpen] = React.useState(false);
  const pendingProofBatch = React.useRef<SaveProofBatchRequest | null>(null);
  const artifactEditWindow = React.useCallback(
    (expiresAt: string) => computeArtifactEditWindow(expiresAt, nowMs),
    [nowMs],
  );
  const canEditBusiness = React.useCallback(
    (entry: BusinessEntryItem) =>
      entry.canEdit &&
      !entry.withdrawnAt &&
      !(entry.type === "salaryTransfer" && entry.checkedStatus === "confirmed") &&
      entry.submitterId === user?.id &&
      !computeArtifactEditWindow(entry.editExpiresAt, nowMs).isExpired,
    [nowMs, user?.id],
  );

  const workspaceShifts: EmployeeHandoffShiftItem[] = React.useMemo(
    () => workspaceData?.shifts ?? [],
    [workspaceData],
  );

  const windowShops: EmployeeShopWindowItem[] = React.useMemo(
    () => workspaceData?.windowShops ?? [],
    [workspaceData],
  );

  // 当前在工作台选中的班次（支持今日当班排班，也支持从下方关联记录打开本人历史未满24h班次）
  const [selectedShiftId, setSelectedShiftId] = React.useState<string>("");
  const [externalShiftMap, setExternalShiftMap] = React.useState<
    Record<string, EmployeeScheduleItem>
  >({});
  const [activePhase, setActivePhase] = React.useState<ProofPhase>("start");
  const appliedLink = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!requestedShiftId) appliedLink.current = null;
    if (!workspaceShifts.length) return;
    const linked = workspaceShifts.find((shift) => shift.id === requestedShiftId);
    if (linked && appliedLink.current !== linked.id) {
      appliedLink.current = linked.id;
      setSelectedShiftId(linked.id);
      return;
    }
    if (externalShiftMap[selectedShiftId] || workspaceShifts.some((s) => s.id === selectedShiftId)) return;
    const shifts = workspaceShifts
      .filter((s) => s.status === "active" && !s.isHistorical)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    // 第一次拿到工作台数据时，校准时钟可能还未完成首轮渲染。
    const at = serverNowEpochMs ?? nowMs;
    const preferred =
      shifts.find((s) => at >= Date.parse(s.startsAt) && at < Date.parse(s.endsAt)) ??
      shifts.find((s) => s.shopCheckins.some((item) => item.checkedIn && !item.checkedOut)) ??
      shifts.find((s) => Date.parse(s.startsAt) > at) ??
      shifts.at(-1) ?? workspaceShifts[0];
    setSelectedShiftId(preferred.id);
  }, [selectedShiftId, workspaceShifts, externalShiftMap, requestedShiftId, serverNowEpochMs, nowMs]);

  const activeShift: (EmployeeHandoffShiftItem | EmployeeScheduleItem) | null =
    React.useMemo(() => {
      if (!selectedShiftId) return null;
      const fromWorkspace = workspaceShifts.find(
        (s) => s.id === selectedShiftId,
      );
      if (fromWorkspace) return fromWorkspace;
      return externalShiftMap[selectedShiftId] ?? null;
    }, [externalShiftMap, selectedShiftId, workspaceShifts]);

  const canQueryActiveShiftArtifacts = Boolean(
    activeShift && activeShift.status === "active" && !activeShift.isHistorical,
  );

  const shiftProofsQuery = useQuery({
    queryKey: ["handoff", "shift-proofs", activeShift?.id ?? ""],
    queryFn: () => m3Api.getShiftProofs(activeShift!.id),
    enabled: canQueryActiveShiftArtifacts,
  });

  const shiftBusinessQuery = useQuery({
    queryKey: ["handoff", "shift-business", activeShift?.id ?? ""],
    queryFn: () => m3Api.getShiftBusinessEntries(activeShift!.id),
    enabled: canQueryActiveShiftArtifacts,
  });

  // 上下班凭证草稿字典（严格遵守受控表单防坑铁律：dirty=true 时绝不被后台轮询覆盖清空）
  const [proofDraftsByKey, setProofDraftsByKey] = React.useState<
    Record<string, ShopProofDraft>
  >({});
  const [uploadingProofKey, setUploadingProofKey] = React.useState<
    string | null
  >(null);
  const [proofFormError, setProofFormError] = React.useState<string | null>(
    null,
  );
  const [proofRetryableError, setProofRetryableError] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    // 轮询也可能移走上一班。不得让上一班的待重试请求跟到下一班。
    pendingProofBatch.current = null;
    setProofFormError(null);
    setProofRetryableError(null);
    resetProofBatchIntent();
  }, [activeShift?.id, activePhase, resetProofBatchIntent]);

  React.useEffect(() => {
    if (!activeShift || shiftProofsQuery.isError || !shiftProofsQuery.data)
      return;
    const serverItems = shiftProofsQuery.data.items;

    setProofDraftsByKey((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const phase of ["start", "end"] as const) {
        for (let idx = 0; idx < activeShift.shopIds.length; idx += 1) {
          const shopId = activeShift.shopIds[idx];
          const shopName = activeShift.shopNames[idx] ?? shopId;
          const key = makeProofDraftKey(activeShift.id, phase, shopId);
          const serverProof = serverItems.find(
            (p) => p.phase === phase && p.shopId === shopId,
          );
          const serverVer = serverProof?.version ?? 0;
          const existing = next[key];

          if (!existing) {
            next[key] = {
              shopId,
              shopName,
              baseVersion: serverVer,
              mainFileId: serverProof?.mainFileId ?? "",
              extraFileIds: serverProof ? [...serverProof.extraFileIds] : [],
              note: serverProof?.note ?? "",
              reason: "",
              dirty: false,
              selectedForSave: false,
            };
            changed = true;
          } else if (!existing.dirty && existing.baseVersion !== serverVer) {
            next[key] = {
              shopId,
              shopName,
              baseVersion: serverVer,
              mainFileId: serverProof?.mainFileId ?? "",
              extraFileIds: serverProof ? [...serverProof.extraFileIds] : [],
              note: serverProof?.note ?? "",
              reason: "",
              dirty: false,
              selectedForSave: false,
            };
            changed = true;
          }
        }
      }

      return changed ? next : prev;
    });
  }, [activeShift, shiftProofsQuery.data, shiftProofsQuery.isError]);

  const currentPhaseShopCards = React.useMemo(() => {
    if (!activeShift || shiftProofsQuery.isError) return [];
    const serverItems = shiftProofsQuery.data?.items ?? [];

    return activeShift.shopIds.map((shopId, idx) => {
      const shopName = activeShift.shopNames[idx] ?? shopId;
      const key = makeProofDraftKey(activeShift.id, activePhase, shopId);
      const serverProof: ProofItem | null =
        serverItems.find(
          (p) => p.phase === activePhase && p.shopId === shopId,
        ) ?? null;

      const draft: ShopProofDraft = proofDraftsByKey[key] ?? {
        shopId,
        shopName,
        baseVersion: serverProof?.version ?? 0,
        mainFileId: serverProof?.mainFileId ?? "",
        extraFileIds: serverProof ? [...serverProof.extraFileIds] : [],
        note: serverProof?.note ?? "",
        reason: "",
        dirty: false,
        selectedForSave: false,
      };

      const editWindow = serverProof
        ? computeArtifactEditWindow(serverProof.editExpiresAt, nowMs)
        : null;

      const isMyShift = user ? activeShift.employeeId === user.id : false;
      const canSubmitFirstTime =
        !serverProof &&
        isMyShift &&
        (activePhase === "start" ||
          activeShift.shopCheckins.some((item) => item.shopId === shopId && item.checkedIn)) &&
        activeShift.status === "active" &&
        !activeShift.isHistorical &&
        shiftProofsQuery.isSuccess;
      const canModifyExisting = Boolean(
        serverProof &&
          serverProof.canEdit &&
          editWindow &&
          !editWindow.isExpired,
      );
      const isEditable = canSubmitFirstTime || canModifyExisting;

      return {
        key,
        shopId,
        shopName,
        serverProof,
        draft,
        editWindow,
        isEditable,
        isExpiredReadOnly: Boolean(serverProof && editWindow?.isExpired),
      };
    });
  }, [
    activePhase,
    activeShift,
    nowMs,
    proofDraftsByKey,
    shiftProofsQuery.data,
    shiftProofsQuery.isError,
    shiftProofsQuery.isSuccess,
    user,
  ]);

  const mutateShopProofDraft = React.useCallback(
    (shopId: string, updater: (prev: ShopProofDraft) => ShopProofDraft) => {
      if (!activeShift || isSavingProofs || proofRetryableError) return;
      const idx = activeShift.shopIds.indexOf(shopId);
      const shopName =
        idx >= 0 ? (activeShift.shopNames[idx] ?? shopId) : shopId;
      const key = makeProofDraftKey(activeShift.id, activePhase, shopId);
      const serverProof = shiftProofsQuery.data?.items.find(
        (p) => p.phase === activePhase && p.shopId === shopId,
      );

      setProofDraftsByKey((prev) => {
        const base: ShopProofDraft = prev[key] ?? {
          shopId,
          shopName,
          baseVersion: serverProof?.version ?? 0,
          mainFileId: serverProof?.mainFileId ?? "",
          extraFileIds: serverProof ? [...serverProof.extraFileIds] : [],
          note: serverProof?.note ?? "",
          reason: "",
          dirty: false,
          selectedForSave: false,
        };
        return {
          ...prev,
          [key]: updater(base),
        };
      });
      setProofFormError(null);
      setProofRetryableError(null);
      resetProofBatchIntent();
    },
    [
      activePhase,
      activeShift,
      resetProofBatchIntent,
      shiftProofsQuery.data,
      isSavingProofs,
      proofRetryableError,
    ],
  );

  const resetShopProofDraft = React.useCallback(
    (shopId: string) => {
      if (
        !activeShift ||
        isSavingProofs ||
        uploadingProofKey ||
        proofRetryableError
      )
        return;
      const idx = activeShift.shopIds.indexOf(shopId);
      const shopName =
        idx >= 0 ? (activeShift.shopNames[idx] ?? shopId) : shopId;
      const key = makeProofDraftKey(activeShift.id, activePhase, shopId);
      const serverProof = shiftProofsQuery.data?.items.find(
        (p) => p.phase === activePhase && p.shopId === shopId,
      );

      setProofDraftsByKey((prev) => ({
        ...prev,
        [key]: {
          shopId,
          shopName,
          baseVersion: serverProof?.version ?? 0,
          mainFileId: serverProof?.mainFileId ?? "",
          extraFileIds: serverProof ? [...serverProof.extraFileIds] : [],
          note: serverProof?.note ?? "",
          reason: "",
          dirty: false,
          selectedForSave: false,
        },
      }));
      setProofFormError(null);
      setProofRetryableError(null);
      resetProofBatchIntent();
    },
    [
      activePhase,
      activeShift,
      resetProofBatchIntent,
      shiftProofsQuery.data,
      isSavingProofs,
      uploadingProofKey,
      proofRetryableError,
    ],
  );

  const updateShopProofReason = React.useCallback(
    (shopId: string, reason: string) => {
      mutateShopProofDraft(shopId, (prev) => ({
        ...prev,
        reason,
        dirty: true,
        selectedForSave: Boolean(prev.mainFileId) || prev.selectedForSave,
      }));
    },
    [mutateShopProofDraft],
  );

  const uploadShopProofImage = React.useCallback(
    async (shopId: string, kind: "main" | "extra", file: File) => {
      if (
        !activeShift ||
        uploadingProofKey ||
        isSavingProofs ||
        proofRetryableError
      )
        return;
      const card = currentPhaseShopCards.find((item) => item.shopId === shopId);
      if (!card?.isEditable) return;
      if (kind === "extra" && card.draft.extraFileIds.length >= 3) {
        toast.error("补充图最多上传 3 张");
        return;
      }
      const validationMsg = validateImageFileClientSide(file);
      if (validationMsg) {
        toast.error(validationMsg);
        return;
      }

      const uploadKey = `${activeShift.id}__${activePhase}__${shopId}__${kind}`;
      setUploadingProofKey(uploadKey);
      try {
        const res = await m3Api.uploadProofImage({
          shiftId: activeShift.id,
          shopId,
          phase: activePhase,
          file,
        });

        mutateShopProofDraft(shopId, (prev) => {
          if (kind === "main") {
            return {
              ...prev,
              mainFileId: res.fileId,
              extraFileIds: prev.extraFileIds.filter((id) => id !== res.fileId),
              dirty: true,
              selectedForSave: true,
            };
          }
          if (
            prev.mainFileId === res.fileId ||
            prev.extraFileIds.includes(res.fileId)
          ) {
            return prev;
          }
          if (prev.extraFileIds.length >= 3) {
            return prev;
          }
          return {
            ...prev,
            extraFileIds: [...prev.extraFileIds, res.fileId].slice(0, 3),
            dirty: true,
            selectedForSave: true,
          };
        });
        toast.success("截图已添加，点击箭头提交凭证");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "凭证图片上传失败，请重试",
        );
      } finally {
        setUploadingProofKey(null);
      }
    },
    [
      activePhase,
      activeShift,
      mutateShopProofDraft,
      uploadingProofKey,
      isSavingProofs,
      proofRetryableError,
      currentPhaseShopCards,
    ],
  );

  const removeShopProofMainImage = React.useCallback(
    (shopId: string, promoteExtra = false) => {
      if (promoteExtra && (isSavingProofs || uploadingProofKey || proofRetryableError ||
        !currentPhaseShopCards.find((card) => card.shopId === shopId)?.isEditable)) return;
      mutateShopProofDraft(shopId, (prev) => ({
        ...prev,
        mainFileId: promoteExtra ? (prev.extraFileIds[0] ?? "") : "",
        extraFileIds: promoteExtra ? prev.extraFileIds.slice(1) : prev.extraFileIds,
        dirty: true,
        selectedForSave: promoteExtra ? Boolean(prev.extraFileIds[0]) : prev.selectedForSave,
      }));
    },
    [mutateShopProofDraft, isSavingProofs, uploadingProofKey, proofRetryableError, currentPhaseShopCards],
  );

  const removeShopProofExtraImage = React.useCallback(
    (shopId: string, fileId: string) => {
      mutateShopProofDraft(shopId, (prev) => ({
        ...prev,
        extraFileIds: prev.extraFileIds.filter((id) => id !== fileId),
        dirty: true,
        selectedForSave: Boolean(prev.mainFileId) || prev.selectedForSave,
      }));
    },
    [mutateShopProofDraft],
  );

  const submitProofBatch = React.useCallback(
    async (shopId: string) => {
      if (!activeShift || isSavingProofs || uploadingProofKey) return;

      const pending = pendingProofBatch.current;
      if (pending && (
        pending.shiftId !== activeShift.id ||
        pending.phase !== activePhase ||
        pending.items.length !== 1 ||
        pending.items[0].shopId !== shopId
      )) {
        pendingProofBatch.current = null;
        resetProofBatchIntent();
        setProofRetryableError(null);
        setProofFormError("门店或班次已变化，请核对截图后重新提交");
        return;
      }
      const editableCards = currentPhaseShopCards.filter((c) => c.isEditable);
      const chosenCards = editableCards.filter(
        (c) => c.draft.selectedForSave && c.shopId === shopId,
      );

      if (!pending && chosenCards.length === 0) {
        setProofFormError("请先添加凭证截图再保存");
        return;
      }

      const itemsPayload: SaveProofShopItem[] = [];
      for (const card of pending ? [] : chosenCards) {
        if (!card.draft.mainFileId) {
          setProofFormError(`请先为「${card.shopName}」上传 1 张必传主图`);
          return;
        }
        if (card.draft.extraFileIds.length > 3) {
          setProofFormError(`「${card.shopName}」补充图最多上传 3 张`);
          return;
        }
        if (card.draft.note.length > 2000) {
          setProofFormError(`「${card.shopName}」备注不能超过 2000 字`);
          return;
        }
        const version = card.draft.baseVersion;
        if (version !== (card.serverProof?.version ?? 0)) {
          setProofFormError(
            `「${card.shopName}」凭证已有新版本，请重新载入该店凭证后再修改`,
          );
          return;
        }
        const trimmedReason = card.draft.reason.trim();
        if (version >= 1) {
          if (!trimmedReason) {
            setProofFormError(
              `修改「${card.shopName}」已有凭证时必须填写修改原因（1~500 字）`,
            );
            return;
          }
          if (trimmedReason.length > 500) {
            setProofFormError(`「${card.shopName}」修改原因不能超过 500 字`);
            return;
          }
        }

        itemsPayload.push({
          shopId: card.shopId,
          version,
          mainFileId: card.draft.mainFileId,
          extraFileIds: card.draft.extraFileIds,
          note: card.draft.note,
          reason: version >= 1 ? trimmedReason : "",
        });
      }

      setProofFormError(null);

      const body = pending ?? {
        shiftId: activeShift.id,
        phase: activePhase,
        items: itemsPayload,
      };
      try {
        pendingProofBatch.current = body;
        const res = await executeProofBatch((reqId) =>
          m3Api.saveProofBatch(body, reqId),
        );
        pendingProofBatch.current = null;

        setProofRetryableError(null);
        setProofDraftsByKey((prev) => {
          const next = { ...prev };
          for (const saved of res.proofs) {
            const key = makeProofDraftKey(
              saved.shiftId,
              saved.phase,
              saved.shopId,
            );
            next[key] = {
              shopId: saved.shopId,
              shopName: saved.shopName,
              baseVersion: saved.version,
              mainFileId: saved.mainFileId,
              extraFileIds: [...saved.extraFileIds],
              note: saved.note,
              reason: "",
              dirty: false,
              selectedForSave: false,
            };
          }
          return next;
        });

        toast.success(
          `已成功保存 ${res.proofs.length} 家门店的${
            activePhase === "start" ? "上班" : "下班"
          }凭证`,
        );
        await invalidatePayViews(queryClient);
        return true;
      } catch (err) {
        if (pendingProofBatch.current !== body) {
          resetProofBatchIntent();
          return false;
        }
        const isBusiness4xx =
          err instanceof ApiClientError &&
          err.status >= 400 &&
          err.status < 500;
        const msg =
          err instanceof Error
            ? err.message
            : "保存上下班凭证失败，请检查网络重试";

        if (isBusiness4xx) {
          pendingProofBatch.current = null;
          setProofRetryableError(null);
          setProofFormError(msg);
          toast.error(msg);
          if (
            err instanceof ApiClientError &&
            (err.code === "VERSION_CONFLICT" ||
              err.code === "PROOF_CONFLICT" ||
              err.code === "ARTIFACT_EDIT_EXPIRED")
          ) {
            await queryClient.invalidateQueries({ queryKey: ["handoff"] });
          }
        } else {
          setProofRetryableError(msg);
          toast.error(msg, {
            description: "点击重试会沿用原请求，不会重复提交",
          });
        }
      }
    },
    [
      activePhase,
      activeShift,
      currentPhaseShopCards,
      executeProofBatch,
      resetProofBatchIntent,
      queryClient,
      isSavingProofs,
      uploadingProofKey,
    ],
  );

  // 3) 同店近期交接记录 & 我的关联记录查询
  const [recordsDate, setRecordsDate] = React.useState<string>("");
  const [recordsShopId, setRecordsShopId] = React.useState<string>("all");

  const effectiveRecordsDate = recordsDate || todayBeijing;

  const handoffRecordsQuery = useQuery({
    queryKey: ["handoff", "records", effectiveRecordsDate, recordsShopId],
    queryFn: () =>
      m3Api.getHandoffRecords({
        date: effectiveRecordsDate,
        shopId: recordsShopId === "all" ? undefined : recordsShopId,
      }),
  });

  const recordsData =
    !handoffRecordsQuery.isError &&
    handoffRecordsQuery.data &&
    isEmployeeHandoffRecordsResponse(handoffRecordsQuery.data)
      ? handoffRecordsQuery.data
      : null;

  const recordBundles: HandoffShiftBundle[] = React.useMemo(
    () =>
      (recordsData?.bundles ?? []).map((bundle) => {
        if (bundle.shift.id !== activeShift?.id) return bundle;
        return {
          ...bundle,
          proofs: shiftProofsQuery.isError ? [] : bundle.proofs,
          businessEntries: shiftBusinessQuery.isError
            ? []
            : bundle.businessEntries,
        };
      }),
    [
      recordsData,
      activeShift?.id,
      shiftProofsQuery.isError,
      shiftBusinessQuery.isError,
    ],
  );

  // 4) 分类业务与换号调薪
  const currentEntries = React.useMemo(
    () => [
      ...(shiftBusinessQuery.data?.items ?? []),
      ...recordBundles.flatMap(bundle => bundle.businessEntries),
    ],
    [shiftBusinessQuery.data, recordBundles],
  );
  const businessEditor = useBusinessEntryEditor({
    nowMs, employeeFlow: true, currentEntries,
  });

  const openShiftInWorkbench = React.useCallback(
    (shift: EmployeeScheduleItem, phase: ProofPhase = "start") => {
      if (isSavingProofs || uploadingProofKey || proofRetryableError) return;
      setExternalShiftMap((prev) => ({
        ...prev,
        [shift.id]: shift,
      }));
      setSelectedShiftId(shift.id);
      setActivePhase(phase);
    },
    [isSavingProofs, uploadingProofKey, proofRetryableError],
  );

  const shiftRecordsDateBy = React.useCallback(
    (deltaDays: number) => {
      setRecordsDate((prev) => addDaysYmd(prev || todayBeijing, deltaDays));
    },
    [todayBeijing],
  );

  const [previewImage, setPreviewImage] =
    React.useState<PreviewImageState | null>(null);

  const recordsError = handoffRecordsQuery.error;
  const recordsForbidden = recordsError instanceof ApiClientError && recordsError.status === 403;
  // 单店筛选无关联记录时，接口沿用 403。保留缓存清理，只展示空状态。
  const noShopRecords =
    recordsShopId !== "all" && recordsForbidden && recordsError.code === "SHOP_WINDOW_FORBIDDEN";
  const proofsForbidden =
    shiftProofsQuery.error instanceof ApiClientError &&
    shiftProofsQuery.error.status === 403;
  const businessForbidden =
    shiftBusinessQuery.error instanceof ApiClientError &&
    shiftBusinessQuery.error.status === 403;
  const { editingEntry, discardInaccessibleEntry } = businessEditor;
  React.useEffect(() => {
    if (!editingEntry) return;
    const inCurrentShift = editingEntry.sourceShiftId === activeShift?.id || editingEntry.targetShiftId === activeShift?.id;
    if ((businessForbidden && inCurrentShift) || (recordsForbidden && !inCurrentShift)) {
      discardInaccessibleEntry();
    }
  }, [editingEntry, activeShift?.id, businessForbidden, recordsForbidden, discardInaccessibleEntry]);

  React.useEffect(() => {
    const forbiddenKeys = [
      recordsForbidden
        ? ["handoff", "records", effectiveRecordsDate, recordsShopId]
        : null,
      proofsForbidden
        ? ["handoff", "shift-proofs", activeShift?.id ?? ""]
        : null,
      businessForbidden
        ? ["handoff", "shift-business", activeShift?.id ?? ""]
        : null,
    ];
    for (const queryKey of forbiddenKeys) {
      if (!queryKey) continue;
      // 清除受保护的缓存内容，但保留错误状态，避免活跃查询重建后丢失错误与重试入口。
      queryClient.getQueryCache().find({ queryKey, exact: true })?.setState({
        data: undefined,
        dataUpdatedAt: 0,
      });
    }
    if (recordsForbidden || proofsForbidden || businessForbidden) {
      setPreviewImage(null);
    }
    if ((proofsForbidden || businessForbidden) && activeShift) {
      // 同一班次材料也可能出现在日期/门店筛选的交接缓存中，一并移除这些副本。
      for (const query of queryClient
        .getQueryCache()
        .findAll({ queryKey: ["handoff", "records"] })) {
        const data = query.state.data as typeof handoffRecordsQuery.data;
        if (
          !data ||
          !isEmployeeHandoffRecordsResponse(data) ||
          !data.bundles.some((bundle) => bundle.shift.id === activeShift.id)
        )
          continue;
        query.setState({
          data: {
            ...data,
            bundles: data.bundles.map((bundle) =>
              bundle.shift.id === activeShift.id
                ? {
                    ...bundle,
                    proofs: proofsForbidden ? [] : bundle.proofs,
                    businessEntries: businessForbidden
                      ? []
                      : bundle.businessEntries,
                  }
                : bundle,
            ),
          },
        });
      }
    }
    if (proofsForbidden && activeShift) {
      const prefix = `${activeShift.id}__`;
      setProofDraftsByKey((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([key]) => !key.startsWith(prefix)),
        ),
      );
      pendingProofBatch.current = null;
      setProofRetryableError(null);
      resetProofBatchIntent();
    }
  }, [
    recordsForbidden,
    proofsForbidden,
    businessForbidden,
    effectiveRecordsDate,
    recordsShopId,
    activeShift?.id,
    queryClient,
    resetProofBatchIntent,
  ]);

  return {
    mobileFilterOpen,
    setMobileFilterOpen,
    canEditBusiness,
    artifactEditWindow,
    user,
    nowMs,
    todayBeijing,
    isLoadingWorkspace: workspaceQuery.isLoading,
    workspaceError: workspaceQuery.error,
    refetchWorkspace: workspaceQuery.refetch,
    workspaceShifts,
    windowShops,
    shops: shopsQuery.data?.items ?? [],

    refreshWork: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["handoff"] }, { throwOnError: true }),
      queryClient.invalidateQueries({ queryKey: ["shops"] }, { throwOnError: true }),
    ]),
    selectedShiftId,
    isProofLocked:
      isSavingProofs ||
      Boolean(uploadingProofKey) ||
      Boolean(proofRetryableError),
    setSelectedShiftId: (id: string) => {
      if (!isSavingProofs && !uploadingProofKey && !proofRetryableError)
        setSelectedShiftId(id);
    },
    activeShift,
    openShiftInWorkbench,
    activePhase,
    setActivePhase: (phase: ProofPhase) => {
      if (isSavingProofs || uploadingProofKey || proofRetryableError) return;
      resetProofBatchIntent();
      setProofFormError(null);
      setActivePhase(phase);
    },
    isLoadingShiftProofs: shiftProofsQuery.isLoading,
    isLoadingShiftBusiness: shiftBusinessQuery.isLoading,
    shiftProofsError: shiftProofsQuery.error,
    shiftProofItems: shiftProofsQuery.isError
      ? []
      : (shiftProofsQuery.data?.items ?? []),
    shiftBusinessError: shiftBusinessQuery.error,
    currentPhaseShopCards,
    uploadingProofKey,
    hasProofDraft: (shopId: string, phase: ProofPhase) => {
      if (!activeShift || shiftProofsQuery.isError) return false;
      const draft = proofDraftsByKey[makeProofDraftKey(activeShift.id, phase, shopId)];
      return Boolean(draft?.dirty && draft.mainFileId);
    },
    updateShopProofReason,
    resetShopProofDraft,
    uploadShopProofImage,
    removeShopProofMainImage,
    removeShopProofExtraImage,
    submitProofBatch,
    isSavingProofs,
    activeProofBatchRequestId,
    proofFormError,
    proofRetryableError,

    // 分类业务列表与编辑抽屉
    shiftBusinessItems: shiftBusinessQuery.isError
      ? []
      : (shiftBusinessQuery.data?.items ?? []),
    businessEditor,

    // 同店近期交接 & 本人关联记录
    effectiveRecordsDate,
    setRecordsDate,
    shiftRecordsDateBy,
    recordsShopId,
    setRecordsShopId,
    isLoadingRecords: handoffRecordsQuery.isLoading,
    recordsError: noShopRecords ? null : recordsError,
    refetchRecords: handoffRecordsQuery.refetch,
    recordBundles,
    recordsWindowShopIds: recordsData?.windowShopIds ?? [],

    // 原图预览灯箱
    previewImage:
      recordsForbidden || proofsForbidden || businessForbidden
        ? null
        : previewImage,
    setPreviewImage,
  };
}

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
  WorkCheckInRequest,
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

export function useEmployeeWorkData() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // 1) 上班打卡幂等意图
  const checkInIntent = useSubmitIntent();
  const {
    resetIntent: resetCheckInIntent,
    execute: executeCheckIn,
    isSubmitting: isCheckingIn,
    requestId: activeCheckInRequestId,
  } = checkInIntent;

  // 2) 上下班凭证批量保存幂等意图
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
  const pendingCheckIn = React.useRef<WorkCheckInRequest | null>(null);
  const checkInIntentShift = React.useRef("");
  const pendingProofBatch = React.useRef<SaveProofBatchRequest | null>(null);
  const canCheckInShop = React.useCallback(
    (shopId: string) =>
      shopsQuery.data?.items.find((shop) => shop.id === shopId)?.status !==
      "inactive",
    [shopsQuery.data],
  );
  const canCheckInShift = React.useCallback(
    (shift: EmployeeHandoffShiftItem) =>
      shift.status === "active" &&
      !shift.isHistorical &&
      nowMs >= Date.parse(shift.startsAt) &&
      nowMs < Date.parse(shift.endsAt) &&
      shift.shopIds.some(
        (id) =>
          !shift.startedShopIds.includes(id) &&
          shopsQuery.data?.items.find((shop) => shop.id === id)?.status !==
            "inactive",
      ),
    [nowMs, shopsQuery.data],
  );
  const artifactEditWindow = React.useCallback(
    (expiresAt: string) => computeArtifactEditWindow(expiresAt, nowMs),
    [nowMs],
  );
  const canEditBusiness = React.useCallback(
    (entry: BusinessEntryItem) =>
      entry.canEdit &&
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

  // 各排班待打卡门店勾选状态
  const [checkInSelectionByShift, setCheckInSelectionByShift] = React.useState<
    Record<string, string[]>
  >({});
  const [checkInRetryError, setCheckInRetryError] = React.useState<{
    shiftId: string;
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (workspaceShifts.length === 0 || pendingCheckIn.current) return;
    setCheckInSelectionByShift((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const s of workspaceShifts) {
        if (next[s.id] === undefined) {
          const unchecked = s.shopIds.filter(
            (id) => !s.startedShopIds.includes(id) && canCheckInShop(id),
          );
          next[s.id] = unchecked;
          changed = true;
        } else {
          const available = next[s.id].filter(
            (id) =>
              s.shopIds.includes(id) &&
              !s.startedShopIds.includes(id) &&
              canCheckInShop(id),
          );
          if (available.length !== next[s.id].length) {
            next[s.id] = available;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [workspaceShifts, canCheckInShop]);

  const toggleCheckInShop = React.useCallback(
    (shiftId: string, shopId: string) => {
      if (isCheckingIn || checkInRetryError) return;
      setCheckInSelectionByShift((prev) => {
        const current = prev[shiftId] ?? [];
        const exists = current.includes(shopId);
        const updated = exists
          ? current.filter((id) => id !== shopId)
          : [...current, shopId];
        return {
          ...prev,
          [shiftId]: updated,
        };
      });
      setCheckInRetryError(null);
      resetCheckInIntent();
    },
    [isCheckingIn, checkInRetryError, resetCheckInIntent],
  );

  const submitCheckIn = React.useCallback(
    async (shift: EmployeeHandoffShiftItem) => {
      if (
        isCheckingIn ||
        (pendingCheckIn.current && pendingCheckIn.current.shiftId !== shift.id)
      )
        return;
      const selectedShopIds = checkInSelectionByShift[shift.id] ?? [];
      if (!pendingCheckIn.current && selectedShopIds.length === 0) {
        toast.error("请至少勾选 1 家负责门店后再点击上班打卡");
        return;
      }

      try {
        if (checkInIntentShift.current !== shift.id) resetCheckInIntent();
        checkInIntentShift.current = shift.id;
        const body = pendingCheckIn.current ?? {
          shiftId: shift.id,
          shopIds: [...selectedShopIds],
        };
        pendingCheckIn.current = body;
        const res = await executeCheckIn((reqId) =>
          m3Api.checkInWork(body, reqId),
        );
        pendingCheckIn.current = null;
        setCheckInRetryError(null);
        toast.success(
          `上班打卡成功（已打卡 ${res.checkedInShopIds.length} 家门店）`,
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["handoff"] }),
          queryClient.invalidateQueries({ queryKey: ["schedules"] }),
          queryClient.invalidateQueries({ queryKey: ["chat"] }),
        ]);
      } catch (err) {
        const isBusiness4xx =
          err instanceof ApiClientError &&
          err.status >= 400 &&
          err.status < 500;
        const msg =
          err instanceof Error
            ? err.message
            : "上班打卡请求失败，请检查网络重试";
        if (isBusiness4xx) {
          pendingCheckIn.current = null;
          setCheckInRetryError(null);
          toast.error(msg);
          await queryClient.invalidateQueries({ queryKey: ["handoff"] });
        } else {
          setCheckInRetryError({ shiftId: shift.id, message: msg });
          toast.error(msg, {
            description: "已锁定本次打卡请求编号，点击重试不会重复刷新窗口排序",
          });
        }
      }
    },
    [
      checkInSelectionByShift,
      executeCheckIn,
      queryClient,
      isCheckingIn,
      resetCheckInIntent,
    ],
  );

  // 当前在工作台选中的班次（支持今日当班排班，也支持从下方关联记录打开本人历史未满24h班次）
  const [selectedShiftId, setSelectedShiftId] = React.useState<string>("");
  const [externalShiftMap, setExternalShiftMap] = React.useState<
    Record<string, EmployeeScheduleItem>
  >({});
  const [activePhase, setActivePhase] = React.useState<ProofPhase>("start");
  const [workbenchTab, setWorkbenchTab] = React.useState("proofs");

  React.useEffect(() => {
    if (selectedShiftId) return;
    if (workspaceShifts.length > 0) {
      const preferred =
        workspaceShifts.find(
          (s) =>
            s.status === "active" &&
            !s.isHistorical &&
            (s.canStartWork || s.startedShopIds.length > 0 || s.workStarted),
        ) ??
        workspaceShifts.find((s) => s.status === "active" && !s.isHistorical) ??
        workspaceShifts[0];
      if (preferred) {
        setSelectedShiftId(preferred.id);
      }
    }
  }, [selectedShiftId, workspaceShifts]);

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
        (workspaceShifts
          .find((shift) => shift.id === activeShift.id)
          ?.startedShopIds.includes(shopId) ??
          activeShift.shopCheckins.some(
            (checkin) => checkin.shopId === shopId && checkin.checkedIn,
          )) &&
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
    workspaceShifts,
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

  const toggleShopSelectedForSave = React.useCallback(
    (shopId: string, checked: boolean) => {
      mutateShopProofDraft(shopId, (prev) => ({
        ...prev,
        selectedForSave: checked,
      }));
    },
    [mutateShopProofDraft],
  );

  const updateShopProofNote = React.useCallback(
    (shopId: string, note: string) => {
      mutateShopProofDraft(shopId, (prev) => ({
        ...prev,
        note,
        dirty: true,
        selectedForSave: Boolean(prev.mainFileId) || prev.selectedForSave,
      }));
    },
    [mutateShopProofDraft],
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
        toast.success(kind === "main" ? "主图上传成功" : "补充图上传成功");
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
    async (shopId?: string) => {
      if (!activeShift || isSavingProofs || uploadingProofKey) return;

      const editableCards = currentPhaseShopCards.filter((c) => c.isEditable);
      const chosenCards = editableCards.filter(
        (c) => c.draft.selectedForSave && (!shopId || c.shopId === shopId),
      );

      if (!pendingProofBatch.current && chosenCards.length === 0) {
        setProofFormError("请先上传凭证主图或修改内容后再点击批量保存");
        return;
      }

      const itemsPayload: SaveProofShopItem[] = [];
      for (const card of pendingProofBatch.current ? [] : chosenCards) {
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

      try {
        const body = pendingProofBatch.current ?? {
          shiftId: activeShift.id,
          phase: activePhase,
          items: itemsPayload,
        };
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
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["handoff"] }),
          queryClient.invalidateQueries({ queryKey: ["schedules"] }),
          queryClient.invalidateQueries({ queryKey: ["m4"] }),
        ]);
        return true;
      } catch (err) {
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
            description: "已为您锁定本次批量保存请求编号，点击重试安全重放",
          });
        }
      }
    },
    [
      activePhase,
      activeShift,
      currentPhaseShopCards,
      executeProofBatch,
      queryClient,
      isSavingProofs,
      uploadingProofKey,
    ],
  );

  // 3) 6 类分类业务录入编辑器
  const businessEditor = useBusinessEntryEditor({ nowMs, employeeFlow: true });

  // 4) 同店近期交接记录 & 我的关联记录查询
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

  const openShiftInWorkbench = React.useCallback(
    (shift: EmployeeScheduleItem, phase: ProofPhase = "start") => {
      if (isSavingProofs || uploadingProofKey || proofRetryableError) return;
      setExternalShiftMap((prev) => ({
        ...prev,
        [shift.id]: shift,
      }));
      setSelectedShiftId(shift.id);
      setActivePhase(phase);
      setWorkbenchTab("proofs");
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

  const recordsForbidden =
    handoffRecordsQuery.error instanceof ApiClientError &&
    handoffRecordsQuery.error.status === 403;
  const proofsForbidden =
    shiftProofsQuery.error instanceof ApiClientError &&
    shiftProofsQuery.error.status === 403;
  const businessForbidden =
    shiftBusinessQuery.error instanceof ApiClientError &&
    shiftBusinessQuery.error.status === 403;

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
    canCheckInShift,
    canCheckInShop,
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

    // 点击上班打卡
    checkInSelectionByShift,
    toggleCheckInShop,
    submitCheckIn,
    isCheckingIn,
    activeCheckInRequestId,
    checkInRetryError,

    // 当前班次工作区（凭证 + 业务）
    selectedShiftId,
    workbenchTab,
    setWorkbenchTab,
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
      if (!isSavingProofs && !uploadingProofKey && !proofRetryableError)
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
    toggleShopSelectedForSave,
    updateShopProofNote,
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

    // 6 类分类业务列表与编辑抽屉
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
    recordsError: handoffRecordsQuery.error,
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

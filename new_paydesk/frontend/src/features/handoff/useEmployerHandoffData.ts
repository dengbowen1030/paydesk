import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m1Api } from "@/api/m1";
import { m3Api } from "@/api/m3";
import type {
  HandoffShiftBundle,
  ManagerShopWindowItem,
  ProofItem,
  ProofPhase,
} from "@/api/types";
import { isManagerHandoffRecordsResponse } from "@/api/types";
import { useCalibratedNowMs } from "@/features/grab/grabClock";
import { validateImageFileClientSide } from "@/features/handoff/handoffMeta";
import { useBusinessEntryEditor } from "@/features/handoff/useBusinessEntryEditor";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { addDaysYmd, getBeijingTodayYmd } from "@/lib/format";

export interface ManagerProofRevisionDraft {
  shiftId: string;
  shiftLabel: string;
  shopId: string;
  shopName: string;
  phase: ProofPhase;
  version: number;
  checkedStatus: ProofItem["checkedStatus"];
  mainFileId: string;
  extraFileIds: string[];
  note: string;
  reason: string;
}

export interface PreviewImageState {
  url: string;
  title: string;
}

export function useEmployerHandoffData() {
  const queryClient = useQueryClient();

  const [selectedDate, setDate] = React.useState<string>("");
  const [shopId, setShopId] = React.useState<string>("all");
  const [mobileFilterOpen, setMobileFilterOpen] = React.useState(false);
  const [previewImage, setPreviewImage] =
    React.useState<PreviewImageState | null>(null);

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listShops(),
  });

  const recordsQuery = useQuery({
    queryKey: ["handoff", "employer-records", selectedDate, shopId],
    queryFn: () =>
      m3Api.getHandoffRecords({
        date: selectedDate || undefined,
        shopId: shopId === "all" ? undefined : shopId,
      }),
    refetchInterval: 30_000,
  });

  const recordsData =
    recordsQuery.data && isManagerHandoffRecordsResponse(recordsQuery.data)
      ? recordsQuery.data
      : null;

  const nowMs = useCalibratedNowMs(recordsData?.serverNowEpochMs);
  const todayBeijing = getBeijingTodayYmd(nowMs);
  const date = selectedDate || recordsData?.date || todayBeijing;

  const windowShops: ManagerShopWindowItem[] = React.useMemo(
    () => recordsData?.windowShops ?? [],
    [recordsData]
  );

  const bundles: HandoffShiftBundle[] = React.useMemo(
    () => recordsData?.bundles ?? [],
    [recordsData]
  );

  const shiftDateBy = React.useCallback((deltaDays: number) => {
    setDate(addDaysYmd(date, deltaDays));
  }, [date]);

  const jumpToToday = React.useCallback(() => {
    setDate(todayBeijing);
  }, [todayBeijing]);

  // 店长修订已提交凭证抽屉/弹窗状态（严格遵守受控表单防坑铁律）
  const proofReviseIntent = useSubmitIntent();
  const {
    resetIntent: resetProofReviseIntent,
    execute: executeProofRevise,
    isSubmitting: isSavingProofRevision,
    requestId: activeProofReviseRequestId,
  } = proofReviseIntent;

  const [proofEditorOpen, setProofEditorOpen] = React.useState(false);
  const [proofRevisionDraft, setProofRevisionDraft] =
    React.useState<ManagerProofRevisionDraft | null>(null);
  const [isUploadingProofImg, setIsUploadingProofImg] = React.useState(false);
  const [proofRevisionError, setProofRevisionError] = React.useState<
    string | null
  >(null);
  const [proofRevisionRetryError, setProofRevisionRetryError] = React.useState<
    string | null
  >(null);

  const openProofRevision = React.useCallback(
    (proof: ProofItem, shiftLabel: string) => {
      if (isSavingProofRevision || isUploadingProofImg || proofRevisionRetryError || !proof.canEdit) return;
      setProofRevisionDraft({
        shiftId: proof.shiftId,
        shiftLabel,
        shopId: proof.shopId,
        shopName: proof.shopName,
        phase: proof.phase,
        version: proof.version,
        checkedStatus: proof.checkedStatus,
        mainFileId: proof.mainFileId,
        extraFileIds: [...proof.extraFileIds],
        note: proof.note,
        reason: "",
      });
      setProofRevisionError(null);
      setProofRevisionRetryError(null);
      resetProofReviseIntent();
      setProofEditorOpen(true);
    },
    [resetProofReviseIntent, isSavingProofRevision, isUploadingProofImg, proofRevisionRetryError]
  );

  const closeProofRevision = React.useCallback(() => {
    if (isSavingProofRevision || isUploadingProofImg || proofRevisionRetryError) return;
    setProofEditorOpen(false);
    setProofRevisionError(null);
    setProofRevisionRetryError(null);
    resetProofReviseIntent();
  }, [isSavingProofRevision, isUploadingProofImg, proofRevisionRetryError, resetProofReviseIntent]);

  const patchProofRevision = React.useCallback(
    (
      updater:
        | Partial<ManagerProofRevisionDraft>
        | ((prev: ManagerProofRevisionDraft) => ManagerProofRevisionDraft)
    ) => {
      if (isSavingProofRevision || proofRevisionRetryError) return;
      setProofRevisionDraft((prev) => {
        if (!prev) return prev;
        return typeof updater === "function"
          ? updater(prev)
          : { ...prev, ...updater };
      });
      setProofRevisionError(null);
      setProofRevisionRetryError(null);
      resetProofReviseIntent();
    },
    [resetProofReviseIntent, isSavingProofRevision, proofRevisionRetryError]
  );

  const uploadRevisionProofImage = React.useCallback(
    async (kind: "main" | "extra", file: File) => {
      if (!proofRevisionDraft || isUploadingProofImg || isSavingProofRevision || proofRevisionRetryError) return;
      const validationMsg = validateImageFileClientSide(file);
      if (validationMsg) {
        toast.error(validationMsg);
        return;
      }
      if (kind === "extra" && proofRevisionDraft.extraFileIds.length >= 3) {
        toast.error("补充图最多可保留 3 张");
        return;
      }

      setIsUploadingProofImg(true);
      try {
        const res = await m3Api.uploadProofImage({
          shiftId: proofRevisionDraft.shiftId,
          shopId: proofRevisionDraft.shopId,
          phase: proofRevisionDraft.phase,
          file,
        });
        patchProofRevision((prev) => {
          if (kind === "main") {
            return {
              ...prev,
              mainFileId: res.fileId,
              extraFileIds: prev.extraFileIds.filter((id) => id !== res.fileId),
            };
          }
          if (
            prev.mainFileId === res.fileId ||
            prev.extraFileIds.includes(res.fileId)
          ) {
            return prev;
          }
          return {
            ...prev,
            extraFileIds: [...prev.extraFileIds, res.fileId].slice(0, 3),
          };
        });
        toast.success(kind === "main" ? "替换主图已上传" : "补充图已上传");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "上传凭证图片失败，请重试"
        );
      } finally {
        setIsUploadingProofImg(false);
      }
    },
    [patchProofRevision, proofRevisionDraft, isUploadingProofImg, isSavingProofRevision, proofRevisionRetryError]
  );

  const removeRevisionExtraImage = React.useCallback(
    (fileId: string) => {
      patchProofRevision((prev) => ({
        ...prev,
        extraFileIds: prev.extraFileIds.filter((id) => id !== fileId),
      }));
    },
    [patchProofRevision]
  );

  const submitProofRevision = React.useCallback(async () => {
    if (!proofRevisionDraft || isSavingProofRevision || isUploadingProofImg) return;

    if (!proofRevisionDraft.mainFileId) {
      setProofRevisionError("主图不能为空，请上传替换主图");
      return;
    }
    if (proofRevisionDraft.note.length > 2000) {
      setProofRevisionError("备注不能超过 2000 字");
      return;
    }
    const trimmedReason = proofRevisionDraft.reason.trim();
    if (!trimmedReason) {
      setProofRevisionError("店长修订凭证必须填写修订原因（1~500 字）");
      return;
    }
    if (trimmedReason.length > 500) {
      setProofRevisionError("修订原因不能超过 500 字");
      return;
    }

    setProofRevisionError(null);

    try {
      await executeProofRevise((reqId) =>
        m3Api.saveProofBatch(
          {
            shiftId: proofRevisionDraft.shiftId,
            phase: proofRevisionDraft.phase,
            items: [
              {
                shopId: proofRevisionDraft.shopId,
                version: proofRevisionDraft.version,
                mainFileId: proofRevisionDraft.mainFileId,
                extraFileIds: proofRevisionDraft.extraFileIds,
                note: proofRevisionDraft.note,
                reason: trimmedReason,
              },
            ],
          },
          reqId
        )
      );

      setProofRevisionRetryError(null);
      setProofEditorOpen(false);
      toast.success("凭证已修订保存，核对状态已同步刷新");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["handoff"] }),
        queryClient.invalidateQueries({ queryKey: ["schedules"] }),
        queryClient.invalidateQueries({ queryKey: ["m4"] }),
      ]);
    } catch (err) {
      const isBusiness4xx =
        err instanceof ApiClientError && err.status >= 400 && err.status < 500;
      const msg =
        err instanceof Error ? err.message : "修订凭证失败，请检查网络重试";

      if (isBusiness4xx) {
        setProofRevisionRetryError(null);
        setProofRevisionError(msg);
        toast.error(msg);
        if (
          err instanceof ApiClientError &&
          (err.code === "VERSION_CONFLICT" || err.code === "PROOF_CONFLICT")
        ) {
          await queryClient.invalidateQueries({ queryKey: ["handoff"] });
        }
      } else {
        setProofRevisionRetryError(msg);
        toast.error(msg, {
          description: "已锁定本次修订请求编号，点击重试安全重放",
        });
      }
    }
  }, [executeProofRevise, proofRevisionDraft, queryClient, isSavingProofRevision, isUploadingProofImg]);

  // 店长代录/修改分类业务编辑器
  const businessEditor = useBusinessEntryEditor({ nowMs });

  return {
    nowMs,
    todayBeijing,
    date,
    setDate,
    shiftDateBy,
    jumpToToday,
    shopId,
    setShopId,
    mobileFilterOpen,
    setMobileFilterOpen,
    shops: shopsQuery.data?.items ?? [],
    isLoading: recordsQuery.isLoading,
    error: recordsQuery.error,
    refetch: recordsQuery.refetch,
    windowShops,
    bundles,

    // 修订已提交凭证
    proofEditorOpen,
    setProofEditorOpen: (next: boolean) => {
      if (!next) {
        closeProofRevision();
      } else {
        setProofEditorOpen(true);
      }
    },
    proofRevisionDraft,
    openProofRevision,
    closeProofRevision,
    patchProofRevision,
    isUploadingProofImg,
    uploadRevisionProofImage,
    removeRevisionExtraImage,
    submitProofRevision,
    isSavingProofRevision,
    activeProofReviseRequestId,
    proofRevisionError,
    proofRevisionRetryError,

    // 代录 / 修改分类业务
    businessEditor,

    // 原图预览灯箱
    previewImage,
    setPreviewImage,
  };
}

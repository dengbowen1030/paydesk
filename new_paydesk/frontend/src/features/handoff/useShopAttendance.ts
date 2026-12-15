import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m3Api } from "@/api/m3";
import type { ProofPhase, WorkCheckInRequest } from "@/api/types";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import type { useEmployeeWorkData } from "./useEmployeeWorkData";

type WorkData = ReturnType<typeof useEmployeeWorkData>;
type AttendanceIntent = { body: WorkCheckInRequest; phase: ProofPhase };

export function useShopAttendance(data: WorkData, shopId: string) {
  const client = useQueryClient();
  const intent = useSubmitIntent();
  const [retry, setRetry] = useState<(AttendanceIntent & { message: string }) | null>(null);
  const shift = data.activeShift;
  const { resetIntent } = intent;
  useEffect(() => {
    if (retry && (retry.body.shiftId !== shift?.id || retry.body.shopIds[0] !== shopId)) {
      setRetry(null);
      resetIntent();
    }
  }, [retry, shift?.id, shopId, resetIntent]);
  const checkin = shift?.shopCheckins.find((item) => item.shopId === shopId);
  const checkedIn = Boolean(checkin?.checkedIn);
  const checkedOut = Boolean(checkin?.checkedOut);
  const phase = retry?.phase ?? (checkedIn ? "end" : "start");
  const label = phase === "start" ? "上班" : "下班";
  const editable =
    !!shift &&
    shift.status === "active" &&
    !shift.isHistorical &&
    shift.employeeId === data.user?.id &&
    shift.shopIds.includes(shopId);
  const saved = (kind: ProofPhase) =>
    data.shiftProofItems.find(
      (item) =>
        item.shiftId === shift?.id &&
        item.shopId === shopId &&
        item.phase === kind &&
        item.submitterId === data.user?.id &&
        item.mainFileId,
    );
  const inactive = data.shops.some((shop) => shop.id === shopId && shop.status === "inactive");
  const isWorkspaceShift = data.workspaceShifts.some((item) => item.id === shift?.id);
  const canAddProof = (kind: ProofPhase) =>
    editable &&
    !data.shiftProofsError &&
    !data.isLoadingShiftProofs &&
    (kind === "start" || (checkedIn && !checkedOut));

  function blockedReason() {
    if (!editable || !shift || !isWorkspaceShift) return "仅可查看本班记录";
    if (retry)
      return retry.body.shiftId === shift.id && retry.body.shopIds[0] === shopId
        ? ""
        : "请在原门店重试打卡";
    if (checkedOut) return "本店已下班";
    if (data.isLoadingShiftProofs) return "正在读取凭证…";
    if (data.shiftProofsError) return "请刷新班次，重新获取凭证";
    if (!checkedIn && inactive) return "该门店已停用";
    if (!checkedIn && data.nowMs >= Date.parse(shift.endsAt)) return "已过上班打卡时间";
    if (!saved(phase)) return "请先提交" + label + "凭证";
    if (!checkedIn && data.nowMs < Date.parse(shift.startsAt)) return "班次开始后可打卡";
    return "";
  }
  const blocked = blockedReason();

  async function submit() {
    if (!shift || blocked || intent.isSubmitting || data.isProofLocked) return;
    // 网络中断后即使轮询已拿到新状态，也只重放原门店、原方向的请求。
    const action = retry ?? { phase, body: { shiftId: shift.id, shopIds: [shopId] } };
    try {
      await intent.execute(async (requestId) => {
        const send = action.phase === "start" ? m3Api.checkInWork : m3Api.checkOutWork;
        await send(action.body, requestId);
        await Promise.all(
          ["handoff", "schedules", "chat"].map((key) =>
            client.invalidateQueries({ queryKey: [key] }),
          ),
        );
      });
      setRetry(null);
      toast.success(label + "打卡成功");
    } catch (error) {
      const message = error instanceof Error ? error.message : "打卡失败，请重试";
      if (message === "SUBMIT_ALREADY_IN_FLIGHT") return;
      if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
        setRetry(null);
        intent.resetIntent();
        await client.invalidateQueries({ queryKey: ["handoff"] });
      } else {
        setRetry({ ...action, message });
      }
      toast.error(message);
    }
  }

  return {
    checkin,
    checkedIn,
    checkedOut,
    saved,
    canAddProof,
    blocked,
    submit,
    label,
    retry,
    submitting: intent.isSubmitting,
  };
}

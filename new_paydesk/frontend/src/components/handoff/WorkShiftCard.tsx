import { CheckCircle2, Clock3, LockKeyhole, Moon, Store, Sun, Upload } from "lucide-react";
import { m3Api } from "@/api/m3";
import type { ProofPhase } from "@/api/types";
import { Skeleton } from "@/components/ui/skeleton";
import { PROOF_PHASE_META } from "@/features/handoff/handoffMeta";
import type { useEmployeeWorkData } from "@/features/handoff/useEmployeeWorkData";
import type { useShopAttendance } from "@/features/handoff/useShopAttendance";
import { formatBeijingHHmm, SHIFT_META } from "@/lib/format";
import { ErrorNotice } from "./HandoffDetails";
import type { WorkTab } from "./WorkShiftRail";

export function WorkShiftCard({
  current,
  data,
  attendance,
  locked,
  openProof,
  onPunch,
}: {
  current: WorkTab;
  data: ReturnType<typeof useEmployeeWorkData>;
  attendance: ReturnType<typeof useShopAttendance>;
  locked: boolean;
  openProof: (phase: ProofPhase) => void;
  onPunch: () => void;
}) {
  const { shift, name, period } = current;
  const { checkin, checkedIn, checkedOut, retry, submitting, blocked, label } = attendance;
  const total = shift.shopIds.length;
  const progress = [
    { title: "上班打卡", count: shift.shopCheckins.filter((item) => item.checkedIn).length },
    { title: "下班打卡", count: shift.shopCheckins.filter((item) => item.checkedOut).length },
  ];
  return (
    <aside>
      <section className="w-card" aria-label="当前班次打卡">
        <div className="w-shift">
          <div className="w-row">
            <span className="w-flex">
              <Clock3 size={19} />
              当前班次
            </span>
            {period}
          </div>
          <span className="w-hours">{SHIFT_META[shift.slot].timeRange}</span>
          <div className="shift-progress" aria-label="本班打卡进度">
            {progress.map(({ title, count }) => (
              <div key={title}>
                <div className="w-row progress-label">
                  <span>{title}</span>
                  <span>
                    {count} / {total} 家
                  </span>
                </div>
                <div className="w-track">
                  <div style={{ width: (count / total) * 100 + "%" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="w-row w-shop">
          <div className="w-flex min-w-0">
            <span className="w-tile">
              <Store />
            </span>
            <div className="shop-name">
              <strong>{name}</strong>
              {checkedIn ? (
                <small className={checkedOut ? "times" : ""}>
                  <span>
                    <CheckCircle2 />
                    {checkedOut ? "上班" : "已上班"} {formatBeijingHHmm(checkin?.enteredAt)}
                  </span>
                  {checkedOut && <span>下班 {formatBeijingHHmm(checkin?.exitedAt)}</span>}
                </small>
              ) : (
                <small className="waiting">待上班</small>
              )}
            </div>
          </div>
          {checkedOut && !retry ? (
            <span className="clocked-out">已下班</span>
          ) : (
            <button
              type="button"
              className="w-action"
              disabled={!!blocked || submitting || (locked && !retry)}
              onClick={onPunch}
            >
              {submitting ? "正在打卡…" : (retry ? "重试" : "") + label + "打卡"}
            </button>
          )}
        </div>
        {blocked && !checkedOut && (
          <p className="work-hint" role="status">
            {blocked}
          </p>
        )}
        {retry && <ErrorNotice error={retry.message} />}
      </section>
      <section className="w-card w-proofs" aria-label="上下班凭证">
        <h2>上下班凭证</h2>
        <ErrorNotice error={data.shiftProofsError} />
        {data.isLoadingShiftProofs ? (
          <Skeleton className="mb-4 h-36" />
        ) : (
          (["start", "end"] as const).map((phase) => {
            const proof = attendance.saved(phase);
            const canAdd = attendance.canAddProof(phase);
            const title = PROOF_PHASE_META[phase].shortLabel;
            const hint = data.hasProofDraft(current.shopId, phase)
              ? proof
                ? "修改待保存"
                : "待提交"
              : proof
                ? proof.checkedStatus === "confirmed"
                  ? "已核对"
                  : "已提交 · 待核对"
                : canAdd
                  ? "待上传"
                  : phase === "end" && !checkedIn
                    ? "上班打卡后可上传"
                    : "不可上传";
            return (
              <div key={phase} className="w-row proof-item">
                <div className="w-flex">
                  <span className="w-tile">{phase === "start" ? <Sun /> : <Moon />}</span>
                  <span>
                    {title}
                    <small>{hint}</small>
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={title + " " + hint}
                  title={hint}
                  className={"w-proof" + (proof ? " saved" : "")}
                  disabled={locked || (!proof && !canAdd)}
                  onClick={() => openProof(phase)}
                >
                  {proof ? (
                    <img src={m3Api.getProofFileUrl(proof.mainFileId)} alt={title} />
                  ) : canAdd ? (
                    <Upload />
                  ) : (
                    <LockKeyhole />
                  )}
                </button>
              </div>
            );
          })
        )}
      </section>
    </aside>
  );
}

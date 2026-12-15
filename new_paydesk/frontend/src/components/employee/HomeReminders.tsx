import { ArrowRightLeft, ChevronRight, Timer } from "lucide-react";
import { Link } from "react-router-dom";
import type { useEmployeeHomeData } from "@/features/schedules/useEmployeeHomeData";
import { SectionState } from "./PayDeskUI";
import { ScheduleNotices, type ScheduleInbox } from "./ScheduleNotices";
import "@/styles/employee-home-tools.css";

type Props = {
  home: ReturnType<typeof useEmployeeHomeData>;
  inbox: ScheduleInbox;
  onOpenInbox: () => void;
};

const changesPath = "/employee/schedules?tab=changes";

export function HomeReminders({ home, inbox, onOpenInbox }: Props) {
  const { shiftChangesQuery, grabPlansQuery, pendingForMe, myPendingOutgoing } = home;
  const plan = home.featuredGrabPlan;
  const status = home.featuredGrabStatus;
  const request = pendingForMe[0];
  const requestText = request
    ? request.applicantName + { swap: "想和你换班", transfer: "想转班给你", withdraw: "申请退班" }[request.kind]
    : "暂无待确认事项";
  const planTitle = plan
    ? plan.name + (status?.activeRound ? ` · 第 ${status.activeRound} 轮` : "")
    : "暂无抢班计划";

  return (
    <section className="card reminders" aria-label="工作提醒">
      <div className="head">
        <h2>工作提醒</h2>
        <button className="link" type="button" onClick={onOpenInbox}>
          全部消息 <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <SectionState
        loading={shiftChangesQuery.isLoading}
        error={shiftChangesQuery.error}
        retry={() => void shiftChangesQuery.refetch()}
      >
        <Link className="pd-reminder-row" to={changesPath} title={requestText}>
          <span className="tile"><ArrowRightLeft aria-hidden="true" /></span>
          <span className="pd-reminder-copy">
            <strong>调班申请</strong>
            <small>{requestText}</small>
          </span>
          {request && (
            <span className="badge peach">
              {pendingForMe.length > 1 && `${pendingForMe.length} 项`}待确认
            </span>
          )}
          <ChevronRight aria-hidden="true" />
        </Link>
      </SectionState>
      <SectionState
        loading={grabPlansQuery.isLoading}
        error={grabPlansQuery.error}
        retry={() => void grabPlansQuery.refetch()}
      >
        <Link className="pd-reminder-row" to="/employee/grab" title={planTitle}>
          <span className="tile mint"><Timer aria-hidden="true" /></span>
          <span className="pd-reminder-copy">
            <strong>{planTitle}</strong>
            <small>
              {status?.countdownText ? (
                <>
                  {status.isOpen ? "距本轮截止" : status.countdownLabel}
                  <span className="pd-reminder-timer">{status.countdownText}</span>
                </>
              ) : (
                status?.employeeBadgeLabel ?? "进入抢班中心查看"
              )}
            </small>
          </span>
          <ChevronRight aria-hidden="true" />
        </Link>
      </SectionState>
      <ScheduleNotices inbox={inbox} />
      {shiftChangesQuery.isSuccess && (
        <Link className="pd-reminder-outgoing" to={changesPath}>
          我发起的调班
          <span>{myPendingOutgoing.length ? `${myPendingOutgoing.length} 项待对方确认` : "暂无待确认申请"}</span>
          <ChevronRight aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

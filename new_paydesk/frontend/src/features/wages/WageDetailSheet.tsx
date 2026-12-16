import { useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import type { WageDetail, WageStatement } from "@/api/m4";
import { HistoricalWageSummary } from "@/components/finance/HistoricalWageSummary";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { money, sumCents } from "@/components/pay/ManagerPay";
import { MutationNotice } from "@/components/pay/PayShared";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { paymentMethods, weekDates } from "@/features/pay/shared";
import { formatBeijingDateTime, getWeekMondayYmd, SHIFT_META } from "@/lib/format";
import type { useEmployerWagesData } from "./useEmployerWagesData";
import { avatarClass, hasWageData, stageLabels, wageStage } from "./wageView";
import { WageComparison } from "./WageComparison";
import "./wage-detail.css";

type Data = ReturnType<typeof useEmployerWagesData>;
type Shift = WageDetail["shifts"][number];
type MonthProps = { data: Data; detail: WageDetail };

const statusLabels = { pending: "待公布", stale: "已过期", published: "已公布", cancelled: "已撤销" };
const eventLabels: Record<string, string> = {
  confirm: "确认工资单",
  publish: "公布工资单",
  cancel: "撤销待公布单",
  refresh_cancel: "更新时撤销旧单",
  payment: "登记发放",
  payment_void: "作废发放",
};
const shortDate = (ymd: string) => ymd.slice(5).replace("-", "/");
const isReady = (shift: Shift) => !shift.stale && !shift.issues.length && shift.amountCents !== null;
const canPay = (s: WageStatement) => s.status === "published" && s.amountCents > 0 && s.remainingCents > 0;
const locked = (d: Data) => d.mutation.locked || d.mutation.conflict || d.detail.isError;

function Amount({ value, signed = false }: { value?: number | null; signed?: boolean }) {
  const tone = signed && value ? (value > 0 ? "wd-positive" : "wd-negative") : "";
  return <span className={"wd-amount " + tone}>{money(value, signed)}</span>;
}

function Overview({ detail }: { detail: WageDetail }) {
  const stage = hasWageData(detail) ? wageStage(detail) : "empty";
  const published = detail.baseStatementId != null;
  const flagged = detail.shifts.filter((shift) => !isReady(shift));
  const inShift = new Set(flagged.flatMap((shift) => shift.issues.map((issue) => shift.date + " " + issue)));
  const otherIssues = [...new Set(detail.issues.filter((issue) => !inShift.has(issue)))];
  return (
    <>
      <section className="wd-summary" aria-label="本月工资">
        <div className="wd-between">
          <div>
            <small>本月应发{stage === "issue" && "（暂计）"}</small>
            <strong>{money(detail.latestTotalCents)}</strong>
          </div>
          <span className="wd-status" data-stage={stage}>
            {stageLabels[stage]}
          </span>
        </div>
        <div className="wd-totals">
          <div>
            <small>已公布</small>
            <Amount value={published ? detail.publishedTotalCents : null} />
          </div>
          <div>
            <small>已登记发放</small>
            <Amount value={published ? detail.paidCents : null} />
          </div>
          <div>
            <small>剩余待发</small>
            <Amount value={published ? detail.positiveRemainingCents : null} />
          </div>
        </div>
      </section>
      <div className="wd-alert">
        {detail.pendingIsStale && (
          <p>
            待公布单已过期，禁止公布。{!detail.canConfirmOrRefresh && "请先处理异常来源。"}
            {published && !detail.proposedDiffCents ? "差额为零，更新时只撤销旧单。" : "更新后需重新公布。"}
          </p>
        )}
        {flagged.length > 0 && <p>{flagged.length} 个班次待核算，展开下方对应周查看原因。</p>}
        {otherIssues.map((issue) => (
          <p key={issue}>{issue}</p>
        ))}
        {published && detail.proposedDiffCents !== 0 && (
          <p>与已公布工资相差 {money(detail.proposedDiffCents, true)}，原工资单保留。</p>
        )}
        {detail.negativeRecoveryCents !== 0 && (
          <p>待回收 {money(Math.abs(detail.negativeRecoveryCents))}，与剩余待发分开统计。</p>
        )}
      </div>
    </>
  );
}

function ShiftRow({ shift }: { shift: Shift }) {
  return (
    <div className="wd-shift">
      <div className="wd-between">
        <b>
          {shortDate(shift.date)} · {SHIFT_META[shift.slot].label}
          {shift.revision != null && <small>　v{shift.revision}</small>}
          {shift.stale && <small className="wd-negative">　已过期</small>}
        </b>
        <Amount value={shift.amountCents} />
      </div>
      {shift.shopIds.map((shop, index) => (
        <div className="wd-between" key={shop}>
          <span>{shift.shopNames[index] || "门店"}</span>
          <span>{money(shift.shopAmounts[shop])}</span>
        </div>
      ))}
      {[...new Set(shift.issues)].map((issue) => (
        <p className="wd-negative" key={issue}>
          {issue}
        </p>
      ))}
    </div>
  );
}

function Earnings({ detail }: { detail: WageDetail }) {
  const weeks = new Map<string, Shift[]>();
  for (const shift of detail.shifts) {
    if (!shift.date.startsWith(detail.month + "-")) continue;
    const monday = getWeekMondayYmd(shift.date);
    const group = weeks.get(monday) ?? [];
    group.push(shift);
    weeks.set(monday, group);
  }
  return (
    <>
      <section>
        <h3 className="wd-between">
          班次工资 <Amount value={detail.shiftCommissionCents} />
        </h3>
        {Array.from(weeks, ([monday, shifts]) => {
          const dates = weekDates(monday).filter((day) => day.startsWith(detail.month));
          const ready = shifts.filter((shift): shift is Shift & { amountCents: number } => isReady(shift));
          const pending = shifts.length - ready.length;
          // Only sum complete snapshots. The monthly total from the server also handles historical overlaps.
          const amount = ready.length ? sumCents(ready.map((shift) => shift.amountCents)) : null;
          return (
            <details key={monday} className="wd-week">
              <summary>
                <span>
                  {shortDate(dates[0])} – {shortDate(dates[dates.length - 1])}
                </span>
                <small className={pending ? "wd-warning" : ""}>
                  {pending ? pending + " 班待核算" : "已确认"}
                </small>
                <Amount value={amount} />
                <ChevronDown size={15} />
              </summary>
              {shifts.map((shift) => (
                <ShiftRow key={shift.shiftId} shift={shift} />
              ))}
            </details>
          );
        })}
        {detail.shifts.some((shift) => !isReady(shift)) && (
          <small>周小计只含已确认且有效的班次。本月暂计金额以当前工资来源为准。</small>
        )}
        {!detail.shifts.length && !detail.historicalRecordCount && <small>本月无班次记录</small>}
        <HistoricalWageSummary data={detail} expanded />
      </section>
      <section>
        <h3 className="wd-between">
          {detail.adjustments.some((item) => item.type === "换号调薪") ? "奖惩及调薪净额" : "奖惩净额"}
          <Amount value={detail.netAdjustmentCents} signed />
        </h3>
        {detail.adjustments.length === 0 && <small>本月无有效奖惩记录</small>}
        {detail.adjustments.map((item) => (
          <div className="wd-between wd-adjustment" key={item.id} data-void={item.voided}>
            <div>
              {shortDate(item.date)}　{item.note || item.type}
              <small>
                {item.shopName}
                {item.note && " · " + item.type}
                {item.voided && " · 已作废"}
              </small>
            </div>
            <Amount value={item.signedAmountCents} signed />
          </div>
        ))}
      </section>
    </>
  );
}

function Statement({
  data: d,
  statement: s,
  showPayment,
}: {
  data: Data;
  statement: WageStatement;
  showPayment: boolean;
}) {
  const stale = s.isStale || s.status === "stale";
  return (
    <article className="wd-statement">
      <div className="wd-between">
        <b>
          {s.kind === "original" ? "首份工资单" : "工资补差单"} v{s.revision} ·{" "}
          {statusLabels[stale ? "stale" : s.status]}
        </b>
        <Amount value={s.amountCents} signed={s.kind !== "original"} />
      </div>
      <small>
        目标月度总额 {money(s.targetTotalCents)} · 创建于 {formatBeijingDateTime(s.createdAt)}
      </small>
      {s.cancelledAt && <small>撤销于 {formatBeijingDateTime(s.cancelledAt)}</small>}
      {s.publishedAt && <small>公布于 {formatBeijingDateTime(s.publishedAt)}</small>}
      {s.status === "published" &&
        (s.recoveryRequired ? (
          <small className="wd-negative">待回收 {money(Math.abs(s.amountCents))}，不能登记负向发放。</small>
        ) : (
          <small>
            已登记 {money(s.paidCents)}　剩余待发 {money(s.remainingCents)}
          </small>
        ))}
      {stale && (
        <button className="wd-link" disabled>
          公布本单
        </button>
      )}
      {showPayment && canPay(s) && (
        <button className="wd-link" disabled={locked(d)} onClick={() => d.openPayment(s)}>
          登记分次发放
        </button>
      )}
      {s.payments.map((payment) => (
        <div className="wd-payment wd-between" key={payment.id} data-void={payment.voided}>
          <div>
            <Amount value={payment.amountCents} /> · {paymentMethods[payment.method]}
            <small>
              {payment.paidOn} · {payment.actorName}
            </small>
            {payment.note && <small>{payment.note}</small>}
            {payment.voided && <small>已作废 · {formatBeijingDateTime(payment.voidedAt)}</small>}
          </div>
          {!payment.voided && (
            <button
              className="wd-link wd-negative"
              disabled={locked(d)}
              onClick={() => d.setAction({ kind: "void", statement: s, paymentId: payment.id })}
            >
              作废该笔发放
            </button>
          )}
        </div>
      ))}
      <details>
        <summary>工资单操作历史（{s.history.length}）</summary>
        {s.history.map((entry) => (
          <div className="wd-event" key={entry.id}>
            {entry.actorName} · {eventLabels[entry.action] || "记录更新"}
            <small>
              {formatBeijingDateTime(entry.createdAt)}　{entry.reason}
            </small>
          </div>
        ))}
        {!s.history.length && (
          <small>
            {s.actorName}　{s.reason}
          </small>
        )}
      </details>
    </article>
  );
}

function MonthActions({ data: d, detail, close }: MonthProps & { close: () => void }) {
  const stage = wageStage(detail);
  const pending = detail.statements.find((s) => s.id === detail.pendingStatementId);
  const payment = detail.statements.find(canPay);
  const canConfirm = stage === "confirm" || stage === "refresh" || stage === "diff";
  const canPublish =
    pending &&
    stage === "publish" &&
    !pending.isStale &&
    pending.status === "pending" &&
    !detail.pendingIsStale;
  return (
    <footer className="wd-actions">
      <button
        className="wd-link"
        title="刷新员工结算"
        aria-label="刷新员工结算"
        disabled={d.mutation.locked || d.detail.isFetching}
        onClick={() => void d.refresh()}
      >
        <RefreshCw size={16} />
      </button>
      {pending && (
        <button
          className="wd-link wd-negative"
          disabled={locked(d)}
          onClick={() => d.setAction({ kind: "cancel", statement: pending })}
        >
          撤销待公布单
        </button>
      )}
      {payment && (
        <button
          className={canConfirm || canPublish ? "wd-link" : "wd-primary"}
          disabled={locked(d)}
          onClick={() => d.openPayment(payment)}
        >
          {stage === "part" ? "继续登记" : "登记发放"}
        </button>
      )}
      {canPublish && (
        <button
          className="wd-primary"
          aria-label="公布本单"
          disabled={locked(d)}
          onClick={() => d.setAction({ kind: "publish", statement: pending })}
        >
          公布工资单
        </button>
      )}
      {canConfirm && (
        <button
          className="wd-primary"
          disabled={locked(d) || !detail.canConfirmOrRefresh}
          aria-label={pending ? "刷新待公布单" : stage === "diff" ? "确认差额" : "确认月度工资单"}
          onClick={() => d.setAction({ kind: "confirm" })}
        >
          {pending ? "更新工资单" : stage === "diff" ? "确认差额" : "确认工资单"}
        </button>
      )}
      {!canConfirm && !canPublish && !payment && (
        <button className="wd-link" onClick={close}>
          关闭
        </button>
      )}
    </footer>
  );
}

export function WageDetailSheet({ data: d, close }: { data: Data; close: () => void }) {
  const [annual, setAnnual] = useState(false);
  const detail = d.detail.data;
  const multiplePayable = (detail?.statements.filter(canPay).length ?? 0) > 1;
  const modalOpen = Boolean(d.action || d.paymentStatement);
  const name =
    detail?.employeeName || d.overview.data?.items.find((r) => r.employeeId === d.employeeId)?.employeeName;
  function dismiss() {
    if (!modalOpen && !d.mutation.locked) close();
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
    >
      <SheetContent className="wage-detail gap-0 overflow-hidden border-0 p-0 sm:max-w-[515px]">
        <SheetHeader className="wd-header">
          <SheetTitle className="wd-title">
            {name && (
              <span className={avatarClass(d.employeeId)} aria-hidden="true">
                {Array.from(name).at(-1)}
              </span>
            )}
            {name || "工资详情"} · {d.month.slice(0, 4)}年{!annual && Number(d.month.slice(5)) + "月"}
          </SheetTitle>
          <SheetDescription className="sr-only">查看员工的工资来源、工资单和实际发放记录。</SheetDescription>
          {detail && (
            <button className="wd-link" disabled={d.mutation.locked} onClick={() => setAnnual(!annual)}>
              {annual ? "月度工资" : "年度工资"}
            </button>
          )}
        </SheetHeader>
        <div className="wd-body" key={annual ? "year" : "month"}>
          <ErrorNotice error={d.detail.error} retry={() => void d.refresh()} />
          {d.detail.isLoading && <Skeleton className="h-72" />}
          {!modalOpen && d.mutation.error && (
            <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
          )}
          {detail && !annual && (
            <>
              <Overview detail={detail} />
              <Earnings detail={detail} />
              <section>
                <h3>工资单与发放记录</h3>
                {!detail.statements.length && <small>尚未生成工资单</small>}
                {detail.statements.map((s) => (
                  <Statement key={s.id} data={d} statement={s} showPayment={multiplePayable} />
                ))}
              </section>
            </>
          )}
          {detail && <WageComparison detail={detail} today={d.today} annual={annual} />}
        </div>
        {detail && !annual && <MonthActions data={d} detail={detail} close={dismiss} />}
      </SheetContent>
    </Sheet>
  );
}

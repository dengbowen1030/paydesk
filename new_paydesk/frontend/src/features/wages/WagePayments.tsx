import { useQueries } from "@tanstack/react-query";
import type { WageStatement, WageDetail } from "@/api/m4";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { money } from "@/components/pay/ManagerPay";
import { formatBeijingDateTime } from "@/lib/format";
import { paymentMethods } from "@/features/pay/shared";
import { employeeQuery, type useEmployerWagesData } from "./useEmployerWagesData";
import { monthLabel } from "./WageToolbar";
import { stageLabels, type WageRow } from "./wageView";

type Data = ReturnType<typeof useEmployerWagesData>;
export type PaymentRecord = {
  employeeId: string;
  employeeName: string;
  statement: WageStatement;
  payment: WageStatement["payments"][number];
  status: "valid" | "voided";
  reason: string;
  voidReason?: string;
};
function recordsForEmployee(detail: WageDetail): PaymentRecord[] {
  const { employeeId, employeeName } = detail;
  return detail.statements
    .filter((s) => s.status === "published")
    .flatMap((statement) => {
      const events = new Map(statement.history.map((e) => [e.action + ":" + e.after.paymentId, e]));
      return statement.payments.map((payment) => ({
        employeeId,
        employeeName,
        statement,
        payment,
        status: payment.voided ? ("voided" as const) : ("valid" as const),
        reason: events.get("payment:" + payment.id)?.reason || "—",
        voidReason: events.get("payment_void:" + payment.id)?.reason,
      }));
    });
}

export function useWagePayments(month: string, employees: WageRow[]) {
  // A voided payment is still part of the audit trail, even when paidCents is zero.
  const requests = useQueries({
    queries: employees
      .filter((row) => row.hasPublished)
      .map((row) => ({
        ...employeeQuery(month, row.employeeId),
      })),
  });
  const loading = requests.some((q) => q.isLoading);
  const error = requests.find((q) => q.error)?.error;
  const records =
    loading || error
      ? []
      : requests
          .flatMap((q) => (q.data ? recordsForEmployee(q.data) : []))
          .sort((a, b) => b.payment.paidOn.localeCompare(a.payment.paidOn) || b.payment.id - a.payment.id);
  return {
    records,
    loading,
    error,
    retry: () =>
      requests.forEach((q) => {
        if (q.error) void q.refetch();
      }),
  };
}

export function PaymentRecordDialog({
  record,
  data: d,
  close,
  viewEmployee,
}: {
  record: PaymentRecord;
  data: Data;
  close: () => void;
  viewEmployee: () => void;
}) {
  const { employeeName, statement: s, payment: t, reason, voidReason, status } = record;
  const { data, error, isFetching } = d.detail;
  const current = data?.statements.find((item) => item.id === s.id);
  const canVoid =
    current &&
    current.version === s.version &&
    current.status === "published" &&
    current.payments.some((p) => p.id === t.id && !p.voided);
  return (
    <ReviewDialog
      className="wg-popup"
      title="发放记录"
      close={close}
      footer={
        <>
          {!t.voided && (
            <button
              className="neg"
              disabled={d.mutation.locked || isFetching || !canVoid || !!error}
              onClick={() => {
                if (canVoid) d.setAction({ kind: "void", statement: current, paymentId: t.id });
              }}
            >
              作废记录
            </button>
          )}
          <span className="grow" />
          <button className="soft" onClick={viewEmployee}>
            查看工资单
          </button>
        </>
      }
    >
      <div className="record-total">
        {employeeName} · {monthLabel(s.month)} · 第 {s.revision} 单
        <div className="row">
          <strong className="num">{money(t.amountCents)}</strong>
          <span className={"pill " + status}>{stageLabels[status]}</span>
        </div>
      </div>
      <dl>
        <div>
          <dt>发放日期</dt>
          <dd>{t.paidOn}</dd>
        </div>
        <div>
          <dt>发放方式</dt>
          <dd>{paymentMethods[t.method]}</dd>
        </div>
        <div>
          <dt>登记人</dt>
          <dd>{t.actorName}</dd>
        </div>
        <div>
          <dt>登记原因</dt>
          <dd>{reason}</dd>
        </div>
        {t.note && (
          <div>
            <dt>备注</dt>
            <dd>{t.note}</dd>
          </div>
        )}
        {t.voided && (
          <div>
            <dt>作废原因</dt>
            <dd>
              {voidReason || "—"}
              {t.voidedAt && <small>　{formatBeijingDateTime(t.voidedAt)}</small>}
            </dd>
          </div>
        )}
      </dl>
      {!t.voided && !isFetching && (!canVoid || error) && (
        <p role="alert">记录已变化或读取失败，请打开工资单重新核对。</p>
      )}
    </ReviewDialog>
  );
}

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { WageStatement } from "@/api/m4";
import { money } from "@/components/pay/ManagerPay";
import { MutationNotice } from "@/components/pay/PayShared";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { moneyInput, paymentMethods } from "@/features/pay/shared";
import type { useEmployerWagesData } from "./useEmployerWagesData";
import "./wage-dialogs.css";

type Data = ReturnType<typeof useEmployerWagesData>;
type Action = NonNullable<Data["action"]>;

function actionInfo(action: Action | null, hasBase: boolean) {
  switch (action?.kind) {
    case "confirm":
      if (action.intent.body.expectedPendingId != null) {
        return {
          title: "更新工资单",
          tip:
            hasBase && action.intent.proposedDiffCents === 0
              ? "应发金额与已公布金额一致。本次只撤销旧待公布单，不生成差额单。"
              : "更新后将撤销原待公布单，新单仍需单独公布。",
          reason: "按最新工资来源更新待公布单",
          submit: "确认更新",
        };
      }
      return hasBase
        ? {
            title: "确认差额",
            tip: "确认后生成待公布的差额单，原工资单和发放记录保留。",
            reason: "确认本月工资差额",
            submit: "确认差额",
          }
        : {
            title: "确认工资单",
            tip: "确认后生成待公布工资单，员工暂时看不到。",
            reason: "确认本月班次工资和奖惩金额",
            submit: "确认执行",
          };
    case "publish":
      return {
        title: "公布工资单",
        tip: "公布后员工可查看本月累计工资。已公布的工资单不能撤销。",
        reason: "向员工公布月度工资",
        submit: "确认公布",
      };
    case "cancel":
      return {
        title: "撤销待公布单",
        tip: "仅撤销这张待公布单，已公布的记录保留。",
        reason: "",
        submit: "确认撤销",
      };
    case "void":
      return {
        title: "作废发放记录",
        tip: "作废后本单待发金额会恢复。原记录会保留，实际转账不受影响。",
        reason: "",
        submit: "确认作废",
      };
    default:
      return {
        title: "登记发放",
        tip: "只登记实际发放金额，此操作不会转账。",
        reason: "",
        submit: "确认登记",
      };
  }
}

function Preview({ data: d, changed }: { data: Data; changed: boolean }) {
  const { action, detail } = d;
  if (action?.kind === "confirm") {
    // Never substitute a background refresh for the values the manager opened.
    const { intent } = action;
    return (
      <div className="wd-preview">
        <div>
          {intent.employeeName} · {intent.body.month}
        </div>
        <div className="wd-line">
          本月应发 <strong>{money(intent.latestTotalCents)}</strong>
        </div>
        <div className="wd-line">
          本次拟确认金额 <b>{money(intent.proposedDiffCents, true)}</b>
        </div>
        {!changed && detail.data && (detail.data.shifts.length > 0 || detail.data.adjustments.length > 0) && (
          <details>
            <summary>查看工资构成</summary>
            <div className="wd-line">
              班次工资 <b>{money(detail.data.shiftCommissionCents)}</b>
            </div>
            <div className="wd-line">
              奖金 <b>{money(detail.data.bonusCents, true)}</b>
            </div>
            <div className="wd-line">
              扣款 <b>{money(-detail.data.deductionCents)}</b>
            </div>
          </details>
        )}
      </div>
    );
  }
  const statement = action?.statement ?? d.paymentStatement;
  if (!statement) return null;
  const payment =
    action?.kind === "void" ? statement.payments.find((item) => item.id === action.paymentId) : null;
  return (
    <div className="wd-preview">
      <div>
        {detail.data?.employeeName} · {statement.month} · 第 {statement.revision} 单
      </div>
      {payment ? (
        <>
          <strong>{money(payment.amountCents)}</strong>
          <div>
            {payment.paidOn}　{paymentMethods[payment.method]}
          </div>
          <div className="wd-line">
            作废后本单待发 <b>{money(statement.remainingCents + payment.amountCents)}</b>
          </div>
        </>
      ) : d.paymentStatement ? (
        <div className="wd-line">
          本单剩余待发 <b>{money(statement.remainingCents)}</b>
        </div>
      ) : (
        <>
          <div className="wd-line">
            目标月度总额 <strong>{money(statement.targetTotalCents)}</strong>
          </div>
          <div className="wd-line">
            本单金额 <b>{money(statement.amountCents, true)}</b>
          </div>
          {statement.amountCents < 0 && action?.kind === "publish" && (
            <p>负数金额单列为待回收，不抵减其他工资单的待发金额。</p>
          )}
        </>
      )}
    </div>
  );
}

const payable = (s: WageStatement) => s.status === "published" && s.amountCents > 0 && s.remainingCents > 0;

function PaymentFields({
  data: d,
  statement,
  locked,
}: {
  data: Data;
  statement: WageStatement;
  locked: boolean;
}) {
  const { payment, patchPayment } = d;
  const choices = d.detail.data?.statements.filter(payable) ?? [];
  const amount = moneyInput(payment.amount);
  return (
    <fieldset className="wd-fields" disabled={locked}>
      {choices.length > 1 && (
        <label className="wd-wide">
          工资单
          <select
            value={statement.id}
            onChange={(e) => {
              const next = choices.find((s) => s.id === Number(e.target.value));
              if (next) d.openPayment(next);
            }}
          >
            {choices.map((s) => (
              <option key={s.id} value={s.id}>
                第 {s.revision} 单　剩余 {money(s.remainingCents)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        本次发放金额（元）
        <input
          id="payment-amount"
          inputMode="decimal"
          autoComplete="off"
          value={payment.amount}
          required
          onChange={(e) => patchPayment({ amount: e.target.value })}
        />
      </label>
      <label>
        发放方式
        <select
          id="payment-method"
          value={payment.method}
          onChange={(e) => patchPayment({ method: e.target.value as typeof payment.method })}
        >
          {Object.entries(paymentMethods).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="wd-wide">
        实际发放日期
        <input
          id="payment-date"
          type="date"
          value={payment.paidOn}
          max={d.today}
          required
          onChange={(e) => patchPayment({ paidOn: e.target.value })}
        />
      </label>
      <label className="wd-wide">
        操作原因
        <input
          id="payment-reason"
          value={payment.reason}
          required
          maxLength={500}
          placeholder="填写登记原因"
          onChange={(e) => patchPayment({ reason: e.target.value })}
        />
      </label>
      <label className="wd-wide">
        备注（选填）
        <input
          id="payment-note"
          value={payment.note}
          maxLength={500}
          placeholder="如转账凭证编号"
          onChange={(e) => patchPayment({ note: e.target.value })}
        />
      </label>
      {amount != null && amount > 0 && amount <= statement.remainingCents && (
        <small className="wd-wide" aria-live="polite">
          登记后本单剩余待发 {money(statement.remainingCents - amount)}
        </small>
      )}
    </fieldset>
  );
}

function targetChanged(d: Data) {
  if (d.action?.kind === "confirm") return d.confirmationChanged;
  const target = d.action?.statement ?? d.paymentStatement;
  const detail = d.detail.data;
  const current = detail?.statements.find((s) => s.id === target?.id);
  if (!target || !current || current.version !== target.version) return true;
  if (d.paymentStatement) return !payable(current) || current.remainingCents !== target.remainingCents;
  if (d.action?.kind === "void") {
    const { paymentId } = d.action;
    return !current.payments.some((p) => p.id === paymentId && !p.voided);
  }
  if (detail?.pendingStatementId !== current.id) return true;
  return (
    d.action?.kind === "publish" && (current.status !== "pending" || current.isStale || detail.pendingIsStale)
  );
}

function WageModal({ data: d }: { data: Data }) {
  const { action, paymentStatement, mutation } = d;
  const [info] = useState(() => actionInfo(action, d.detail.data?.baseStatementId != null));
  const [reason, setReason] = useState(info.reason);
  const notice = useRef<HTMLDivElement>(null);
  const changed = d.detail.isError || targetChanged(d);
  const locked = mutation.locked || mutation.conflict || changed;
  const destructive = action?.kind === "void" || action?.kind === "cancel";
  useEffect(() => {
    if (mutation.error || changed) notice.current?.scrollIntoView?.({ block: "nearest" });
  }, [mutation.error, changed]);
  function close() {
    if (mutation.locked) return;
    if (mutation.conflict || changed) void d.refresh();
    else if (paymentStatement) d.closePayment();
    else {
      mutation.clear();
      d.setAction(null);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="pd-wage-modal"
        role={paymentStatement ? "dialog" : "alertdialog"}
        hideCloseButton
      >
        <header>
          <DialogTitle>{info.title}</DialogTitle>
          <button type="button" disabled={mutation.locked} onClick={close} aria-label="关闭窗口">
            <X size={17} />
          </button>
        </header>
        <div
          className="wd-modal-body"
          onChange={() => {
            if (!locked && mutation.error) mutation.setError(null);
          }}
        >
          <Preview data={d} changed={changed} />
          <DialogDescription>{info.tip}</DialogDescription>
          {paymentStatement ? (
            <PaymentFields data={d} statement={paymentStatement} locked={locked} />
          ) : (
            <label>
              操作原因（必填）
              <textarea
                rows={2}
                maxLength={500}
                disabled={locked}
                value={reason}
                required
                placeholder="填写操作原因"
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          <div ref={notice}>
            {changed && !mutation.conflict && !mutation.locked ? (
              <div className="wd-changed" role="alert">
                <p>
                  {d.detail.isError
                    ? "未能核实工资详情，请重新检查。"
                    : "月度来源或工资单已变化，请重新检查后再操作。"}
                </p>
                <button type="button" onClick={() => void d.refresh()}>
                  重新检查月度来源
                </button>
              </div>
            ) : (
              mutation.error && <MutationNotice mutation={mutation} refresh={() => void d.refresh()} />
            )}
          </div>
        </div>
        <footer>
          <button type="button" disabled={mutation.locked} onClick={close}>
            取消
          </button>
          <button
            type="button"
            data-confirm-action={destructive ? "destructive" : "primary"}
            disabled={locked}
            onClick={() => (paymentStatement ? d.pay() : d.confirmAction(reason))}
          >
            {mutation.isSubmitting ? "正在提交…" : info.submit}
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

export function WageDialogs({ data }: { data: Data }) {
  if (!data.action && !data.paymentStatement) return null;
  return <WageModal data={data} />;
}

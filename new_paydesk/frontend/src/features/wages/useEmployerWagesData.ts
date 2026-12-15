import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import { m4Api, type M4Schemas, type WageDetail, type WageStatement } from "@/api/m4";
import { centsToYuanInput, getBeijingTodayYmd } from "@/lib/format";
import { useCalibratedNowMs } from "@/features/grab/grabClock";
import { useM4Mutation } from "@/features/pay/useM4Mutation";
import { MAX_POSITIVE_CENTS, moneyInput, requireReason } from "@/features/pay/shared";

type ActionRequest = { kind: "confirm" } | { kind: "publish" | "cancel"; statement: WageStatement } | { kind: "void"; statement: WageStatement; paymentId: number };
function confirmationIntent(detail: WageDetail) {
  const pending = detail.statements.find(item => item.id === detail.pendingStatementId);
  return {
    body: { employeeId: detail.employeeId, month: detail.month, sourceHash: detail.sourceHash, latestRevision: detail.latestRevision, expectedPendingId: detail.pendingStatementId, expectedPendingVersion: pending?.version ?? null },
    employeeName: detail.employeeName, latestTotalCents: detail.latestTotalCents, proposedDiffCents: detail.proposedDiffCents,
  };
}
type Action = Exclude<ActionRequest, { kind: "confirm" }> | { kind: "confirm"; intent: ReturnType<typeof confirmationIntent> };
export function monthQuery(month: string) {
  return {
    queryKey: ["m4", "manager-wages", month],
    queryFn: async () => {
      const result = await m4Api.wages(month);
      if (result.role !== "manager") throw new Error("当前会话无权查看店长工资明细，请重新登录");
      return result;
    },
  };
}
export function employeeQuery(month: string, employeeId: string) {
  return { queryKey: ["m4", "wage", month, employeeId], queryFn: () => m4Api.wage(month, employeeId) };
}
export function useEmployerWagesData() {
  const qc = useQueryClient();
  const [month, setMonthValue] = React.useState(() => getBeijingTodayYmd().slice(0, 7));
  const [employeeId, setEmployeeValue] = React.useState("");
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [action, setActionValue] = React.useState<Action | null>(null);
  const [paymentStatement, setPaymentStatement] = React.useState<WageStatement | null>(null);
  const [payment, setPayment] = React.useState({ amount: "", paidOn: getBeijingTodayYmd(), method: "bank" as M4Schemas["PaymentMethod"], note: "", reason: "" });
  const mutation = useM4Mutation(`wages:${month}:${employeeId}`);
  const time = useQuery({ queryKey: ["server-time"], queryFn: m1Api.getServerTime, staleTime: 30000 });
  const nowMs = useCalibratedNowMs(time.data?.epochMs);
  const today = getBeijingTodayYmd(nowMs);
  const overview = useQuery(monthQuery(month));
  const detail = useQuery({ ...employeeQuery(month, employeeId), enabled: Boolean(month && employeeId) });
  const confirmationChanged = action?.kind === "confirm" && (!detail.data?.canConfirmOrRefresh || JSON.stringify(action.intent) !== JSON.stringify(confirmationIntent(detail.data)));
  React.useEffect(() => { setActionValue(null); setPaymentStatement(null); setPayment({ amount: "", paidOn: getBeijingTodayYmd(), method: "bank", note: "", reason: "" }); }, [month, employeeId]);
  function setAction(next: ActionRequest | null) {
    if (mutation.locked) return;
    if (next?.kind === "confirm") {
      if (!detail.data?.canConfirmOrRefresh || mutation.conflict) return;
      mutation.clear();
      setActionValue({ kind: "confirm", intent: confirmationIntent(detail.data) });
    } else setActionValue(next);
  }
  function changeMonth(value: string) { setMonthValue(value); setEmployeeValue(""); setActionValue(null); setPaymentStatement(null); }
  function changeEmployee(value: string) { setEmployeeValue(value); setActionValue(null); setPaymentStatement(null); }
  function confirmAction(reason = "") {
    const current = detail.data;
    if (!current || !action || mutation.locked || mutation.conflict) return;
    try {
      const cleanReason = requireReason(reason);
      if (action.kind === "confirm") {
        if (confirmationChanged) throw new Error("月度来源或待公布单已变化，请重新检查后再打开确认框");
        const body: M4Schemas["ConfirmWageStatementRequest"] = { ...action.intent.body, reason: cleanReason };
        void mutation.run(id => m4Api.confirmWage(body, id), "月度确认结果已更新", result => {
          setActionValue(null); qc.setQueryData(["m4", "wage", month, employeeId], result.detail);
          if (result.outcome === "cancelled_zero_difference") toast.info("差额为 0：旧待公布单已撤销，未新增工资单");
        });
      } else {
        const target = action;
        if (target.kind === "publish" && (target.statement.isStale || target.statement.status !== "pending" || current.pendingIsStale)) throw new Error("该单已过期或不是待公布单，请刷新待公布单");
        const body = { version: target.statement.version, reason: cleanReason };
        void mutation.run(id => target.kind === "void" ? m4Api.voidPayment(target.statement.id, target.paymentId, body, id) : m4Api.statementAction(target.statement.id, target.kind, body, id), target.kind === "publish" ? "工资已公布" : target.kind === "cancel" ? "待公布单已撤销" : "发放记录已作废", result => { setActionValue(null); qc.setQueryData(["m4", "wage", month, employeeId], result.detail); });
      }
    } catch (err) { mutation.setError((err as Error).message); }
  }
  function openPayment(statement: WageStatement) {
    if (mutation.locked || statement.status !== "published" || statement.amountCents <= 0 || statement.remainingCents <= 0) return;
    mutation.clear(); setPaymentStatement(statement); setPayment({ amount: centsToYuanInput(statement.remainingCents), paidOn: today, method: "bank", note: "", reason: "" });
  }
  function pay() {
    if (!paymentStatement || mutation.locked || mutation.conflict) return;
    try {
      const statement = paymentStatement, amountCents = moneyInput(payment.amount);
      if (statement.status !== "published" || statement.amountCents <= 0) throw new Error("仅已公布正数工资单可登记发放");
      if (amountCents === null || amountCents <= 0 || amountCents > MAX_POSITIVE_CENTS || amountCents > statement.remainingCents) throw new Error("发放金额须大于 0 且不超过本单剩余应发金额");
      if (!payment.paidOn || payment.paidOn > today) throw new Error("发放日期不能晚于北京时间今日");
      const body = { version: statement.version, amountCents, paidOn: payment.paidOn, method: payment.method, note: payment.note, reason: requireReason(payment.reason) };
      void mutation.run(id => m4Api.pay(statement.id, body, id), "发放记录已登记", result => { setPaymentStatement(null); qc.setQueryData(["m4", "wage", month, employeeId], result.detail); });
    } catch (err) { mutation.setError((err as Error).message); }
  }
  return { month, setMonth: changeMonth, employeeId, setEmployeeId: changeEmployee, overview, detail, mutation, mobileOpen, setMobileOpen, action, setAction, confirmAction, confirmationChanged,
    paymentStatement, closePayment: () => { if (!mutation.locked) { setPaymentStatement(null); mutation.clear(); } }, payment, patchPayment: (patch: Partial<typeof payment>) => { if (!mutation.locked && !mutation.conflict) setPayment(old => ({ ...old, ...patch })); }, openPayment, pay, today,
    refresh: async () => { mutation.clear(); setActionValue(null); setPaymentStatement(null); await Promise.all([detail.refetch(), overview.refetch()]); },
  };
}

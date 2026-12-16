import { useEffect, useState, type ReactNode } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Calculator, ChevronDown, CircleHelp, HandCoins } from "lucide-react";
import { m4Api, type Formula, type M4Schemas } from "@/api/m4";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { businessTotals, money, sumCents } from "@/components/pay/ManagerPay";
import { formulaLabel } from "@/features/pay/shared";
import { formatCents, formatRateBp } from "@/lib/format";
import { ReviewDialog } from "./ReviewDialog";
import { reviewAmounts, type useEmployerReviewsData } from "./useEmployerReviewsData";

type ReviewData = ReturnType<typeof useEmployerReviewsData>;
type Reviews = Pick<ReviewData, "shiftId" | "drafts" | "formulaChoices" | "setFormulaChoices"> & {
  detail: Pick<ReviewData["detail"], "data">;
};
type Shop = M4Schemas["ReviewShopItem"];
type Unit = M4Schemas["PayrollShopUnitDetail"];

// Only show the standard formula's signed breakdown when it matches the actual
// expression. Custom formulas, including changes to ad spend, run on the server.
const standardExpr = "ROUND((上下班-退款+转账+佣金-存款-成本-售后)*提成比例-投流费,2)";
const amountText = (cents: number) => formatCents(cents, { showSymbol: false });

function shopPreview(d: Reviews, shop: Shop, unit: Unit | undefined, formulas: Formula[]) {
  const key = JSON.stringify([d.shiftId, shop.shopId]);
  const draft = d.drafts[shop.shopId];
  const amounts = draft && reviewAmounts(draft);
  const diff = !amounts || amounts.invalid ? null : amounts.diff;
  const entries = d.detail.data!.businessEntries.filter(
    (row) => row.type !== "salaryTransfer" && row.targetShiftId === d.shiftId && row.shopId === shop.shopId,
  );
  const totals = businessTotals(entries);
  const pending = entries.filter((entry) => entry.checkedStatus !== "confirmed");
  const overflow = totals.some((row) => row.cents === null);
  const get = (type: M4Schemas["BusinessType"]) => totals.find((row) => row.type === type)!.cents!;
  const choice = formulas.find((item) => item.id === d.formulaChoices[key]);
  // A frozen shift's snapshot is authoritative even if its formula was archived.
  const formula =
    unit &&
    (!choice || choice.id === unit.formulaId
      ? { id: unit.formulaId, name: unit.formulaName, version: unit.formulaVersion, expr: unit.formulaExpr }
      : choice);
  const standard = formula?.expr.replace(/\s/g, "") === standardExpr;
  const net =
    diff === null || pending.length || overflow || !standard
      ? null
      : sumCents([
          diff,
          -get("refund"),
          get("transfer"),
          get("usedDeposit"),
          -get("deposit"),
          -get("cost"),
          -get("afterSales"),
        ]);
  const eligible = !overflow && !pending.length && draft?.proofVersions.start && draft?.proofVersions.end;
  const body: M4Schemas["EvaluateFormulaRequest"] | null =
    eligible && diff !== null && formula && unit?.rateBp != null && unit.adCents != null
      ? {
          expr: formula.expr,
          roundingMode: "ROUND_HALF_UP",
          variables: {
            commuteCents: diff,
            rateBp: unit.rateBp,
            adSpendCents: unit.adCents,
            refundCents: get("refund"),
            transferCents: get("transfer"),
            commissionCents: get("usedDeposit"),
            depositCents: get("deposit"),
            costCents: get("cost"),
            afterSalesCents: get("afterSales"),
          },
        }
      : null;
  const lines = totals
    .filter((row) => entries.some((e) => row.type === e.type))
    .map((row) => {
      const waiting = pending.filter((e) => e.type === row.type);
      const deduct = standard && row.type !== "transfer" && row.type !== "usedDeposit";
      return {
        ...row,
        deduct,
        status: waiting.some((e) => e.rejectedAt || e.rejectionReason)
          ? "待重交"
          : waiting.length
            ? "待审核"
            : "",
        value: waiting.length || row.cents === null ? null : deduct ? -row.cents : row.cents,
      };
    });
  return { key, shop, unit, diff, standard, net, lines, formula, body, overflow };
}

function useShiftPreview(d: Reviews, disabled: boolean) {
  const { shiftId, detail } = d;
  const formulas = useQuery({ queryKey: ["m4", "formulas"], queryFn: m4Api.formulas });
  const payroll = useQuery({
    queryKey: ["m4", "payroll", shiftId],
    queryFn: () => m4Api.payroll(shiftId),
    enabled: Boolean(shiftId),
  });
  const active = (formulas.data?.items ?? []).filter((f) => f.status === "active");
  const shops = detail.data?.shops ?? [];
  const units = payroll.data?.shops ?? [];
  const rows = shops.map((shop) =>
    shopPreview(
      d,
      shop,
      units.find((u) => u.shopId === shop.shopId),
      active,
    ),
  );
  const shopIds = new Set(shops.map((shop) => shop.shopId));
  const matches =
    !!detail.data &&
    !!payroll.data &&
    detail.data.shift.id === shiftId &&
    payroll.data.shift.id === shiftId &&
    detail.data.shift.shopIds.length === shopIds.size &&
    detail.data.shift.shopIds.every((id) => shopIds.has(id)) &&
    units.length === shopIds.size &&
    rows.every((row) => row.unit) &&
    detail.data.businessEntries.every((e) => e.targetShiftId !== shiftId || shopIds.has(e.shopId));
  const valid =
    !disabled &&
    !payroll.isError &&
    !formulas.isError &&
    Boolean(formulas.data) &&
    matches &&
    detail.data?.shift.status === "active";
  const signature = JSON.stringify(rows.map(({ key, body }) => [key, body]));
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(signature), 220);
    return () => window.clearTimeout(timer);
  }, [signature]);
  const ready = valid && signature === settled;
  const trials = useQueries({
    queries: rows.map(({ shop, body }) => ({
      queryKey: ["m4", "review-preview", shiftId, shop.shopId, body],
      enabled: ready && !!body,
      queryFn: () => m4Api.evaluate(body!),
      retry: false,
      gcTime: 0,
    })),
  });
  const results = rows.map((row, i) => ({
    ...row,
    amount: ready && row.body && !trials[i].error ? (trials[i].data?.amountCents ?? null) : null,
  }));
  const complete = results.length > 0 && results.every((r) => r.amount !== null);
  const total = complete ? sumCents(results.map((row) => row.amount!)) : null;
  const failure = formulas.error || payroll.error || trials.find((trial) => trial.isError)?.error;
  function retry() {
    if (formulas.error) void formulas.refetch();
    if (payroll.error) void payroll.refetch();
    trials.forEach((trial, i) => {
      if (ready && rows[i].body && trial.isError) void trial.refetch();
    });
  }
  return {
    active,
    results,
    total,
    failure,
    retry,
    overflow: rows.some((row) => row.overflow) || (complete && total === null),
  };
}

export function ReviewPreview({
  d,
  shop,
  disabled,
  children,
}: {
  d: Reviews;
  shop: Shop;
  disabled: boolean;
  children: ReactNode;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { active, results, total, failure, retry, overflow } = useShiftPreview(d, disabled);
  const current = results.find((r) => r.shop.shopId === shop.shopId);
  if (!current) return null;
  const { unit, formula, diff, net, standard, lines } = current;
  // Transfers are a direct monthly adjustment, separate from frozen shift commission.
  const transfers = d.detail.data?.businessEntries.filter(
    (entry) => entry.type === "salaryTransfer" && entry.sourceShiftId === d.shiftId &&
      entry.checkedStatus === "confirmed" && !entry.withdrawnAt,
  ) ?? [];
  const transferred = sumCents(transfers.map((entry) =>
    entry.salaryDirection === "senderPlus" ? entry.amountCents : -entry.amountCents,
  ));
  const options = active.filter((item) => item.id !== unit?.formulaId);
  const crossShop = results.length > 1;
  const checked = total !== null && results.every((row) => row.shop.status === "checked");
  const equation =
    total === null
      ? null
      : crossShop
        ? results.map((r) => amountText(r.amount!)).join(" + ")
        : net !== null && unit?.rateBp != null && unit.adCents != null
          ? amountText(net) + " × " + formatRateBp(unit.rateBp) + " − " + amountText(unit.adCents)
          : null;
  return (
    <aside className="panel calc min-w-0">
      <div className="sectionhead row">
        <h2>
          <Calculator />
          工资试算
        </h2>
        <div className="grow" />
        <button
          type="button"
          className="bare"
          aria-label="查看计算公式"
          onClick={() => setDetailsOpen(true)}
          disabled={!formula}
        >
          <CircleHelp />
        </button>
      </div>
      <div className="calcbody">
        <div className="calcFirst min-w-0">
          <div className="calcRow">
            <span>上下班差额</span>
            <b className="num">{money(diff)}</b>
          </div>
          {lines.map((line) => (
            <div className="calcRow" key={line.type}>
              <span>
                {line.label} {line.status && <small>{line.status}</small>}
              </span>
              <b className="num" style={line.deduct && !line.status ? { color: "var(--red)" } : undefined}>
                {money(line.value, standard)}
              </b>
            </div>
          ))}
          {standard && (
            <div className="calcRow subtotal">
              <b>计提业绩</b>
              <strong className="num">{money(net)}</strong>
            </div>
          )}
        </div>
        <div className="calcLast min-w-0">
          <div className="calcRow">
            <span>提成比例</span>
            <b className="num">{unit?.rateBp == null ? "—" : formatRateBp(unit.rateBp)}</b>
          </div>
          <div className="calcRow">
            <span>投流费</span>
            <b className="num">{money(standard && unit?.adCents ? -unit.adCents : unit?.adCents)}</b>
          </div>
          <div className="formula">
            <select
              aria-label="试算公式"
              value={formula?.id ?? ""}
              disabled={disabled || !unit || !formula}
              onChange={(e) => {
                const id = e.target.value;
                d.setFormulaChoices((old) => ({ ...old, [current.key]: id === unit?.formulaId ? "" : id }));
              }}
            >
              {unit ? (
                <option value={unit.formulaId}>
                  {formulaLabel({ name: unit.formulaName, version: unit.formulaVersion })}
                </option>
              ) : (
                <option value="">—</option>
              )}
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {formulaLabel(item)}
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
          {crossShop && (
            <div className="calcRow">
              <span>本店试算</span>
              <b className="num">{money(current.amount)}</b>
            </div>
          )}
        </div>
      </div>
      <ErrorNotice error={failure} retry={retry} />
      {overflow && (
        <div role="alert" className="err">
          合计超出安全范围
        </div>
      )}
      <div className={"estimate" + (checked ? " done" : "")} aria-live="polite">
        <div className="row">
          <span>本班次预计工资</span>
          <span className="grow" />
          <HandCoins />
        </div>
        <strong className="num break-all">{money(total)}</strong>
        {equation && <p className="break-words">{equation}</p>}
        {transfers.length > 0 && (
          <p className="break-words">换号调薪 {money(transferred, true)} 已另计入月薪</p>
        )}
      </div>
      {children && <div id="controls">{children}</div>}
      {detailsOpen && (
        <ReviewDialog title="计算公式" close={() => setDetailsOpen(false)}>
          {results.map((row) => (
            <section className="detail min-w-0" key={row.key}>
              <h3 className="break-words">
                {row.shop.shopName} · {row.formula && formulaLabel(row.formula)}
              </h3>
              <p className="my-2 break-words">{row.formula?.expr}</p>
              <div className="calcRow">
                <span>提成比例</span>
                <b>{row.unit?.rateBp == null ? "—" : formatRateBp(row.unit.rateBp)}</b>
              </div>
              <div className="calcRow">
                <span>投流费</span>
                <b>{money(row.unit?.adCents)}</b>
              </div>
              <div className="calcRow">
                <span>试算结果</span>
                <b>{money(row.amount)}</b>
              </div>
            </section>
          ))}
          {crossShop && (
            <div className="calcRow">
              <b>本班次预计工资</b>
              <strong>{money(total)}</strong>
            </div>
          )}
        </ReviewDialog>
      )}
    </aside>
  );
}

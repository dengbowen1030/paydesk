import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Calculator, History, SquarePen, Store } from "lucide-react";
import type { Formula, PayrollDetail } from "@/api/m4";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { money, sumCents } from "@/components/pay/ManagerPay";
import { MutationNotice } from "@/components/pay/PayShared";
import { formulaLabel, moneyInput, sourceLabels } from "@/features/pay/shared";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import {
  formatBeijingDateTime,
  formatCents,
  formatRateBp,
  parsePercentToRateBp,
  SHIFT_META,
} from "@/lib/format";
import type { useEmployerPayrollData } from "./useEmployerPayrollData";
import "./payroll-shift-detail.css";

type Data = ReturnType<typeof useEmployerPayrollData>;
type Shop = PayrollDetail["shops"][number];
type Props = { data: Data; onReview: (shopId?: string) => void };
type Modal = "edit" | "history" | "formula" | { reviewShopId: string };

// Only the original expression has these specific signs and this intermediate subtotal.
// The final amount, including rounding, always comes from a server calculation.
const standardExpr = "ROUND((上下班-退款+转账+佣金-存款-成本-售后)*提成比例-投流费,2)";
const rate = (value: number | null) => (value === null ? "—" : formatRateBp(value));
const label = (shop: Shop) => formulaLabel({ name: shop.formulaName, version: shop.formulaVersion });
const pending = (shop: Shop) =>
  !shop.reviewChecked || shop.startCents == null || shop.endCents == null || shop.pendingBusinessCount > 0;
const amount = (cents: number) => formatCents(cents, { showSymbol: false });
const isStandard = (shop: Shop) => shop.formulaExpr.replace(/\s/g, "") === standardExpr;

function shopAmount(detail: PayrollDetail, shop: Shop) {
  return detail.hasSnapshot && !detail.stale
    ? shop.latestSnapshot?.calculation.amountCents
    : shop.previewCalculation?.amountCents;
}

function Line({ title, children, kind = "" }: { title: string; children: ReactNode; kind?: string }) {
  return (
    <div className={"pwd-line " + kind}>
      <span>{title}</span>
      <span>{children}</span>
    </div>
  );
}

function Equation({
  shop,
  detail,
  expanded = false,
}: {
  shop: Shop;
  detail: PayrollDetail;
  expanded?: boolean;
}) {
  const standard = isStandard(shop);
  const diff = shop.reviewChecked ? shop.commuteCents : null;
  const entries = shop.attributedEntries.map((entry) => {
    const deduct = standard && entry.type !== "transfer" && entry.type !== "usedDeposit";
    const status =
      entry.checkedStatus === "confirmed"
        ? ""
        : entry.rejectedAt || entry.rejectionReason
          ? "待重交"
          : "待审核";
    return { entry, status, delta: deduct ? -entry.amountCents : entry.amountCents };
  });
  const net =
    standard && diff !== null && !pending(shop) && entries.every((e) => !e.status)
      ? sumCents([diff, ...entries.map((row) => row.delta)])
      : null;
  const result = shopAmount(detail, shop);
  const wages = detail.shops.length > 1 ? "本店工资" : "本班工资";
  const explain =
    expanded && net != null && shop.rateBp != null && shop.adCents != null
      ? amount(net) + " × " + rate(shop.rateBp) + " − " + amount(shop.adCents)
      : wages;
  return (
    <div className="pwd-equation">
      <div>
        {expanded && shop.reviewChecked && (
          <>
            <Line title="上班数据">{money(shop.startCents)}</Line>
            <Line title="下班数据">{money(shop.endCents)}</Line>
          </>
        )}
        <Line title="上下班差额">{money(diff)}</Line>
        {entries.map(({ entry, status, delta }) => (
          <Line
            key={entry.id}
            title={entry.typeLabel}
            kind={status ? "is-pending" : !standard ? "" : delta < 0 ? "is-debit" : "is-credit"}
          >
            {status || money(delta, standard)}
          </Line>
        ))}
        {!entries.length && <Line title="分类业务">无</Line>}
        {standard && (
          <Line title="计提业绩" kind="is-total">
            {money(net)}
          </Line>
        )}
      </div>
      <div>
        <Line title="提成比例">{rate(shop.rateBp)}</Line>
        <Line title="投流费">{money(standard && shop.adCents ? -shop.adCents : shop.adCents)}</Line>
        <Line title={explain} kind="is-total is-wage">
          {money(result)}
        </Line>
      </div>
    </div>
  );
}

function Formulas({ detail }: { detail: PayrollDetail }) {
  return (
    <>
      {detail.shops.map((shop) => (
        <section className="pwd-card" key={shop.shopId}>
          <h3>
            {shop.shopName} · {label(shop)}
          </h3>
          {isStandard(shop) ? (
            <p>
              计提业绩 = 上下班差额 − 退款 ＋ 转账 ＋ 佣金 − 存款 − 成本 − 售后
              <br />
              本店工资 = 计提业绩 × 提成比例 − 投流费
            </p>
          ) : (
            <p>{shop.formulaExpr}</p>
          )}
          <Equation expanded shop={shop} detail={detail} />
        </section>
      ))}
    </>
  );
}

function ReviewResult({ detail, shop }: { detail: PayrollDetail; shop: Shop }) {
  return (
    <>
      <Context detail={detail} />
      <section className="pwd-card">
        <h3>
          <Store />
          {shop.shopName}
        </h3>
        <Line title="上下班凭证" kind={shop.reviewChecked ? "is-credit" : "is-pending"}>
          {shop.reviewChecked ? "已通过" : "待核对"}
        </Line>
        <Line title="上班合计">{money(shop.reviewChecked ? shop.startCents : null)}</Line>
        <Line title="下班合计">{money(shop.reviewChecked ? shop.endCents : null)}</Line>
        <Line title="上下班差额" kind="is-total">
          {money(shop.reviewChecked ? shop.commuteCents : null)}
        </Line>
        {shop.attributedEntries.map((entry) => (
          <div key={entry.id} className="pwd-review-entry">
            <Line
              title={entry.typeLabel + "　" + money(entry.amountCents)}
              kind={entry.checkedStatus === "confirmed" ? "is-credit" : "is-pending"}
            >
              {entry.checkedStatus === "confirmed"
                ? "已通过"
                : entry.rejectedAt || entry.rejectionReason
                  ? "待重交"
                  : "待审核"}
            </Line>
            <small>
              提交人 {entry.submitterName} · 计薪归属 {detail.shift.employeeName} · {detail.shift.date}{" "}
              {SHIFT_META[detail.shift.slot].label}
            </small>
          </div>
        ))}
        <Line title="本店工资" kind="is-total is-wage">
          {money(shopAmount(detail, shop))}
        </Line>
      </section>
    </>
  );
}

// Old values are stored using database field names, new values using API names.
function historyItems(items: unknown) {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item: Record<string, unknown>) => {
    if (!item || typeof item !== "object") return [];
    const shopId = item.shopId ?? item.shop_id;
    const rateBp = item.rateBp ?? item.rate_bp;
    const adCents = item.adCents ?? item.ad_cents;
    const formulaId = item.formulaId ?? item.formula_id;
    if (
      typeof shopId !== "string" ||
      typeof rateBp !== "number" ||
      typeof adCents !== "number" ||
      !Number.isSafeInteger(rateBp) ||
      !Number.isSafeInteger(adCents)
    )
      return [];
    return [{ shopId, rateBp, adCents, formulaId }];
  });
}

function ShiftHistory({ detail, formulas }: { detail: PayrollDetail; formulas: Formula[] }) {
  const timeline = [
    ...detail.history.map((item) => ({ id: "wage-" + item.revision, item })),
    ...detail.inputHistory.map((item) => ({ id: "inputs-" + item.id, item })),
  ].sort((a, b) => Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt));
  if (!timeline.length) return <p className="pwd-empty">暂无工资或参数记录</p>;
  return (
    <>
      {timeline.map(({ id, item }) => {
        const before = "before" in item ? historyItems(item.before?.items) : [];
        return (
          <section key={id} className="pwd-history">
            <h3>{"revision" in item ? "确认工资 · v" + item.revision : "参数调整"}</h3>
            <small>
              {item.actorName} · {formatBeijingDateTime(item.createdAt)}
            </small>
            {"revision" in item ? (
              <>
                {item.shopSnapshots.map(({ id: key, shopName, calculation: calc }) => (
                  <div key={key}>
                    <Line title={shopName}>{money(calc.amountCents)}</Line>
                    <small>
                      提成 {rate(calc.rateBp)} · 投流 {money(calc.adCents)} ·{" "}
                      {formulaLabel({ name: calc.formulaName, version: calc.formulaVersion })}
                    </small>
                    <p>{calc.formulaExpr}</p>
                  </div>
                ))}
                <Line title="本次确认" kind="is-total">
                  {money(item.totalAmountCents)}
                </Line>
              </>
            ) : (
              historyItems(item.after.items).map((next) => {
                const shop = detail.shops.find((s) => s.shopId === next.shopId);
                const prev = before.find((v) => v.shopId === next.shopId);
                const formula = formulas.find((f) => f.id === next.formulaId);
                const priorFormula = formulas.find((f) => f.id === prev?.formulaId);
                return (
                  <div key={next.shopId}>
                    <Line title={shop?.shopName ?? "原门店"}>
                      {prev && prev.rateBp !== next.rateBp && rate(prev.rateBp) + " → "}
                      {rate(next.rateBp)}
                      　投流 {prev && prev.adCents !== next.adCents && money(prev.adCents) + " → "}
                      {money(next.adCents)}
                    </Line>
                    {formula && (
                      <small>
                        {priorFormula && priorFormula.id !== formula.id && formulaLabel(priorFormula) + " → "}
                        {formulaLabel(formula)}
                      </small>
                    )}
                  </div>
                );
              })
            )}
            <p>{item.reason}</p>
          </section>
        );
      })}
    </>
  );
}

function changesFor(shop: Shop, data: Data) {
  const input = data.inputs[shop.shopId];
  if (!input) return { error: "正在读取参数", text: "" };
  const bp = parsePercentToRateBp(input.rate);
  const ad = moneyInput(input.ad);
  const formula = data.formulas.find((f) => f.id === input.formulaId);
  const changes = [];
  if (bp === null || ad === null) {
    return { error: "请输入 0 至 100 的提成比例和非负投流费，最多保留两位小数。", text: "" };
  }
  if (!formula || formula.status !== "active") {
    return { error: shop.shopName + "请选择可用的计算公式。", text: "" };
  }
  if (bp !== shop.rateBp) changes.push("提成比例 " + rate(shop.rateBp) + " → " + rate(bp));
  if (ad !== shop.adCents) changes.push("投流费 " + money(shop.adCents) + " → " + money(ad));
  if (input.formulaId !== shop.formulaId)
    changes.push("计算公式 " + label(shop) + " → " + formulaLabel(formula));
  return { error: "", text: changes.length ? shop.shopName + " " + changes.join("、") : "" };
}

function Errors({ data }: { data: Data }) {
  const qc = useQueryClient();
  const refresh = () => void data.refresh();
  return (
    <>
      <ErrorNotice
        error={data.detail.error}
        retry={data.mutation.locked ? undefined : () => void data.detail.refetch()}
      />
      <ErrorNotice
        error={data.formulaError}
        retry={() => void qc.invalidateQueries({ queryKey: ["m4", "formulas"] })}
      />
      {data.changed && !data.mutation.conflict && (
        <div role="alert" className="pwd-warning">
          算薪来源已更新，当前输入已保留。
          <button type="button" className="pwd-link" disabled={data.mutation.locked} onClick={refresh}>
            重新读取并清除未保存输入
          </button>
        </div>
      )}
      {data.mutation.error && <MutationNotice mutation={data.mutation} refresh={refresh} />}
    </>
  );
}

function Parameters({ data, detail, close }: { data: Data; detail: PayrollDetail; close: () => void }) {
  const [manualReason, setManualReason] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { mutation, setReason, reason, dirty } = data;
  const locked =
    mutation.locked || data.weekMutation.locked || mutation.conflict || data.changed || !!data.detail.error;
  const summaries = detail.shops.map((shop) => changesFor(shop, data));
  const error = summaries.find((summary) => summary.error)?.error;
  const changes = summaries.map((summary) => summary.text).filter(Boolean);
  const fullText = changes.join("，");
  const automatic = fullText.length <= 500 ? fullText : "调整本班 " + changes.length + " 家门店的计薪参数";
  useEffect(() => {
    if (!manualReason && !locked) setReason(automatic);
  }, [manualReason, locked, automatic, setReason]);
  useEffect(() => {
    if (submitted && !dirty && !mutation.locked && !mutation.error) close();
  }, [submitted, dirty, mutation.locked, mutation.error, close]);
  const cancel = () => {
    if (mutation.locked) return;
    data.discardInputs();
    close();
  };
  return (
    <ReviewDialog
      className="pwd-dialog pwd-edit"
      title="调整本班参数"
      close={cancel}
      onKeyDown={(event) => {
        if (event.key === "Escape" && mutation.locked) event.preventDefault();
      }}
      footer={
        <>
          <button type="button" className="pwd-btn" onClick={cancel} disabled={mutation.locked}>
            取消
          </button>
          <button
            type="button"
            className="pwd-btn pwd-primary"
            disabled={locked || !!data.formulaError || !!error || !changes.length || !reason.trim()}
            onClick={() => {
              setSubmitted(true);
              data.saveInputs();
            }}
          >
            {mutation.isSubmitting ? "正在保存…" : "保存并更新预览"}
          </button>
        </>
      }
    >
      <Context detail={detail} />
      {detail.shops.map((shop) => {
        const input = data.inputs[shop.shopId];
        if (!input) return null;
        const options = data.formulas.filter((f) => f.status === "active" || f.id === input.formulaId);
        return (
          <section className="pwd-card" key={shop.shopId}>
            <h3>
              <Store />
              {shop.shopName}
            </h3>
            <div className="pwd-fields">
              <label>
                提成比例（%）
                <input
                  aria-label={shop.shopName + "提成（%）"}
                  inputMode="decimal"
                  value={input.rate}
                  disabled={locked}
                  onChange={(event) => data.patch(shop.shopId, { rate: event.target.value })}
                />
                <small>{sourceLabels[shop.rateSource]}</small>
              </label>
              <label>
                投流费（元）
                <input
                  aria-label={shop.shopName + "投流费（元）"}
                  inputMode="decimal"
                  value={input.ad}
                  disabled={locked}
                  onChange={(event) => data.patch(shop.shopId, { ad: event.target.value })}
                />
                <small>{sourceLabels[shop.adSource]}</small>
              </label>
              <label>
                计算公式
                <select
                  aria-label={shop.shopName + "公式版本"}
                  value={input.formulaId}
                  disabled={locked || !!data.formulaError}
                  onChange={(event) => data.patch(shop.shopId, { formulaId: event.target.value })}
                >
                  {!options.some((f) => f.id === input.formulaId) && (
                    <option disabled value={input.formulaId}>
                      {label(shop)}
                    </option>
                  )}
                  {options.map((f) => (
                    <option key={f.id} value={f.id} disabled={f.status === "archived"}>
                      {formulaLabel(f)}
                      {f.status === "archived" ? "（归档）" : ""}
                    </option>
                  ))}
                </select>
                <small>{sourceLabels[shop.formulaSource]}</small>
              </label>
            </div>
          </section>
        );
      })}
      {detail.hasSnapshot && !detail.stale && (
        <p className="pwd-warning">更新参数后，请按新的合计金额重新确认周工资。</p>
      )}
      <label className="pwd-reason">
        调整原因
        <textarea
          aria-label="操作原因"
          id="payroll-reason"
          placeholder="填写本次调整原因"
          rows={2}
          maxLength={500}
          disabled={locked}
          value={reason}
          onChange={(event) => {
            setManualReason(true);
            setReason(event.target.value);
          }}
        />
      </label>
      {error && !data.formulaError && (
        <p className="pwd-error" role="alert">
          {error}
        </p>
      )}
      <Line title="当前已保存参数的工资预览" kind="is-total">
        {money(detail.totalPreviewCents)}
      </Line>
      <Errors data={data} />
    </ReviewDialog>
  );
}

function Context({ detail }: { detail: PayrollDetail }) {
  const { shift } = detail;
  return (
    <div className="pwd-context">
      <b>{shift.employeeName}</b>
      <small>
        {shift.date} · {SHIFT_META[shift.slot].label} · {SHIFT_META[shift.slot].timeRange}
      </small>
    </div>
  );
}

function Shift({ data, detail, onReview }: Props & { detail: PayrollDetail }) {
  const [modal, setModal] = useState<Modal | null>(null);
  const close = () => setModal(null);
  const multiple = detail.shops.length > 1;
  const locked = data.mutation.locked || data.weekMutation.locked;
  const total = detail.hasSnapshot && !detail.stale ? detail.totalSnapshotCents : detail.totalPreviewCents;
  const review =
    modal && typeof modal === "object" ? detail.shops.find((s) => s.shopId === modal.reviewShopId) : null;
  const formula =
    new Set(detail.shops.map((shop) => shop.formulaId)).size === 1 ? label(detail.shops[0]) : "各店计算公式";
  return (
    <>
      {modal !== "edit" && <Errors data={data} />}
      {detail.stale && (
        <p className="pwd-warning">
          核算数据有变动，
          {detail.totalSnapshotCents != null ? "原金额 " + money(detail.totalSnapshotCents) : "原工资记录"}{" "}
          已失效，请重新确认周工资。
        </p>
      )}
      {detail.issues.length > 0 && (
        <div className="pwd-warning">
          {detail.issues.map((issue) => (
            <p key={issue}>{issue}</p>
          ))}
        </div>
      )}
      {detail.shops.map((shop) => (
        <section className="pwd-unit" key={shop.shopId}>
          <div className="pwd-head">
            <h3>
              <Store />
              {shop.shopName}
              <small>{SHIFT_META[detail.shift.slot].timeRange}</small>
            </h3>
            <button
              type="button"
              className="pwd-link"
              disabled={locked}
              onClick={() =>
                pending(shop) ? onReview(shop.shopId) : setModal({ reviewShopId: shop.shopId })
              }
            >
              {pending(shop) ? "前往店长核对" : "查看核对结果"}
              <ArrowRight />
            </button>
          </div>
          <Equation shop={shop} detail={detail} />
        </section>
      ))}
      {multiple && (
        <Line title={detail.shops.length === 2 ? "两店合计" : "各店合计"} kind="is-total is-wage">
          {money(total)}
        </Line>
      )}
      <div className="pwd-foot">
        <button type="button" className="pwd-link" onClick={() => setModal("formula")}>
          <Calculator />
          {formula}
        </button>
        <button type="button" className="pwd-link" onClick={() => setModal("history")}>
          <History />
          历史记录
        </button>
        <button
          type="button"
          className="pwd-btn"
          disabled={
            locked ||
            data.mutation.conflict ||
            data.changed ||
            !!data.detail.error ||
            detail.shift.status !== "active" ||
            !detail.shops.length
          }
          onClick={() => setModal("edit")}
        >
          <SquarePen />
          调整参数
        </button>
      </div>
      {modal === "edit" && <Parameters data={data} detail={detail} close={close} />}
      {review && (
        <ReviewDialog
          title="店长核对"
          className="pwd-dialog"
          close={close}
          footer={
            <>
              <button type="button" className="pwd-btn" onClick={close}>
                关闭
              </button>
              <button
                type="button"
                className="pwd-btn pwd-primary"
                disabled={locked}
                onClick={() => onReview(review.shopId)}
              >
                前往店长核对
                <ArrowRight size={16} />
              </button>
            </>
          }
        >
          <ReviewResult detail={detail} shop={review} />
        </ReviewDialog>
      )}
      {(modal === "history" || modal === "formula") && (
        <ReviewDialog
          className="pwd-dialog"
          title={modal === "history" ? "工资与参数记录" : formula}
          close={close}
          footer={
            <button type="button" className="pwd-btn" onClick={close}>
              关闭
            </button>
          }
        >
          <Context detail={detail} />
          {modal === "history" ? (
            <ShiftHistory detail={detail} formulas={data.formulas} />
          ) : (
            <Formulas detail={detail} />
          )}
        </ReviewDialog>
      )}
    </>
  );
}

export function PayrollShiftDetail({ data, onReview }: Props) {
  const detail = data.detail.data;
  return (
    <div className="pw-detail">
      {detail && detail.shift.id === data.shiftId ? (
        <Shift key={detail.shift.id} data={data} onReview={onReview} detail={detail} />
      ) : data.detail.error ? (
        <ErrorNotice error={data.detail.error} retry={() => void data.refresh()} />
      ) : (
        <p role="status" className="pwd-empty">
          正在读取班次明细…
        </p>
      )}
    </div>
  );
}

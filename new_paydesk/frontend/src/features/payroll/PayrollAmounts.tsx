import { useState } from "react";
import { CircleHelp } from "lucide-react";
import type { PayrollWeekItem } from "@/api/m4";
import { money, sumCents } from "@/components/pay/ManagerPay";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { formatCents } from "@/lib/format";
import { shiftPay } from "./weeklyPayroll";

const performanceFormula = "上下班差额 − 退款 ＋ 转账 ＋ 佣金 − 存款 − 成本 − 售后";
const columns = [
  ["commuteCents", "上下班", "下班合计减去上班合计"],
  ["refundCents", "退款", "已核对的退款"],
  ["transferCents", "转账", "已核对的转账"],
  ["commissionCents", "佣金", "顾客用存款"],
  ["depositCents", "存款", "顾客新增存款"],
  ["costCents", "成本", "已核对的成本"],
  ["afterSalesCents", "售后", "已核对的售后费用"],
  ["adCents", "投流", "各店投流费合计"],
  ["performanceCents", "计提业绩", performanceFormula],
  ["grossCents", "提成", "按标准公式计算的提成，尚未扣除投流费"],
  ["amountCents", "班次工资", "各店按对应公式核算后的工资合计"],
] as const;

type AmountKey = (typeof columns)[number][0];
type Amounts = Record<AmountKey, number | null>;

export function shiftAmounts(row: PayrollWeekItem): Amounts | null {
  const pay = shiftPay(row);
  if (!row.reviewComplete || pay == null) return null;
  const values = row.breakdown;
  return {
    commuteCents: values?.commuteCents ?? null,
    refundCents: values?.refundCents ?? null,
    transferCents: values?.transferCents ?? null,
    commissionCents: values?.commissionCents ?? null,
    depositCents: values?.depositCents ?? null,
    costCents: values?.costCents ?? null,
    afterSalesCents: values?.afterSalesCents ?? null,
    adCents: values ? values.adCents : row.adCents,
    performanceCents: row.performanceCents,
    // Only the standard formula guarantees that pay includes a deduction for ad spend.
    grossCents: row.adCents == null ? null : sumCents([pay, row.adCents]),
    amountCents: pay,
  };
}

export function totalAmounts(rows: Amounts[]): Amounts | null {
  if (!rows.length) return null;
  const result = { ...rows[0] };
  for (const [key] of columns) {
    const values = rows.map((row) => row[key]);
    result[key] = values.every((v): v is number => v != null) ? sumCents(values) : null;
  }
  return result;
}

export function AmountHeaders() {
  return columns.map(([key, label, description]) => (
    <span key={key} className="amount" title={description}>
      {label}
    </span>
  ));
}

export function amountDescription(values: Amounts | null) {
  return values && columns.map(([key, label]) => label + " " + money(values[key])).join("，");
}

export function AmountCells({ values }: { values: Amounts | null }) {
  return columns.map(([key, label]) => {
    const value = values?.[key];
    const style = value == null ? "missing" : value < 0 ? "negative" : "";
    return (
      <span
        key={key}
        data-amount={key}
        className={`amount num ${style}${key === "amountCents" ? " pay" : ""}`}
        title={label + " · " + money(value)}
      >
        {value == null ? "—" : formatCents(value, { showSymbol: false })}
      </span>
    );
  });
}

export function AmountHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="payUnit"
        aria-label="班次金额说明"
        title="查看班次金额说明"
        onClick={() => setOpen(true)}
      >
        单位：元 <CircleHelp size={14} />
      </button>
      {open && (
        <ReviewDialog
          title="班次金额说明"
          className="pw-dialog payHelp"
          close={() => setOpen(false)}
          footer={
            <button type="button" className="btn primary" onClick={() => setOpen(false)}>
              知道了
            </button>
          }
        >
          <h3>计提业绩</h3>
          <p>{performanceFormula}</p>
          <p>上下班指下班合计减去上班合计。佣金指顾客用存款，存款指顾客新增存款。</p>
          <h3>班次工资</h3>
          <p>标准公式按门店计算提成。提成 = 计提业绩 × 提成比例，班次工资 = 各店扣除投流费后的工资之和。</p>
          <p>
            使用自定义公式的班次按实际公式计薪，计提业绩和提成显示为“—”。展开班次可查看各店公式和核对结果。
          </p>
          <h3>整周合计</h3>
          <p>
            已核对且无发生额显示 0.00。待核对或未配置的班次不计入小计。某项金额无法确定时，该列合计显示为“—”。
          </p>
          <p>换号调薪计入月度工资调整，周工资不重复计入。</p>
        </ReviewDialog>
      )}
    </>
  );
}

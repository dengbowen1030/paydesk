import { parseYuanToCents } from "@/lib/format";

export function moneyInput(value: string, signed = false): number | null {
  const text = value.trim();
  const negative = signed && text.startsWith("-");
  const cents = parseYuanToCents(negative ? text.slice(1) : text);
  return cents === null ? null : negative ? -cents : cents;
}
export function requireReason(reason: string): string {
  if (!reason.trim() || reason.trim().length > 500) throw new Error("请填写 1–500 字操作原因");
  return reason.trim();
}
export const MAX_POSITIVE_CENTS = 99999999999;
export const sourceLabels: Record<string, string> = {
  shift_override: "本班覆盖", frozen_snapshot: "已冻结快照", employee: "员工专属", shop: "门店默认", global: "全局默认", default_formula: "默认公式", unset: "未配置",
};
export const adjustmentTypes = ["客诉/问题扣款", "全勤/绩效奖金", "夜班/加班补贴", "临时奖惩"] as const;
export const paymentMethods = { bank: "银行转账", wechat: "微信", alipay: "支付宝", cash: "现金", other: "其他" } as const;

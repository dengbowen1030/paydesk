import type { M5 } from "@/api/m5";
import { formatCents } from "@/lib/format";
import { sumCents } from "@/features/finance/shared";
import type { useEmployerProfitReportsData } from "./useEmployerProfitReportsData";

export type ReportData = ReturnType<typeof useEmployerProfitReportsData>;
export type Totals = M5["ProfitTotals"];
export type Report = M5["ProfitReportResponse"];
export function money(amount: number | null | undefined, symbol = true) {
  return amount == null || !Number.isSafeInteger(amount)
    ? "—"
    : formatCents(amount, { showSymbol: symbol }).replace(/\.00$/, "");
}
export function ratio(amount: number | null, revenue: number) {
  if (!revenue || amount == null) return "—";
  const numerator = BigInt(Math.abs(amount)) * 10_000n;
  const denominator = BigInt(Math.abs(revenue));
  const bp = (numerator + denominator / 2n) / denominator;
  return (
    (amount < 0 !== revenue < 0 && bp !== 0n ? "−" : "") +
    bp / 100n +
    "." +
    String(bp % 100n).padStart(2, "0") +
    "%"
  );
}
export function combined(...values: number[]) {
  try {
    return sumCents(values);
  } catch {
    return null;
  }
}
export function beforeWages(t: Totals) {
  if (!t.recordedDays) return null;
  return combined(t.ledgerProfitCents, t.otherIncomeCents, -t.otherExpenseCents, -t.monthFeeCents);
}
export function projected(amount: number | null, currentFee: number, nextFee: number | null) {
  return amount == null || nextFee == null ? null : combined(amount, currentFee, -nextFee);
}
export function days(t: Totals) {
  return t.recordedDays + " / " + (t.recordedDays + t.missingDays);
}

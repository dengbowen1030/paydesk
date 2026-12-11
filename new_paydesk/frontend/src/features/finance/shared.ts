import { moneyInput } from "@/features/pay/shared";

export function cents(value: string, label = "金额", signed = false): number {
  const result = moneyInput(value, signed);
  if (result === null || !Number.isSafeInteger(result)) throw new Error(`${label}须填写精确金额，最多两位小数`);
  return result;
}
export function sumCents(values: number[]): number {
  const sum = values.reduce((total, item) => total + BigInt(item), 0n);
  if (sum > BigInt(Number.MAX_SAFE_INTEGER) || sum < BigInt(Number.MIN_SAFE_INTEGER)) throw new Error("汇总金额超出安全范围");
  return Number(sum);
}
export function monthRange(month: string): { dateFrom: string; dateTo: string } {
  const [year, number] = month.split("-").map(Number);
  return { dateFrom: `${month}-01`, dateTo: `${month}-${new Date(Date.UTC(year, number, 0)).getUTCDate()}` };
}
export function monthNames(year: number, start = 1, length = 12): string[] {
  return Array.from({ length }, (_, index) => `${year}-${String(start + index).padStart(2, "0")}`);
}
export function bytes(value: number): string {
  if (value >= 1073741824) return `${(value / 1073741824).toFixed(2)} GB`;
  if (value >= 1048576) return `${(value / 1048576).toFixed(1)} MB`;
  return `${Math.ceil(value / 1024)} KB`;
}

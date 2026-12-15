import type { PayrollWeek, PayrollWeekItem, WeekConfirmation } from "@/api/m4";
import { sumCents } from "@/components/pay/ManagerPay";
import { SHIFT_META } from "@/lib/format";

export const statusLabels = {
  ready: "待确认",
  wait: "待核对",
  setup: "待配置",
  stale: "需重新确认",
  ok: "已确认",
  overflow: "金额异常",
} as const;
export type PayStatus = keyof typeof statusLabels;
export const md = (day: string) => day.slice(5).replace("-", "/");
export const weekLabel = (days: string[]) =>
  days[0].replaceAll("-", ".") +
  " – " +
  days[6].slice(days[6].slice(0, 4) === days[0].slice(0, 4) ? 5 : 0).replaceAll("-", ".");

export function shiftPay(item: PayrollWeekItem) {
  if (item.hasSnapshot && !item.stale) return item.totalSnapshotCents;
  return item.readyForSnapshot ? item.totalPreviewCents : null;
}

function completeSum(values: (number | null)[]) {
  const amounts = values.filter((v): v is number => v != null);
  return amounts.length === values.length ? sumCents(amounts) : null;
}

function employeeWeek(rows: PayrollWeekItem[], history: WeekConfirmation[], index: number) {
  const { employeeId: id, employeeName: name } = rows[0].shift;
  const shops = new Map<string, string>();
  for (const { shift } of rows) shift.shopIds.forEach((key, i) => shops.set(key, shift.shopNames[i]));
  const pending = rows.filter((item) => !item.reviewComplete);
  const setup = rows.find(
    (item) => item.reviewComplete && (!item.readyForSnapshot || shiftPay(item) === null),
  );
  const amount = completeSum(rows.map(shiftPay));
  const valid = rows.every((item) => item.hasSnapshot && !item.stale);
  const status: PayStatus = pending.length
    ? "wait"
    : setup
      ? "setup"
      : amount === null
        ? "overflow"
        : valid
          ? "ok"
          : rows.some((item) => item.stale) || history.length
            ? "stale"
            : "ready";
  // Add server-calculated cents only. A custom formula may not use the standard commission base or ad spend.
  const performance = completeSum(rows.map((item) => item.performanceCents));
  const ad = completeSum(rows.map((item) => item.adCents));
  const commission = amount !== null && ad !== null ? sumCents([amount, ad]) : null;
  const available = rows.filter((item) => item.reviewComplete && shiftPay(item) !== null);
  return {
    id,
    name,
    index,
    shops,
    rows,
    history,
    amount,
    status,
    pending,
    setup,
    performance,
    ad,
    commission,
    canConfirm: status === "ready" || status === "stale",
    availableCount: available.length,
    subtotal: completeSum(available.map(shiftPay)),
  };
}

export type EmployeeWeek = ReturnType<typeof employeeWeek>;

export function groupByEmployee(week: PayrollWeek | undefined) {
  if (!week) return [];
  const groups = new Map<string, PayrollWeekItem[]>();
  const logs = new Map<string, WeekConfirmation[]>();
  for (const entry of week.history) {
    const records = logs.get(entry.employeeId) ?? [];
    records.push(entry);
    logs.set(entry.employeeId, records);
  }
  for (const item of week.items) {
    const id = item.shift.employeeId;
    const rows = groups.get(id) ?? [];
    rows.push(item);
    groups.set(id, rows);
  }
  return Array.from(groups, ([id, rows], index) => {
    rows.sort(
      (a, b) =>
        a.shift.date.localeCompare(b.shift.date) ||
        SHIFT_META[a.shift.slot].order - SHIFT_META[b.shift.slot].order,
    );
    return employeeWeek(rows, logs.get(id) ?? [], index);
  });
}

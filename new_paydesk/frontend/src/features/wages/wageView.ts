import type { ManagerWages, WageDetail } from "@/api/m4";
import { sumCents } from "@/components/pay/ManagerPay";

export type WageRow = ManagerWages["items"][number];
export type WageSource = WageRow | WageDetail;
export function avatarClass(id: string) {
  const code = Array.from(id).reduce((n, c) => n + c.charCodeAt(0), 0);
  return "avatar a" + (code % 5);
}
export const stageLabels = {
  confirm: "待确认",
  publish: "待公布",
  refresh: "待更新",
  diff: "差额待确认",
  pay: "待发放",
  part: "部分发放",
  done: "已结清",
  recover: "待回收",
  issue: "待核算",
  valid: "已登记",
  voided: "已作废",
  ready: "已核算",
  empty: "无记录",
};
export type WageStage = Exclude<keyof typeof stageLabels, "valid" | "voided" | "ready" | "empty">;

export const actionLabels = {
  confirm: "确认工资单",
  publish: "公布工资单",
  refresh: "更新工资单",
  diff: "确认差额",
  pay: "登记发放",
  part: "继续登记",
  done: "查看详情",
  recover: "查看详情",
  issue: "查看原因",
};

export function wageStage(row: WageSource): WageStage {
  if (row.issues.length || !row.canConfirmOrRefresh) return "issue";
  const pending =
    "pendingStatement" in row
      ? row.pendingStatement
      : row.statements.find((s) => s.id === row.pendingStatementId);
  if (pending)
    return pending.isStale || pending.status === "stale" || ("pendingIsStale" in row && row.pendingIsStale)
      ? "refresh"
      : "publish";
  if (row.hasUnconfirmedDiff) return "diff";
  if (!("hasPublished" in row ? row.hasPublished : row.baseStatementId != null)) return "confirm";
  if (row.positiveRemainingCents > 0) return row.paidCents > 0 ? "part" : "pay";
  return row.negativeRecoveryCents ? "recover" : "done";
}

// The overview also contains approved employees without any source for the month.
export function hasWageData(row: WageSource) {
  if (row.historicalRecordCount || row.latestTotalCents || row.lastPublishedTargetCents != null) return true;
  return "shiftCount" in row
    ? !!(row.shiftCount || row.adjustmentCount || row.hasPublished || row.pendingStatement)
    : !!(row.shifts.length || row.adjustments.length || row.pendingStatementId);
}
export type PeriodAmount = { month: string; row: WageSource };
export function annualAmounts(items: PeriodAmount[]) {
  const total = sumCents(items.map(({ row }) => row.latestTotalCents));
  const months = new Set(items.map((item) => item.month)).size;
  return {
    months,
    total,
    average: total == null || !months ? null : Math.round(total / months),
    base: sumCents(items.map(({ row }) => row.shiftCommissionCents)),
    net: sumCents(items.map(({ row }) => row.netAdjustmentCents)),
    provisional: items.some(({ row }) => row.issues.length || !row.canConfirmOrRefresh),
    historical: items.some(({ row }) => row.historicalRecordCount > 0),
  };
}

export function annualEmployees(data: ManagerWages[]) {
  const employees = new Map<string, PeriodAmount[]>();
  for (const period of data) {
    for (const row of period.items) {
      if (!hasWageData(row)) continue;
      const items = employees.get(row.employeeId) ?? [];
      items.push({ month: period.month, row });
      employees.set(row.employeeId, items);
    }
  }
  return Array.from(employees, ([employeeId, items]) => ({
    employeeId,
    employeeName: items[items.length - 1].row.employeeName,
    items,
    ...annualAmounts(items),
  }));
}
export type AnnualEmployee = ReturnType<typeof annualEmployees>[number];

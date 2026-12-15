import type { Ledger, M5 } from "@/api/m5";
import { monthRange, sumCents } from "@/features/finance/shared";
import { addDaysYmd, formatYmdWithWeekday, getWeekMondayYmd } from "@/lib/format";

export type Grain = "day" | "week" | "month";
type Amount = number | null;
type MissingDay = M5["MissingLedgerDay"];
type Pending = { shopId: string; date: string; voided: boolean };
type Coverage = { count: number; missing: number; voids: number };
type Proceeds = { actual: Amount; profit: Amount };
type StoreTotals = Coverage & Proceeds & { filled: Proceeds };

export type LedgerRow = Coverage &
  Proceeds & {
    key: string;
    end: string;
    label: string;
    title: string;
    subtitle: string;
    partial: boolean;
    gapLabel: string;
    revenue: Amount;
    transfer: Amount;
    refund: Amount;
    cost: Amount;
    ad: Amount;
    share: Amount;
    pay: Amount;
    after: Amount;
    delta: Amount;
    filled: Proceeds & { cost: Amount; ad: Amount };
    byStore: Record<string, StoreTotals>;
  };

type ReportInput = {
  ids: readonly string[];
  inactive?: ReadonlySet<string>;
  dates: readonly string[];
  grain: Grain;
  items: readonly Ledger[];
  missingDays: readonly MissingDay[];
  wages: (shopId: string, period: string) => Amount;
  today: string;
};

// An unknown wage, empty scope or out-of-range total must never look like zero.
function totalCents(values: Amount[]): Amount {
  if (!values.length || !values.every((v): v is number => Number.isSafeInteger(v))) return null;
  try {
    return sumCents(values);
  } catch {
    return null;
  }
}

const md = (date: string) => date.slice(5).replace("-", "/");

function periodKey(date: string, grain: Grain) {
  if (grain === "month") return date.slice(0, 7);
  if (grain === "day") return date;
  const monday = getWeekMondayYmd(date);
  return monday.slice(0, 7) === date.slice(0, 7) ? monday : date.slice(0, 7) + "-01";
}

function describePeriod(dates: string[], grain: Grain, today: string) {
  const start = dates[0] ?? "";
  const end = dates.at(-1) ?? "";
  if (!start) return { key: "", end, label: "", title: "", subtitle: "", partial: false };
  const month = Number(start.slice(5, 7)) + " 月";
  if (grain === "month") {
    const key = start.slice(0, 7);
    return {
      key,
      end,
      label: month,
      title: start.slice(0, 4) + " 年 " + month,
      subtitle: "",
      partial: today < monthRange(key).dateTo,
    };
  }
  if (grain === "week") {
    const partial = dates.length !== 7;
    return {
      key: start,
      end,
      label: md(start),
      partial,
      title: start === end ? md(start) + " · 1 天" : md(start) + " – " + md(end),
      subtitle: partial && dates.length > 1 ? "仅 " + dates.length + " 天" : "",
    };
  }
  return {
    key: start,
    end,
    label: md(start),
    title: month + " " + Number(start.slice(8)) + " 日",
    subtitle: formatYmdWithWeekday(start).slice(-2),
    partial: false,
  };
}

function describeGap(missing: number, voids: number, single: boolean, grain: Grain) {
  if (!missing) return "";
  if (single && grain === "day" && missing === 1) return voids ? "已作废" : "待补录";
  const unit = single ? " 天" : " 笔";
  return "待补录 " + missing + unit + (voids ? "，含作废 " + voids + unit : "");
}

export function buildLedgerReport({
  ids,
  dates,
  grain,
  items,
  missingDays,
  wages,
  today,
  inactive,
}: ReportInput) {
  const stores = [...new Set(ids)];
  const range = stores.length ? [...new Set(dates.filter((d) => d <= today))].sort() : [];
  const records = new Map(items.map((r) => [r.date + r.shopId, r]));
  const gaps = new Map(missingDays.map((r) => [r.date + r.shopId, r.state]));
  // The API emits a not_recorded day for every shop, even if the shop no longer
  // accepts new entries. Preserve actual history, voids and confirmed business.
  const excluded = new Set<string>();
  for (const day of missingDays) {
    const id = day.date + day.shopId;
    if (
      inactive?.has(day.shopId) &&
      day.state === "not_recorded" &&
      !records.has(id) &&
      !day.referenceCostCents &&
      !day.referenceTransferCents &&
      !day.referenceRefundCents
    ) {
      gaps.delete(id);
      excluded.add(id);
    }
  }
  const pending: Pending[] = [];
  const groups = new Map<string, string[]>();
  for (const date of range) {
    const key = periodKey(date, grain);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(date);
    for (const shopId of stores) {
      const id = date + shopId;
      // includeVoided returns the same shop-day in both lists.
      if (records.get(id)?.voided) gaps.set(id, "voided");
      const state = gaps.get(id);
      if (state) {
        pending.push({ shopId, date, voided: state === "voided" });
        records.delete(id);
      }
    }
  }

  function aggregate(days: string[], pay: Amount): LedgerRow {
    const entries: Ledger[] = [];
    let missing = 0,
      voids = 0,
      expected = 0;
    const byStore: Record<string, StoreTotals> = Object.create(null);
    for (const shopId of stores) {
      const valid: Ledger[] = [];
      let absent = 0,
        voided = 0,
        required = 0;
      for (const date of days) {
        const id = date + shopId;
        if (excluded.has(id)) continue;
        required++;
        const state = gaps.get(id);
        if (state) absent++;
        if (state === "voided") voided++;
        const item = records.get(id);
        if (item) valid.push(item);
      }
      missing += absent;
      voids += voided;
      entries.push(...valid);
      const filled = {
        actual: totalCents(valid.map((r) => r.actualRevenueCents)),
        profit: totalCents(valid.map((r) => r.ledgerProfitCents)),
      };
      expected += required;
      const complete = valid.length === required;
      byStore[shopId] = {
        count: valid.length,
        missing: absent,
        voids: voided,
        filled,
        actual: complete ? filled.actual : null,
        profit: complete ? filled.profit : null,
      };
    }
    const complete = entries.length === expected;
    // Overview uses recorded entries. A point on the chart requires every shop-day.
    const filled = {
      actual: totalCents(entries.map((r) => r.actualRevenueCents)),
      profit: totalCents(entries.map((r) => r.ledgerProfitCents)),
      cost: totalCents(entries.map((r) => r.costCents)),
      ad: totalCents(entries.map((r) => r.adSpendCents)),
    };
    const profit = complete ? filled.profit : null;
    return {
      ...describePeriod(days, grain, today),
      count: entries.length,
      missing,
      voids,
      filled,
      byStore,
      gapLabel: describeGap(missing, voids, stores.length === 1, grain),
      actual: complete ? filled.actual : null,
      profit,
      cost: complete ? filled.cost : null,
      ad: complete ? filled.ad : null,
      revenue: complete ? totalCents(entries.map((r) => r.revenueCents)) : null,
      transfer: complete ? totalCents(entries.map((r) => r.transferCents)) : null,
      refund: complete ? totalCents(entries.map((r) => r.refundCents)) : null,
      share: complete ? totalCents(entries.map((r) => r.shareCents)) : null,
      pay,
      after: pay === null || profit === null ? null : totalCents([profit, -pay]),
      delta: null,
    };
  }

  const rows: LedgerRow[] = [];
  for (const [key, days] of groups) {
    // Annual profit queries return one wage per month. Never count that wage once per day.
    const periods = grain === "month" ? [key] : days;
    const pay = totalCents(stores.flatMap((id) => periods.map((p) => wages(id, p))));
    const row = aggregate(days, pay);
    const prev = rows.at(-1);
    if (
      prev &&
      !prev.partial &&
      !row.partial &&
      prev.profit !== null &&
      row.profit !== null &&
      addDaysYmd(prev.end, 1) === days[0]
    ) {
      row.delta = totalCents([row.profit, -prev.profit]);
    }
    rows.push(row);
  }
  return { rows, total: aggregate(range, totalCents(rows.map((r) => r.pay))), pending };
}

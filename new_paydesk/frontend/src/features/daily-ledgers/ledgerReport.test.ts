import { describe, expect, it, vi } from "vitest";
import type { Ledger, M5 } from "@/api/m5";
import { listDateRangeYmd } from "@/lib/format";
import { ledger } from "@/test/m5Fixtures";
import { buildLedgerReport } from "./ledgerReport";

const first = "2026-12-01";
const second = "2026-12-02";
const today = "2026-12-03";
const base = {
  ids: ["a"],
  dates: [first],
  grain: "day" as const,
  today,
  items: [ledger],
  missingDays: [],
  wages: () => 4,
};

function entry(shopId: string, date: string, amount: number): Ledger {
  return {
    ...ledger,
    shopId,
    date,
    revenueCents: amount,
    actualRevenueCents: amount,
    grossProfitCents: amount,
    ledgerProfitCents: amount,
  };
}
function gap(shopId: string, date: string, voided = false): M5["MissingLedgerDay"] {
  return {
    shopId,
    date,
    shopName: shopId,
    state: voided ? "voided" : "not_recorded",
    referenceCostCents: 12,
    referenceRefundCents: 5,
    referenceTransferCents: 7,
  };
}

describe("经营流水汇总", () => {
  it("停用店无业务的空白日不阻断正常门店，历史流水、作废记录和已核业务仍保留", () => {
    const blank = {
      ...gap("b", first),
      referenceCostCents: 0,
      referenceRefundCents: 0,
      referenceTransferCents: 0,
    };
    const input = { ...base, ids: ["a", "b"], inactive: new Set(["b"]), items: [entry("a", first, 150)] };
    const report = buildLedgerReport({ ...input, missingDays: [blank] });
    expect(report.pending).toHaveLength(0);
    expect(report.rows[0]).toMatchObject({ actual: 150, count: 1, missing: 0 });
    expect(buildLedgerReport({ ...input, items: [...input.items, entry("b", first, 20)] }).total.actual).toBe(
      170,
    );
    expect(buildLedgerReport({ ...input, missingDays: [gap("b", first)] }).total.missing).toBe(1);
    expect(buildLedgerReport({ ...input, missingDays: [{ ...blank, state: "voided" }] }).total.voids).toBe(1);
  });
  it("按所选门店和日期汇总服务端金额，租号分成不重复扣减", () => {
    const { rows, total } = buildLedgerReport({
      ...base,
      ids: ["a", "b", "a"],
      dates: [second, first, first],
      items: [
        {
          ...ledger,
          revenueCents: 31,
          transferCents: 4,
          refundCents: 6,
          costCents: 5,
          adSpendCents: 3,
          shareCents: 15,
          grossProfitCents: 24,
          ledgerProfitCents: 21,
        },
        entry("b", first, 100),
        entry("a", second, 43),
        entry("b", second, 35),
        entry("c", first, 700),
        entry("b", today, 300),
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      key: first,
      title: "12 月 1 日",
      subtitle: "周二",
      label: "12/01",
      count: 2,
      missing: 0,
      revenue: 131,
      transfer: 4,
      refund: 6,
      actual: 129,
      cost: 5,
      ad: 3,
      profit: 121,
      share: 15,
      pay: 8,
      after: 113,
      delta: null,
      byStore: { a: { actual: 29, profit: 21 }, b: { actual: 100 } },
    });
    expect(rows[1]).toMatchObject({ key: second, delta: -43 });
    expect(total).toMatchObject({ count: 4, actual: 207, profit: 199, after: 183 });
  });

  it("作废和未录以每店每天一笔计算，缺账时只展示有效已录小计", () => {
    const { rows, total, pending } = buildLedgerReport({
      ...base,
      dates: [first, second, today, "2026-12-04"],
      ids: ["a", "b"],
      items: [
        ledger,
        { ...entry("b", first, 150), voided: true },
        entry("a", today, 14),
        entry("b", today, 40),
      ],
      missingDays: [
        gap("b", first, true),
        gap("a", second),
        gap("b", second),
        gap("c", second),
        gap("b", "2026-12-04"),
      ],
    });
    expect(pending).toEqual([
      { shopId: "b", date: first, voided: true },
      { shopId: "a", date: second, voided: false },
      { shopId: "b", date: second, voided: false },
    ]);
    expect(rows[0]).toMatchObject({
      actual: null,
      profit: null,
      pay: 8,
      after: null,
      filled: { actual: 29, profit: 29 },
      gapLabel: "待补录 1 笔，含作废 1 笔",
      byStore: { a: { actual: 29 }, b: { actual: null, voids: 1 } },
    });
    expect(rows[1]).toMatchObject({ filled: { actual: null, cost: null }, gapLabel: "待补录 2 笔" });
    expect(rows[2]).toMatchObject({ actual: 54, profit: 54, delta: null });
    expect(total).toMatchObject({
      missing: 3,
      voids: 1,
      count: 3,
      actual: null,
      profit: null,
      filled: { actual: 83, profit: 83 },
      byStore: { a: { missing: 1, filled: { actual: 43 } }, b: { missing: 2, filled: { actual: 40 } } },
    });
  });

  it("单店保留零收入、负利润和工资待核对，并区分缺账与作废", () => {
    const { rows } = buildLedgerReport({
      ...base,
      dates: [first, second, today],
      wages: () => null,
      items: [{ ...entry("a", first, 0), adSpendCents: 7, ledgerProfitCents: -7 }],
      missingDays: [gap("a", second), gap("a", today, true)],
    });
    expect(rows[0]).toMatchObject({ actual: 0, profit: -7, pay: null, after: null, missing: 0 });
    expect(rows[1].gapLabel).toBe("待补录");
    expect(rows[2].gapLabel).toBe("已作废");
  });

  it("按月内自然周计入每日工资，月初月末不足七天的周不比较涨跌", () => {
    const dates = listDateRangeYmd("2026-11-01", "2026-11-17");
    const wages = vi.fn((_id: string, day: string) => (day === "2026-11-16" ? null : 1));
    const { rows, total } = buildLedgerReport({
      ...base,
      dates,
      grain: "week",
      wages,
      items: dates.map((date) => entry("a", date, date < "2026-11-09" ? 3 : 5)),
    });
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ key: "2026-11-01", title: "11/01 · 1 天", partial: true, pay: 1 });
    expect(rows[1]).toMatchObject({ title: "11/02 – 11/08", partial: false, pay: 7, after: 14, delta: null });
    expect(rows[2]).toMatchObject({ key: "2026-11-09", end: "2026-11-15", delta: 14 });
    expect(rows[3]).toMatchObject({ partial: true, subtitle: "仅 2 天", delta: null, pay: null, profit: 10 });
    expect(total).toMatchObject({ profit: 69, pay: null, after: null });
    expect(wages).toHaveBeenCalledTimes(dates.length);
  });

  it("按月取一次每家店的月工资，本月未结束时只显示截至今天的金额", () => {
    const dates = listDateRangeYmd("2026-10-01", "2026-12-31", 92);
    const wages = vi.fn((id: string, month: string) => (id === "a" && month === "2026-11" ? 6 : 1));
    const { rows, total } = buildLedgerReport({
      ...base,
      dates,
      grain: "month",
      wages,
      ids: ["a", "b"],
      items: dates.flatMap((day) => [entry("a", day, 10), entry("b", day, 11)]),
    });
    expect(wages).toHaveBeenCalledTimes(6);
    expect(rows[1]).toMatchObject({
      key: "2026-11",
      label: "11 月",
      title: "2026 年 11 月",
      count: 60,
      actual: 630,
      profit: 630,
      pay: 7,
      after: 623,
      delta: -21,
      partial: false,
    });
    expect(rows[2]).toMatchObject({ end: today, partial: true, profit: 63, pay: 2, delta: null });
    expect(total).toMatchObject({ count: 128, pay: 11, profit: 1344, after: 1333 });
  });

  it("空范围不合成零值，不输出有精度损失的金额", () => {
    for (const input of [{ dates: [] }, { ids: [] }, { dates: ["2026-12-04"] }]) {
      const { rows, total, pending } = buildLedgerReport({ ...base, ...input });
      expect(rows).toEqual([]);
      expect(pending).toEqual([]);
      expect(total).toMatchObject({ count: 0, actual: null, pay: null, filled: { actual: null } });
    }
    const { rows } = buildLedgerReport({
      ...base,
      ids: ["a", "b"],
      items: [ledger, entry("b", first, Number.MAX_SAFE_INTEGER)],
    });
    expect(rows[0]).toMatchObject({ count: 2, actual: null, profit: null, after: null });
  });
});

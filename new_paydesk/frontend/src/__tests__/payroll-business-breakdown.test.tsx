import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { resetAllCsrfTokens } from "@/api/client";
import type { PayrollWeekItem } from "@/api/m4";
import { commonRead, json, MANAGER, PAYROLL_MONDAY, users, weekItem, weekPayroll } from "@/test/m4Fixtures";

// 周一跨两店，周二只在乙店。分项由接口按班次合并，不能按门店数重复累计。
const monday = {
  ...weekItem(), hasSnapshot: true, latestRevision: 1, totalSnapshotCents: 85000, totalPreviewCents: 85000,
  shopAmounts: { a: 45000, b: 40000 }, performanceCents: 125000, adCents: 2500,
  breakdown: {
    commuteCents: 128041, refundCents: 2022, transferCents: 1563, commissionCents: 1418,
    depositCents: 3000, costCents: 900, afterSalesCents: 100, adCents: 2500,
  },
};
const second = weekItem(weekPayroll("tue", "2026-12-08"));
const tuesday = {
  ...second, shift: { ...second.shift, shopIds: ["b"], shopNames: ["乙店"] },
  totalPreviewCents: 31180, shopAmounts: { b: 31180 }, shopInputVersions: { b: 0 },
  performanceCents: 47400, adCents: 2000,
  breakdown: {
    commuteCents: 50700, refundCents: 2000, transferCents: 3000, commissionCents: 1000,
    depositCents: 4000, costCents: 800, afterSalesCents: 500, adCents: 2000,
  },
};

function mount(...items: PayrollWeekItem[]) {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-14T00:30:00+08:00"));
  window.history.replaceState({}, "", "/employer/payroll");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const { pathname: path } = new URL(String(input), "http://localhost");
    if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
    if (path === "/api/v1/auth/me") return json({ user: MANAGER, csrfToken: "payroll-csrf" });
    if (path === "/api/v1/payroll/week") return json({ weekStart: PAYROLL_MONDAY, items, history: [] });
    const common = commonRead(path);
    if (common) return common;
    throw Error(`缺少 mock ${path}`);
  });
  render(<App />);
}

afterEach(() => {
  cleanup();
  resetAllCsrfTokens();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

const button = (name: string) => screen.findByRole("button", { name }, { timeout: 4000 });
const sumRow = () => document.querySelector(".sumRow")!;
function amounts(row: Element) {
  return Object.fromEntries(Array.from(row.querySelectorAll<HTMLElement>("[data-amount]"),
    cell => [cell.dataset.amount, cell.textContent?.trim()]));
}

describe("工资核算 · 班次业务明细", () => {
  it("逐班显示六类业务，区分佣金与提成，跨店班次只累计一次", async () => {
    mount(monday, tuesday);
    const first = await button("员工甲 · 早班 2026-12-07");
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(amounts(first)).toMatchObject({
      commuteCents: "1,280.41", refundCents: "20.22", transferCents: "15.63", commissionCents: "14.18",
      depositCents: "30.00", costCents: "9.00", afterSalesCents: "1.00", adCents: "25.00",
      performanceCents: "1,250.00", grossCents: "875.00", amountCents: "850.00",
    });
    expect(amounts(sumRow())).toMatchObject({
      commuteCents: "1,787.41", refundCents: "40.22", transferCents: "45.63", commissionCents: "24.18",
      depositCents: "70.00", costCents: "17.00", afterSalesCents: "6.00", adCents: "45.00",
      performanceCents: "1,724.00", grossCents: "1,206.80", amountCents: "1,161.80",
    });
    expect(await button("员工甲")).toHaveTextContent("1,161.80");
    fireEvent.click(await button("班次金额说明"));
    expect(screen.getByRole("dialog", { name: "班次金额说明" })).toHaveTextContent("佣金指顾客用存款");
    fireEvent.click(await button("知道了"));
  });

  it("未核班次不显示旧快照或假零值，合计仅含可核算班次", async () => {
    const pending = {
      ...tuesday, reviewComplete: false, readyForSnapshot: false, hasSnapshot: true, stale: true,
      latestRevision: 2, totalSnapshotCents: 99900, totalPreviewCents: null, shopAmounts: { b: null },
      performanceCents: null, adCents: null, breakdown: null,
    };
    mount(monday, pending);
    const row = await button("员工甲 · 早班 2026-12-08");
    expect(row).toHaveTextContent("待核对");
    expect(amounts(row)).toMatchObject({ refundCents: "—", adCents: "—", grossCents: "—", amountCents: "—" });
    expect(sumRow()).toHaveTextContent("可核算小计");
    expect(amounts(sumRow())).toEqual(amounts(await button("员工甲 · 早班 2026-12-07")));
    expect(await button("员工甲")).not.toHaveTextContent("850.00");
    expect(screen.queryByRole("button", { name: "一键确认周工资" })).toBeNull();
  });

  it("切换员工后整周分项随之更新，零业绩扣投流可显示负工资", async () => {
    const loss = {
      ...tuesday, shift: { ...tuesday.shift, employeeId: users[1].id, employeeName: users[1].name },
      performanceCents: 0, adCents: 3000, totalPreviewCents: -3000, shopAmounts: { b: -3000 },
      breakdown: {
        commuteCents: 0, refundCents: 0, transferCents: 0, commissionCents: 0,
        depositCents: 0, costCents: 0, afterSalesCents: 0, adCents: 3000,
      },
    };
    mount(monday, loss);
    await button("员工甲 · 早班 2026-12-07");
    fireEvent.click(await button("员工乙"));
    const row = await button("员工乙 · 早班 2026-12-08");
    expect(amounts(row)).toMatchObject({ costCents: "0.00", adCents: "30.00", grossCents: "0.00", amountCents: "-30.00" });
    expect(row.querySelector('[data-amount="amountCents"]')).toHaveClass("negative");
    expect(amounts(sumRow())).toEqual(amounts(row));
    expect(screen.queryByRole("button", { name: "员工甲 · 早班 2026-12-07" })).toBeNull();
  });

  it("旧响应没有业务明细时，保留标准公式的业绩和投流，未知分类不补零", async () => {
    mount({ ...weekItem(), performanceCents: 200000, adCents: 4000 });
    const row = await button("员工甲 · 早班 2026-12-07");
    expect(amounts(row)).toMatchObject({
      commuteCents: "—", refundCents: "—", adCents: "40.00", performanceCents: "2,000.00",
      grossCents: "1,400.00", amountCents: "1,360.00",
    });
  });

  it("自定义公式保留已知分项和实际工资，不用工资加投流倒推提成", async () => {
    const custom = { ...tuesday, performanceCents: null, adCents: null, breakdown: { ...tuesday.breakdown, costCents: null } };
    mount(monday, custom);
    expect(amounts(await button("员工甲 · 早班 2026-12-08"))).toMatchObject({
      costCents: "—", adCents: "20.00", performanceCents: "—", grossCents: "—", amountCents: "311.80",
    });
    expect(amounts(sumRow())).toMatchObject({
      costCents: "—", adCents: "45.00", grossCents: "—", amountCents: "1,161.80",
    });
  });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { commonRead, json, MANAGER, queryWrapper } from "@/test/m4Fixtures";
import { preview, profit } from "@/test/m5Fixtures";
import { EmployerProfitReportsPage } from "@/pages/employer/EmployerProfitReportsPage";
import { projected, ratio } from "@/features/profit-reports/reportValues";

vi.mock("@/components/finance/FinanceChart", () => ({ FinanceChart: () => null }));
beforeEach(() => { setSessionUser(MANAGER); setSessionCsrfToken("test-profit-csrf"); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetAllCsrfTokens(); });

describe("利润报表", () => {
  it("零营收不算比率，缺失的净利润不参与试算，分币差额保留", () => {
    expect(ratio(1, 0)).toBe("—");
    expect(ratio(1, 3)).toBe("33.33%");
    expect(projected(null, 25, 11)).toBeNull();
    expect(projected(120, 25, 11)).toBe(134);
    expect(projected(Number.MAX_SAFE_INTEGER, 1, 0)).toBeNull();
  });

  it("班次从核算快照读取计薪投流及七项构成，历史对账区分原始行与合并排班", async () => {
    const result = {
      ...profit,
      shifts: [
        { key: "morning", label: "morning", shifts: 2, pending: 0, adCents: 102, totalCents: 100 },
        { key: "evening", label: "evening", shifts: 1, pending: 0, adCents: 200, totalCents: 50 },
      ],
      handoff: { commuteCents: 4000, refundCents: 200, transferCents: 100, commissionCents: 20,
        depositCents: 30, costCents: 400, afterSalesCents: 250 },
    };
    const months = [{ month: "2026-11", daily: 0, shifts: 9, schedules: 6, crossShopShifts: 2,
      adjustments: 2, expenses: 1, monthFees: 2, negativeWages: 3 }];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/api/v1/profit-reports") return json(result);
      if (path === "/api/v1/daily-ledgers") return json({ items: [], missingDays: [], warnings: [] });
      if (path === "/api/v1/month-fees") return json({ items: [], totalCents: 0 });
      if (path === "/api/v1/imports") return json({ items: [{ ...preview.batch, status: "committed" }] });
      if (path === "/api/v1/imports/batch-1/reconciliation")
        return json({ importId: "batch-1", status: "not_run", comparedShifts: 0, comparedEmployeeMonths: 0, comparedShopMonths: 0,
          differenceCount: 0, message: "尚未执行", months });
      const response = commonRead(path);
      if (response) return response;
      throw new Error(path);
    }));
    render(<EmployerProfitReportsPage />, { wrapper: queryWrapper().wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "班次分析" }));
    expect(screen.getByText("3 班")).toBeInTheDocument();
    expect(screen.getByText("¥3.02")).toBeInTheDocument();
    expect(screen.getByText("80.00%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "历史对账" }));
    const dialog = within(screen.getByRole("dialog", { name: "历史对账" }));
    expect(await dialog.findByText("2026-11")).toBeInTheDocument();
    expect(dialog.getByText(/合并后共 6 个排班/)).toHaveTextContent("2 个跨店班次");
    const cells = within(dialog.getByRole("table")).getAllByRole("cell").map(cell => cell.textContent);
    expect(cells).toEqual(["2026-11","—","9","6","2","2","1","2","3"]);
  });

  it("未核对工资不显示应发数额，试算历史抽成后确认才带版本写入", async () => {
    const writes: unknown[] = [];
    const fee = { shopId: "a", shopName: "甲店", month: "2026-12", amountCents: 100, version: 5, isHistorical: true, legacyLocked: true };
    const totals = { ...profit.totals, actualRevenueCents: 2000, recordedDays: 1, missingDays: 0, ledgerProfitCents: 1600, monthFeeCents: 100, netProfitCents: 1400 };
    const result = { ...profit, totals, shops: [{ ...totals, shopId: "a", shopName: "甲店", period: "2026-12" }],
      employees: [{ key: "e", label: "员工甲", shopNames: ["甲店", "乙店"], shifts: 1, pending: 1, commissionCents: 0, bonusCents: 0, deductionCents: 0, totalCents: null }] };
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/api/v1/profit-reports") return json(result);
      if (path === "/api/v1/daily-ledgers") return json({ items: [], missingDays: [], warnings: [] });
      if (path === "/api/v1/month-fees") return json({ items: [fee], totalCents: 100 });
      if (path === "/api/v1/audit-logs") return json({ items: [], nextCursor: null });
      if (path === "/api/v1/month-fees/a/2026-12" && init.method === "PUT") {
        writes.push(JSON.parse(String(init.body)));
        return json({ fee: { ...fee, amountCents: 103, version: 6 } });
      }
      const response = commonRead(path);
      if (response) return response;
      throw new Error(path);
    }));
    render(<EmployerProfitReportsPage />, { wrapper: queryWrapper().wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "工资排行" }));
    expect(screen.getByText("员工甲")).toBeInTheDocument();
    expect(screen.getByText("甲店、乙店")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByRole("cell", { name: "待核对" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "月度门店抽成" }));
    fireEvent.click(await screen.findByRole("button", { name: "修订历史抽成" }));
    fireEvent.change(screen.getByLabelText("抽成金额（元）"), { target: { value: "1.03" } });
    fireEvent.change(screen.getByLabelText("修改原因（必填）"), { target: { value: "重新核对" } });
    expect(screen.getByText("¥14 → ¥13.97")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存抽成" }));
    expect(writes).toHaveLength(0);
    fireEvent.click(within(screen.getByRole("alertdialog", { name: "确认修订历史抽成" })).getByText("确认执行"));
    await waitFor(() => expect(writes).toEqual([{ amountCents: 103, reason: "重新核对", version: 5 }]));
  });
});

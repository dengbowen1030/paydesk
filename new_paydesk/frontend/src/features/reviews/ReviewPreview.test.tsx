import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { m4Api, type M4Schemas, type ReviewDetail } from "@/api/m4";
import { formula, formulas, payroll, queryWrapper, review } from "@/test/m4Fixtures";
import { ReviewPreview } from "./ReviewPreview";

const standard = "ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)";
const custom = { ...formula, id: "custom", name: "门店公式", expr: "上下班 * 提成比例" };

function entry(type: M4Schemas["BusinessType"], amountCents: number, patch = {}) {
  return {
    type,
    amountCents,
    targetShiftId: "shift-a",
    shopId: "a",
    checkedStatus: "confirmed",
    ...patch,
  } as M4Schemas["ReviewBusinessItem"];
}

function Harness({ data, shop = 0, end = "600" }: { data: ReviewDetail; shop?: number; end?: string }) {
  const [formulaChoices, setFormulaChoices] = useState<Record<string, string>>({});
  const draft = {
    start: "100",
    end,
    startShipped: "",
    startTraded: "",
    startExtra: "",
    startExtraItems: [],
    endExtraItems: [],
    endShipped: "",
    endTraded: "",
    endExtra: "",
    reason: "",
    version: 0,
    proofVersions: { start: 1, end: 1 },
  };
  const d = {
    shiftId: data.shift.id,
    detail: { data },
    formulaChoices,
    setFormulaChoices,
    drafts: { a: draft, b: { ...draft, end: "500" } },
  };
  return (
    <ReviewPreview d={d} shop={data.shops[shop]} disabled={false}>
      <button>确认通过</button>
    </ReviewPreview>
  );
}

beforeEach(() => {
  const settings = payroll();
  settings.shops.forEach((unit) => {
    unit.formulaExpr = standard;
  });
  settings.shops[1].rateBp = 6500;
  vi.spyOn(m4Api, "formulas").mockResolvedValue({
    ...formulas,
    items: [{ ...formula, expr: standard }, custom],
  });
  vi.spyOn(m4Api, "payroll").mockResolvedValue(settings);
  vi.spyOn(m4Api, "evaluate").mockImplementation(async ({ expr, variables }) => ({
    valid: true,
    roundingMode: "ROUND_HALF_UP",
    normalizedVariables: {},
    unroundedYuan: "0",
    amountCents: expr === custom.expr ? 35000 : variables?.rateBp === 6500 ? 24000 : 33000,
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const shiftAmount = () => screen.getByText("本班次预计工资").closest(".estimate")!.querySelector("strong")!;

it("只按本班各店已确认的六类归属业务试算，不能将其他班的未审业务算入或阻塞本班", async () => {
  const data = review();
  data.businessEntries = [
    entry("refund", 100),
    entry("transfer", 200),
    entry("usedDeposit", 300, { sourceShiftId: "other" }),
    entry("deposit", 140),
    entry("cost", 80),
    entry("afterSales", 180),
    entry("refund", 3500, { targetShiftId: "other", checkedStatus: "pending" }),
  ];
  const { rerender } = render(<Harness data={data} />, { wrapper: queryWrapper().wrapper });
  await waitFor(() => expect(shiftAmount()).toHaveTextContent("¥570.00"));
  expect(m4Api.evaluate).toHaveBeenCalledWith({
    expr: standard,
    roundingMode: "ROUND_HALF_UP",
    variables: {
      commuteCents: 50000,
      rateBp: 7000,
      adSpendCents: 2000,
      refundCents: 100,
      transferCents: 200,
      commissionCents: 300,
      depositCents: 140,
      costCents: 80,
      afterSalesCents: 180,
    },
  });
  expect(m4Api.evaluate).toHaveBeenCalledWith(
    expect.objectContaining({
      variables: expect.objectContaining({
        commuteCents: 40000,
        rateBp: 6500,
        refundCents: 0,
        commissionCents: 0,
      }),
    }),
  );
  rerender(<Harness data={data} end="" />);
  expect(shiftAmount()).toHaveTextContent("—");
});

it("其他门店有待核业务时隐藏班次合计，仍显示本店试算，全部确认后合计", async () => {
  const data = review();
  data.businessEntries = [entry("cost", 100, { shopId: "b", checkedStatus: "pending" })];
  const { rerender } = render(<Harness data={data} />, { wrapper: queryWrapper().wrapper });
  expect(await screen.findByText("¥330.00")).toBeVisible();
  expect(shiftAmount()).toHaveTextContent("—");
  expect(m4Api.evaluate).toHaveBeenCalledTimes(1);
  rerender(<Harness data={{ ...data, businessEntries: [entry("cost", 100, { shopId: "b" })] }} />);
  await waitFor(() => expect(shiftAmount()).toHaveTextContent("¥570.00"));
});

it("切换公式只影响当前门店的试算，跨店切换保留选择，公式明细与合计一致", async () => {
  const data = review();
  const save = vi.spyOn(m4Api, "saveInputs");
  const { rerender } = render(<Harness data={data} />, { wrapper: queryWrapper().wrapper });
  await waitFor(() => expect(shiftAmount()).toHaveTextContent("¥570.00"));
  const select = screen.getByRole("combobox", { name: "试算公式" });
  fireEvent.change(select, { target: { value: custom.id } });
  expect(shiftAmount()).toHaveTextContent("—");
  await waitFor(() => expect(shiftAmount()).toHaveTextContent("¥590.00"));
  rerender(<Harness data={data} shop={1} />);
  expect(select).toHaveValue(formula.id);
  rerender(<Harness data={data} />);
  expect(select).toHaveValue(custom.id);
  fireEvent.click(screen.getByRole("button", { name: "查看计算公式" }));
  const modal = within(screen.getByRole("dialog"));
  expect(modal.getByText(custom.expr)).toBeVisible();
  expect(modal.getByText("¥590.00")).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});

it("单店使用该班冻结的公式和参数，缺失门店或归属异常时不保留旧合计", async () => {
  const data = review();
  data.shops = data.shops.slice(0, 1);
  data.shift.shopIds = ["a"];
  data.shift.shopNames = ["甲店"];
  const frozen = payroll();
  frozen.shift = data.shift;
  frozen.shops = [
    {
      ...frozen.shops[0],
      formulaExpr: "上下班 * 0.66",
      formulaSource: "frozen_snapshot",
      rateBp: 6600,
      adCents: 0,
    },
  ];
  vi.mocked(m4Api.payroll).mockResolvedValue(frozen);
  const { rerender } = render(<Harness data={data} />, { wrapper: queryWrapper().wrapper });
  await waitFor(() => expect(shiftAmount()).toHaveTextContent("¥330.00"));
  expect(m4Api.evaluate).toHaveBeenCalledWith(
    expect.objectContaining({
      expr: "上下班 * 0.66",
      variables: expect.objectContaining({ rateBp: 6600, adSpendCents: 0 }),
    }),
  );
  rerender(<Harness data={{ ...data, businessEntries: [entry("transfer", 100, { shopId: "b" })] }} />);
  expect(shiftAmount()).toHaveTextContent("—");
  rerender(<Harness data={review()} />);
  expect(shiftAmount()).toHaveTextContent("—");
});

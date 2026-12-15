import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import type { Ledger, M5 } from "@/api/m5";
import { monthNames, monthRange } from "@/features/finance/shared";
import { listDateRangeYmd } from "@/lib/format";
import { EmployerDailyLedgersPage } from "@/pages/employer/EmployerDailyLedgersPage";
import { commonRead, json, MANAGER, queryWrapper, shops, TODAY } from "@/test/m4Fixtures";
import { ledger, profit } from "@/test/m5Fixtures";

const stores = [...shops, { ...shops[0], id: "c", name: "丙店" }];
const first = "2026-12-01";

// 甲、乙、丙各日营收分别为 100.01、200.02、300.03 元。今天甲店缺账，丙店已作废。
function ledgerPage() {
  const writes: M5["CreateDailyLedgerRequest"][] = [];
  let saved: Ledger | undefined;
  setSessionUser(MANAGER);
  setSessionCsrfToken("ledger-test");
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const { pathname: path, searchParams: query } = new URL(input, "http://localhost");
      if (path === "/api/v1/shops") return json({ role: "manager", items: stores });
      if (path === "/api/v1/schedules") return json({ role: "manager", items: [] });
      if (path === "/api/v1/profit-reports") {
        const month = query.get("month");
        const periods = month ? listDateRangeYmd(month + "-01", monthRange(month).dateTo) : monthNames(2026);
        return json({
          ...profit,
          month,
          shopId: query.get("shopId"),
          warnings: [],
          periods: periods.map((period) => ({ ...profit.totals, period, wagesCents: 240 })),
        });
      }
      if (path === "/api/v1/daily-ledgers" && init?.method === "POST") {
        const body: M5["CreateDailyLedgerRequest"] = JSON.parse(String(init.body));
        writes.push(body);
        const actual = body.revenueCents + 907 - 101;
        saved = {
          ...ledger,
          ...body,
          id: "new-a",
          linkedBusiness: !!body.linkedBusiness,
          transferCents: 907,
          refundCents: 101,
          costCents: 54,
          referenceTransferCents: 907,
          referenceRefundCents: 101,
          referenceCostCents: 54,
          actualRevenueCents: actual,
          grossProfitCents: actual - 54,
          ledgerProfitCents: actual - 54 - body.adSpendCents,
        };
        return json({ ledger: saved });
      }
      if (path === "/api/v1/daily-ledgers") {
        const items: Ledger[] = [];
        const missingDays: M5["MissingLedgerDay"][] = [];
        const dates = listDateRangeYmd(query.get("dateFrom")!, query.get("dateTo")!, 366);
        for (const date of dates) {
          stores.forEach(({ id: shopId, name: shopName }, index) => {
            if (query.has("shopId") && query.get("shopId") !== shopId) return;
            if (date === TODAY && shopId === "a" && saved) {
              items.push(saved);
              return;
            }
            const voided = date === TODAY && shopId === "c";
            if (voided || (date === TODAY && shopId === "a")) {
              missingDays.push({
                shopId,
                shopName,
                date,
                state: voided ? "voided" : "not_recorded",
                referenceCostCents: 54,
                referenceTransferCents: 907,
                referenceRefundCents: 101,
              });
              if (!voided || query.get("includeVoided") !== "true") return;
            }
            const cents = (index + 1) * 10001;
            items.push({
              ...ledger,
              id: shopId + date,
              shopId,
              shopName,
              date,
              voided,
              revenueCents: cents,
              actualRevenueCents: cents,
              costCents: 1005,
              adSpendCents: 502,
              grossProfitCents: cents - 1005,
              ledgerProfitCents: cents - 1507,
            });
          });
        }
        return json({ items, missingDays, warnings: [] });
      }
      const response = commonRead(path);
      if (response) return response;
      throw new Error("未知请求 " + path);
    }),
  );
  render(<EmployerDailyLedgersPage />, queryWrapper());
  return writes;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAllCsrfTokens();
});

const overview = () => screen.getByRole("region", { name: "经营概览" });
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const checkbox = (name: string) => screen.getByRole("checkbox", { name });
const dateButton = (date: string) =>
  document.querySelector<HTMLButtonElement>('button[data-date="' + date + '"]')!;

async function openBook() {
  const writes = ledgerPage();
  await waitFor(() => expect(overview()).toHaveTextContent("¥1,400.14"));
  return writes;
}

async function openMissingDay() {
  const writes = await openBook();
  click("切换门店");
  click("仅选甲店");
  click("应用选择");
  const input = await screen.findByLabelText("闲鱼流水（元）");
  expect(input).toHaveValue("");
  return { input, writes };
}

describe("经营流水", () => {
  it("悬停和方向键只预览，缺账不显示合计，确认才切换到对应日期", async () => {
    await openBook();
    click("趋势");
    const point = screen.getByRole("button", { name: /12 月 2 日，实际营收/ });
    fireEvent.pointerEnter(point, { pointerType: "mouse" });
    const tip = screen.getByRole("tooltip");
    expect(tip).toHaveTextContent("¥600.06");
    expect(tip).toHaveTextContent("较前一日");
    expect(point).toHaveAttribute("aria-pressed", "false");
    fireEvent.pointerLeave(point);
    expect(screen.queryByRole("tooltip")).toBeNull();
    const gap = screen.getByRole("button", { name: /12 月 3 日，待补录 2 笔/ });
    fireEvent.pointerEnter(gap, { pointerType: "mouse" });
    expect(screen.getByRole("tooltip")).toHaveTextContent("待补录 2 笔");
    expect(screen.getByRole("tooltip")).not.toHaveTextContent("¥");
    fireEvent.keyDown(gap, { key: "ArrowLeft" });
    expect(point).toHaveFocus();
    expect(gap).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(point, { key: "Enter" });
    expect(point).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("complementary", { name: "流水详情" })).toHaveTextContent("12 月 2 日");
  });

  it("默认汇总全部门店，支持取消、空选拦截、任意组合、仅此店和全选", async () => {
    await openBook();
    expect(button("切换门店")).toHaveTextContent("全部门店");
    expect(overview()).toHaveTextContent("¥1,294.65");
    expect(overview()).toHaveTextContent("待补录 2 笔");
    expect(dateButton(TODAY)).toHaveTextContent("待补 2 笔");
    expect(dateButton(first)).toHaveTextContent("600.06");
    await waitFor(() => expect(dateButton(first)).toHaveTextContent("547.65"));

    click("切换门店");
    fireEvent.click(checkbox("乙店"));
    click("取消");
    expect(overview()).toHaveTextContent("¥1,400.14");
    click("切换门店");
    expect(checkbox("乙店")).toBeChecked();
    fireEvent.click(checkbox("全部门店"));
    expect(button("应用选择")).toBeDisabled();
    fireEvent.click(checkbox("甲店"));
    fireEvent.click(checkbox("丙店"));
    expect(within(screen.getByRole("dialog")).getByText("¥800.08")).toBeVisible();
    click("应用选择");
    expect(button("切换门店")).toHaveTextContent("已选 2 家门店");
    expect(overview()).toHaveTextContent("¥800.08");
    expect(dateButton(first)).toHaveTextContent("400.04");
    click("切换门店");
    click("仅选乙店");
    click("应用选择");
    expect(button("切换门店")).toHaveTextContent("乙店");
    expect(overview()).toHaveTextContent("¥600.06");
    expect(overview()).toHaveTextContent("流水已齐");
    click("切换门店");
    fireEvent.click(checkbox("全部门店"));
    click("应用选择");
    expect(overview()).toHaveTextContent("¥1,400.14");
  });

  it("切换月、周、日趋势时保持选店范围，点月份可切回对应月内的周和日期", async () => {
    await openBook();
    click("切换门店");
    fireEvent.click(checkbox("乙店"));
    click("应用选择");
    click("趋势");
    expect(button("按日")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /12 月 3 日，待补录 2 笔/ })).toBeVisible();
    click("按月");
    const november = await screen.findByRole("button", { name: /2026 年 11 月，实际营收 ¥12,001.20/ });
    fireEvent.click(november);
    expect(button("按月")).toHaveAttribute("aria-pressed", "true");
    click("按周");
    const week = await screen.findByRole("button", { name: /11\/02 – 11\/08，实际营收 ¥2,800.28/ });
    fireEvent.click(week);
    expect(button("按周")).toHaveAttribute("aria-pressed", "true");
    click("按日");
    expect(await screen.findByRole("button", { name: /11 月 2 日，实际营收 ¥400.04/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    click("明细");
    expect(dateButton("2026-11-02")).toHaveAttribute("aria-pressed", "true");
    expect(button("切换门店")).toHaveTextContent("已选 2 家门店");
  });

  it("离开补录表单前可继续填写，确认放弃后才切换日期", async () => {
    const { input, writes } = await openMissingDay();
    fireEvent.change(input, { target: { value: "123.45" } });
    fireEvent.click(dateButton(first));
    click("继续填写");
    expect(input).toHaveValue("123.45");
    expect(dateButton(TODAY)).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(dateButton(first));
    click("放弃修改");
    expect(dateButton(first)).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("button", { name: "编辑流水" })).toBeVisible();
    fireEvent.click(dateButton(TODAY));
    expect(await screen.findByLabelText("闲鱼流水（元）")).toHaveValue("");
    expect(writes).toHaveLength(0);
  });

  it("待补录按门店区分作废和未录，查看单店后可返回原来的组合", async () => {
    await openBook();
    click("切换门店");
    fireEvent.click(checkbox("乙店"));
    click("应用选择");
    click("待补录 2 笔");
    const queue = within(screen.getByRole("dialog", { name: "待补录流水" }));
    expect(queue.getByRole("button", { name: /去补录/ })).toBeVisible();
    fireEvent.click(queue.getByRole("button", { name: /恢复流水/ }));
    expect(button("切换门店")).toHaveTextContent("丙店");
    expect(button("恢复流水")).toBeVisible();
    expect(screen.queryByLabelText("闲鱼流水（元）")).not.toBeInTheDocument();
    click("返回已选 2 家门店");
    expect(overview()).toHaveTextContent("¥800.08");
    expect(button("切换门店")).toHaveTextContent("已选 2 家门店");
  });

  it("补录只提交具体门店与营业日，按已核业务预览，保存后更新汇总", async () => {
    const { input, writes } = await openMissingDay();
    fireEvent.change(input, { target: { value: "123.45" } });
    fireEvent.change(screen.getByLabelText("投流（元）"), { target: { value: "1.75" } });
    fireEvent.change(screen.getByLabelText("操作原因"), { target: { value: "核实当日账目" } });
    expect(screen.getByText("¥131.51")).toBeVisible();
    expect(screen.getByText("¥129.22")).toBeVisible();
    click("保存流水");
    await waitFor(() => expect(overview()).toHaveTextContent("¥331.53"));
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      shopId: "a",
      date: TODAY,
      linkedBusiness: true,
      revenueCents: 12345,
      adSpendCents: 175,
      reason: "核实当日账目",
    });
    expect(overview()).toHaveTextContent("流水已齐");
  });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import type { Expense } from "@/api/m5";
import { EmployerExpensesPage } from "@/pages/employer/EmployerExpensesPage";
import { commonRead, json, MANAGER, NOW, queryWrapper, TODAY } from "@/test/m4Fixtures";

const expense: Expense = {
  id: "item-a", shopId: "a", shopName: "甲店", date: TODAY, nature: "expense", type: "设备维护",
  amountCents: 120001, note: "更换配件", version: 7, voided: false, isHistorical: false,
  legacyLocked: false, sourceRecordId: null, updatedAt: NOW,
};
beforeEach(() => {
  setSessionUser(MANAGER);
  setSessionCsrfToken("expense-csrf");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAllCsrfTokens();
});

function setup(item: Expense) {
  const writes: { method?: string; path: string; data: unknown }[] = [];
  const reads: string[] = [];
  let current = item;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/v1/expenses") {
      reads.push(url.search);
      const visible = !current.voided || url.searchParams.get("includeVoided") === "true";
      return json({ items: visible ? [current] : [], incomeCents: 0, expenseCents: current.voided ? 0 : current.amountCents });
    }
    if (url.pathname.startsWith("/api/v1/expenses/item-a")) {
      const data = JSON.parse(String(init.body));
      writes.push({ method: init.method, path: url.pathname, data });
      current = { ...current, ...data, version: current.version + 1, voided: url.pathname.endsWith("/void") };
      return json({ expense: current });
    }
    const common = commonRead(url.pathname);
    if (common) return common;
    throw new Error(url.pathname);
  }));
  render(<EmployerExpensesPage />, { wrapper: queryWrapper().wrapper });
  return { writes, reads };
}

describe("其他收支", () => {
  it("作废前必须填写原因，保留记录但不再计入汇总，已作废记录仅可看历史", async () => {
    const { writes, reads } = setup(expense);
    const table = await screen.findByRole("table", { name: "其他收支记录" });
    expect(within(table).getByText("− ¥ 1,200.01")).toBeInTheDocument();
    fireEvent.click(within(table).getByRole("button", { name: "作废" }));
    const confirm = within(screen.getByRole("alertdialog", { name: "作废收支记录" }));
    fireEvent.click(confirm.getByText("确认执行"));
    expect(writes).toHaveLength(0);
    fireEvent.change(confirm.getByLabelText("作废原因（必填）"), { target: { value: "误录冲销" } });
    fireEvent.click(confirm.getByText("确认执行"));
    expect(await screen.findByText("该范围暂无其他收支")).toBeInTheDocument();
    expect(writes).toEqual([{ method: "POST", path: "/api/v1/expenses/item-a/void", data: { version: 7, reason: "误录冲销" } }]);
    fireEvent.click(screen.getByRole("button", { name: "显示已作废" }));
    const history = await screen.findByRole("button", { name: "历史" });
    expect(reads.some(url => url.includes("includeVoided=true"))).toBe(true);
    expect(screen.getByText("更换配件 · 已作废")).toBeInTheDocument();
    expect(screen.getAllByText("¥ 0")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "编辑" })).not.toBeInTheDocument();
    fireEvent.click(history);
    expect(screen.getByRole("dialog", { name: "收支历史" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "作废收支" })).not.toBeInTheDocument();
  });

  it("修订历史收支需单独确认，提交原版本、原因和精确整数分", async () => {
    const { writes } = setup({ ...expense, isHistorical: true, legacyLocked: true, sourceRecordId: "source-a" });
    fireEvent.click(await screen.findByRole("button", { name: "修订历史" }));
    fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "2.03" } });
    fireEvent.change(screen.getByLabelText("操作原因（必填）"), { target: { value: "复核原始凭据" } });
    fireEvent.click(screen.getByRole("button", { name: "保存收支" }));
    const confirmation = screen.getByRole("alertdialog", { name: "确认修订历史收支" });
    expect(writes).toHaveLength(0);
    fireEvent.click(within(confirmation).getByText("确认执行"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({
      method: "PATCH", path: "/api/v1/expenses/item-a",
      data: { version: 7, amountCents: 203, reason: "复核原始凭据" },
    });
  });
});

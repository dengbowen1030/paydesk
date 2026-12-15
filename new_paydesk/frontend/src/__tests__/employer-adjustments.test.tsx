import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { resetAllCsrfTokens } from "@/api/client";
import type { Adjustment } from "@/api/m4";
import { commonRead, json, MANAGER, NOW, shops, TODAY, users } from "@/test/m4Fixtures";

const endpoint = "/api/v1/adjustments";
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const findButton = (name: string | RegExp) => screen.findByRole("button", { name }, { timeout: 4000 });
const summary = () => screen.getByRole("region", { name: "当月有效奖惩" });
const change = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

function record(id: string, cents: number, reason: string, employee = users[0], shop = shops[0]): Adjustment {
  return {
    id, employeeId: employee.id, employeeName: employee.name, empNameSnapshot: employee.name,
    shopId: shop.id, shopName: shop.name, date: TODAY, month: "2026-12", type: "临时奖惩",
    nature: cents < 0 ? "deduction" : "bonus", signedAmountCents: cents, amountCents: Math.abs(cents),
    note: "", actorName: MANAGER.name, version: 1, createdAt: NOW, updatedAt: NOW,
    canModify: true, isHistorical: false, legacyLocked: false, voided: false, voidedAt: null,
    history: [{ id: 1, action: "create", actorName: MANAGER.name, createdAt: NOW, reason, before: null,
      after: { amountCents: Math.abs(cents), signedAmountCents: cents, nature: cents < 0 ? "deduction" : "bonus" } }],
  };
}

const reward = record("reward", 12500, "本月全勤");
const deduction = record("deduction", -1525, "客诉扣款", users[0], shops[1]);
const coworker = record("coworker", 3025, "代班补贴", users[1]);
const duplicate = { ...record("duplicate", 9990, "重复录入"), voided: true, voidedAt: NOW, canModify: false };
const initial = [reward, deduction, coworker, duplicate];

beforeEach(() => {
  window.innerWidth = 1440;
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(NOW));
  window.history.replaceState({}, "", "/employer/adjustments");
  resetAllCsrfTokens();
});
afterEach(() => {
  cleanup();
  resetAllCsrfTokens();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

function setup(records = initial, responses: Adjustment[] = []) {
  let rows = records;
  const writes: { path: string; method?: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { pathname: path, searchParams: params } = new URL(String(input), "http://localhost");
    if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
    if (path === "/api/v1/auth/me") return json({ user: MANAGER, csrfToken: "adjustments" });
    if (path.startsWith(endpoint) && init.body) {
      const adjustment = responses[writes.length];
      writes.push({ path, method: init.method, body: JSON.parse(String(init.body)) });
      if (!adjustment) throw Error("意外的奖惩写入");
      rows = [adjustment, ...rows.filter(item => item.id !== adjustment.id)];
      return json({ adjustment }, path === endpoint ? 201 : 200);
    }
    if (path === endpoint) {
      const items = rows.filter(row =>
        row.month === params.get("month") &&
        (!params.has("shopId") || row.shopId === params.get("shopId")) &&
        (!params.has("employeeId") || row.employeeId === params.get("employeeId")) &&
        (!row.voided || params.get("includeVoided") === "true"));
      const active = items.filter(row => !row.voided);
      const sum = (kind: Adjustment["nature"]) =>
        active.reduce((n, row) => n + (row.nature === kind ? row.amountCents : 0), 0);
      const bonus = sum("bonus"), deductions = sum("deduction");
      return json({ items, summary: {
        activeBonusCents: bonus, activeDeductionCents: deductions, netAdjustmentCents: bonus - deductions,
        activeCount: active.length, voidedCount: items.length - active.length,
      } });
    }
    const common = commonRead(path);
    if (common) return common;
    throw Error("缺少 mock " + path);
  }));
  render(<App />);
  return writes;
}

describe("奖惩记录", () => {
  it("按员工、门店汇总并展开明细，作废记录可查但不计笔数和金额", async () => {
    setup();
    await findButton(/已作废/);
    expect(summary()).toHaveTextContent("+¥140.00");
    expect(summary()).toHaveTextContent("¥155.25");
    expect(summary()).toHaveTextContent("¥15.25");
    fireEvent.click(button("按员工"));
    const employee = button(/员工甲.*2\s*笔/);
    expect(employee).toHaveTextContent("+¥109.75");
    fireEvent.click(employee);
    expect(button(/已作废/)).toHaveTextContent("99.90");
    expect(button(/客诉扣款/)).toHaveTextContent(/[-−]¥15\.25/);
    expect(screen.queryByRole("button", { name: /代班补贴/ })).not.toBeInTheDocument();
    fireEvent.click(button("按门店"));
    expect(button(/甲店.*2\s*笔/)).toHaveTextContent("+¥155.25");
    fireEvent.click(button(/乙店.*1\s*笔/));
    expect(button(/客诉扣款/)).toBeVisible();
    fireEvent.click(button("明细"));
    const showVoided = screen.getByRole("checkbox", { name: "显示已作废" });
    expect(showVoided).toBeChecked();
    fireEvent.click(showVoided);
    await waitFor(() => {
      expect(summary()).toHaveTextContent("+¥140.00");
      expect(screen.queryByRole("button", { name: /已作废/ })).not.toBeInTheDocument();
    });
  });

  it("员工搜索与门店筛选可叠加，奖金、扣款快捷筛选只切换明细", async () => {
    setup();
    await findButton(/本月全勤/);
    fireEvent.click(button("全部员工"));
    change(screen.getByLabelText("搜索员工"), "员工甲");
    expect(screen.queryByRole("button", { name: "员工乙" })).not.toBeInTheDocument();
    fireEvent.click(button("员工甲"));
    await waitFor(() => expect(summary()).toHaveTextContent("+¥109.75"));
    expect(screen.queryByRole("button", { name: /代班补贴/ })).not.toBeInTheDocument();
    fireEvent.click(within(summary()).getByRole("button", { name: /扣款/ }));
    expect(button(/客诉扣款/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /本月全勤/ })).not.toBeInTheDocument();
    expect(summary()).toHaveTextContent("+¥109.75");
    fireEvent.click(button("只看扣款"));
    change(screen.getByLabelText("门店"), "a");
    await waitFor(() => expect(summary()).toHaveTextContent("+¥125.00"));
    expect(screen.queryByRole("button", { name: /客诉扣款/ })).not.toBeInTheDocument();
    expect(button(/本月全勤/)).toBeVisible();
  });

  it("筛选甲店后，新增扣款仍以员工全店净额预览，排除他人和作废记录", async () => {
    const added = record("new", -29, "调账复核");
    const writes = setup(initial, [added]);
    await findButton(/本月全勤/);
    change(screen.getByLabelText("门店"), "a");
    await waitFor(() => expect(summary()).toHaveTextContent("+¥155.25"));
    fireEvent.click(button("新增奖惩"));
    const dialog = await screen.findByRole("dialog", { name: "新增奖惩" });
    const form = within(dialog);
    expect(form.getByLabelText("归属日期")).toHaveValue(TODAY);
    expect(form.getByLabelText("归属门店")).toHaveValue("a");
    change(form.getByLabelText("归属员工"), users[0].id);
    change(form.getByLabelText("奖惩金额（元）"), "0.29");
    await waitFor(() => expect(dialog).toHaveTextContent(/109\.75.*→.*110\.04/));
    fireEvent.click(form.getByRole("button", { name: "扣款" }));
    expect(dialog).toHaveTextContent(/109\.75.*→.*109\.46/);
    change(form.getByLabelText("操作原因"), "调账复核");
    fireEvent.click(form.getByRole("button", { name: "保存奖惩" }));
    expect(await findButton(/调账复核/)).toHaveTextContent(/[-−]¥0\.29/);
    expect(writes).toEqual([{ path: endpoint, method: "POST", body: {
      shopId: "a", employeeId: "employee-a", date: TODAY, type: "临时奖惩", nature: "deduction",
      amountCents: 29, note: "", reason: "调账复核",
    } }]);
    expect(summary()).toHaveTextContent("+¥154.96");
  });

  it("编辑只计算新旧差额，作废须用最新版本并保留历史", async () => {
    const edited = { ...record("reward", 12125, "更正全勤金额"), version: 2 };
    edited.history[0] = { ...edited.history[0], id: 2, action: "update", before: reward.history[0].after };
    edited.history.push(...reward.history);
    const voided = { ...edited, version: 3, voided: true, canModify: false, voidedAt: NOW,
      history: [{ ...edited.history[0], id: 3, action: "void" as const, reason: "重复发放" }, ...edited.history] };
    const writes = setup([reward, deduction], [edited, voided]);
    fireEvent.click(await findButton(/本月全勤/));
    fireEvent.click(button("编辑"));
    const edit = await screen.findByRole("dialog", { name: "编辑奖惩" });
    change(within(edit).getByLabelText("奖惩金额（元）"), "121.25");
    await waitFor(() => expect(edit).toHaveTextContent(/109\.75.*→.*106\.00/));
    change(within(edit).getByLabelText("操作原因"), "更正全勤金额");
    fireEvent.click(button("保存修改"));
    const updated = await findButton(/更正全勤金额/);
    expect(writes).toMatchObject([{ path: endpoint + "/reward", method: "PATCH",
      body: { version: 1, amountCents: 12125, reason: "更正全勤金额" } }]);
    if (updated.getAttribute("aria-expanded") !== "true") fireEvent.click(updated);
    fireEvent.click(button("作废"));
    const cancel = await screen.findByRole("dialog", { name: "作废奖惩记录" });
    await waitFor(() => expect(cancel).toHaveTextContent(/106\.00.*→.*[-−]¥15\.25/));
    fireEvent.click(button("确认作废"));
    expect(writes).toHaveLength(1);
    change(within(cancel).getByLabelText("作废原因"), "重复发放");
    fireEvent.click(button("确认作废"));
    const archived = await findButton(/已作废/);
    expect(writes[1]).toEqual({ path: endpoint + "/reward/void", method: "POST", body: { version: 2, reason: "重复发放" } });
    expect(summary()).toHaveTextContent(/[-−]¥15\.25/);
    if (archived.getAttribute("aria-expanded") !== "true") fireEvent.click(archived);
    expect(screen.getByText("操作记录")).toBeVisible();
    expect(screen.getByText("本月全勤")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^(编辑|作废)$/ })).not.toBeInTheDocument();
  });

  it("后端标记不可修改的历史记录只展示详情和操作记录", async () => {
    setup([{ ...reward, isHistorical: true, legacyLocked: true, canModify: false }]);
    fireEvent.click(await findButton(/本月全勤/));
    expect(screen.getByText("操作记录")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^(编辑|修订历史|作废)$/ })).not.toBeInTheDocument();
  });

  it("可修订历史先校验金额和原因，返回修改保留输入，二次确认才提交", async () => {
    const historical = { ...reward, isHistorical: true, legacyLocked: true, version: 4 };
    const writes = setup([historical], [{ ...historical, version: 5, amountCents: 12529, signedAmountCents: 12529 }]);
    fireEvent.click(await findButton(/本月全勤/));
    fireEvent.click(button("修订历史"));
    const amount = screen.getByLabelText("奖惩金额（元）");
    change(amount, "125.291");
    fireEvent.click(button("下一步"));
    expect(screen.getByText(/金额须大于 0/)).toBeVisible();
    change(amount, "125.29");
    fireEvent.click(button("下一步"));
    expect(screen.getByText(/请填写操作原因/)).toBeVisible();
    change(screen.getByLabelText("操作原因"), "核对原始金额");
    fireEvent.click(button("下一步"));
    expect(screen.getByRole("dialog", { name: "确认修订历史奖惩" })).toHaveTextContent(/125\.00.*→.*125\.29/);
    fireEvent.click(button("返回修改"));
    expect(screen.getByLabelText("奖惩金额（元）")).toHaveValue("125.29");
    expect(screen.getByLabelText("操作原因")).toHaveValue("核对原始金额");
    fireEvent.click(button("下一步"));
    expect(writes).toHaveLength(0);
    fireEvent.click(button("确认修订"));
    await waitFor(() => expect(summary()).toHaveTextContent("+¥125.29"));
    expect(writes).toMatchObject([{ method: "PATCH", path: endpoint + "/reward",
      body: { amountCents: 12529, version: 4, reason: "核对原始金额" } }]);
  });

  it("跨月修改按目标月全部门店计算，不从目标月再次扣除原记录", async () => {
    const prior = { ...record("prior", 4000, "加班补贴", users[0], shops[1]), month: "2026-11", date: "2026-11-06" };
    setup([reward, prior]);
    fireEvent.click(await findButton(/本月全勤/));
    fireEvent.click(button("编辑"));
    const dialog = await screen.findByRole("dialog", { name: "编辑奖惩" });
    change(within(dialog).getByLabelText("归属日期"), "2026-11-30");
    await waitFor(() => expect(dialog).toHaveTextContent(/40\.00.*→.*165\.00/));
    expect(dialog).toHaveTextContent(/移除.*2026年12月.*125\.00/);
  });
});

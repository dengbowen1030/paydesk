import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { apiRequest, resetAllCsrfTokens } from "@/api/client";
import {
  commonRead, deferred, emptyAdjustments, formula, formulas, json, MANAGER, managerOverview, NOW,
  PAYROLL_MONDAY, payroll, review, statement, users, wage, weekConfirmation, weekItem, weekPayroll,
} from "@/test/m4Fixtures";
import type { M4Schemas } from "@/api/m4";

let currentUser = { ...MANAGER } as { id: string; name: string; role: "manager" | "employee"; status: "approved"; version: number; createdAt: string };
beforeEach(() => { resetAllCsrfTokens(); currentUser = { ...MANAGER }; window.innerWidth = 1440; });
afterEach(() => { cleanup(); resetAllCsrfTokens(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });
function install(route: string, handler: (path: string, init: RequestInit, params: URLSearchParams) => Response | Promise<Response> | undefined = () => undefined) {
  window.history.replaceState({}, "", route);
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { pathname: path, searchParams } = new URL(String(input), "http://localhost");
    const custom = handler(path, init, searchParams); if (custom) return custom;
    if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
    if (path === "/api/v1/auth/me") return json({ user: currentUser, csrfToken: `csrf-${currentUser.id}` });
    if (path.endsWith("/review")) return json(review());
    if (path.endsWith("/payroll")) return json(payroll());
    if (path.includes("/employees/")) return json(wage());
    if (path === "/api/v1/schedules") return json({ role: currentUser.role, items: [] });
    if (path === "/api/v1/grab-plans") return json({ role: currentUser.role, serverNowEpochMs: Date.parse(NOW), items: [] });
    if (path === "/api/v1/shift-changes") return json({ role: currentUser.role, items: [], colleagues: [], myEligibleShifts: [] });
    const common = commonRead(path); if (common) return common;
    throw Error(`缺少 mock ${init.method ?? "GET"} ${path}`);
  }));
}
function reviewEntry(change: Partial<M4Schemas["ReviewBusinessItem"]> = {}): M4Schemas["ReviewBusinessItem"] {
  const { shift } = review();
  return {
    id: "entry", attributionMode: "manual", sourceShiftId: shift.id, targetShiftId: shift.id,
    sourceShift: shift, targetShift: shift, shopId: "a", shopName: "甲店", submitterId: shift.employeeId,
    submitterName: shift.employeeName, type: "refund", typeLabel: "退款", formulaModule: "refund", amountCents: 29,
    occurredAt: NOW, fileIds: ["receipt"], note: "", firstSubmittedAt: NOW, editExpiresAt: NOW, updatedAt: NOW,
    version: 1, checkedStatus: "pending", canEdit: true, canWithdraw: false, history: [], reviewHistory: [], isAttributedToShift: true,
    ...change,
  };
}

describe("工资核算 · 按员工整周确认", () => {
  const weekStart = PAYROLL_MONDAY;
  const weekPath = "/api/v1/payroll/week";
  const confirmPath = weekPath + "/confirm";
  const button = (name: string | RegExp) => screen.getByRole("button", { name });
  const findButton = (name: string | RegExp) => screen.findByRole("button", { name }, { timeout: 4000 });

  beforeEach(() => {
    // 周一北京时间 00:30，UTC 仍是周日。
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-14T00:30:00+08:00"));
  });

  function secondShop(id: string, date: string, employee = users[0]): M4Schemas["PayrollWeekItem"] {
    const item = weekItem(weekPayroll(id, date));
    return {
      ...item, sourceHash: "source-hash-" + id, shopInputVersions: { b: 2 },
      shift: { ...item.shift, shopIds: ["b"], shopNames: ["乙店"], employeeId: employee.id, employeeName: employee.name },
      totalPreviewCents: 68000, shopAmounts: { b: 68000 }, performanceCents: 100000, adCents: 2000,
    };
  }

  it("门店仅筛选员工，跨店班次只算一次，整周重新确认携带有效和过期班次的原版本", async () => {
    const monday = { ...weekItem(), hasSnapshot: true, totalSnapshotCents: 136000, latestRevision: 1 };
    const tuesday = { ...secondShop("tue", "2026-12-08"), stale: true, hasSnapshot: true, latestRevision: 3, totalSnapshotCents: 70500 };
    const other = secondShop("wed", "2026-12-09", users[1]);
    const previous = weekConfirmation([monday, tuesday]);
    const updated = { ...tuesday, stale: false, latestRevision: 4, totalSnapshotCents: 68000 };
    const confirmed = weekConfirmation([monday, updated]);
    const reads: string[] = [], writes: unknown[] = [];
    install("/employer/payroll", (path, init, params) => {
      if (path === weekPath) {
        reads.push(params.toString());
        return json(writes.length
          ? { weekStart, items: [monday, updated, other], history: [confirmed, previous] }
          : { weekStart, items: [monday, tuesday, other], history: [previous] });
      }
      if (init.method === "POST") {
        writes.push({ path, body: JSON.parse(init.body as string) });
        return json(confirmed);
      }
    });
    render(<App />);
    fireEvent.click(await findButton("员工甲"));
    expect(button("员工乙")).toBeVisible();
    fireEvent.change(screen.getByRole("combobox", { name: "门店" }), { target: { value: "a" } });
    expect(screen.queryByRole("button", { name: "员工乙" })).not.toBeInTheDocument();
    expect(button("员工甲 · 早班 2026-12-08")).toBeVisible();
    expect(button("员工甲")).toHaveTextContent("2,040.00");
    expect(reads).toEqual(["weekStart=2026-12-07"]);
    fireEvent.click(button("重新确认周工资"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(writes).toEqual([{
      path: confirmPath,
      body: {
        weekStart, employeeId: "employee-a", reason: expect.stringMatching(/\S/),
        items: [
          { shiftId: "shift-a", sourceHash: monday.sourceHash, latestRevision: 1, shopInputVersions: { a: 0, b: 0 } },
          { shiftId: "tue", sourceHash: tuesday.sourceHash, latestRevision: 3, shopInputVersions: { b: 2 } },
        ],
      },
    }]));
    await waitFor(() => expect(button("员工甲")).toHaveTextContent("已确认"));
    fireEvent.click(button("确认记录"));
    const history = within(await screen.findByRole("dialog", { name: "周工资确认记录" }));
    expect(history.getByText("¥2,040.00")).toBeVisible();
    expect(history.getByText("¥2,065.00")).toBeVisible();
    expect(writes).toHaveLength(1);
  });

  it("甲店筛选下仍须核对乙店，按原班次进入店长核对并返回整周核算", async () => {
    const tuesday = secondShop("tue", "2026-12-08");
    const pending = {
      ...tuesday, reviewComplete: false, readyForSnapshot: false,
      issues: ["乙店：归属本店的分类业务尚未确认"], totalPreviewCents: null, shopAmounts: { b: null },
      performanceCents: null, adCents: null,
    };
    const target = review("tue");
    target.shift = tuesday.shift;
    target.shops = [{ ...target.shops[1], status: "checked", startCents: 0, endCents: 100000 }];
    const entry = reviewEntry({ shopId: "b", shopName: "乙店", sourceShift: target.shift, targetShift: target.shift,
      sourceShiftId: "tue", targetShiftId: "tue" });
    const detail = weekPayroll("tue", tuesday.shift.date);
    detail.shift = target.shift;
    detail.sourceHash = tuesday.sourceHash;
    detail.shops = [{ ...detail.shops[1], inputVersion: tuesday.shopInputVersions.b }];
    detail.totalPreviewCents = tuesday.totalPreviewCents;
    const writes: string[] = [];
    install("/employer/payroll", (path, init, params) => {
      if (path === weekPath) return json({ weekStart, items: [weekItem(), writes.length ? tuesday : pending], history: [] });
      if (path === "/api/v1/reviews/overview") {
        const date = params.get("date");
        return json({ date, items: date === target.shift.date ? [{ shift: target.shift, ready: !!writes.length }] : [] });
      }
      if (path === "/api/v1/shifts/tue/review") return json({ ...target, businessEntries: [entry] });
      if (path === "/api/v1/shifts/tue/payroll") return json(detail);
      if (path.endsWith("/evaluate")) return json({ valid: true, amountCents: 68000 });
      if (init.method === "POST") {
        writes.push(path);
        entry.checkedStatus = "confirmed";
        return json({ entry });
      }
    });
    render(<App />);
    await findButton("员工甲");
    fireEvent.change(screen.getByRole("combobox", { name: "门店" }), { target: { value: "a" } });
    expect(button("员工甲")).toHaveTextContent("待核对");
    expect(button("员工甲")).not.toHaveTextContent("1,360.00");
    expect(screen.queryByRole("button", { name: "一键确认周工资" })).not.toBeInTheDocument();
    fireEvent.click(button(/去核对/));
    await waitFor(() => expect(window.location.pathname).toBe("/employer/reviews"));
    expect(await screen.findByTitle("定位当前班次")).toHaveTextContent(/员工甲.*12\/08.*乙店/);
    expect(writes).toEqual([]);
    fireEvent.click(button("通过"));
    fireEvent.click(await findButton("前往工资核算"));
    expect(await findButton("员工甲 · 早班 2026-12-08")).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(button("一键确认周工资")).toBeEnabled());
    expect(writes).toEqual(["/api/v1/business-entries/entry/review"]);
  });

  it("班次默认收起，保存调整后用最新整周来源和各店版本直接确认", async () => {
    let current = weekPayroll();
    const inputs: M4Schemas["SavePayrollShopInputsRequest"][] = [], confirmations: unknown[] = [];
    install("/employer/payroll", (path, init) => {
      if (path.endsWith("/payroll")) return json(current);
      if (path === weekPath) {
        const items = [weekItem(current)];
        return json({ weekStart, items, history: current.hasSnapshot ? [weekConfirmation(items)] : [] });
      }
      if (path.endsWith("/inputs") && init.method === "PUT") {
        const body: M4Schemas["SavePayrollShopInputsRequest"] = JSON.parse(init.body as string);
        inputs.push(body);
        current = {
          ...current, sourceHash: "saved-source-hash-123456", totalPreviewCents: 140521,
          shops: current.shops.map(shop => {
            const input = body.items.find(item => item.shopId === shop.shopId)!;
            const amountCents = shop.shopId === "a" ? 72521 : 68000;
            return {
              ...shop, inputVersion: 1, rateBp: input.rateBp, adCents: input.adCents,
              previewCalculation: { ...shop.previewCalculation!, rateBp: input.rateBp, adCents: input.adCents, amountCents },
            };
          }),
        };
        return json(current);
      }
      if (path === confirmPath && init.method === "POST") {
        confirmations.push(JSON.parse(init.body as string));
        current = { ...current, hasSnapshot: true, latestRevision: 1, totalSnapshotCents: current.totalPreviewCents };
        return json(weekConfirmation([weekItem(current)]));
      }
    });
    render(<App />);
    const shift = await findButton("员工甲 · 早班 2026-12-07");
    expect(shift).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "调整参数" })).not.toBeInTheDocument();
    fireEvent.click(shift);
    fireEvent.click(await findButton("调整参数"));
    fireEvent.change(await screen.findByLabelText("甲店投流费（元）"), { target: { value: "0.29" } });
    fireEvent.change(screen.getByLabelText("甲店提成（%）"), { target: { value: "72.55" } });
    fireEvent.change(screen.getByLabelText("操作原因"), { target: { value: "调整甲店" } });
    expect(button("一键确认周工资")).toBeDisabled();
    fireEvent.click(button("保存并更新预览"));
    await waitFor(() => expect(button("员工甲")).toHaveTextContent("1,405.21"));
    expect(inputs).toHaveLength(1);
    expect(inputs[0].items[0]).toMatchObject({ shopId: "a", adCents: 29, rateBp: 7255, version: 0 });
    expect(confirmations).toHaveLength(0);
    await waitFor(() => expect(button("一键确认周工资")).toBeEnabled());
    fireEvent.click(button("一键确认周工资"));
    await waitFor(() => expect(button("员工甲")).toHaveTextContent("已确认"));
    expect(confirmations).toMatchObject([{ weekStart, employeeId: "employee-a", items: [{
      shiftId: "shift-a", sourceHash: "saved-source-hash-123456", latestRevision: 0, shopInputVersions: { a: 1, b: 1 },
    }] }]);
  });

  it("默认显示上一个完整周，可按员工搜索、切换周表与待处理，并跳转周次", async () => {
    const reads: string[] = [];
    install("/employer/payroll", (path, _init, params) => {
      if (path !== weekPath) return;
      const start = params.get("weekStart")!;
      reads.push(start);
      const items = start === weekStart ? [weekItem(), secondShop("wed", "2026-12-09", users[1])] : [];
      return json({ weekStart: start, items, history: [] });
    });
    render(<App />);
    fireEvent.click(await findButton("员工甲"));
    expect(reads[0]).toBe("2026-12-07");
    fireEvent.click(button("下一位员工"));
    expect(button("员工乙 · 早班 2026-12-09")).toBeVisible();
    const search = screen.getByLabelText("搜索员工");
    fireEvent.change(search, { target: { value: "甲" } });
    expect(screen.queryByRole("button", { name: "员工乙" })).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(button("全员周表"));
    expect(screen.getByRole("table")).toHaveTextContent("员工乙");
    fireEvent.click(button("待处理"));
    expect(screen.getByText("待处理员工")).toBeVisible();
    fireEvent.click(button("上一周"));
    await waitFor(() => expect(reads.at(-1)).toBe("2026-11-30"));
    fireEvent.click(button("本周"));
    await waitFor(() => expect(reads.at(-1)).toBe("2026-12-14"));
  });

  it.each(["全员周表", "待处理"])("%s 只确认点击的员工，提交期间阻止重复操作", async view => {
    const other = secondShop("wed", "2026-12-09", users[1]);
    const done = { ...other, hasSnapshot: true, latestRevision: 1, totalSnapshotCents: 68000 };
    const log = weekConfirmation([done]), pending = deferred<Response>(), writes: unknown[] = [];
    let completed = false;
    install("/employer/payroll", (path, init) => {
      if (path === weekPath) return json({
        weekStart, items: [weekItem(), completed ? done : other], history: completed ? [log] : [],
      });
      if (path === confirmPath) {
        writes.push(JSON.parse(init.body as string));
        return pending.promise;
      }
    });
    render(<App />);
    fireEvent.click(await findButton("员工甲"));
    fireEvent.click(button(view));
    const confirm = screen.getByTitle(/^员工乙 · .*全部门店 1 班$/);
    fireEvent.click(confirm);
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(writes).toMatchObject([{ employeeId: "employee-b", items: [{ shiftId: "wed" }] }]);
    completed = true;
    await act(async () => pending.resolve(json(log)));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "确认周工资" })).toHaveLength(1));
    if (view === "全员周表") expect(button("已确认")).toBeVisible();
    else expect(screen.queryByRole("button", { name: "员工乙" })).not.toBeInTheDocument();
    expect(writes).toHaveLength(1);
  });
});

describe("M4 六页交互", () => {
  it("换号调薪按原提交人显示双向金额，整笔通过或撤销并同步核对状态", async () => {
    let entry = reviewEntry({
      type: "salaryTransfer", typeLabel: "换号调薪",
      salaryPeer: { employeeId: "employee-b", employeeName: "员工乙" },
      amountCents: 1300, salaryDirection: "senderMinus", attributionMode: "employee",
    });
    const writes: unknown[] = [];
    install("/employer/reviews", (path, init) => {
      if (path === "/api/v1/business-entries/entry/review") {
        const body = JSON.parse(init.body as string);
        writes.push(body);
        entry = { ...entry, version: entry.version + 1,
          checkedStatus: body.action === "confirm" ? "confirmed" : "pending" };
        return json({ entry });
      }
      if (path.endsWith("/review")) return json({ ...review(), businessEntries: [entry] });
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "整笔通过" }, { timeout: 4000 }));
    const dialog = screen.getByRole("dialog", { name: "核对双方工资" });
    expect(dialog).toHaveTextContent(/员工甲.*[-−]¥13.00.*员工乙.*\+¥13.00/);
    expect(writes).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "确认通过" }));
    fireEvent.click(await screen.findByRole("button", { name: "撤销核对" }));
    expect(screen.getByRole("button", { name: "确认撤销" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("撤销原因"), { target: { value: "方向录反" } });
    fireEvent.click(screen.getByRole("button", { name: "确认撤销" }));
    expect(await screen.findByRole("button", { name: "整笔通过" })).toBeVisible();
    expect(writes).toMatchObject([{ action: "confirm", version: 1 }, { action: "reset", version: 2, reason: "方向录反" }]);
  });
  it("退回业务直接记入历史，可从当前版本撤销且不需要填写原因", async () => {
    let entry = reviewEntry();
    const writes: unknown[] = [];
    install("/employer/reviews", (path, init) => {
      if (path === "/api/v1/business-entries/entry/review") {
        const body = JSON.parse(init.body as string);
        writes.push(body);
        entry = { ...entry, version: entry.version + 1, rejectionReason: body.action==="reject"?body.reason:null, rejectedAt: body.action==="reject"?NOW:null,
          reviewHistory:[{ id:entry.version+1, actorName:MANAGER.name, createdAt:NOW, reason:body.reason, before:null,after:{action:body.action,version:entry.version+1,amountCents:entry.amountCents}},...entry.reviewHistory] };
        return json({ entry });
      }
      if (path.endsWith("/review")) return json({ ...review(), businessEntries: [entry] });
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button",{name:"退回"}, {timeout:4000}));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(await screen.findByText("请核实金额、凭证和计薪归属后重新提交")).toBeVisible();
    expect(writes).toEqual([{action:"reject",version:1,reason:"请核实金额、凭证和计薪归属后重新提交"}]);
    expect(screen.queryByRole("button",{name:"通过"})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"核对记录"}));
    fireEvent.click(await screen.findByRole("button",{name:"撤回退款已退回"}));
    expect(await screen.findByRole("button",{name:"通过"})).toBeVisible();
    expect(writes[1]).toMatchObject({action:"reset",version:2});
  });
  it("历史合计不推断分项，试算只引用本店归属本班已审核业务", async () => {
    const current = review();
    current.shops[0] = { ...current.shops[0], startCents: 100, endCents: 200 };
    current.businessEntries = [
      reviewEntry({ checkedStatus: "confirmed" }),
      reviewEntry({ id: "other-target", targetShiftId: "shift-b", isAttributedToShift: false }),
      reviewEntry({ id: "other-shop", shopId: "b", checkedStatus: "confirmed", amountCents: 1200 }),
      reviewEntry({ id: "commission", type: "usedDeposit", checkedStatus: "confirmed", amountCents: 33 }),
    ];
    const trials: M4Schemas["EvaluateFormulaRequest"][] = [];
    install("/employer/reviews", (path, init) => {
      if (path.endsWith("/review")) return json(current);
      if (path.endsWith("/evaluate")) {
        trials.push(JSON.parse(init.body as string));
        return json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: "2.35", amountCents: 235 });
      }
    });
    render(<App />);
    expect(await screen.findByLabelText("上班发货金额（元）")).toHaveValue("");
    expect(screen.getByLabelText("上班交易金额（元）")).toHaveValue("");
    expect(await screen.findByText("¥2.35")).toBeVisible();
    expect(trials[0].variables).toMatchObject({ commuteCents: 100, refundCents: 29, commissionCents: 33, rateBp: 7000, adSpendCents: 2000 });
    fireEvent.change(screen.getByLabelText("上班发货金额（元）"), { target: { value: "3" } });
    expect(screen.queryByText("¥2.35")).not.toBeInTheDocument();
  });
  it("归档公式只能复制，保存新版本保留原版本引用", async () => {
    const writes: unknown[] = [];
    const archived = { ...formula, status: "archived", isDefault: false, id: "old", version: 2, name: "历史方案" };
    install("/employer/formulas", (path, init) => {
      if (path.endsWith("/evaluate")) return json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: "12", amountCents: 1200 });
      if (path !== "/api/v1/formulas") return;
      if (init.method !== "POST") return json({ ...formulas, items: [formula, archived] });
      writes.push(JSON.parse(init.body as string));
      return json({ formula: { ...formula, id: "new" }, defaultFormulaId: formula.id }, 201);
    });
    render(<App />);
    const archive = await screen.findByRole("button", { name: /已归档/ });
    expect(screen.queryByRole("button", { name: /历史方案/ })).not.toBeInTheDocument();
    fireEvent.click(archive);
    fireEvent.click(screen.getByRole("button", { name: /历史方案/ }));
    expect(screen.queryByRole("button", { name: /^(设为默认|归档)$/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "复制为新版本" }));
    expect(screen.getByLabelText("公式表达式")).toHaveValue(formula.expr);
    await waitFor(() => expect(screen.getByRole("button", { name: "保存新版本" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "保存新版本" }));
    const confirm = within(await screen.findByRole("dialog", { name: "保存新版本" }));
    expect(writes).toHaveLength(0);
    fireEvent.change(confirm.getByLabelText(/操作原因/), { target: { value: "复用此前口径" } });
    fireEvent.click(confirm.getByRole("button", { name: "保存新版本" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ parentFormulaId: "old", name: "历史方案 副本", setAsDefault: false, reason: "复用此前口径" });
  });
  it("年度工资按员工汇总所选年份各月应发，月度写操作仅在月度页显示", async () => {
    install("/employer/wages", (path, _init, params) => {
      if (path.includes("/employees/")) return json(wage());
      if (path !== "/api/v1/wages") return;
      const period = params.get("month")!;
      const overview = managerOverview();
      return json({ ...overview, month: period, items: overview.items.map(row => ({
        ...row, month: period, latestTotalCents: row.employeeId === "employee-a" ? 111 : 999999,
      })) });
    });
    render(<App />);
    fireEvent.change(await screen.findByLabelText("结算月份"), { target: { value: "2026-12" } });
    fireEvent.click(await screen.findByRole("button", { name: /员工甲 最新应发/ }));
    fireEvent.click(await screen.findByRole("button", { name: "年度工资" }));
    expect(await screen.findByText("¥1,012.21")).toBeVisible();
    expect(screen.queryByRole("button", { name: "刷新待公布单" })).not.toBeInTheDocument();
  });
  it("核对页金额持续输入不丢，提交精确分值与看到的图片版本", async () => {
    const writes: any[] = [];
    install("/employer/reviews", (_path, init) => { if (init.method === "PUT") { writes.push(JSON.parse(init.body as string)); return json(review()); } });
    render(<App />);
    const input = await screen.findByLabelText("上班发货金额（元）");
    fireEvent.change(input, { target: { value: "0.2" } }); fireEvent.change(input, { target: { value: "0.29" } });
    fireEvent.change(screen.getByLabelText("上班交易金额（元）"), { target: { value: "0.01" } });
    expect(input).toHaveValue("0.29");
    fireEvent.change(screen.getByLabelText("下班发货金额（元）"), { target: { value: "1000.01" } });
    fireEvent.change(screen.getByLabelText("下班交易金额（元）"), { target: { value: "0" } });
    expect(screen.queryByLabelText(/操作原因/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:/保存草稿/})).not.toBeInTheDocument();
    expect(screen.getAllByText("¥999.71").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "确认通过" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ action: "confirm", startCents: 30, startShippedCents: 29, startTradedCents: 1,
      endCents: 100001, endShippedCents: 100001, endTradedCents: 0, proofVersions: { start: 1, end: 1 }, version: 0 });
  });
  it("默认公式不能归档，新建公式试算为负时二次核对后保存", async () => {
    const saves: M4Schemas["CreateFormulaRequest"][] = [], evaluations: M4Schemas["EvaluateFormulaRequest"][] = [];
    install("/employer/formulas", (path, init) => {
      if (path.endsWith("/evaluate")) {
        const body = JSON.parse(init.body as string);
        evaluations.push(body);
        const amountCents = body.expr === "-1.13" ? -113 : 68000;
        return json({ valid: true, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: String(amountCents / 100), amountCents });
      }
      if (path === "/api/v1/formulas" && init.method === "POST") { saves.push(JSON.parse(init.body as string)); return json({ formula: { ...formula, id: "formula-2", version: 2 }, defaultFormulaId: formula.id }, 201); }
    });
    render(<App />);
    await screen.findByRole("button", { name: "复制为新版本" });
    expect(screen.queryByRole("button", { name: "归档" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "新建公式" }));
    fireEvent.change(screen.getByLabelText("公式名称"), { target: { value: "负数检查" } });
    fireEvent.change(screen.getByLabelText("公式表达式"), { target: { value: "-1.13" } });
    expect(await screen.findByText("结果为负工资，请检查公式和输入。")).toBeInTheDocument();
    expect(evaluations.at(-1)).toMatchObject({ expr: "-1.13", variables: { rateBp: 7000 } });
    fireEvent.click(screen.getByRole("button", { name: "保存新版本" }));
    const confirm = within(await screen.findByRole("dialog", { name: "保存新版本" }));
    expect(confirm.getByText(/试算工资为负/)).toBeVisible();
    fireEvent.change(confirm.getByLabelText(/操作原因/), { target: { value: "创建新版本" } });
    fireEvent.click(confirm.getByRole("checkbox", { name: /设为默认/ }));
    fireEvent.click(confirm.getByRole("button", { name: "保存新版本" }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ name: "负数检查", expr: "-1.13", parentFormulaId: null, reason: "创建新版本", setAsDefault: true });
  });
  it("奖惩月份列表支持跨年切换，新增时沿用所选月份", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-01-01T00:01:00+08:00"));
    const months: string[] = [];
    install("/employer/adjustments", (path, _init, params) => {
      if (path !== "/api/v1/adjustments") return;
      months.push(params.get("month")!);
      return json(emptyAdjustments);
    });
    render(<App />);
    const trigger = await screen.findByRole("button", { name: "选择月份" });
    await waitFor(() => expect(months[0]).toBe("2026-01"));
    fireEvent.click(trigger);
    const menu = within(await screen.findByRole("dialog", { name: "选择月份" }));
    expect(menu.getByRole("button", { name: /^1\s*月$/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(menu.getByRole("button", { name: "上一年" }));
    fireEvent.click(menu.getByRole("button", { name: /^1\s*月$/ }));
    await waitFor(() => expect(months).toContain("2025-01"));
    fireEvent.click(screen.getByRole("button", { name: "上个月" }));
    await waitFor(() => expect(months).toContain("2024-12"));
    expect(trigger).toHaveTextContent("2024年12月");
    fireEvent.click(trigger);
    fireEvent.change(await screen.findByLabelText("跳转到月份"), { target: { value: "2022-12" } });
    await waitFor(() => expect(months).toContain("2022-12"));
    fireEvent.click(screen.getByRole("button", { name: "新增奖惩" }));
    expect(await screen.findByLabelText("归属日期")).toHaveValue("2022-12-01");
  });
  it("奖惩页可新增，编辑选择器不允许选择店长或停用员工", async () => {
    const writes: M4Schemas["CreateAdjustmentRequest"][] = [];
    install("/employer/adjustments", (path, init) => {
      if (path === "/api/v1/users") return json({ items: [...users, MANAGER, { ...users[0], id: "disabled-user", name: "停用员工", status: "disabled" }] });
      if (path === "/api/v1/adjustments" && init.method === "POST") {
        const data = JSON.parse(init.body as string);
        writes.push(data);
        return json({ adjustment: {
          ...data, id: "adjustment-new", month: data.date.slice(0, 7), employeeName: "员工甲", empNameSnapshot: "员工甲",
          shopName: "甲店", signedAmountCents: data.amountCents, canModify: true, version: 1, history: [],
          isHistorical: false, legacyLocked: false, voided: false, voidedAt: null, actorName: MANAGER.name, createdAt: NOW, updatedAt: NOW,
        } }, 201);
      }
      if (path === "/api/v1/adjustments") return json(emptyAdjustments);
    });
    render(<App />); fireEvent.click(await screen.findByRole("button", { name: "新增奖惩" }));
    const form = within(await screen.findByRole("dialog", { name: "新增奖惩" }));
    expect(await form.findByRole("option", { name: "员工甲" })).toBeInTheDocument();
    expect(form.queryByRole("option", { name: MANAGER.name })).not.toBeInTheDocument();
    expect(form.queryByRole("option", { name: "停用员工" })).not.toBeInTheDocument();
    fireEvent.change(form.getByLabelText("归属门店"), { target: { value: "a" } });
    fireEvent.change(form.getByLabelText("归属员工"), { target: { value: "employee-a" } });
    fireEvent.change(form.getByLabelText("奖惩金额（元）"), { target: { value: "0.29" } });
    fireEvent.change(form.getByLabelText("操作原因"), { target: { value: "全勤加奖" } });
    const save = form.getByRole("button", { name: "保存奖惩" });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ amountCents: 29, employeeId: "employee-a", shopId: "a", nature: "bonus", reason: "全勤加奖" });
    expect(writes[0]).not.toHaveProperty("version");
  });
  it("店长工资页 stale 单禁止公布，仍可刷新待公布单", async () => {
    const stale = statement({ isStale: true, status: "stale" });
    install("/employer/wages", path => path.includes("/employees/") ? json(wage("employee-a", [stale])) : undefined);
    render(<App />); fireEvent.click(await screen.findByRole("button", { name: /员工甲 最新应发/ }));
    expect(await screen.findByRole("button", { name: "公布本单" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "刷新待公布单" })).toBeEnabled();
    expect(screen.getByText(/待公布单已过期，禁止公布/)).toBeInTheDocument();
  });
  it("员工工资只投影三项公开字段，即使响应混入额外敏感字段也不呈现", async () => {
    currentUser = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" };
    const paths: string[] = [];
    install("/employee/wages", path => { paths.push(path); if (path === "/api/v1/wages") return json({ role: "employee", items: [{ month: "2026-12", totalAmountCents: 100000, lastPublishedAt: NOW, formulaExpr: "秘密公式", rateBp: 7000, payments: [{ note: "秘密支付" }], adjustments: [{ note: "秘密奖惩" }] }] }); });
    render(<App />); expect((await screen.findAllByText("¥1,000.00"))[0]).toBeInTheDocument();
    expect(screen.queryByText(/秘密/)).not.toBeInTheDocument(); expect(paths.some(path => path.includes("/employees/") || path === "/api/v1/users")).toBe(false);
  });
  it("手机上可按员工和班次查看，按员工展示所有门店核对项，周表可收起", async () => {
    window.innerWidth=390;install("/employer/reviews");render(<App/>);
    fireEvent.click(await screen.findByRole("button",{name:"全部员工"}));
    const picker=screen.getByRole("dialog",{name:"按员工核对"});
    fireEvent.change(within(picker).getByRole("searchbox"),{target:{value:"员工甲"}});
    expect(within(picker).queryByText("员工乙")).not.toBeInTheDocument();
    fireEvent.click(within(picker).getByText("员工甲"));
    expect(document.querySelectorAll(".personalTask")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("选择班次"),{target:{value:"afternoon"}});
    expect(screen.getByText("未找到符合条件的班次")).toBeVisible();
    fireEvent.click(screen.getByText("查看整周"));
    fireEvent.click(screen.getByRole("button",{name:"收起周表"}));
    expect(screen.getByRole("button",{name:"展开周表"})).toHaveAttribute("aria-expanded","false");
  });
  it("同角色切号清空工资与旧请求，B 不会看到 A 的晚到工资", async () => {
    currentUser = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" };
    const late = deferred<Response>(); let reads = 0;
    install("/employee/wages", (path, init) => {
      if (path === "/api/v1/wages") { if (currentUser.id === "employee-a") return ++reads === 1 ? json({ role: "employee", items: [{ month: "2026-11", totalAmountCents: 123456, lastPublishedAt: NOW }] }) : late.promise; return json({ role: "employee", items: [{ month: "2026-12", totalAmountCents: 200000, lastPublishedAt: NOW }] }); }
      if (path === "/api/v1/auth/password" && init.method === "POST") return json({ error: { code: "CSRF_INVALID", message: "身份变化" } }, 403);
    });
    render(<App />); expect((await screen.findAllByText("¥1,234.56"))[0]).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "刷新工资" }));
    await waitFor(() => expect(reads).toBe(2));
    currentUser = { ...currentUser, id: "employee-b", name: "员工乙" };
    await act(async () => { await apiRequest("/api/v1/auth/password", { method: "POST", body: {} }).catch(() => {}); });
    expect((await screen.findAllByText("¥2,000.00"))[0]).toBeInTheDocument(); expect(screen.queryByText("¥1,234.56")).not.toBeInTheDocument();
    await act(async () => { late.resolve(json({ role: "employee", items: [{ month: "2026-10", totalAmountCents: 999999, lastPublishedAt: NOW }] })); });
    expect(screen.queryByText("¥9,999.99")).not.toBeInTheDocument(); expect(window.location.pathname).toBe("/employee/wages");
  });
  it("员工直访店长月结会重定向，不能发起店长工资接口", async () => {
    currentUser = { ...MANAGER, id: "employee-a", name: "员工甲", role: "employee" }; const wageRequests: string[] = [];
    install("/employer/wages", path => { if (path.includes("wages")) wageRequests.push(path); return undefined; });
    render(<App />); await waitFor(() => expect(window.location.pathname).toBe("/employee")); expect(wageRequests.every(path => path === "/api/v1/wages")).toBe(true);
  });
});

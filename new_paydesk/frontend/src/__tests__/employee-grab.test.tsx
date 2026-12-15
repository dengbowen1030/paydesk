import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EmployeeGrabCell, EmployeeGrabPlanItem, EmployeeGrabPlansResponse, ShiftKey } from "@/api/types";
import { EmployeeGrabPage } from "@/pages/employee/EmployeeGrabPage";
import { json, queryWrapper } from "@/test/m4Fixtures";

const saturday = "2027-01-02";
const sunday = "2027-01-03";
const monday = "2027-01-04";
const tuesday = "2027-01-05";
const names = { north: "北店", south: "南店", west: "西店" };

function cell(
  date: string,
  slot: ShiftKey,
  shopId: keyof typeof names,
  overrides: Partial<EmployeeGrabCell> = {},
): EmployeeGrabCell {
  return {
    date,
    slot,
    shopId,
    shopName: names[shopId],
    shopActive: true,
    capacity: 1,
    used: 0,
    remaining: 1,
    mine: false,
    ...overrides,
  };
}

const plan: EmployeeGrabPlanItem = {
  id: "cross-week",
  name: "跨周抢班",
  startDate: saturday,
  endDate: tuesday,
  version: 3,
  currentRound: 1,
  closed: false,
  myUsedByRound: [1, 0, 0],
  rounds: [
    { opens: "2026-12-29T09:00", closes: "2026-12-29T12:00", quota: 3 },
    { opens: "2026-12-29T13:00", closes: "2026-12-29T15:00", quota: 2 },
    { opens: "2026-12-29T16:00", closes: "2026-12-29T19:00", quota: 1 },
  ],
  cells: [
    cell(saturday, "morning", "north"),
    cell(saturday, "morning", "south"),
    cell(saturday, "morning", "west", { shopActive: false }),
    cell(saturday, "afternoon", "north"),
    cell(saturday, "afternoon", "south"),
    // 人工排班也会占用名额，抢班席位数仍是 0。
    cell(saturday, "evening", "north", { remaining: 0 }),
    cell(saturday, "overnight", "north", { mine: true, used: 1, remaining: 0 }),
    cell(saturday, "overnight", "south"),
    cell(sunday, "morning", "north"),
    cell(sunday, "morning", "south"),
    cell(monday, "morning", "north"),
    cell(tuesday, "morning", "north"),
  ],
};

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const checkbox = (shop: string) => screen.getByRole("checkbox", { name: "选择 " + shop });
const first = "北店 2027-01-02 早班 可抢";
const selected = "北店 2027-01-02 早班 已选";
const submit = "提交抢班";

async function openGrab(item = plan) {
  const unexpected: string[] = [];
  const serverNowIso = "2026-12-29T10:00:00+08:00";
  const response: EmployeeGrabPlansResponse = {
    role: "employee",
    serverNowIso,
    serverNowEpochMs: Date.parse(serverNowIso),
    items: [item],
  };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "http://localhost").pathname;
    const method = init?.method ?? "GET";
    if (method === "GET" && path === "/api/v1/grab-plans") return json(response);
    unexpected.push(method + " " + path);
    return json({}, 403);
  });
  render(
    <MemoryRouter initialEntries={["/employee/grab"]}>
      <EmployeeGrabPage />
    </MemoryRouter>,
    queryWrapper(),
  );
  await screen.findByText(item.name);
  return unexpected;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("员工按门店抢班", () => {
  it("展开多店，点格预选、再点取消，同日同班勾选多店同步到周表，提交前不发抢班请求", async () => {
    const unexpected = await openGrab();
    expect(button("周视图")).toHaveAttribute("aria-pressed", "true");
    expect(button(submit)).toBeDisabled();
    const south = screen.getByRole("button", { name: /^南店/, expanded: false });
    fireEvent.click(south);
    expect(south).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(button(first));
    expect(checkbox("北店")).toBeChecked();
    expect(checkbox("南店")).not.toBeChecked();
    fireEvent.click(button(selected));
    expect(button(first)).toBeEnabled();
    expect(button(submit)).toBeDisabled();
    fireEvent.click(button(first));
    fireEvent.click(checkbox("南店"));
    expect(button("南店 2027-01-02 早班 已选")).toBeEnabled();
    expect(screen.getByText(/已选 2 家门店/)).toBeVisible();
    expect(button(submit)).toBeEnabled();
    fireEvent.click(button(selected));
    expect(checkbox("南店")).toBeChecked();
    expect(checkbox("北店")).not.toBeChecked();
    expect(unexpected).toEqual([]);
  });

  it("本人已抢、人工占用和停用门店不可选；空格没有操作，已抢同班仍可另选门店", async () => {
    const unexpected = await openGrab();
    expect(button("北店 2027-01-02 凌晨班 本人已抢")).toBeDisabled();
    expect(button("北店 2027-01-02 晚班 已占用")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /北店 2027-01-03 下午班/ })).toBeNull();
    expect(within(screen.getByRole("table")).getAllByText("—").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /^西店/, expanded: false }));
    expect(button("西店 2027-01-02 早班 已停用")).toBeDisabled();
    fireEvent.click(button(first));
    expect(checkbox("西店")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /^南店/, expanded: false }));
    fireEvent.click(button("南店 2027-01-02 凌晨班 可抢"));
    expect(checkbox("北店")).toBeDisabled();
    expect(checkbox("南店")).toBeChecked();
    expect(screen.getByText(/已选 1 家门店.*南店/)).toBeVisible();
    expect(unexpected).toEqual([]);
  });

  it("门店筛选保留可见汇总和同班加选，切换班次或日期只保留新选择", async () => {
    const unexpected = await openGrab();
    fireEvent.click(button(first));
    fireEvent.click(screen.getByRole("combobox", { name: "筛选抢班门店" }));
    fireEvent.click(await screen.findByRole("option", { name: "南店" }));
    expect(screen.queryByRole("button", { name: /^北店/ })).toBeNull();
    expect(checkbox("北店")).toBeChecked();
    fireEvent.click(button("南店 2027-01-02 早班 可抢"));
    expect(screen.getByText(/已选 2 家门店/)).toBeVisible();
    fireEvent.click(button("南店 2027-01-02 下午班 可抢"));
    expect(checkbox("北店")).not.toBeChecked();
    expect(checkbox("南店")).toBeChecked();
    fireEvent.click(button("南店 2027-01-02 早班 可抢"));
    fireEvent.click(checkbox("北店"));
    expect(screen.getByText(/已选 2 家门店/)).toBeVisible();
    fireEvent.click(button("南店 2027-01-03 早班 可抢"));
    expect(checkbox("北店")).not.toBeChecked();
    expect(checkbox("南店")).toBeChecked();
    expect(button("南店 2027-01-02 下午班 可抢")).toBeEnabled();
    expect(unexpected).toEqual([]);
  });

  it("周表覆盖周一至周日，点周日进入日视图，跨周后清除旧选择，周切换受计划边界限制", async () => {
    const unexpected = await openGrab();
    expect(within(screen.getAllByRole("row")[0]).getAllByRole("columnheader")).toHaveLength(8);
    expect(button(/周五.*01/)).toBeDisabled();
    fireEvent.click(button("北店 2027-01-03 早班 可抢"));
    fireEvent.click(button(/周日.*03/));
    expect(button("日视图")).toHaveAttribute("aria-pressed", "true");
    expect(button("北店 2027-01-03 早班 已选")).toBeEnabled();
    expect(screen.queryByRole("button", { name: first })).toBeNull();
    fireEvent.click(button("后一天"));
    expect(button("北店 2027-01-04 早班 可抢")).toBeEnabled();
    expect(button(submit)).toBeDisabled();
    fireEvent.click(button("周视图"));
    expect(button("下一周")).toBeDisabled();
    expect(button("北店 2027-01-05 早班 可抢")).toBeEnabled();
    fireEvent.click(button("上一周"));
    expect(button(first)).toBeEnabled();
    expect(button("上一周")).toBeDisabled();
    fireEvent.click(button(first));
    fireEvent.click(button("下一周"));
    expect(button("北店 2027-01-04 早班 可抢")).toBeEnabled();
    expect(button(submit)).toBeDisabled();
    expect(unexpected).toEqual([]);
  });

  it("切换到日视图时默认计划首日，前后移动不越过起止日期，切回周视图仍定位于当前周", async () => {
    const unexpected = await openGrab();
    fireEvent.click(button("日视图"));
    expect(button("日视图")).toHaveAttribute("aria-pressed", "true");
    expect(button("前一天")).toBeDisabled();
    expect(screen.getByLabelText("选择排班日期")).toHaveAttribute("min", saturday);
    expect(screen.getByLabelText("选择排班日期")).toHaveAttribute("max", tuesday);
    expect(button(first)).toBeEnabled();
    expect(button("南店 2027-01-02 早班 可抢")).toBeEnabled();
    fireEvent.click(button(first));
    for (let i = 0; i < 3; i++) fireEvent.click(button("后一天"));
    expect(button("后一天")).toBeDisabled();
    expect(button("北店 2027-01-05 早班 可抢")).toBeEnabled();
    expect(button(submit)).toBeDisabled();
    fireEvent.click(button("周视图"));
    expect(button("北店 2027-01-04 早班 可抢")).toBeEnabled();
    expect(screen.queryByRole("button", { name: first })).toBeNull();
    expect(unexpected).toEqual([]);
  });

  it("补发的最后一个空班抢到后，仍展开本人已抢的门店，不跳到未开放的门店", async () => {
    const skipped = cell(saturday, "morning", "north", { capacity: 0, remaining: 0 });
    const refill = { ...plan, cells: [skipped, cell(saturday, "morning", "south")] };
    const unexpected = await openGrab(refill);
    expect(button("南店 2027-01-02 早班 可抢")).toBeEnabled();
    refill.cells = [skipped, cell(saturday, "morning", "south", { used: 1, mine: true, remaining: 0 })];
    fireEvent.click(button("刷新"));
    expect(await screen.findByText("本计划暂无空班。")).toBeVisible();
    expect(button("南店 2027-01-02 早班 本人已抢")).toBeDisabled();
    expect(button(submit)).toBeDisabled();
    expect(unexpected).toEqual([]);
  });

  it("计划关闭后即使仍有空余名额也不能选格或提交", async () => {
    const unexpected = await openGrab({ ...plan, closed: true, currentRound: null });
    expect(button("北店 2027-01-02 早班 已结束")).toBeDisabled();
    expect(button(submit)).toBeDisabled();
    expect(unexpected).toEqual([]);
  });

  it("第二轮额度为零时新时段不可抢，第一轮已抢的同日同班可以加店", async () => {
    const unexpected = await openGrab({
      ...plan,
      currentRound: 2,
      rounds: [
        { opens: "2026-12-29T06:00", closes: "2026-12-29T08:00", quota: 3 },
        { opens: "2026-12-29T09:00", closes: "2026-12-29T12:00", quota: 0 },
        plan.rounds[2],
      ],
    });
    fireEvent.click(button("日视图"));
    expect(button("南店 2027-01-02 早班 额度已满")).toBeDisabled();
    expect(button("北店 2027-01-02 凌晨班 本人已抢")).toBeDisabled();
    fireEvent.click(button("南店 2027-01-02 凌晨班 加店"));
    expect(checkbox("北店")).toBeDisabled();
    expect(checkbox("南店")).toBeChecked();
    expect(screen.getByText(/已选 1 家门店.*南店/)).toBeVisible();
    expect(button(submit)).toBeEnabled();
    expect(unexpected).toEqual([]);
  });

  it("刷新后发现已选门店被占用时拦截提交，清空后能重新选择其他门店", async () => {
    const updated = { ...plan };
    const unexpected = await openGrab(updated);
    fireEvent.click(button("日视图"));
    fireEvent.click(button(first));
    expect(button(submit)).toBeEnabled();
    updated.cells = [cell(saturday, "morning", "north", { remaining: 0, used: 1 }), ...plan.cells.slice(1)];
    fireEvent.click(button("刷新"));
    expect(await screen.findByRole("alert")).toHaveTextContent("余位或额度已变化");
    expect(button("北店 2027-01-02 早班 已占用")).toBeDisabled();
    expect(button(submit)).toBeDisabled();
    fireEvent.click(button("清空选择"));
    fireEvent.click(button("南店 2027-01-02 早班 可抢"));
    expect(checkbox("北店")).not.toBeChecked();
    expect(checkbox("南店")).toBeChecked();
    expect(button(submit)).toBeEnabled();
    expect(unexpected).toEqual([]);
  });
});

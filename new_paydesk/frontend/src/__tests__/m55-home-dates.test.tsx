import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmployeeHomePage } from "@/pages/employee/EmployeeHomePage";
import { formatHomeWeekRange } from "@/components/employee/HomeDateControl";
import type { EmployeeScheduleItem } from "@/api/types";

const mocks = vi.hoisted(() => ({ schedules: vi.fn(), wages: vi.fn(), nowMs: 0 }));
const inbox = vi.hoisted(() => ({getScheduleInbox:vi.fn(),readScheduleNotice:vi.fn()}));
vi.mock("@/api/scheduleCells", () => inbox);
const now = Date.parse("2026-12-06T10:00:00+08:00");
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "employee", name: "小禾", role: "employee", status: "approved" } }),
}));
vi.mock("@/api/client", () => ({
  verifySessionIdentity: async () => ({ id: "employee", name: "小禾", role: "employee", status: "approved" }),
}));
vi.mock("@/api/m2", () => ({ m2Api: {
  getSchedules: (...args: unknown[]) => mocks.schedules(...args),
  getGrabPlans: async () => ({ role: "employee", items: [], serverNowEpochMs: Date.parse("2026-12-06T10:00:00+08:00") }),
  getShiftChanges: async () => ({ role: "employee", items: [] }),
} }));
vi.mock("@/api/m4", () => ({ m4Api: { wages: (...args: unknown[]) => mocks.wages(...args) } }));
vi.mock("@/features/grab/grabClock", async (original) => ({
  ...await original<typeof import("@/features/grab/grabClock")>(),
  useCalibratedNowMs: () => mocks.nowMs,
}));

const shift = (date: string): EmployeeScheduleItem => ({
  id: `shift-${date}`, date, slot: "morning", employeeId: "employee", employeeName: "小禾",
  shopIds: ["store"], shopNames: ["云杉体验店"], status: "active", isHistorical: false,
  version: 1, workStarted: false, shopCheckins: [],
  startsAt: `${date}T06:00:00+08:00`, endsAt: `${date}T13:00:00+08:00`,
});
let queryClient: QueryClient;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.nowMs = now;
  inbox.getScheduleInbox.mockResolvedValue({ unread:0, items:[] });
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  mocks.schedules.mockImplementation(async ({ startDate, endDate }: { startDate: string; endDate: string }) => ({
    role: "employee", items: [shift("2026-12-06"), shift("2026-12-07")]
      .filter((item) => item.date >= startDate && item.date <= endDate),
  }));
  mocks.wages.mockResolvedValue({ role: "employee", items: [{ month: "2026-12", totalAmountCents: 189270, lastPublishedAt: new Date(now).toISOString() }] });
});
afterEach(() => { cleanup(); queryClient.clear(); });
function openHome() {
  render(<QueryClientProvider client={queryClient}><MemoryRouter><EmployeeHomePage /></MemoryRouter></QueryClientProvider>);
  return within(screen.getByRole("region", { name: "排班时长" }));
}

describe("首页日周月日期展示", () => {
  it.each([
    ["06:00", "morning", "早上好"],
    ["12:59", "morning", "中午好"],
    ["13:00", "afternoon", "下午好"],
    ["18:00", "evening", "晚上好"],
    ["23:00", "overnight", "夜班辛苦了"],
  ])("北京时间 %s 切换横幅与问候，不改写真实早班", async (time, period, greeting) => {
    mocks.nowMs = Date.parse(`2026-12-06T${time}:00+08:00`);
    openHome();
    const title = screen.getByRole("heading", { level: 1, name: greeting + "，小禾" });
    expect(title.closest("[data-time]")).toHaveAttribute("data-time", period);
    const current = within(screen.getByRole("region", { name: "今日班次" }));
    expect(await current.findByText("早班")).toBeVisible();
    expect(!!current.queryByRole("link", { name: "去打卡" })).toBe(period === "morning");
  });

  it("凌晨优先显示昨天正在进行的跨夜班，打卡链接使用该班次标识", async () => {
    mocks.nowMs = Date.parse("2026-12-06T05:59:00+08:00");
    const night: EmployeeScheduleItem = {
      ...shift("2026-12-05"), slot: "overnight",
      startsAt: "2026-12-05T23:00:00+08:00", endsAt: "2026-12-06T06:00:00+08:00",
    };
    mocks.schedules.mockResolvedValue({ role: "employee", items: [night, shift("2026-12-06")] });
    openHome();
    const current = within(screen.getByRole("region", { name: "今日班次" }));
    expect(await current.findByText("当前跨夜班次")).toBeVisible();
    expect(current.getByText("次日")).toBeVisible();
    expect(current.getByRole("link", { name: "去打卡" })).toHaveAttribute(
      "href", "/employee/work?shiftId=shift-2026-12-05",
    );
  });

  it("右上角日历只改变排班日期，头像指向本人账号", async () => {
    const hours = openHome();
    await hours.findByLabelText("7 小时");
    expect(screen.getByRole("heading", { level: 1, name: "早上好，小禾" })).toBeVisible();
    const current = within(screen.getByRole("region", { name: "今日班次" }));
    expect(await current.findByRole("link", { name: "去打卡" })).toHaveAttribute(
      "href", "/employee/work?shiftId=shift-2026-12-06",
    );
    fireEvent.change(screen.getByLabelText("查看排班日期"),{target:{value:"2026-12-19"}});
    await waitFor(()=>expect(mocks.schedules).toHaveBeenCalledWith({
      startDate:"2026-12-19",endDate:"2026-12-19",includeHistorical:true,
    }));
    expect(await screen.findByText("这天暂无排班")).toBeVisible();
    expect(current.getByRole("link", { name: "去打卡" })).toHaveAttribute(
      "href", "/employee/work?shiftId=shift-2026-12-06",
    );
    expect(hours.getByText("11月30日 — 12月6日")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:"个人菜单"}));
    expect(await screen.findByRole("link",{name:"个人账号"})).toHaveAttribute("href","/employee/account");
  });
  it("展开消息不标记已读，切换分类仅显示员工数据，点击具体变动才标记", async () => {
    inbox.getScheduleInbox.mockResolvedValue({
      unread:1, items:[{id:42,date:"2026-12-07",shopName:"甲店",slot:"morning",read:false,kind:"assigned"}],
    });
    inbox.readScheduleNotice.mockRejectedValue(new Error("网络异常"));
    openHome();
    const bell=screen.getByRole("button",{name:"消息通知"});
    await waitFor(()=>expect(within(bell).getByLabelText("有新消息")).toBeInTheDocument());
    fireEvent.click(bell);
    const panel=within(await screen.findByRole("dialog",{name:"消息"}));
    expect(panel.getAllByRole("tab")).toHaveLength(3);
    expect(panel.getByRole("tab",{name:/排班动态/})).toHaveAttribute("aria-selected","true");
    fireEvent.mouseDown(panel.getByRole("tab",{name:/系统提醒/}),{button:0});
    expect(await panel.findByRole("link",{name:/工资已公布/})).toHaveAttribute("href","/employee/wages");
    fireEvent.mouseDown(panel.getByRole("tab",{name:/排班动态/}),{button:0});
    expect(inbox.readScheduleNotice).not.toHaveBeenCalled();
    fireEvent.click(panel.getByRole("button",{name:/甲店/}));
    expect(await panel.findByRole("alert")).toBeVisible();
    expect(inbox.readScheduleNotice).toHaveBeenCalledTimes(1);
    expect(inbox.readScheduleNotice.mock.calls[0][0]).toBe(42);
    expect(inbox.getScheduleInbox).toHaveBeenCalledTimes(1);
  });
  it("默认展示本周时长，日周月控件与真实统计范围一致，保留首页业务入口", async () => {
    const hours = openHome();
    expect(hours.getByRole("button", { name: "周" })).toHaveAttribute("aria-pressed", "true");
    expect(hours.queryByRole("button", { name: "号" })).not.toBeInTheDocument();
    expect(await hours.findByLabelText("7 小时")).toBeVisible();
    expect(hours.getByText("11月30日 — 12月6日")).toBeVisible();
    expect(hours.getAllByRole("img")).toHaveLength(7);
    expect(hours.getByRole("img", { name: "12月6日 · 7 小时" })).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-11-30", endDate: "2026-12-06", includeHistorical: true });
    expect(screen.getByRole("link", { name: "去打卡" })).toHaveAttribute("href", "/employee/work?shiftId=shift-2026-12-06");
    expect(await screen.findByRole("link", { name: /1,892\.70/ })).toHaveAttribute("href", "/employee/wages");

    fireEvent.click(hours.getByRole("button", { name: "日" }));
    expect(await hours.findByLabelText("7 小时")).toBeVisible();
    expect(hours.getByRole("img", { name: "早班 · 7 小时" })).toBeVisible();
    expect(hours.getByText("12月6日")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-12-06", endDate: "2026-12-06", includeHistorical: true });

    fireEvent.click(hours.getByRole("button", { name: "月" }));
    expect(await hours.findByText("2026年12月")).toBeVisible();
    fireEvent.click(hours.getByRole("button", { name: /排班时长统计日期：/ }));
    expect(screen.getByLabelText("排班时长统计日期")).toHaveAttribute("type", "month");
    expect(await hours.findByLabelText("14 小时")).toBeVisible();
    expect(hours.getByRole("img", { name: "12月1日 — 12月6日 · 7 小时" })).toBeVisible();
    expect(hours.getByRole("img", { name: "12月7日 — 12月13日 · 7 小时" })).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-12-01", endDate: "2026-12-31", includeHistorical: true });
    fireEvent.change(screen.getByLabelText("排班时长统计日期"), { target: { value: "2028-02" } });
    expect(await hours.findByText("2028年2月")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2028-02-01", endDate: "2028-02-29", includeHistorical: true });
  });

  it("在周视图改日期显示跨年范围，日视图仍返回选中的具体日期", async () => {
    const hours = openHome();
    await hours.findByLabelText("7 小时");
    await hours.findByText("11月30日 — 12月6日");
    fireEvent.click(hours.getByRole("button", { name: /排班时长统计日期：/ }));
    fireEvent.change(screen.getByLabelText("排班时长统计日期"), { target: { value: "2027-01-01" } });
    expect(await hours.findByText("2026年12月28日 — 2027年1月3日")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-12-28", endDate: "2027-01-03", includeHistorical: true });
    fireEvent.click(hours.getByRole("button", { name: "日" }));
    expect(await hours.findByText("1月1日")).toBeVisible();
    await waitFor(() => expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2027-01-01", endDate: "2027-01-01", includeHistorical: true }));
  });

  it("周显示保留两端月份，跨年才为两端补年份", () => {
    expect(formatHomeWeekRange("2026-11-30", "2026-12-06")).toBe("11月30日 — 12月6日");
    expect(formatHomeWeekRange("2026-12-28", "2027-01-03")).toBe("2026年12月28日 — 2027年1月3日");
  });

  it("周列表显示真实起止范围，支持键盘选择历史周", async () => {
    const hours = openHome();
    await hours.findByLabelText("7 小时");
    await hours.findByText("11月30日 — 12月6日");
    fireEvent.click(hours.getByRole("button", { name: /排班时长统计日期：/ }));
    const selected = screen.getByRole("option", { name: "11月30日 — 12月6日" });
    expect(selected).toHaveAttribute("aria-selected", "true");
    const previous = screen.getByRole("option", { name: "11月23日 — 11月29日" });
    selected.focus();
    fireEvent.keyDown(selected, { key: "ArrowDown" });
    expect(previous).toHaveFocus();
    fireEvent.click(previous);
    await hours.findByText("11月23日 — 11月29日");
    expect(await hours.findByLabelText("0 小时")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-11-23", endDate: "2026-11-29", includeHistorical: true });
    expect(screen.queryByRole("listbox", { name: "选择周次" })).not.toBeInTheDocument();
  });

  it("跨店同班只计一次时长，打卡与查看记录分别定位到对应门店", async () => {
    const current: EmployeeScheduleItem = {
      ...shift("2026-12-06"),
      shopIds: ["store-a", "store-b"],
      shopNames: ["小满店", "青禾店"],
      workStarted: true,
      shopCheckins: [
        { shopId: "store-a", shopName: "小满店", checkedIn: true, checkedOut: false, enteredAt: "2026-12-06T06:02:00+08:00" },
        { shopId: "store-b", shopName: "青禾店", checkedIn: false, checkedOut: false, enteredAt: null },
      ],
    };
    mocks.schedules.mockResolvedValue({ role: "employee", items: [current] });
    const hours = openHome();
    expect(await screen.findByLabelText("已打卡 1 / 2 家")).toBeVisible();
    const panel = screen.getByRole("region", { name: "今日班次" });
    expect(panel).toHaveTextContent("06:02");
    expect(within(panel).getByRole("link", { name: /去打卡/ })).toHaveAttribute(
      "href", "/employee/work?shiftId=shift-2026-12-06&shopId=store-b",
    );
    expect(within(panel).getByRole("link", { name: /查看记录/ })).toHaveAttribute(
      "href", "/employee/work?shiftId=shift-2026-12-06&shopId=store-a",
    );
    expect(await hours.findByLabelText("7 小时")).toBeVisible();
    expect(hours.getByText(/1\s*个班次/)).toBeVisible();
  });

  it("周期箭头仅移动统计范围，不更改选中的排班日期", async () => {
    const hours = openHome();
    await hours.findByLabelText("7 小时");
    fireEvent.click(hours.getByRole("button", { name: "下一周期" }));
    expect(await hours.findByText("12月7日 — 12月13日")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({
      startDate: "2026-12-07", endDate: "2026-12-13", includeHistorical: true,
    });
    expect(screen.getByLabelText("查看排班日期")).toHaveValue("2026-12-06");
    fireEvent.click(hours.getByRole("button", { name: "上一周期" }));
    expect(await hours.findByText("11月30日 — 12月6日")).toBeVisible();
  });

  it("支持隐藏和恢复已公布工资，隐藏时不保留金额文本", async () => {
    openHome();
    const wages = within(screen.getByRole("region", { name: "本月工资" }));
    fireEvent.click(await wages.findByRole("button", { name: "隐藏工资" }));
    expect(wages.queryByText(/1,892\.70/)).not.toBeInTheDocument();
    expect(wages.queryByRole("link", { name: /1,892\.70/ })).not.toBeInTheDocument();
    fireEvent.click(wages.getByRole("button", { name: "显示工资" }));
    expect(wages.getByRole("link", { name: /1,892\.70/ })).toHaveAttribute("href", "/employee/wages");
  });

  it("只有历史月份的工资时，本月展示未公布状态", async () => {
    mocks.wages.mockResolvedValue({
      role: "employee",
      items: [{ month: "2026-11", totalAmountCents: 189270, lastPublishedAt: new Date(now).toISOString() }],
    });
    openHome();
    const wages = within(screen.getByRole("region", { name: "本月工资" }));
    expect(await wages.findByText("本月暂无已公布工资")).toBeVisible();
    expect(wages.queryByText(/1,892\.70/)).not.toBeInTheDocument();
    expect(wages.queryByRole("button", { name: "隐藏工资" })).not.toBeInTheDocument();
  });

  it("无班状态展示真实下一班与日期空态", async () => {
    mocks.schedules.mockImplementation(async ({ startDate, endDate }: { startDate: string; endDate: string }) => ({
      role: "employee", items: [shift("2026-12-07")].filter((item) => item.date >= startDate && item.date <= endDate),
    }));
    openHome();
    expect(await screen.findByText("今天暂无排班")).toBeVisible();
    expect(screen.getByRole("link", { name: /下一班 · 12月7日 早班/ })).toHaveAttribute("href", "/employee/schedules?date=2026-12-07");
    expect(screen.getByText("这天暂无排班")).toBeVisible();
    expect(screen.queryByRole("link", { name: "去打卡" })).not.toBeInTheDocument();
  });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmployeeHomePage } from "@/pages/employee/EmployeeHomePage";
import { formatHomeWeekRange } from "@/components/employee/HomeDateControl";
import type { EmployeeScheduleItem } from "@/api/types";

const mocks = vi.hoisted(() => ({ schedules: vi.fn(), wages: vi.fn() }));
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
  useCalibratedNowMs: () => Date.parse("2026-12-06T10:00:00+08:00"),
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
  it("日改名且日周月控件与真实统计范围一致，保留首页业务入口", async () => {
    const hours = openHome();
    expect(hours.getByRole("button", { name: "日" })).toHaveAttribute("aria-pressed", "true");
    expect(hours.queryByRole("button", { name: "号" })).not.toBeInTheDocument();
    expect(await hours.findByText("7 / h")).toBeVisible();
    expect(hours.getByText("12月6日")).toBeVisible();
    expect(screen.getByRole("link", { name: "去打卡" })).toHaveAttribute("href", "/employee/work?shiftId=shift-2026-12-06");
    expect(screen.getByRole("link", { name: /1,892.70/ })).toHaveAttribute("href", "/employee/wages");

    fireEvent.click(hours.getByRole("button", { name: "周" }));
    expect(await hours.findByText("11月30日 — 12月6日")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-11-30", endDate: "2026-12-06", includeHistorical: true });
    expect(hours.getByText("7 / h")).toBeVisible();

    fireEvent.click(hours.getByRole("button", { name: "月" }));
    expect(await hours.findByText("2026年12月")).toBeVisible();
    fireEvent.click(hours.getByRole("button", { name: /排班时长统计日期：/ }));
    expect(screen.getByLabelText("排班时长统计日期")).toHaveAttribute("type", "month");
    expect(await hours.findByText("14 / h")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-12-01", endDate: "2026-12-31", includeHistorical: true });
    fireEvent.change(screen.getByLabelText("排班时长统计日期"), { target: { value: "2028-02" } });
    expect(await hours.findByText("2028年2月")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2028-02-01", endDate: "2028-02-29", includeHistorical: true });
  });

  it("在周视图改日期显示跨年范围，日视图仍返回选中的具体日期", async () => {
    const hours = openHome();
    await hours.findByText("7 / h");
    fireEvent.click(hours.getByRole("button", { name: "周" }));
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
    await hours.findByText("7 / h");
    fireEvent.click(hours.getByRole("button", { name: "周" }));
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
    expect(await hours.findByText("0 / h")).toBeVisible();
    expect(mocks.schedules).toHaveBeenCalledWith({ startDate: "2026-11-23", endDate: "2026-11-29", includeHistorical: true });
    expect(screen.queryByRole("listbox", { name: "选择周次" })).not.toBeInTheDocument();
  });

  it("无班状态展示真实下一班与日期空态", async () => {
    mocks.schedules.mockImplementation(async ({ startDate, endDate }: { startDate: string; endDate: string }) => ({
      role: "employee", items: [shift("2026-12-07")].filter((item) => item.date >= startDate && item.date <= endDate),
    }));
    openHome();
    expect(await screen.findByText("今天暂无排班")).toBeVisible();
    expect(screen.getByRole("link", { name: /下一班 · 12月7日 早班/ })).toHaveAttribute("href", "/employee/schedules");
    expect(screen.getByText("这天暂无排班")).toBeVisible();
    expect(screen.queryByRole("link", { name: "去打卡" })).not.toBeInTheDocument();
  });
});

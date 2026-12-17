import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ManagerSidebar } from "@/components/employer/ManagerSidebar";
import { ScheduleNotices, useScheduleNotices } from "@/components/employee/ScheduleNotices";
import { EmployerOverviewPage } from "@/pages/employer/EmployerOverviewPage";
import { EmployerDailyLedgersPage } from "@/pages/employer/EmployerDailyLedgersPage";
import { commonRead, json, queryWrapper, TODAY, shift } from "@/test/m4Fixtures";
import { profit } from "@/test/m5Fixtures";
import { ALL_EMPLOYER_NAV_ITEMS } from "@/config/navigation";
import { resetAllCsrfTokens, setSessionCsrfToken } from "@/api/client";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "e1", role: "employee" } }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAllCsrfTokens();
});

function network() {
  const calls = vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://localhost").pathname;
    const original = commonRead(path);
    if (original) return original;
    if (path.endsWith("/profit-reports")) return json(profit);
    if (path.endsWith("/schedules/week")) return json({ role: "manager", items: [shift()] });
    if (path.endsWith("/schedules")) return json({ role: "manager", items: [] });
    if (path.endsWith("/daily-ledgers"))
      return json({
        items: [],
        warnings: [],
        missingDays: [
          {
            shopId: "a",
            shopName: "甲店",
            date: TODAY,
            state: "not_recorded",
            referenceCostCents: 54,
            referenceTransferCents: 907,
            referenceRefundCents: 101,
          },
        ],
      });
    if (path.endsWith("/schedules/notifications"))
      return json({
        unread: 1,
        items: [
          {
            id: 37,
            slot: "morning",
            shopName: "甲店",
            date: TODAY,
            kind: "assigned",
            read: false,
          },
        ],
      });
    if (path.endsWith("/37/read") && init?.method === "POST") return json({ unread: 0, items: [] });
    throw new Error("未知请求 " + path);
  });
  vi.stubGlobal("fetch", calls);
  return calls;
}

describe("店长工作台与员工提醒", () => {
  it("22 个入口均只选中当前页，分组和个人账号都能直接进入", () => {
    expect(ALL_EMPLOYER_NAV_ITEMS).toHaveLength(22);
    expect(ALL_EMPLOYER_NAV_ITEMS.map((item) => item.path)).toEqual(
      expect.arrayContaining(["/employer/wecom", "/employer/wecom-records"]),
    );
    for (const item of ALL_EMPLOYER_NAV_ITEMS) {
      const { container, unmount } = render(
        <MemoryRouter initialEntries={[item.path]}>
          <ManagerSidebar onLogout={vi.fn()} />
        </MemoryRouter>,
      );
      const current = container.querySelectorAll('a[aria-current="page"]');
      expect(current).toHaveLength(1);
      expect(current[0]).toHaveAttribute("href", item.path);
      unmount();
    }
  });
  it("首页只展示已录数据，门店筛选可取消或应用", async () => {
    network();
    render(
      <MemoryRouter>
        <EmployerOverviewPage />
      </MemoryRouter>,
      queryWrapper(),
    );
    expect(await screen.findByText(/3 个店日待补录/)).toBeVisible();
    expect(await screen.findByText("员工甲")).toBeVisible();
    const filter = await screen.findByRole("button", { name: /门店范围/ });
    fireEvent.click(filter);
    fireEvent.click(screen.getByRole("checkbox", { name: "甲店" }));
    fireEvent.click(screen.getByText("取消"));
    expect(filter).toHaveTextContent("2 家");
    fireEvent.click(filter);
    fireEvent.click(screen.getByRole("checkbox", { name: "甲店" }));
    fireEvent.click(screen.getByText("应用"));
    expect(filter).toHaveTextContent("1 家");
    expect(screen.getByRole("button", { name: "乙店" })).toHaveAttribute("aria-expanded", "true");
  });
  it("未填写日账时展示已核金额并区分空值与零，自动计算项不能再次手填", async () => {
    network();
    render(<EmployerDailyLedgersPage />, queryWrapper());
    fireEvent.click(await screen.findByRole("button", { name: /甲店.*去补录/ }));
    expect(await screen.findByText("¥9.07")).toBeVisible();
    expect(screen.getByLabelText("闲鱼流水（元）")).toHaveValue("");
    expect(screen.getByLabelText("投流（元）")).toHaveValue("");
    expect(screen.queryByLabelText("退款（元）")).toBeNull();
    expect(await screen.findByText("已核退款")).toBeVisible();
  });
  it("员工只在点击具体提醒时标为已读，跳转到对应营业日", async () => {
    const calls = network();
    setSessionCsrfToken("session-test");
    function Notices() {
      return <ScheduleNotices inbox={useScheduleNotices()} />;
    }
    function Arrival() {
      return <p>{useLocation().search}</p>;
    }
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Notices />} />
          <Route path="/employee/schedules" element={<Arrival />} />
        </Routes>
      </MemoryRouter>,
      queryWrapper(),
    );
    const notice = await screen.findByRole("button", { name: /甲店/ });
    fireEvent.click(notice);
    expect(await screen.findByText("?date=" + TODAY)).toBeVisible();
    expect(calls.mock.calls.filter(([url]) => url.endsWith("/37/read"))).toHaveLength(1);
  });
});

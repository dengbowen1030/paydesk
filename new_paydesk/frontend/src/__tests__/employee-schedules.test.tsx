import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicScheduleItem } from "@/api/m55";
import type { EmployeeScheduleItem } from "@/api/types";
import { addDaysYmd } from "@/lib/format";
import { EmployeeSchedulesPage } from "@/pages/employee/EmployeeSchedulesPage";
import { json, queryWrapper } from "@/test/m4Fixtures";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "me", name: "小齐", role: "employee", status: "approved" } }),
}));

const monday = "2026-12-28";
const noticeDay = "2027-01-01";
const shops = [
  { id: "east", name: "东店", status: "active" },
  { id: "west", name: "西店", status: "active" },
];

function morning(
  id: string,
  employeeId: string,
  employeeName: string,
  date: string,
  stores = shops,
): PublicScheduleItem {
  return {
    id,
    date,
    slot: "morning",
    employeeId,
    employeeName,
    shopIds: stores.map((s) => s.id),
    shopNames: stores.map((s) => s.name),
    startsAt: date + "T06:00:00+08:00",
    endsAt: date + "T13:00:00+08:00",
  };
}

const personal = morning("new-year", "me", "小齐", noticeDay);
const myWeek: EmployeeScheduleItem[] = [
  {
    ...morning("historical", "me", "小齐", monday, [shops[0]]),
    status: "historical",
    isHistorical: true,
    version: null,
    workStarted: false,
    shopCheckins: [{ shopId: "east", shopName: "东店", checkedIn: false, checkedOut: false, enteredAt: null }],
  },
  {
    ...personal,
    status: "active",
    isHistorical: false,
    version: 1,
    workStarted: true,
    shopCheckins: [
      { shopId: "east", shopName: "东店", checkedIn: true, checkedOut: false, enteredAt: noticeDay + "T06:08:00+08:00" },
      { shopId: "west", shopName: "西店", checkedIn: false, checkedOut: false, enteredAt: null },
    ],
  },
];

// 旧排班中同一门店可能保留多人，公开列表还会包含本人的同一班次。
const publicWeek = [
  personal,
  morning("colleague", "other", "小陈", noticeDay),
  morning("third", "third", "小林", noticeDay, [shops[0]]),
];

function CurrentRoute() {
  return <output data-testid="location">{useLocation().search}</output>;
}

function renderSchedules({ published = true, tab = false, width = 1440 } = {}) {
  const requests: { path: string; date: string | null; shopId: string | null }[] = [];
  const unexpected: string[] = [];
  const wrapper = queryWrapper();
  let publicError = false;
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(String(input), "http://localhost");
    const date = searchParams.get("date");
    const shopId = searchParams.get("shopId");
    const method = init?.method ?? "GET";
    requests.push({ path: pathname, date, shopId });
    const matches = (item: PublicScheduleItem) => date === monday && (!shopId || item.shopIds.includes(shopId));
    const range = { startDate: date, endDate: addDaysYmd(date ?? monday, 6) };
    switch (method + " " + pathname) {
      case "GET /api/v1/shops":
        return json({ items: shops });
      case "GET /api/v1/schedules/week":
        return json({ role: "employee", ...range, items: myWeek.filter(matches) });
      case "GET /api/v1/schedules/public-week": {
        if (publicError) return json({ error: { code: "INTERNAL_ERROR", message: "读取失败" } }, 500);
        // 未公开时即使响应意外夹带条目，也不能展示同事姓名。
        const items = publicWeek
          .filter(matches)
          .map((item) =>
            shopId
              ? { ...item, shopIds: [shopId], shopNames: [item.shopNames[item.shopIds.indexOf(shopId)]] }
              : item,
          );
        return json({
          ...range,
          published,
          publishedAt: published ? "2026-12-27T09:00:00+08:00" : null,
          items,
        });
      }
      case "GET /api/v1/schedules/history":
        return json({ items: [] });
      case "GET /api/v1/shift-changes":
        return json({ role: "employee", items: [], myEligibleShifts: [], colleagues: [] });
      default:
        unexpected.push(method + " " + pathname);
        return json({}, 403);
    }
  });
  render(
    <MemoryRouter initialEntries={["/employee/schedules?date=" + noticeDay + (tab ? "&tab=changes" : "")]}>
      <CurrentRoute />
      <EmployeeSchedulesPage />
    </MemoryRouter>,
    wrapper,
  );
  return {
    requests,
    unexpected,
    client: wrapper.client,
    setPublicError: (next: boolean) => {
      publicError = next;
    },
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ownEast = "东店 2027-01-01 早班 小齐（我的班次）";
const ownWest = "西店 2027-01-01 早班 小齐（我的班次）";
const peerEast = "东店 2027-01-01 早班 小陈";
const peerWest = "西店 2027-01-01 早班 小陈";

describe("员工按门店查看周排班", () => {
  it("未公开时仅本人可见，通知日期定位至跨年周内对应班次及个人变更记录", async () => {
    const { requests, unexpected } = renderSchedules({ published: false });
    expect(await screen.findByRole("button", { name: ownEast })).toBeVisible();
    expect(await screen.findByText(/本周尚未公开/)).toBeVisible();
    expect(screen.queryByText(/小陈|小林/)).not.toBeInTheDocument();
    expect(requests).toContainEqual({ path: "/api/v1/schedules/week", date: monday, shopId: null });
    expect(requests).toContainEqual({ path: "/api/v1/schedules/public-week", date: monday, shopId: null });
    expect(screen.getByText("已打卡 06:08")).toBeVisible();
    expect(screen.getByText("未打卡")).toBeVisible();
    expect(screen.getByText("已锁定（不可退改）")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "变更记录" }));
    const history = await screen.findByRole("dialog", { name: "我的排班变更历史" });
    expect(within(history).getByLabelText("选择排班日期")).toHaveValue(noticeDay);
    await waitFor(() =>
      expect(requests).toContainEqual({ path: "/api/v1/schedules/history", date: noticeDay, shopId: null }),
    );
    expect(unexpected).toEqual([]);
  });

  it("已公开时同格多人和跨店班次均可展开，个人只显示一次，同事详情不显示打卡信息", async () => {
    const { unexpected } = renderSchedules();
    const peer = await screen.findByRole("button", { name: peerEast });
    const cell = within(peer.closest("td")!);
    expect(cell.getAllByRole("button", { name: /小齐/ })).toHaveLength(1);
    expect(cell.getByRole("button", { name: "东店 2027-01-01 早班 小林" })).toBeVisible();
    const west = screen.getByRole("button", { name: /^西店/, expanded: false });
    expect(screen.queryByRole("button", { name: peerWest })).not.toBeInTheDocument();
    fireEvent.click(west);
    expect(west).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: peerWest })).toBeVisible();
    expect(screen.getByRole("button", { name: ownWest })).toBeVisible();
    fireEvent.click(peer);
    expect(screen.getByText("小陈 · 2027-01-01 · 早班")).toBeVisible();
    expect(screen.getByText(/东店、西店 · 06:00–13:00/)).toBeVisible();
    expect(screen.queryByText(/打卡|已锁定/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: ownWest }));
    expect(screen.getByText("已打卡 06:08")).toBeVisible();
    expect(screen.getByText("未打卡")).toBeVisible();
    expect(screen.queryByText("小陈 · 2027-01-01 · 早班")).not.toBeInTheDocument();
    fireEvent.click(west);
    expect(screen.queryByRole("button", { name: ownWest })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /东店 2026-12-28 早班 小齐/ }));
    expect(screen.getByText("历史")).toBeVisible();
    expect(screen.queryByText(/已打卡|已锁定/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /添加员工|更换员工|取消排班|公开本周|发布排班/ })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(unexpected).toEqual([]);
  });

  it("门店筛选同时限定本人和公开查询，不因同一班次包含多家店重新展示其他门店", async () => {
    const { requests, unexpected } = renderSchedules();
    await screen.findByRole("button", { name: peerEast });
    fireEvent.click(screen.getByRole("combobox", { name: "筛选负责门店" }));
    fireEvent.click(await screen.findByRole("option", { name: "西店" }));
    expect(await screen.findByRole("button", { name: peerWest })).toBeVisible();
    expect(screen.getByRole("button", { name: ownWest })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^东店/ })).toBeNull();
    expect(requests).toContainEqual({ path: "/api/v1/schedules/week", date: monday, shopId: "west" });
    expect(requests).toContainEqual({ path: "/api/v1/schedules/public-week", date: monday, shopId: "west" });
    expect(unexpected).toEqual([]);
  });

  it("公开周表刷新失败时隐藏已缓存的同事班次，保留本人班次，重试成功后恢复", async () => {
    const { unexpected, client, setPublicError } = renderSchedules();
    await screen.findByRole("button", { name: peerEast });
    setPublicError(true);
    await act(() => client.invalidateQueries({ queryKey: ["schedules", "public-week"] }));
    expect(await screen.findByText(/公开排班加载失败/)).toBeVisible();
    expect(screen.getByRole("button", { name: ownEast })).toBeVisible();
    expect(screen.queryByText(/小陈|小林|本周尚未公开/)).toBeNull();
    setPublicError(false);
    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
    expect(await screen.findByRole("button", { name: peerEast })).toBeVisible();
    expect(screen.queryByText(/公开排班加载失败/)).toBeNull();
    expect(unexpected).toEqual([]);
  });

  it("本人没有班次且公开查询失败时，不把未知的排班显示成空周", async () => {
    const { setPublicError } = renderSchedules();
    await screen.findByRole("button", { name: ownEast });
    setPublicError(true);
    fireEvent.click(screen.getByRole("button", { name: "下一周" }));
    expect(await screen.findByText(/公开排班加载失败/)).toBeVisible();
    expect(screen.queryByText("本周暂无排班")).toBeNull();
  });

  it("点击星期进入当日日视图，后一天跨年更新班次，周日再前进切换至下一周", async () => {
    const { requests, unexpected } = renderSchedules();
    await screen.findByRole("button", { name: peerEast });
    expect(screen.getByRole("button", { name: "周视图" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /周四.*31/ }));
    expect(screen.getByRole("button", { name: "日视图" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("选择排班日期")).toHaveValue("2026-12-31");
    expect(screen.getByTestId("location")).toHaveTextContent("?date=2026-12-31");
    expect(screen.queryByRole("button", { name: peerEast })).toBeNull();
    expect(screen.queryByText("已打卡 06:08")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "后一天" }));
    expect(screen.getByLabelText("选择排班日期")).toHaveValue(noticeDay);
    expect(await screen.findByRole("button", { name: peerEast })).toBeVisible();
    expect(screen.getByRole("button", { name: ownEast })).toBeVisible();
    expect(screen.queryByRole("button", { name: /添加员工|更换员工|取消排班|公开本周/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "周视图" }));
    fireEvent.click(await screen.findByRole("button", { name: /周日.*03/ }));
    expect(screen.getByLabelText("选择排班日期")).toHaveValue("2027-01-03");
    fireEvent.click(screen.getByRole("button", { name: "后一天" }));
    expect(screen.getByLabelText("选择排班日期")).toHaveValue("2027-01-04");
    expect(screen.getByTestId("location")).toHaveTextContent("?date=2027-01-04");
    await waitFor(() =>
      expect(requests).toContainEqual({
        path: "/api/v1/schedules/public-week",
        date: "2027-01-04",
        shopId: null,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "周视图" }));
    expect(await screen.findByRole("button", { name: /周一.*04/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: ownEast })).toBeNull();
    expect(unexpected).toEqual([]);
  });

  it("手机默认日视图保留通知日期，切换到其他日期后不残留原同事的详情", async () => {
    const { unexpected } = renderSchedules({ width: 390 });
    expect(screen.getByRole("button", { name: "日视图" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("button", { name: ownWest })).toBeVisible();
    fireEvent.click(await screen.findByRole("button", { name: peerEast }));
    expect(screen.getByText("小陈 · 2027-01-01 · 早班")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "前一天" }));
    expect(screen.getByText("当天暂无排班")).toBeVisible();
    expect(screen.queryByText(/小陈/)).toBeNull();
    fireEvent.change(screen.getByLabelText("选择排班日期"), { target: { value: monday } });
    expect(screen.getByTestId("location")).toHaveTextContent("?date=2026-12-28");
    expect(screen.getByRole("button", { name: /东店 2026-12-28 早班 小齐/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByRole("button", { name: ownWest })).toBeNull();
    expect(unexpected).toEqual([]);
  });

  it("调班深链直达申请页，切回周排班再返回时保留日期", async () => {
    const { unexpected } = renderSchedules({ tab: true });
    expect(screen.getByRole("tab", { name: "调班申请" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "发起调班申请" })).toBeVisible();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "周排班" }), { button: 0 });
    expect(await screen.findByRole("button", { name: ownEast })).toBeVisible();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\?date=2027-01-01$/);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "调班申请" }), { button: 0 });
    expect(screen.getByTestId("location")).toHaveTextContent("?date=2027-01-01&tab=changes");
    expect(unexpected).toEqual([]);
  });
});

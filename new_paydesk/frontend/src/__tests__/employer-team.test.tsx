import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import type { ShopSettingsUpdate, UserPublic } from "@/api/types";
import { addDaysYmd, getWeekMondayYmd, SHIFT_META, SHIFT_ORDER } from "@/lib/format";
import { ShopsPage } from "@/pages/employer/ShopsPage";
import { StaffPage } from "@/pages/employer/StaffPage";
import { commonRead, json, MANAGER, NOW, queryWrapper, shift, shops, TODAY } from "@/test/m4Fixtures";

const manager: UserPublic = { ...MANAGER, rateBp: null };
const employee: UserPublic = { ...manager, id: "employee-a", name: "员工甲", role: "employee" };
const auth = { user: manager };
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));

const slots = SHIFT_ORDER.map((key) => {
  const { label: name, timeRange, crossesMidnight } = SHIFT_META[key];
  const [start, end] = timeRange.split("–");
  return { key, name, start, end, crossesMidnight };
});
const defaults = {
  version: 9,
  rateBp: 7000,
  adCents: { morning: 2000, afternoon: 1500, evening: 2000, overnight: 1000 },
};

function openPage(route: string, user = manager, storeList = shops) {
  const users: UserPublic[] = [
    manager,
    employee,
    { ...employee, id: "emp-b", name: "小禾", version: 4, rateBp: 7825 },
    { ...employee, id: "new", name: "小雨", version: 6, status: "pending" },
  ];
  const stores = storeList.map((s) => ({ ...s, note: "", createdAt: NOW }));
  const overrides: Record<string, ShopSettingsUpdate> = {
    a: {
      version: 11,
      rateBp: 7250,
      adCents: { morning: 0, afternoon: null, evening: null, overnight: null },
    },
    b: {
      version: 0,
      rateBp: null,
      adCents: { morning: null, afternoon: null, evening: null, overnight: null },
    },
  };
  const writes: { method: string; path: string; body: unknown; requestId: string | null }[] = [];
  auth.user = user;
  setSessionUser(user);
  setSessionCsrfToken("team-test");
  vi.stubGlobal("innerWidth", 1440);
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const { pathname: path, searchParams: q } = new URL(input, "http://localhost");
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      const body = JSON.parse(String(init?.body));
      writes.push({ method, path, body, requestId: new Headers(init?.headers).get("X-Request-Id") });
      if (path === "/api/v1/users/new/approve") {
        users[3] = { ...users[3], status: "approved", version: 7 };
        return json({ user: users[3] });
      }
      if (path === "/api/v1/users/emp-b/rate") {
        users[2] = { ...users[2], rateBp: body.rateBp, version: 5 };
        return json({ user: users[2] });
      }
      if (path !== "/api/v1/shops/a/settings") throw new Error("未预期的提交 " + path);
      overrides.a = { ...body, version: 12 };
    }
    if (path === "/api/v1/users") {
      const items = users.filter(
        (p) =>
          (!q.has("status") || p.status === q.get("status")) &&
          (!q.has("role") || p.role === q.get("role")) &&
          p.name.includes(q.get("q") ?? ""),
      );
      return json({ items });
    }
    if (path === "/api/v1/shops") return json({ role: "manager", items: stores });
    if (path === "/api/v1/shift-slots") return json({ items: slots });
    if (path === "/api/v1/settings/payroll-defaults") return json(defaults);
    if (path === "/api/v1/shops/a/settings" || path === "/api/v1/shops/b/settings") {
      const shopId = path.split("/")[4];
      const settings = overrides[shopId];
      const adCents = { ...defaults.adCents };
      for (const key of SHIFT_ORDER) adCents[key] = settings.adCents[key] ?? defaults.adCents[key];
      return json({
        ...settings,
        shopId,
        effective: { rateBp: settings.rateBp ?? defaults.rateBp, adCents },
      });
    }
    if (path === "/api/v1/schedules/week") {
      const startDate = q.get("date") ?? TODAY;
      const items =
        startDate === getWeekMondayYmd(TODAY)
          ? [
              shift(),
              { ...shift("cancelled"), date: addDaysYmd(TODAY, 1), status: "cancelled" },
              { ...shift("history"), date: addDaysYmd(TODAY, -1), isHistorical: true },
            ]
          : [];
      return json({ role: "manager", startDate, endDate: addDaysYmd(startDate, 6), items });
    }
    const response = commonRead(path);
    if (response) return response;
    throw new Error("未预期的请求 " + path);
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <MemoryRouter initialEntries={["/employer/" + route]}>
      <Routes>
        <Route path="/employer/staff" element={<StaffPage />} />
        <Route path="/employer/shops" element={<ShopsPage />} />
      </Routes>
    </MemoryRouter>,
    queryWrapper(),
  );
  return { fetchMock, writes };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAllCsrfTokens();
  localStorage.clear();
});

const button = (name: string) => screen.getByRole("button", { name });
const click = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
const change = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

describe("人员与门店", () => {
  it.each(["staff?status=pending", "shops?tab=defaults"])("员工打开 %s 时不请求管理数据", (route) => {
    const { fetchMock } = openPage(route, employee);
    expect(screen.getByText("无权限访问该管理模块")).toBeVisible();
    expect(fetchMock.mock.calls.filter(([url]) => !url.endsWith("/api/v1/time"))).toHaveLength(0);
  });

  it("待审核入口只显示申请人，二次确认后携带原因及账号版本提交并刷新名单", async () => {
    const { writes } = openPage("staff?status=pending");
    await screen.findByRole("button", { name: "查看小雨" });
    expect(screen.queryByRole("button", { name: "查看小禾" })).toBeNull();
    await click("通过审核");
    const confirmation = await screen.findByRole("alertdialog");
    expect(confirmation).toHaveTextContent("小雨");
    change(within(confirmation).getByRole("textbox"), " 已核验 ");
    expect(writes).toHaveLength(0);
    await click("确认通过");
    await waitFor(() =>
      expect(writes).toEqual([
        {
          method: "POST",
          path: "/api/v1/users/new/approve",
          body: { version: 6, reason: "已核验" },
          requestId: expect.any(String),
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(screen.queryByRole("button", { name: "查看小雨" })).toBeNull());
  });

  it("一个跨店班次只计一次，忽略取消和历史班次，明细仍能查到两店", async () => {
    openPage("staff?userId=employee-a");
    await click("查看本周班次");
    const details = await screen.findByRole("dialog", { name: /员工甲.*本周排班/ });
    expect(details).toHaveTextContent(/1\s*班/);
    expect(details).toHaveTextContent("甲店");
    expect(details).toHaveTextContent("乙店");
  });

  it("从分栏切到分组卡片后，仍可查看唯一在职店长，不能停用或降级", async () => {
    const { writes } = openPage("staff");
    await screen.findByRole("table", { name: "人员名单" });
    await click("切换布局");
    await click("分组卡片");
    await click("完成");
    expect(screen.queryByRole("table", { name: "人员名单" })).toBeNull();
    await click("查看薪酬店长");
    const profile = await screen.findByRole("dialog", { name: "人员详情" });
    expect(profile).toHaveTextContent("仅一名在职店长");
    await click("账号管理");
    const menu = await screen.findByRole("dialog", { name: "账号管理" });
    expect(within(menu).queryByRole("button", { name: /停用|降为/ })).toBeNull();
    expect(writes).toHaveLength(0);
  });

  it("从人员页进入指定门店并返回同一人，专属提成跨店优先，清空预览不自动提交", async () => {
    const { writes } = openPage("staff?userId=emp-b");
    const storeButton = "查看乙店的计薪设置";
    await waitFor(() => expect(button(storeButton)).toHaveTextContent("78.25%"));
    await click(storeButton);
    expect(await screen.findByRole("button", { name: "设置乙店的计薪参数" })).toBeVisible();
    expect(await screen.findByLabelText("预览员工")).toHaveValue("emp-b");
    const back = await screen.findByRole("button", { name: "查看小禾的账号" });
    expect(back).toHaveTextContent("78.25%");
    fireEvent.click(back);
    await click("设置提成");
    const modal = await screen.findByRole("dialog", { name: /设置专属提成.*小禾/ });
    const input = within(modal).getByLabelText("专属提成百分比（%）");
    expect(input).toHaveValue("78.25");
    await click("恢复继承");
    expect(input).toHaveValue("");
    await waitFor(() => expect(modal).toHaveTextContent("72.5%"));
    expect(modal).toHaveTextContent("70%");
    expect(writes).toHaveLength(0);
    await click("保存设置");
    await waitFor(() => expect(button(storeButton)).toHaveTextContent("70%"));
    expect(button("查看甲店的计薪设置")).toHaveTextContent("72.5%");
    expect(writes).toEqual([
      {
        method: "PATCH",
        path: "/api/v1/users/emp-b/rate",
        body: { rateBp: null, version: 4 },
        requestId: expect.any(String),
      },
    ]);
  });

  it("还有停用门店时，唯一在营门店仍不可停用", async () => {
    const { writes } = openPage("shops", manager, [shops[0], { ...shops[1], status: "inactive" }]);
    await click("管理甲店");
    const menu = await screen.findByRole("dialog", { name: "门店管理" });
    expect(menu).toHaveTextContent("至少保留一家在营门店");
    expect(within(menu).queryByRole("button", { name: "停用门店" })).toBeNull();
    expect(writes).toHaveLength(0);
  });

  it("在分栏里保存门店后切换列表，不会自动弹出刚才的详情", async () => {
    openPage("shops");
    await click("设置甲店的计薪参数");
    await click("保存门店设置");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await click("切换布局");
    await click("完整列表");
    await click("完成");
    expect(screen.queryByRole("dialog")).toBeNull();
    await click("查看甲店");
    expect(await screen.findByRole("dialog", { name: "门店详情" })).toBeVisible();
  });

  it("门店投流费明确为零与留空继承分别预览和提交，保留参数版本", async () => {
    const { writes } = openPage("shops?shopId=a");
    await click("设置甲店的计薪参数");
    const modal = await screen.findByRole("dialog", { name: /门店参数.*甲店/ });
    const morning = await within(modal).findByLabelText("早班投流费");
    await waitFor(() => expect(morning).toHaveValue("0"));
    expect(within(modal).getByText("¥0")).toBeVisible();
    await click("全部恢复继承");
    expect(morning).toHaveValue("");
    expect(within(modal).queryByText("¥0")).toBeNull();
    change(within(modal).getByLabelText("门店提成比例（%）"), "0");
    change(within(modal).getByLabelText("凌晨班投流费"), "0");
    expect(within(modal).getByText("0%")).toBeVisible();
    expect(within(modal).getByText("¥0")).toBeVisible();
    expect(writes).toHaveLength(0);
    await click("保存门店设置");
    await waitFor(() =>
      expect(writes).toEqual([
        {
          method: "PUT",
          path: "/api/v1/shops/a/settings",
          requestId: expect.any(String),
          body: {
            version: 11,
            rateBp: 0,
            adCents: { morning: null, afternoon: null, evening: null, overnight: 0 },
          },
        },
      ]),
    );
  });

  it("默认参数深链直接打开编辑，四个班次必须全部填写，空值不会被当成免费", async () => {
    const { writes } = openPage("shops?tab=defaults");
    const modal = await screen.findByRole("dialog", { name: /编辑全局默认/ });
    const overnight = await within(modal).findByLabelText("凌晨班投流费");
    await waitFor(() => expect(overnight).not.toHaveValue(""));
    change(overnight, "");
    await click("保存全局默认");
    expect(within(modal).getByRole("alert")).toHaveTextContent("凌晨班投流费");
    expect(writes).toHaveLength(0);
  });
});

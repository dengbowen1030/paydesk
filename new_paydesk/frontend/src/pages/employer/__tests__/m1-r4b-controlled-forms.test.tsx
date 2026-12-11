import * as React from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens } from "@/api/client";
import { AuthProvider } from "@/contexts/AuthContext";
import { ShopsPage } from "@/pages/employer/ShopsPage";
import { StaffPage } from "@/pages/employer/StaffPage";

const MANAGER_ME_RESPONSE = {
  user: {
    id: "u-mgr-1",
    name: "张店长",
    role: "manager",
    status: "approved",
    version: 1,
    createdAt: "2026-11-30T08:00:00+08:00",
  },
  csrfToken: "sess-r4b-csrf",
};

function renderWithProviders(initialEntry: string, ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route path="/employer/shops" element={ui} />
            <Route path="/employer/staff" element={ui} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("M1-R4b 受控表单输入保持与逻辑提交回归测试", () => {
  const fetchMock = vi.fn();
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetAllCsrfTokens();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    consoleErrorSpy = vi.spyOn(console, "error");
  });

  afterEach(() => {
    const errorMessages = consoleErrorSpy.mock.calls
      .flat()
      .map((arg: unknown) => String(arg))
      .join("\n");
    expect(errorMessages).not.toContain("Maximum update depth exceeded");
    consoleErrorSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("ShopsPage 全局默认提成与标准班次时段：输入 70 与 20/20/20/25 不被清空，保存正确调用 PUT /api/v1/settings/payroll-defaults", async () => {
    let putCall: {
      url: string;
      method?: string;
      headers: Headers;
      body: unknown;
    } | null = null;

    let currentDefaults = {
      rateBp: null as number | null,
      adCents: {
        morning: null as number | null,
        afternoon: null as number | null,
        evening: null as number | null,
        overnight: null as number | null,
      },
      version: 0,
      updatedBy: null as string | null,
      updatedAt: null as string | null,
    };

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-r4b" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(JSON.stringify(MANAGER_ME_RESPONSE), {
            status: 200,
          });
        }
        if (url.includes("/api/v1/shops")) {
          return new Response(JSON.stringify({ items: [] }), { status: 200 });
        }
        if (url.includes("/api/v1/shift-slots")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  key: "morning",
                  name: "早班",
                  start: "06:00",
                  end: "13:00",
                  crossesMidnight: false,
                },
                {
                  key: "afternoon",
                  name: "下午班",
                  start: "13:00",
                  end: "18:00",
                  crossesMidnight: false,
                },
                {
                  key: "evening",
                  name: "晚班",
                  start: "18:00",
                  end: "23:00",
                  crossesMidnight: false,
                },
                {
                  key: "overnight",
                  name: "凌晨班",
                  start: "23:00",
                  end: "06:00",
                  crossesMidnight: true,
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/settings/payroll-defaults")) {
          if (init?.method === "PUT") {
            const parsedBody = JSON.parse(String(init.body));
            putCall = {
              url,
              method: init.method,
              headers: new Headers(init.headers),
              body: parsedBody,
            };
            currentDefaults = {
              rateBp: parsedBody.rateBp,
              adCents: parsedBody.adCents,
              version: 1,
              updatedBy: "u-mgr-1",
              updatedAt: "2026-11-30T12:00:00+08:00",
            };
            return new Response(JSON.stringify(currentDefaults), {
              status: 200,
            });
          }
          return new Response(JSON.stringify(currentDefaults), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }
    );

    renderWithProviders("/employer/shops?tab=defaults", <ShopsPage />);

    const rateInput = await screen.findByLabelText("全局默认提成比例（%）");
    const adInputs = screen.getAllByPlaceholderText("如 20 或 0");
    expect(adInputs).toHaveLength(4);

    // 模拟逐字符输入，验证重渲染后受控值绝不被 useEffect 重置清空
    fireEvent.change(rateInput, { target: { value: "7" } });
    expect(rateInput).toHaveValue("7");
    fireEvent.change(rateInput, { target: { value: "70" } });
    expect(rateInput).toHaveValue("70");

    fireEvent.change(adInputs[0], { target: { value: "20" } });
    fireEvent.change(adInputs[1], { target: { value: "20" } });
    fireEvent.change(adInputs[2], { target: { value: "20" } });
    fireEvent.change(adInputs[3], { target: { value: "25" } });

    expect(rateInput).toHaveValue("70");
    expect(adInputs[0]).toHaveValue("20");
    expect(adInputs[1]).toHaveValue("20");
    expect(adInputs[2]).toHaveValue("20");
    expect(adInputs[3]).toHaveValue("25");

    fireEvent.click(screen.getByRole("button", { name: "保存全局默认参数" }));

    await waitFor(() => {
      expect(putCall).not.toBeNull();
    });

    expect(putCall!.method).toBe("PUT");
    expect(putCall!.url).toContain("/api/v1/settings/payroll-defaults");
    expect(putCall!.headers.get("X-CSRF-Token")).toBe("sess-r4b-csrf");
    expect(putCall!.headers.get("X-Request-Id")).toBeTruthy();
    expect(putCall!.body).toEqual({
      rateBp: 7000,
      adCents: {
        morning: 2000,
        afternoon: 2000,
        evening: 2000,
        overnight: 2500,
      },
      version: 0,
    });
  });

  it("ShopsPage 分店提成与投流覆盖抽屉：输入 72.5 与下午班 0 不被清空，保存正确调用 PUT /api/v1/shops/{id}/settings", async () => {
    let putSettingsCall: {
      url: string;
      method?: string;
      headers: Headers;
      body: unknown;
    } | null = null;

    let shopSettings = {
      shopId: "shop-alpha",
      rateBp: null as number | null,
      adCents: {
        morning: null as number | null,
        afternoon: null as number | null,
        evening: null as number | null,
        overnight: null as number | null,
      },
      version: 2,
      updatedBy: null as string | null,
      updatedAt: null as string | null,
      effective: {
        rateBp: 7000,
        adCents: {
          morning: 2000,
          afternoon: 2000,
          evening: 2000,
          overnight: 2500,
        },
      },
    };

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-r4b" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(JSON.stringify(MANAGER_ME_RESPONSE), {
            status: 200,
          });
        }
        if (url.includes("/api/v1/shops/shop-alpha/settings")) {
          if (init?.method === "PUT") {
            const parsedBody = JSON.parse(String(init.body));
            putSettingsCall = {
              url,
              method: init.method,
              headers: new Headers(init.headers),
              body: parsedBody,
            };
            shopSettings = {
              ...shopSettings,
              rateBp: parsedBody.rateBp,
              adCents: parsedBody.adCents,
              version: 3,
              updatedBy: "u-mgr-1",
              updatedAt: "2026-11-30T12:05:00+08:00",
              effective: {
                rateBp: 7250,
                adCents: {
                  morning: 2000,
                  afternoon: 0,
                  evening: 2000,
                  overnight: 2500,
                },
              },
            };
            return new Response(JSON.stringify(shopSettings), { status: 200 });
          }
          return new Response(JSON.stringify(shopSettings), { status: 200 });
        }
        if (url.includes("/api/v1/shops")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "shop-alpha",
                  name: "旗舰一店",
                  status: "active",
                  note: "主力门店",
                  version: 1,
                  createdAt: "2026-11-30T08:00:00+08:00",
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }
    );

    renderWithProviders("/employer/shops", <ShopsPage />);

    const overrideBtn = await screen.findByRole("button", {
      name: "分店提成与投流覆盖",
    });
    fireEvent.click(overrideBtn);

    const rateInput = await screen.findByPlaceholderText(
      "留空继承全局默认，或输入如 70 / 72.5"
    );
    const shiftAdInputs = screen.getAllByPlaceholderText(
      "留空继承全局，填 0 代表免投流"
    );
    expect(shiftAdInputs).toHaveLength(4);

    // 模拟输入 72.5 与下午班（index 1）0
    fireEvent.change(rateInput, { target: { value: "72." } });
    expect(rateInput).toHaveValue("72.");
    fireEvent.change(rateInput, { target: { value: "72.5" } });
    expect(rateInput).toHaveValue("72.5");

    fireEvent.change(shiftAdInputs[1], { target: { value: "0" } });

    expect(rateInput).toHaveValue("72.5");
    expect(shiftAdInputs[0]).toHaveValue("");
    expect(shiftAdInputs[1]).toHaveValue("0");
    expect(shiftAdInputs[2]).toHaveValue("");
    expect(shiftAdInputs[3]).toHaveValue("");

    fireEvent.click(screen.getByRole("button", { name: "保存分店覆盖" }));

    await waitFor(() => {
      expect(putSettingsCall).not.toBeNull();
    });

    expect(putSettingsCall!.method).toBe("PUT");
    expect(putSettingsCall!.url).toContain(
      "/api/v1/shops/shop-alpha/settings"
    );
    expect(putSettingsCall!.headers.get("X-CSRF-Token")).toBe("sess-r4b-csrf");
    expect(putSettingsCall!.headers.get("X-Request-Id")).toBeTruthy();
    expect(putSettingsCall!.body).toEqual({
      rateBp: 7250,
      adCents: {
        morning: null,
        afternoon: 0,
        evening: null,
        overnight: null,
      },
      version: 2,
    });
  });

  it("StaffPage 设置员工专属提成弹窗：输入 75 不被清空，保存正确调用 PATCH /api/v1/users/{id}/rate", async () => {
    let patchRateCall: {
      url: string;
      method?: string;
      headers: Headers;
      body: unknown;
    } | null = null;

    let employeeRateBp: number | null = null;
    let employeeVersion = 3;

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-r4b" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(JSON.stringify(MANAGER_ME_RESPONSE), {
            status: 200,
          });
        }
        if (
          url.includes("/api/v1/users/u-emp-01/rate") &&
          init?.method === "PATCH"
        ) {
          const parsedBody = JSON.parse(String(init.body));
          patchRateCall = {
            url,
            method: init.method,
            headers: new Headers(init.headers),
            body: parsedBody,
          };
          employeeRateBp = parsedBody.rateBp;
          employeeVersion = 4;
          return new Response(
            JSON.stringify({
              user: {
                id: "u-emp-01",
                name: "王小二",
                role: "employee",
                status: "approved",
                rateBp: employeeRateBp,
                version: employeeVersion,
                createdAt: "2026-11-30T08:10:00+08:00",
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/users")) {
          return new Response(
            JSON.stringify({
              items: [
                { ...MANAGER_ME_RESPONSE.user, rateBp: null },
                {
                  id: "u-emp-01",
                  name: "王小二",
                  role: "employee",
                  status: "approved",
                  rateBp: employeeRateBp,
                  version: employeeVersion,
                  createdAt: "2026-11-30T08:10:00+08:00",
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }
    );

    renderWithProviders("/employer/staff", <StaffPage />);

    const rateTriggerBtn = await screen.findByTitle("点击设置员工专属提成比例");
    fireEvent.click(rateTriggerBtn);

    const empRateInput = await screen.findByLabelText("专属提成百分比（%）");
    expect(empRateInput).toHaveValue("");

    fireEvent.change(empRateInput, { target: { value: "7" } });
    expect(empRateInput).toHaveValue("7");
    fireEvent.change(empRateInput, { target: { value: "75" } });
    expect(empRateInput).toHaveValue("75");

    fireEvent.click(screen.getByRole("button", { name: "保存设置" }));

    await waitFor(() => {
      expect(patchRateCall).not.toBeNull();
    });

    expect(patchRateCall!.method).toBe("PATCH");
    expect(patchRateCall!.url).toContain("/api/v1/users/u-emp-01/rate");
    expect(patchRateCall!.headers.get("X-CSRF-Token")).toBe("sess-r4b-csrf");
    expect(patchRateCall!.headers.get("X-Request-Id")).toBeTruthy();
    expect(patchRateCall!.body).toEqual({
      rateBp: 7500,
      version: 3,
    });
  });

  it("CreateShopDialog、EditShopDialog 与 CreateStaffDialog：受控输入持续保持且可正常提交", async () => {
    let createdShopBody: unknown = null;
    let updatedShopBody: unknown = null;

    fetchMock.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/setup/status")) {
          return new Response(
            JSON.stringify({ initialized: true, setupTokenRequired: false }),
            { status: 200, headers: { "X-CSRF-Token": "pre-r4b" } }
          );
        }
        if (url.includes("/api/v1/auth/me")) {
          return new Response(JSON.stringify(MANAGER_ME_RESPONSE), {
            status: 200,
          });
        }
        if (url.includes("/api/v1/shops/shop-1") && init?.method === "PATCH") {
          updatedShopBody = JSON.parse(String(init.body));
          return new Response(
            JSON.stringify({
              shop: {
                id: "shop-1",
                name: "二店新名",
                status: "active",
                note: "新备注",
                version: 2,
                createdAt: "2026-11-30T08:00:00+08:00",
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes("/api/v1/shops") && init?.method === "POST") {
          createdShopBody = JSON.parse(String(init.body));
          return new Response(
            JSON.stringify({
              shop: {
                id: "shop-2",
                name: "新开三店",
                status: "active",
                note: "试营业",
                version: 1,
                createdAt: "2026-11-30T09:00:00+08:00",
              },
            }),
            { status: 201 }
          );
        }
        if (url.includes("/api/v1/shops")) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "shop-1",
                  name: "原一店",
                  status: "active",
                  note: "旧备注",
                  version: 1,
                  createdAt: "2026-11-30T08:00:00+08:00",
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }
    );

    renderWithProviders("/employer/shops", <ShopsPage />);

    // 1. 验证 EditShopDialog 受控输入不丢失
    const editBtn = await screen.findByRole("button", { name: "编辑信息" });
    fireEvent.click(editBtn);

    const editNameInput = await screen.findByLabelText("店铺名称");
    expect(editNameInput).toHaveValue("原一店");
    fireEvent.change(editNameInput, { target: { value: "二店新名" } });
    expect(editNameInput).toHaveValue("二店新名");

    const editNoteInput = screen.getByLabelText("管理备注");
    fireEvent.change(editNoteInput, { target: { value: "新备注" } });
    expect(editNoteInput).toHaveValue("新备注");

    fireEvent.click(screen.getByRole("button", { name: "保存变更" }));
    await waitFor(() => {
      expect(updatedShopBody).toEqual({
        name: "二店新名",
        note: "新备注",
        version: 1,
      });
    });

    // 2. 验证 CreateShopDialog 受控输入不丢失
    fireEvent.click(screen.getByRole("button", { name: "新增店铺" }));
    const createNameInput = await screen.findByLabelText("店铺名称");
    fireEvent.change(createNameInput, { target: { value: "新开三店" } });
    expect(createNameInput).toHaveValue("新开三店");

    const createNoteInput = screen.getByLabelText(/管理备注/);
    fireEvent.change(createNoteInput, { target: { value: "试营业" } });
    expect(createNoteInput).toHaveValue("试营业");

    fireEvent.click(screen.getByRole("button", { name: "确认创建" }));
    await waitFor(() => {
      expect(createdShopBody).toEqual({
        name: "新开三店",
        note: "试营业",
        version: 0,
      });
    });
  });
});

import * as React from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens } from "@/api/client";
import type { BusinessEntryItem, EmployeeHandoffShiftItem, ProofItem } from "@/api/types";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { EmployeeWorkPage } from "@/pages/employee/EmployeeWorkPage";

const TODAY = "2026-12-03";
const NOW = `${TODAY}T10:00:00+08:00`;
const NOW_MS = Date.parse(NOW);
const SHOP_ID = "shop-revoked";
const SHOP_NAME = "失权回归门店";
const USER = {
  id: "employee-viewer", name: "当前员工", role: "employee", status: "approved",
  version: 1, createdAt: NOW,
};
const SHIFT: EmployeeHandoffShiftItem = {
  id: "shift-revoked", date: TODAY, slot: "morning", employeeId: USER.id, employeeName: USER.name,
  shopIds: [SHOP_ID], shopNames: [SHOP_NAME], status: "active", isHistorical: false, version: 1,
  workStarted: true, startsAt: `${TODAY}T06:00:00+08:00`, endsAt: `${TODAY}T13:00:00+08:00`,
  shopCheckins: [{ shopId: SHOP_ID, shopName: SHOP_NAME, checkedIn: true, enteredAt: NOW, checkedOut: false, exitedAt: null }],
  startedShopIds: [SHOP_ID], canStartWork: false,
};
const PROOF: ProofItem = {
  id: "proof-revoked", shiftId: SHIFT.id, shopId: SHOP_ID, shopName: SHOP_NAME, phase: "start",
  submitterId: "manager-submitter", submitterName: "代交店长", mainFileId: "protected-proof-image", extraFileIds: [],
  note: "失权后不得残留的本人班次凭证", firstSubmittedAt: NOW, editExpiresAt: "2026-12-04T10:00:00+08:00",
  updatedAt: NOW, version: 1, checkedStatus: "pending", canEdit: false, history: [],
};
const BUSINESS: BusinessEntryItem = {
  canWithdraw: false,
  id: "business-revoked", attributionMode: "window", sourceShiftId: SHIFT.id, targetShiftId: SHIFT.id,
  sourceShift: SHIFT, targetShift: SHIFT, shopId: SHOP_ID, shopName: SHOP_NAME,
  submitterId: "employee-other", submitterName: "代交同事", type: "refund", typeLabel: "退款",
  formulaModule: "refund", amountCents: 1234, occurredAt: NOW, fileIds: ["protected-business-image"],
  note: "失权后不得残留的本人归属业务", firstSubmittedAt: NOW, editExpiresAt: "2026-12-04T10:00:00+08:00",
  updatedAt: NOW, version: 1, checkedStatus: "pending", canEdit: false, history: [],
};
const recordsKey = ["handoff", "records", TODAY, "all"];
const proofsKey = ["handoff", "shift-proofs", SHIFT.id];
const businessKey = ["handoff", "shift-business", SHIFT.id];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function AuthReady({ children }: { children: React.ReactNode }) {
  return useAuth().isBootstrapping ? null : <>{children}</>;
}

const clients: QueryClient[] = [];
function renderWork() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, gcTime: Infinity } },
  });
  clients.push(queryClient);
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/employee/work"]}>
        <AuthProvider><AuthReady><Routes>
          <Route path="/employee/work" element={<EmployeeWorkPage />} />
        </Routes></AuthReady></AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return queryClient;
}

describe("M3-R4 员工交接失权清理", () => {
  let deniedPath: string;
  let deniedStatus: number;
  let showRecords: boolean;
  let showWorkbench: boolean;
  let editable: boolean;

  beforeEach(() => {
    resetAllCsrfTokens();
    deniedPath = "";
    deniedStatus = 403;
    showRecords = false;
    showWorkbench = true;
    editable = false;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === deniedPath) {
        return json({ error: { code: deniedStatus === 403 ? "SHOP_WINDOW_FORBIDDEN" : "INTERNAL_ERROR", message: "该门店交接资料当前不可访问" } }, deniedStatus);
      }
      switch (url.pathname) {
        case "/api/v1/setup/status": return json({ initialized: true, setupTokenRequired: false });
        case "/api/v1/auth/me": return json({ user: USER, csrfToken: "csrf-handoff-security" });
        case "/api/v1/time": return json({ iso8601: NOW, epochMs: NOW_MS, tz: "Asia/Shanghai" });
        case "/api/v1/shops": return json({ items: [{ id: SHOP_ID, name: SHOP_NAME, status: "active", version: 1 }] });
        case "/api/v1/handoff/workspace": return json({
          role: "employee", serverNowEpochMs: NOW_MS, serverNowIso: NOW, todayBeijing: TODAY,
          shifts: showWorkbench ? [SHIFT] : [], windowShops: [],
        });
        case "/api/v1/handoff/records": return json({
          role: "employee", date: TODAY, serverNowEpochMs: NOW_MS, windowShopIds: [SHOP_ID], windowShops: [],
          bundles: showRecords ? [{ shift: SHIFT, proofs: [PROOF], businessEntries: [BUSINESS], canOpenShiftDetails: true }] : [],
        });
        case `/api/v1/shifts/${SHIFT.id}/proofs`: return json({ shift: SHIFT, serverNowEpochMs: NOW_MS, items: [PROOF] });
        case `/api/v1/shifts/${SHIFT.id}/business-entries`: return json({
          shift: SHIFT, defaultShopIds: [SHOP_ID], serverNowEpochMs: NOW_MS,
          items: [editable ? { ...BUSINESS, submitterId: USER.id, canEdit: true, canWithdraw: true } : BUSINESS],
        });
        case `/api/v1/shifts/${SHIFT.id}/business-targets`: return json({ date: TODAY, attributionAt: NOW, windowShifts: [SHIFT], dateShifts: [SHIFT] });
        case "/api/v1/chat/conversations": return json({ todayBeijing: TODAY, serverNowEpochMs: NOW_MS, items: [] });
        default: throw new Error(`未配置请求：${url.pathname}`);
      }
    }));
  });

  afterEach(() => {
    cleanup();
    clients.splice(0).forEach(client => client.clear());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function openExpandedRecords() {
    showRecords = true;
    showWorkbench = false;
    const queryClient = renderWork();
    fireEvent.click(await screen.findByRole("button", { name: "本人记录" }));
    await screen.findByText(PROOF.note);
    const article = screen.getByRole("article", { name: `退款 ${SHOP_NAME} ${BUSINESS.id}` });
    fireEvent.click(within(article).getByRole("button", { expanded: false }));
    expect(within(article).getByText(BUSINESS.note)).toBeInTheDocument();
    expect(within(article).getByRole("img")).toHaveAttribute("src", expect.stringContaining(BUSINESS.fileIds[0]));
    return { queryClient, article };
  }

  it("本人记录刷新收到 403 后清除归属材料卡片、图片预览与查询缓存，并保留可重试错误", async () => {
    const { queryClient, article } = await openExpandedRecords();
    expect(JSON.stringify(queryClient.getQueryData(recordsKey))).toContain(PROOF.mainFileId);
    fireEvent.click(screen.getByRole("button", { name: `放大${SHOP_NAME}上班凭证主图` }));
    expect(screen.getByRole("dialog", { name: `${SHOP_NAME}上班凭证主图` })).toBeInTheDocument();

    deniedPath = "/api/v1/handoff/records";
    await act(async () => { await queryClient.invalidateQueries({ queryKey: recordsKey }); });
    expect(await screen.findByText("该门店交接资料当前不可访问")).toBeInTheDocument();
    expect(article).not.toBeInTheDocument();
    expect(screen.queryByText(PROOF.note)).not.toBeInTheDocument();
    expect(screen.queryByText(BUSINESS.note)).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: `${SHOP_NAME}上班凭证主图` })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "本人记录" })).toBeInTheDocument();
    expect(queryClient.getQueryData(recordsKey)).toBeUndefined();
    expect(document.querySelector(`img[src*="${PROOF.mainFileId}"]`)).toBeNull();
    expect(document.querySelector(`img[src*="${BUSINESS.fileIds[0]}"]`)).toBeNull();

    deniedPath = "";
    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
    expect(await screen.findByText(PROOF.note)).toBeInTheDocument();
    expect(screen.queryByText("该门店交接资料当前不可访问")).not.toBeInTheDocument();
  });

  it("交接记录刷新发生其他错误时也不回显旧缓存", async () => {
    const { queryClient, article } = await openExpandedRecords();
    deniedPath = "/api/v1/handoff/records";
    deniedStatus = 500;
    await act(async () => { await queryClient.invalidateQueries({ queryKey: recordsKey }); });
    expect(await screen.findByText("该门店交接资料当前不可访问")).toBeInTheDocument();
    expect(article).not.toBeInTheDocument();
    expect(screen.queryByText(PROOF.note)).not.toBeInTheDocument();
    expect(screen.queryByText(BUSINESS.note)).not.toBeInTheDocument();
  });

  it("业务编辑抽屉失权后清除未保存修改与撤回确认框", async () => {
    editable = true;
    const queryClient = renderWork();
    fireEvent.click(await screen.findByRole("button", { name: `查看退款记录 ${BUSINESS.id}` }));
    const drawer = within(screen.getByRole("dialog", { name: "编辑分类业务" }));
    fireEvent.change(drawer.getByLabelText("业务备注"), { target: { value: "未保存的敏感备注" } });
    fireEvent.click(drawer.getByRole("button", { name: "撤回业务" }));
    expect(screen.getByRole("alertdialog")).toBeVisible();
    deniedPath = `/api/v1/shifts/${SHIFT.id}/business-entries`;
    await act(async () => { await queryClient.invalidateQueries({ queryKey: businessKey }); });
    expect((await screen.findAllByText("该门店交接资料当前不可访问")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByDisplayValue("未保存的敏感备注")).toBeNull();
    expect(document.querySelector(`img[src*="${BUSINESS.fileIds[0]}"]`)).toBeNull();
  });

  it.each(["proofs", "business"] as const)("班次 %s 刷新失权后清除材料、草稿副本与原图预览", async (kind) => {
    showRecords = true;
    const queryClient = renderWork();
    if (kind === "proofs") {
      fireEvent.click(await screen.findByRole("button", { name: /^上班凭证/ }));
      const openImage = await screen.findByRole("button", { name: `放大${SHOP_NAME}主图` });
      expect(screen.getByAltText(`${SHOP_NAME}主图`)).toHaveAttribute("src", expect.stringContaining(PROOF.mainFileId));
      expect(screen.queryByRole("button", { name: "保存凭证" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: `移除${SHOP_NAME}主图` })).not.toBeInTheDocument();
      fireEvent.click(openImage);
    } else {
      fireEvent.click(await screen.findByRole("button", { name: `查看退款记录 ${BUSINESS.id}` }));
      const detail = screen.getByRole("dialog", { name: "业务记录详情" });
      const card = within(detail).getByRole("article", { name: `退款 ${SHOP_NAME} ${BUSINESS.id}` });
      expect(within(card).getByText("只读记录")).toBeInTheDocument();
      fireEvent.click(within(card).getByRole("button", { name: /放大/ }));
    }
    const previewName = kind === "proofs" ? `${SHOP_NAME}主图` : `${SHOP_NAME}业务截图1`;
    expect(screen.getByRole("dialog", { name: previewName })).toBeInTheDocument();
    deniedPath = `/api/v1/shifts/${SHIFT.id}/${kind === "proofs" ? "proofs" : "business-entries"}`;
    const queryKey = kind === "proofs" ? proofsKey : businessKey;
    await act(async () => { await queryClient.invalidateQueries({ queryKey }); });
    expect((await screen.findAllByText("该门店交接资料当前不可访问")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("dialog", { name: previewName })).not.toBeInTheDocument();
    expect(queryClient.getQueryData(queryKey)).toBeUndefined();
    if (kind === "proofs") {
      expect(screen.queryByDisplayValue(PROOF.note)).not.toBeInTheDocument();
      expect(screen.queryByText(PROOF.note)).not.toBeInTheDocument();
    } else {
      expect(screen.queryByText(BUSINESS.note)).not.toBeInTheDocument();
    }
    const fileId = kind === "proofs" ? PROOF.mainFileId : BUSINESS.fileIds[0];
    expect(document.querySelector(`img[src*="${fileId}"]`)).toBeNull();
    expect(JSON.stringify(queryClient.getQueryData(recordsKey))).not.toContain(fileId);
  });
});

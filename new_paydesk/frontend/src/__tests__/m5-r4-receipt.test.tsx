import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { saveDownload } from "@/api/m5";
import { EmployerImportPage } from "@/pages/employer/EmployerImportPage";
import { commonRead, json, MANAGER, queryWrapper } from "@/test/m4Fixtures";
import { preview } from "@/test/m5Fixtures";

vi.mock("@/api/m5", async importOriginal => ({ ...await importOriginal<typeof import("@/api/m5")>(), saveDownload: vi.fn() }));
beforeEach(() => { setSessionUser(MANAGER); setSessionCsrfToken("receipt-csrf"); vi.mocked(saveDownload).mockClear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); resetAllCsrfTokens(); });

function installReceipt(redactedRetry: boolean) {
  const commits: RequestInit[] = [];
  let committed = false;
  const batch = () => committed ? { ...preview, batch: { ...preview.batch, status: "committed", version: 2 } } : preview;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = new URL(String(input), "http://localhost").pathname;
    if (path === "/api/v1/imports/preview") return json(preview);
    if (path === "/api/v1/imports/batch-1/commit") {
      commits.push(init);
      if (redactedRetry && commits.length === 1) return json({ error: { code: "INTERNAL_ERROR", message: "网络中断，尚未收到导入回执" } }, 500);
      committed = true;
      return json({ batch: batch().batch, importedCount: 1, revisedCount: 0, skippedCount: 0, duplicate: redactedRetry, accounts: [{ userId: "created-user", name: "新建员工", initialPassword: redactedRetry ? "" : "Initial-test-123" }], warnings: redactedRetry ? ["初始密码未保留在重试回执中，请到人员管理重置密码。"] : [] });
    }
    if (path === "/api/v1/imports") return json({ items: committed ? [batch().batch] : [] });
    if (path === "/api/v1/imports/batch-1") return json(batch());
    if (path.endsWith("/reconciliation")) return json({ importId: "batch-1", status: "not_run", comparedShifts: 0, comparedEmployeeMonths: 0, comparedShopMonths: 0, differenceCount: 0, message: "尚未执行", details: [] });
    if (path === "/api/v1/manual-shifts") return json({ items: [], total: 0 });
    const common = commonRead(path); if (common) return common;
    throw new Error(`缺少 mock ${path}`);
  }));
  return commits;
}
async function previewAndCommit() {
  render(<EmployerImportPage />, { wrapper: queryWrapper().wrapper });
  fireEvent.click(screen.getByRole("button", { name: "上传旧账" }));
  fireEvent.change(screen.getByLabelText("选择 v1～v6 旧版 JSON 原档（最多 4 MiB）"), { target: { files: [new File(["{}"], "source.json", { type: "application/json" })] } });
  fireEvent.click(screen.getByRole("button", { name: "上传并预览" }));
  fireEvent.click(await screen.findByRole("button", { name: "下一步" }));
  const reason = await screen.findByLabelText("导入 / 修订原因（必填）");
  fireEvent.change(reason, { target: { value: "确认账号导入" } });
  fireEvent.click(screen.getByRole("button", { name: "检查并确认导入" }));
  const dialog = screen.getByRole("alertdialog", { name: "确认导入旧账" });
  fireEvent.click(within(dialog).getByRole("button", { name: "确认执行" }));
}
describe("M5 R4 导入账号回执", () => {
  it("首次有密码回执继续支持显隐和下载有效账号清单", async () => {
    const commits = installReceipt(false); await previewAndCommit();
    const show = await screen.findByRole("button", { name: "显示初始密码" });
    expect(screen.getByText("以下新建账号初始密码仅本次展示，请妥善保存并交本人修改。")).toBeInTheDocument();
    expect(screen.queryByText("Initial-test-123")).not.toBeInTheDocument();
    fireEvent.click(show); expect(screen.getByText("Initial-test-123")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "下载账号清单" }));
    expect(saveDownload).toHaveBeenCalledTimes(1);
    const [blob, name] = vi.mocked(saveDownload).mock.calls[0];
    expect(name).toBe("paydesk-initial-accounts.csv");
    const csv = await new Promise<string>(resolve => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(blob); });
    expect(csv).toContain('"新建员工","Initial-test-123"'); expect(commits).toHaveLength(1);
  });
  it("脱敏重试仅显示账号已创建需重置，不伪装密码或提供空清单", async () => {
    const commits = installReceipt(true); await previewAndCommit();
    const dialog = screen.getByRole("alertdialog", { name: "确认导入旧账" });
    fireEvent.click(await within(dialog).findByRole("button", { name: "重试本次操作" }));
    expect(await screen.findByText("以下账号已创建，本次回执不含初始密码。请到人员管理重置密码。")).toBeInTheDocument();
    expect(screen.getByText("新建员工 · 已创建，需重置密码")).toBeInTheDocument();
    expect(screen.getByText("初始密码未保留在重试回执中，请到人员管理重置密码。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "显示初始密码" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "下载账号清单" })).not.toBeInTheDocument();
    expect(screen.queryByText("••••••••")).not.toBeInTheDocument();
    expect(screen.queryByText("以下新建账号初始密码仅本次展示，请妥善保存并交本人修改。")).not.toBeInTheDocument();
    expect(saveDownload).not.toHaveBeenCalled();
    await waitFor(() => expect(commits).toHaveLength(2));
    expect(new Headers(commits[0].headers).get("X-Request-Id")).toBe(new Headers(commits[1].headers).get("X-Request-Id"));
  });
});

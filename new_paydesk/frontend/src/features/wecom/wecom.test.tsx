import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { wecomApi, type WecomConfig, type WecomRecord } from "@/api/wecom";
import { EMPLOYEE_NAV_ITEMS, findEmployerNavItemByPath } from "@/config/navigation";
import { EmployerWecomPage } from "@/pages/employer/EmployerWecomPage";
import { EmployerWecomRecordsPage } from "@/pages/employer/EmployerWecomRecordsPage";
import { MANAGER, NOW, json, queryWrapper } from "@/test/m4Fixtures";

function configuration(): WecomConfig {
  return {
    version: 3, summaryTime: "22:00", failureCount: 2,
    bots: [
      { id: "env", source: "environment", name: "原运营群", enabled: true, configured: true },
      { id: "bot1", source: "managed", name: "店长群", enabled: true, configured: true },
      { id: "bot2", source: "managed", name: "旧群", enabled: false, configured: true },
    ],
    routes: { refund: "env", salary_transfer: null, review_extras: null, daily_summary: "env", alert: "bot1" },
  };
}

const failed: WecomRecord = {
  id: "a1", botId: "bot1", botName: "店长群", kind: "refund_update", status: "partial",
  attempts: 3, summary: "部分退款截图未送达", lastError: "请求超时", canRetry: true,
  retryCount: 0, createdAt: NOW, nextAttemptAt: null, sentAt: null,
};

const sampleAddress = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=fixture_test_only";
const action = (name: string) => screen.getByRole("button", { name });
const change = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const botAction = (name: string, button: string) =>
  within(screen.getByRole("article", { name })).getByRole("button", { name: button });

function open(records = false) {
  const { wrapper, client } = queryWrapper();
  render(<MemoryRouter>{records ? <EmployerWecomRecordsPage /> : <EmployerWecomPage />}</MemoryRouter>, { wrapper });
  return client;
}

beforeEach(() => {
  setSessionUser(MANAGER);
  setSessionCsrfToken("test-csrf");
  vi.stubGlobal("fetch", vi.fn(async () => json({ error: { code: "INTERNAL_ERROR" } }, 500)));
  vi.spyOn(wecomApi, "config").mockResolvedValue(configuration());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetAllCsrfTokens();
});

describe("企业微信通知设置", () => {
  it("两个入口只出现在店长的数据与系统导航", () => {
    for (const path of ["/employer/wecom", "/employer/wecom-records"]) {
      expect(findEmployerNavItemByPath(path)).toMatchObject({ path, groupTitle: "数据与系统", implemented: true });
      expect(EMPLOYEE_NAV_ITEMS.some((item) => item.path === path)).toBe(false);
    }
  });

  it("环境机器人只读，敏感通知默认关闭，保存明确选择的对象和汇总时间", async () => {
    const save = vi.spyOn(wecomApi, "saveConfig").mockImplementation(async (body) => ({
      ...configuration(), ...body, version: 4,
    }));
    open();
    expect(await screen.findByLabelText("换号调薪")).toHaveValue("");
    expect(screen.getByLabelText("凭证额外金额")).toHaveValue("");
    expect(within(screen.getByLabelText("失败告警")).queryByText("旧群")).not.toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: "原运营群" })).queryByText("编辑")).not.toBeInTheDocument();
    expect(screen.getByText("查看发送记录")).toHaveAttribute("href", "/employer/wecom-records");
    change("换号调薪", "bot1");
    change("退款通知", "");
    change("汇总时间（北京时间）", "06:13");
    expect(action("添加机器人")).toBeDisabled();
    fireEvent.click(action("保存通知设置"));
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      version: 3, summaryTime: "06:13",
      routes: { ...configuration().routes, refund: null, salary_transfer: "bot1" },
    }, expect.any(String)));
    await waitFor(() => expect(action("保存通知设置")).toBeDisabled());
    expect(screen.getByLabelText("换号调薪")).toHaveValue("bot1");
  });

  it("失效绑定要求显式关闭或替换，阻止误存", async () => {
    const config = configuration();
    config.routes.refund = "missing";
    vi.mocked(wecomApi.config).mockResolvedValue(config);
    open();
    expect(await screen.findByText(/退款通知的绑定已失效/)).toBeVisible();
    change("汇总时间（北京时间）", "05:20");
    expect(action("保存通知设置")).toBeDisabled();
    change("退款通知", "");
    expect(action("保存通知设置")).toBeEnabled();
  });

  it("配置冲突重新拉取版本，不会把过期内容自动覆盖到新版", async () => {
    const config = configuration();
    vi.mocked(wecomApi.config).mockResolvedValueOnce(config)
      .mockResolvedValue({ ...config, version: 5, summaryTime: "21:25" });
    vi.mocked(fetch).mockResolvedValueOnce(json({ error: { code: "VERSION_CONFLICT" } }, 409));
    open();
    await screen.findByLabelText("汇总时间（北京时间）");
    change("汇总时间（北京时间）", "20:30");
    fireEvent.click(action("保存通知设置"));
    await waitFor(() => expect(screen.getByLabelText("汇总时间（北京时间）")).toHaveValue("21:25"));
    expect(action("保存通知设置")).toBeDisabled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("更换地址只提交至目标机器人，拒绝回显服务端错误中的地址", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(json({ error: { code: "VALIDATION_ERROR", message: sampleAddress } }, 422));
    open();
    await screen.findByRole("article", { name: "店长群" });
    fireEvent.click(botAction("店长群", "编辑"));
    fireEvent.click(action("替换地址"));
    change("新 Webhook 地址", sampleAddress);
    fireEvent.click(action("保存机器人"));
    expect(await screen.findByText("内容已隐藏")).toBeVisible();
    expect(document.body.textContent).not.toContain("fixture_test_only");
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toMatchObject({
      version: 3, id: "bot1", webhookUrl: sampleAddress,
    });
    fireEvent.click(action("取消"));
    expect(screen.queryByLabelText("新 Webhook 地址")).not.toBeInTheDocument();
  });

  it("新建只将有效地址交给同源认证接口，关闭后不留地址", async () => {
    const config = configuration();
    config.bots.push({ id: "new", source: "managed", name: "值班群", enabled: true, configured: true });
    vi.mocked(fetch).mockResolvedValueOnce(json({ ...config, version: 4 }));
    const client = open();
    fireEvent.click(await screen.findByRole("button", { name: "添加机器人" }));
    expect(screen.getByLabelText("Webhook 地址")).toHaveAttribute("type", "password");
    change("机器人名称", " 值班群 ");
    change("Webhook 地址", "https://example.invalid/invalid");
    fireEvent.click(action("保存机器人"));
    expect(screen.getByText(/完整有效的 Webhook/)).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    change("Webhook 地址", sampleAddress);
    fireEvent.click(action("保存机器人"));
    await screen.findByRole("article", { name: "值班群" });
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/v1/wecom/bots");
    expect(options).toMatchObject({
      method: "POST", credentials: "include",
      headers: { "X-CSRF-Token": "test-csrf", "X-Request-Id": expect.any(String) },
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      name: "值班群", enabled: true, version: 3, webhookUrl: sampleAddress,
    });
    expect(JSON.stringify(client.getQueryData(["wecom", "config"]))).not.toContain("fixture_test_only");
    expect(document.body.innerHTML).not.toContain("fixture_test_only");
    fireEvent.click(botAction("值班群", "编辑"));
    expect(screen.queryByLabelText("Webhook 地址")).not.toBeInTheDocument();
    fireEvent.click(action("替换地址"));
    expect(screen.getByLabelText("新 Webhook 地址")).toHaveValue("");
  });

  it("停用列出将解除的绑定，撤销替换后不发送地址字段", async () => {
    const save = vi.spyOn(wecomApi, "saveBot").mockResolvedValue({ ...configuration(), version: 4 });
    open();
    await screen.findByRole("article", { name: "店长群" });
    fireEvent.click(botAction("店长群", "编辑"));
    fireEvent.click(action("替换地址"));
    change("新 Webhook 地址", sampleAddress);
    fireEvent.click(action("保留原地址"));
    fireEvent.click(screen.getByRole("switch", { name: "启用机器人" }));
    expect(screen.getByText(/停用后会自动解除/)).toHaveTextContent("失败告警");
    fireEvent.click(action("停用并解除绑定"));
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      version: 3, id: "bot1", name: "店长群", enabled: false,
    }, expect.any(String)));
  });

  it("测试必须先确认，发生网络异常后同号重试，确认前允许取消", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(json({ id: "queued" }));
    open();
    await screen.findByRole("article", { name: "旧群" });
    fireEvent.click(botAction("旧群", "发送测试"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("该机器人已停用");
    fireEvent.click(action("取消"));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(botAction("店长群", "发送测试"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("店长群");
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(action("确认发送"));
    await screen.findByText(/尚未确认操作结果/);
    fireEvent.click(action("确认发送"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(fetch).toHaveBeenCalledTimes(2);
    const ids = vi.mocked(fetch).mock.calls.map(([url, init]) => {
      expect(url).toBe("/api/v1/wecom/bots/bot1/test");
      expect(init?.body).toBe("{}");
      return new Headers(init?.headers).get("X-Request-Id");
    });
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
  });
});

describe("企业微信发送记录", () => {
  it("按状态、类型和机器人组合筛选，换条件回到第一页，重置清空筛选", async () => {
    const records = vi.spyOn(wecomApi, "records").mockResolvedValue({ items: [failed], total: 21, failureCount: 2 });
    open(true);
    await screen.findByText("部分退款截图未送达");
    expect(screen.getByRole("alert")).toHaveTextContent("2 条通知");
    fireEvent.click(action("下一页"));
    await screen.findByText("2 / 2");
    expect(records).toHaveBeenLastCalledWith({ offset: 20, limit: 20 });
    change("通知类型", "refund_update");
    change("发送状态", "partial");
    change("机器人", "bot1");
    await screen.findByText("1 / 2");
    expect(records).toHaveBeenLastCalledWith({
      limit: 20, offset: 0, kind: "refund_update", status: "partial", botId: "bot1",
    });
    fireEvent.click(action("重置"));
    await waitFor(() => expect(records).toHaveBeenLastCalledWith({ limit: 20, offset: 0 }));
  });

  it("只允许重试服务端授权的记录，确认前不发送，隐藏异常里的地址", async () => {
    const records = vi.spyOn(wecomApi, "records").mockResolvedValue({
      total: 2, failureCount: 2,
      items: [failed, { ...failed, id: "a2", status: "failed", canRetry: false, lastError: sampleAddress }],
    });
    vi.mocked(fetch).mockResolvedValueOnce(json({ id: "a1" }));
    open(true);
    await screen.findByText("请求超时");
    expect(document.body.innerHTML).not.toContain("fixture_test_only");
    fireEvent.click(action("手动重试"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("部分退款截图未送达");
    fireEvent.click(action("取消"));
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(action("手动重试"));
    fireEvent.click(action("确认重试"));
    await waitFor(() => expect(records).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenCalledWith("/api/v1/wecom/records/a1/retry", expect.objectContaining({
      method: "POST", body: "{}",
      headers: expect.objectContaining({ "X-CSRF-Token": "test-csrf", "X-Request-Id": expect.any(String) }),
    }));
  });
});

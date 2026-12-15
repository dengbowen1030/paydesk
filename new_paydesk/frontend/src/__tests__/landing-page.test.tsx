import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LandingPage } from "@/pages/auth/LandingPage";

describe("公开首页的交互演示", () => {
  beforeEach(() => {
    render(
      <MemoryRouter basename="/paydesk" initialEntries={["/paydesk/"]}>
        <LandingPage />
      </MemoryRouter>,
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("离开长演示页时清除滚动偏移，避免遮住账号表单顶部", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollY", 3000);
    vi.stubGlobal("scrollTo", scrollTo);
    cleanup();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
  });

  it("从流程卡片和步骤按钮切换演示，回到演示入口时从排班开始", () => {
    const nav = within(screen.getByRole("navigation", { name: "页面章节" }));
    const controls = within(screen.getByRole("group", { name: "切换演示步骤" }));
    const roster = screen.getByRole("region", { name: "门店班表" });
    expect(roster).toHaveTextContent("小满店");
    expect(controls.getByRole("button", { pressed: true })).toHaveTextContent("排班");
    expect(screen.getByRole("button", { name: "上一步" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /当班交接/ }));
    expect(roster).not.toBeVisible();
    expect(controls.getByRole("button", { pressed: true })).toHaveTextContent("交接");
    expect(screen.getByRole("region", { name: "员工交接凭证" })).toHaveTextContent("退款 ¥20.00");

    fireEvent.click(controls.getByRole("button", { name: "核对" }));
    expect(screen.getByRole("heading", { name: "退款从哪一班扣？" })).toBeVisible();
    expect(screen.getByRole("region", { name: "核算计提业绩" })).toHaveTextContent("¥300.00");

    fireEvent.click(nav.getByRole("link", { name: "功能演示" }));
    expect(roster).toBeVisible();
    expect(controls.getByRole("button", { pressed: true })).toHaveTextContent("排班");
  });

  it("按计提业绩和提成比例试算，支持免投流费和还原示例", () => {
    fireEvent.click(screen.getByRole("button", { name: "算薪" }));
    const example = within(screen.getByRole("region", { name: "本班工资试算" }));
    const rate = example.getByRole("slider", { name: "提成比例" });
    const waive = example.getByRole("checkbox", { name: "免投流费" });
    const pay = example.getByRole("status");
    expect(pay).toHaveTextContent("¥196.00");
    fireEvent.change(rate, { target: { value: "80" } });
    expect(pay).toHaveTextContent("¥220.00");
    fireEvent.click(waive);
    expect(pay).toHaveTextContent("¥240.00");
    fireEvent.click(example.getByRole("button", { name: "还原示例" }));
    expect(rate).toHaveValue("72");
    expect(waive).not.toBeChecked();
    expect(pay).toHaveTextContent("¥196.00");
  });

  it("切换店长和员工视角，同步更新说明及子路径下的登录注册入口", () => {
    const team = within(screen.getByRole("region", { name: "同一个班次，两种视角" }));
    const manager = team.getByRole("button", { name: "我是店长" });
    const employee = team.getByRole("button", { name: "我是员工" });
    expect(manager).toHaveAttribute("aria-pressed", "true");
    expect(team.getByRole("link", { name: "登录工作台" })).toHaveAttribute("href", "/paydesk/login");

    fireEvent.click(employee);
    expect(employee).toHaveAttribute("aria-pressed", "true");
    expect(team.getByRole("heading", { name: "退款凭证，我交过了吗？" })).toBeVisible();
    expect(team.getByRole("link", { name: "申请员工账号" })).toHaveAttribute("href", "/paydesk/register");
    expect(team.queryByRole("link", { name: "登录工作台" })).not.toBeInTheDocument();

    fireEvent.click(manager);
    expect(employee).toHaveAttribute("aria-pressed", "false");
    expect(team.getByRole("heading", { name: "这笔退款，算在哪一班？" })).toBeVisible();
    expect(team.getByRole("link", { name: "登录工作台" })).toHaveAttribute("href", "/paydesk/login");
  });
});

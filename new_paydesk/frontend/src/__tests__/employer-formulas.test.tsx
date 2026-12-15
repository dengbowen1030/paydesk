import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { m4Api, type Formula, type M4Schemas } from "@/api/m4";
import { EmployerFormulasPage } from "@/pages/employer/EmployerFormulasPage";
import { deferred, formula, formulas, queryWrapper } from "@/test/m4Fixtures";

const standard = { ...formula, expr: "ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)" };
const extra = { ...formula, name: "每班加十元", id: "formula-2", version: 2, expr: standard.expr + " + 10", isDefault: false };
const sample = {
  commuteCents: 100000, refundCents: 10000, transferCents: 5000, commissionCents: 8000,
  depositCents: 6000, costCents: 20000, afterSalesCents: 2000, rateBp: 7000, adSpendCents: 2000,
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const renderPage = () => render(<EmployerFormulasPage />, { wrapper: queryWrapper().wrapper });
function result(amountCents: number): M4Schemas["EvaluateFormulaResponse"] {
  return { valid: true, amountCents, roundingMode: "ROUND_HALF_UP", normalizedVariables: {}, unroundedYuan: String(amountCents / 100) };
}

beforeEach(() => {
  window.innerWidth = 1440;
  vi.spyOn(m4Api, "formulas").mockResolvedValue({ ...formulas, items: [extra, standard] });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("计算公式", () => {
  it("示例及修改后的提成按分和基点试算，跨模式沿用同一组分项金额并按默认公式比较", async () => {
    const evaluate = vi.spyOn(m4Api, "evaluate").mockImplementation(async ({ expr, variables }) => {
      if (expr === extra.expr) return result(36486);
      if (variables?.refundCents === 10029) return result(35486);
      return result(variables?.rateBp === 7000 ? 50500 : 35500);
    });
    renderPage();
    await screen.findAllByText("¥505.00");
    expect(screen.getByText("750 × 70% − 20")).toBeVisible();
    expect(evaluate).toHaveBeenCalledWith({ expr: standard.expr, roundingMode: "ROUND_HALF_UP", variables: sample });
    change("提成比例", "50");
    expect(screen.queryByText("¥505.00")).not.toBeInTheDocument();
    await screen.findAllByText("¥355.00");
    expect(screen.getByText("750 × 50% − 20")).toBeVisible();
    fireEvent.click(button("分项录入"));
    expect(screen.getByLabelText("提成比例")).toHaveValue("50");
    change("退款第2笔", "40.29");
    await screen.findAllByText("¥354.86");
    fireEvent.click(button("方案对比"));
    expect(await screen.findByText("+¥10.00")).toBeVisible();
    const variables = { ...sample, rateBp: 5000, refundCents: 10029 };
    for (const { expr } of [standard, extra]) {
      expect(evaluate).toHaveBeenCalledWith({ expr, roundingMode: "ROUND_HALF_UP", variables });
    }
    fireEvent.click(button("快捷试算"));
    expect(screen.getByLabelText("退款")).toHaveValue("100.29");
    fireEvent.click(button("分项录入"));
    expect(screen.getByLabelText("退款第2笔")).toHaveValue("40.29");
  });

  it("试算失败可重试，早先的慢响应不能覆盖重试结果，非法提成清除金额", async () => {
    const slow = deferred<M4Schemas["EvaluateFormulaResponse"]>();
    const evaluate = vi.spyOn(m4Api, "evaluate").mockReturnValueOnce(slow.promise)
      .mockRejectedValueOnce(new Error("试算服务不可用")).mockResolvedValue(result(35500));
    renderPage();
    await waitFor(() => expect(evaluate).toHaveBeenCalledTimes(1));
    change("提成比例", "50");
    fireEvent.click(await screen.findByRole("button", { name: "重试试算" }));
    await screen.findAllByText("¥355.00");
    expect(evaluate.mock.calls[2]).toEqual(evaluate.mock.calls[1]);
    await act(async () => { slow.resolve(result(50500)); });
    expect(screen.queryByText("¥505.00")).not.toBeInTheDocument();
    expect(screen.getAllByText("¥355.00")[0]).toBeVisible();
    change("提成比例", "100.01");
    expect(screen.getByLabelText("提成比例")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText("¥355.00")).not.toBeInTheDocument();
  });

  it("中文可转为字母并对选区套用函数，全角运算符规范化后试算，失效时阻止保存", async () => {
    const evaluate = vi.spyOn(m4Api, "evaluate").mockImplementation(async ({ expr }) => {
      if (expr.endsWith("+")) throw new Error("缺少操作数");
      return result(63000);
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "复制为新版本" }));
    const area = screen.getByLabelText("公式表达式") as HTMLTextAreaElement;
    change("公式表达式", "（上下班 - 退款）× 提成比例");
    fireEvent.click(button("字母"));
    expect(area).toHaveValue("（a - b）× r");
    area.select();
    fireEvent.click(button("ROUND"));
    await waitFor(() => expect(button("保存新版本")).toBeEnabled());
    expect(evaluate).toHaveBeenLastCalledWith(expect.objectContaining({ expr: "ROUND((a - b)* r, 2)" }));
    change("公式表达式", area.value + "+");
    expect(button("保存新版本")).toBeDisabled();
    const editor = within(screen.getByRole("region", { name: "当前公式" }));
    expect(await editor.findByText("缺少操作数")).toBeVisible();
    expect(button("保存新版本")).toBeDisabled();
  });

  it.each([
    ["设为默认", "设为默认公式", "确认切换", "set-default"],
    ["归档", "归档公式", "确认归档", "archive"],
  ])("%s须填写操作原因，提交失败后复用同一请求重试", async (trigger, title, confirm, action) => {
    vi.spyOn(m4Api, "evaluate").mockResolvedValue(result(51500));
    const archived = action === "archive";
    const updated: Formula = { ...extra, isDefault: !archived, status: archived ? "archived" : "active" };
    const defaultFormulaId = archived ? standard.id : extra.id;
    const submit = vi.spyOn(m4Api, "formulaAction").mockRejectedValueOnce(new Error("连接中断"))
      .mockResolvedValue({ formula: updated, defaultFormulaId });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /每班加十元/ }));
    if (archived) {
      fireEvent.click(button("设为默认"));
      change("操作原因", "准备启用");
      fireEvent.click(button("取消"));
    }
    fireEvent.click(button(trigger));
    const dialog = within(await screen.findByRole("dialog", { name: title }));
    const reason = dialog.getByLabelText(/操作原因/);
    expect(reason).toHaveValue("");
    fireEvent.click(dialog.getByRole("button", { name: confirm }));
    expect(submit).not.toHaveBeenCalled();
    fireEvent.change(reason, { target: { value: "调整下周方案" } });
    fireEvent.click(dialog.getByRole("button", { name: confirm }));
    const retry = await dialog.findByRole("button", { name: /重试/ });
    expect(reason).toBeDisabled();
    expect(submit).toHaveBeenCalledWith(extra.id, action, { reason: "调整下周方案" }, expect.any(String));
    vi.mocked(m4Api.formulas).mockResolvedValue({
      ...formulas, defaultFormulaId, items: [updated, { ...standard, isDefault: archived }],
    });
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[1]).toEqual(submit.mock.calls[0]);
    await waitFor(() => expect(screen.queryByRole("button", { name: /^(归档|设为默认)$/ })).not.toBeInTheDocument());
  });
});

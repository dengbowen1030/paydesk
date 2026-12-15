import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFormulaInputs } from "./formulaInputs";

describe("公式试算输入", () => {
  it("示例分项和快捷录入共用九个变量，焦点变化不触发重新试算", () => {
    const { result, rerender } = renderHook(useFormulaInputs);
    const sample = result.current.variables;
    expect(sample).toEqual({
      commuteCents: 100000,
      refundCents: 10000,
      transferCents: 5000,
      commissionCents: 8000,
      depositCents: 6000,
      costCents: 20000,
      afterSalesCents: 2000,
      rateBp: 7000,
      adSpendCents: 2000,
    });
    act(() => result.current.setFocused("b"));
    rerender();
    expect(result.current.variables).toBe(sample);
    act(() => result.current.reset(false));
    expect(result.current.example).toBe(false);
    expect(Object.values(result.current.values).every((value) => value === "")).toBe(true);
    expect(Object.values(result.current.variables!).every((value) => value === 0)).toBe(true);
    act(() => result.current.reset(true));
    expect(result.current.variables).toEqual(sample);
    expect(result.current.example).toBe(true);
  });

  it("按分合计，上下班差额可为负，百分比换算为整数基点", () => {
    const { result } = renderHook(useFormulaInputs);
    act(() => {
      result.current.setParts("start", ["1", "0.10", "0.20"]);
      result.current.setParts("end", ["0.30", "", ".01"]);
      result.current.setParts("b", ["10.10", "0.20"]);
      result.current.setValue("r", "62.55");
    });
    expect(result.current.variables).toMatchObject({ commuteCents: -99, refundCents: 1030, rateBp: 6255 });
    expect(result.current.values).toMatchObject({ a: "-0.99", b: "10.3", r: "62.55" });
    act(() => {
      result.current.setValue("a", "-.51");
      result.current.setValue("d", "1.");
    });
    expect(result.current.variables).toMatchObject({ commuteCents: -51, commissionCents: 100 });
    expect(result.current.totals).toMatchObject({ start: 51, end: 0 });
    expect(result.current.parts.b).toEqual(["10.10", "0.20"]);
    act(() => result.current.setParts("end", ["2.31"]));
    expect(result.current.values.a).toBe("1.8");
  });

  it("负数、精度错误、非法文本或不安全的合计都不提交试算", () => {
    const { result } = renderHook(useFormulaInputs);
    for (const [letter, value] of [
      ["r", "100.01"],
      ["r", "-1"],
      ["a", "1.231"],
      ["a", "-"],
      ["a", "1.2."],
      ["d", "-0.01"],
      ["f", "1e5"],
      ["t", "90071992547409.92"],
    ] as const) {
      act(() => {
        result.current.reset(true);
        result.current.setValue(letter, value);
      });
      expect(result.current.variables).toBeNull();
      expect(result.current.invalid.has(letter)).toBe(true);
      expect(result.current.error).toBeTruthy();
    }
    act(() => {
      result.current.reset(true);
      result.current.setParts("start", ["90071992547409.90", ".01"]);
    });
    expect(result.current.totals.start).toBe(Number.MAX_SAFE_INTEGER);
    act(() => result.current.setParts("start", ["90071992547409.90", ".02"]));
    expect(result.current.variables).toBeNull();
    expect(result.current.error).toBe("上班合计过大");
    expect(result.current.diff).toBeNull();
    expect(result.current.invalid.has("start-1")).toBe(true);
  });

  it("保留最少一格，上下班各限 5 格，业务分项各限 50 格", () => {
    const { result } = renderHook(useFormulaInputs);
    act(() => {
      result.current.setParts("start", Array(5).fill("1"));
      result.current.setParts("b", Array(50).fill("0.01"));
      result.current.setParts("start", Array(6).fill("2"));
      result.current.setParts("b", Array(51).fill("2"));
      result.current.setParts("c", []);
    });
    expect(result.current.totals).toMatchObject({ start: 500, b: 50, c: 5000 });
  });
});

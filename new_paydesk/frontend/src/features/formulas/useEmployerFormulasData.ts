import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m4Api, type Formula, type M4Schemas } from "@/api/m4";
import { useM4Mutation } from "@/features/pay/useM4Mutation";
import { moneyInput, requireReason } from "@/features/pay/shared";
import { parsePercentToRateBp } from "@/lib/format";

export const variableFields = [
  ["commuteCents", "上下班差额"], ["refundCents", "退款"], ["transferCents", "转账"], ["commissionCents", "顾客用存款"],
  ["depositCents", "顾客存款"], ["costCents", "成本"], ["afterSalesCents", "售后"], ["adSpendCents", "投流费"],
] as const;
const defaultVariables = Object.fromEntries(variableFields.map(([key]) => [key, "0"])) as Record<typeof variableFields[number][0], string>;
const blank = { name: "", expr: "", note: "", reason: "", parentFormulaId: null as string | null, setAsDefault: false };
export function useEmployerFormulasData() {
  const query = useQuery({ queryKey: ["m4", "formulas"], queryFn: m4Api.formulas });
  const [editor, setEditor] = React.useState(false);
  const [draft, setDraft] = React.useState(blank);
  const [variables, setVariables] = React.useState(defaultVariables);
  const [rate, setRate] = React.useState("70");
  const [preview, setPreview] = React.useState<M4Schemas["EvaluateFormulaResponse"] | null>(null);
  const [previewError, setPreviewError] = React.useState<string | null>(null);
  const [evaluating, setEvaluating] = React.useState(false);
  const [action, setAction] = React.useState<{ formula: Formula; action: "archive" | "set-default" } | null>(null);
  const mutation = useM4Mutation("formulas");
  React.useEffect(() => {
    setPreview(null); setPreviewError(null);
    if (!editor || !draft.expr.trim()) { setEvaluating(false); return; }
    let active = true;
    setEvaluating(true);
    const timer = window.setTimeout(async () => {
      try {
        const rateBp = parsePercentToRateBp(rate);
        if (rateBp === null) throw new Error("测试提成须为 0–100%，最多两位小数");
        const amounts = Object.fromEntries(variableFields.map(([key]) => {
          const amount = moneyInput(variables[key], key === "commuteCents");
          if (amount === null) throw new Error("测试金额格式无效或超出安全整数范围");
          return [key, amount];
        })) as Omit<M4Schemas["FormulaPreviewVariables"], "rateBp">;
        const result = await m4Api.evaluate({ expr: draft.expr, roundingMode: "ROUND_HALF_UP", variables: { ...amounts, rateBp } });
        if (active) setPreview(result);
      } catch (err) { if (active) setPreviewError((err as Error).message); }
      finally { if (active) setEvaluating(false); }
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [editor, draft.expr, variables, rate]);
  function open(formula?: Formula) {
    if (mutation.locked) return;
    mutation.clear(); setDraft(formula ? { ...blank, name: `${formula.name} 副本`, expr: formula.expr, note: formula.note, parentFormulaId: formula.id } : { ...blank });
    setVariables({ ...defaultVariables }); setRate("70"); setEditor(true);
  }
  function save() {
    if (mutation.locked) return;
    try {
      if (!draft.name.trim()) throw new Error("请填写公式名称");
      if (!draft.expr.trim()) throw new Error("请填写公式表达式");
      const body = { ...draft, name: draft.name.trim(), reason: requireReason(draft.reason) };
      void mutation.run(id => m4Api.createFormula(body, id), "新公式版本已创建", () => setEditor(false));
    } catch (err) { mutation.setError((err as Error).message); }
  }
  function confirmAction(reason = "") {
    if (!action || mutation.locked) return;
    try {
      const body = { reason: requireReason(reason) };
      void mutation.run(id => m4Api.formulaAction(action.formula.id, action.action, body, id), action.action === "archive" ? "公式已归档" : "默认公式已切换", () => setAction(null));
    } catch (err) { mutation.setError((err as Error).message); }
  }
  return { query, editor, setEditor, draft, patch: (patch: Partial<typeof draft>) => { if (!mutation.locked) setDraft(old => ({ ...old, ...patch })); }, variables,
    setVariable: (key: typeof variableFields[number][0], value: string) => setVariables(old => ({ ...old, [key]: value })), rate, setRate, preview, previewError, evaluating, action, setAction, mutation, open, save, confirmAction };
}

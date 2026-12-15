import { useEffect, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { m4Api, type Formula, type M4Schemas } from "@/api/m4";
import { requireReason } from "@/features/pay/shared";
import { useM4Mutation } from "@/features/pay/useM4Mutation";
import { BASE, displayName, normalize, translate, type FormulaStyle } from "./expression";
import { useFormulaInputs } from "./formulaInputs";

type Mode = "fast" | "parts" | "compare";
type Action = { action: "archive" | "set-default"; formula: Formula } | { action: "save" };
const blank = {
  name: "",
  firstName: "",
  expr: "",
  initial: "",
  note: "",
  reason: "",
  parentFormulaId: null as string | null,
  setAsDefault: false,
};

function useTrials(expr: string, variables: M4Schemas["FormulaPreviewVariables"] | null, compare: Formula[]) {
  // Debounce the request, never the identity of the result shown or allowed to save.
  const [settled, setSettled] = useState<{ expr: string; variables: typeof variables }>();
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled({ expr, variables }), 220);
    return () => window.clearTimeout(timer);
  }, [expr, variables]);

  const expressions = [...new Set([expr, ...compare.map((item) => item.expr)].filter(Boolean))];
  const ready = !!variables && settled?.variables === variables;
  const trials = useQueries({
    queries: expressions.map((text) => ({
      queryKey: ["formula-preview", text, variables],
      enabled: ready && (text !== expr || settled.expr === text),
      queryFn: () => m4Api.evaluate({ expr: text, variables: variables!, roundingMode: "ROUND_HALF_UP" }),
      retry: false,
      staleTime: Infinity,
      gcTime: 0,
    })),
  });
  const byExpr = new Map(expressions.map((text, i) => [text, trials[i]]));
  function trialFor(text: string) {
    const trial = byExpr.get(text);
    const error = !text ? "请填写公式表达式" : trial?.error?.message;
    // The query key already includes the exact expression and inputs. Other comparison
    // rows remain visible while the user is editing the draft.
    const data = !error ? trial?.data : null;
    return { preview: data ?? null, previewError: error ?? null, evaluating: !!variables && !data && !error };
  }
  function retryable(error: Error | null) {
    return !!error && !(error instanceof ApiClientError && error.code === "FORMULA_INVALID");
  }
  function retry() {
    trials.forEach((trial) => {
      if (ready && retryable(trial.error)) void trial.refetch();
    });
  }
  return { ...trialFor(expr), trialFor, retry, failed: ready && trials.some((trial) => retryable(trial.error)) };
}

export function useEmployerFormulasData() {
  const query = useQuery({ queryKey: ["m4", "formulas"], queryFn: m4Api.formulas });
  const mutation = useM4Mutation("formulas");
  const [selected, select] = useState("");
  const [style, setDisplay] = useState<FormulaStyle>("cn");
  const [mode, setMode] = useState<Mode>("fast");
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [editor, setEditor] = useState(false);
  const [draft, setDraft] = useState(blank);
  const [action, setAction] = useState<Action | null>(null);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const inputs = useFormulaInputs();
  const items = query.data?.items ?? [];
  const active = items
    .filter((item) => item.status === "active")
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const archived = items.filter((item) => item.status === "archived");
  const current = items.find((item) => item.id === selected) ?? active[0] ?? archived[0];
  const compare = current?.status === "archived" ? [...active, current] : active;
  const expr = editor ? normalize(draft.expr.trim()) : (current?.expr ?? "");
  const trials = useTrials(expr, inputs.variables, mode === "compare" ? compare : []);

  function leave(next: () => void) {
    if (mutation.locked) return;
    if (
      editor &&
      (draft.name !== draft.firstName ||
        draft.expr !== draft.initial ||
        draft.reason ||
        draft.setAsDefault ||
        draft.note !== (items.find((f) => f.id === draft.parentFormulaId)?.note ?? ""))
    ) {
      setDiscard(() => next);
    } else next();
  }
  function choose(id: string) {
    leave(() => {
      select(id);
      setEditor(false);
      if (archived.some((item) => item.id === id)) setArchivedOpen(true);
    });
  }
  function open(formula?: Formula) {
    leave(() => {
      mutation.clear();
      const name = formula ? displayName(formula).slice(0, 75) + " 副本" : "";
      const original = formula?.expr ?? BASE;
      const converted = translate(original, style);
      const initial = converted.length <= 1000 ? converted : original;
      setDraft({
        ...blank,
        name,
        firstName: name,
        expr: initial,
        initial,
        note: formula?.note ?? "",
        parentFormulaId: formula?.id ?? null,
      });
      setEditor(true);
    });
  }
  function setStyle(next: FormulaStyle) {
    if (mutation.locked || style === next) return;
    if (editor) {
      const expr = translate(draft.expr, next);
      const initial = translate(draft.initial, next);
      if (Math.max(expr.length, initial.length) > 1000) {
        toast.error("转换后表达式超过 1000 个字符，请缩短后再切换");
        return;
      }
      setDraft({ ...draft, expr, initial });
    }
    setDisplay(next);
  }
  function patch(values: Partial<typeof draft>) {
    if (!mutation.locked) setDraft((old) => ({ ...old, ...values }));
  }
  function requestSave() {
    if (!editor || mutation.locked || !trials.preview) return;
    if (!draft.name.trim()) {
      toast.error("请填写公式名称");
      document.getElementById("formula-name")?.focus();
      return;
    }
    setAction({ action: "save" });
  }
  function closeAction() {
    if (mutation.locked) return;
    setAction(null);
    mutation.clear();
  }
  function confirmAction(reason: string) {
    if (!action || mutation.locked) return;
    try {
      const why = requireReason(reason);
      if (action.action === "save") {
        if (!editor || !trials.preview || !draft.name.trim() || !expr) return;
        const body = {
          name: draft.name.trim(),
          expr,
          note: draft.note.trim(),
          reason: why,
          parentFormulaId: draft.parentFormulaId,
          setAsDefault: draft.setAsDefault,
        };
        void mutation.run(
          (id) => m4Api.createFormula(body, id),
          "新公式版本已创建",
          (result) => {
            select(result.formula.id);
            setEditor(false);
            setDraft(blank);
            setAction(null);
          },
        );
      } else {
        const { formula, action: kind } = action;
        void mutation.run(
          (id) => m4Api.formulaAction(formula.id, kind, { reason: why }, id),
          kind === "archive" ? "公式已归档" : "默认公式已切换",
          () => {
            if (kind === "archive") setArchivedOpen(true);
            setAction(null);
          },
        );
      }
    } catch (err) {
      mutation.setError((err as Error).message);
    }
  }
  return {
    query,
    mutation,
    current,
    active,
    archived,
    compare,
    archivedOpen,
    setArchivedOpen,
    inputs,
    mode,
    setMode,
    style,
    setStyle,
    editor,
    draft,
    expr,
    ...trials,
    choose,
    open,
    cancel: () => leave(() => setEditor(false)),
    patch,
    requestSave,
    action,
    setAction,
    closeAction,
    confirmAction,
    discard,
    setDiscard,
  };
}

export type FormulasData = ReturnType<typeof useEmployerFormulasData>;

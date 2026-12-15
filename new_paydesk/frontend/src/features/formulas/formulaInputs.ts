import { useMemo, useState } from "react";
import type { M4Schemas } from "@/api/m4";
import { moneyInput } from "@/features/pay/shared";
import { centsToYuanInput, parsePercentToRateBp } from "@/lib/format";

export const formulaFields = [
  {
    letter: "a",
    name: "上下班",
    label: "上下班差额",
    tip: "下班合计减上班合计",
    key: "commute",
    alias: "",
    variable: "commuteCents",
  },
  {
    letter: "b",
    name: "退款",
    label: "退款",
    tip: "本班次退款总额",
    key: "refund",
    alias: "",
    variable: "refundCents",
  },
  {
    letter: "c",
    name: "转账",
    label: "转账",
    tip: "本班次转账总额",
    key: "transfer",
    alias: "",
    variable: "transferCents",
  },
  {
    letter: "d",
    name: "佣金",
    label: "佣金",
    tip: "顾客用存款，旧版称佣金",
    key: "commission",
    alias: "顾客用存款",
    variable: "commissionCents",
  },
  {
    letter: "e",
    name: "存款",
    label: "存款",
    tip: "顾客新存入的金额",
    key: "deposit",
    alias: "顾客存款",
    variable: "depositCents",
  },
  {
    letter: "f",
    name: "成本",
    label: "成本",
    tip: "本班次成本总额",
    key: "cost",
    alias: "",
    variable: "costCents",
  },
  {
    letter: "g",
    name: "售后",
    label: "售后",
    tip: "本班次售后总额",
    key: "afterSales",
    alias: "",
    variable: "afterSalesCents",
  },
  {
    letter: "r",
    name: "提成比例",
    label: "提成比例",
    tip: "输入 70，代入公式为 0.7",
    key: "rate",
    alias: "提成",
    variable: "rateBp",
  },
  {
    letter: "t",
    name: "投流费",
    label: "投流费",
    tip: "按门店、班次扣除的投流费用",
    key: "adSpend",
    alias: "投流",
    variable: "adSpendCents",
  },
] as const;

export type FormulaLetter = (typeof formulaFields)[number]["letter"];
type Variables = M4Schemas["FormulaPreviewVariables"];
export const itemLetters = ["b", "c", "d", "e", "f", "g"] as const;
export type PartKey = "start" | "end" | (typeof itemLetters)[number];
export const partLimit = (key: PartKey) => (key === "start" || key === "end" ? 5 : 50);
export const partName = (key: PartKey) =>
  key === "start" ? "上班" : key === "end" ? "下班" : formulaFields.find((f) => f.letter === key)!.label;

type Inputs = {
  parts: Record<PartKey, string[]>;
  // 快捷试算直接输入差额时保留编辑中的小数点、负号等原文。
  a: string | null;
  r: string;
  t: string;
  example: boolean;
};

function initialInputs(example: boolean): Inputs {
  return example
    ? {
        parts: {
          start: ["300", "200"],
          end: ["1000", "500"],
          b: ["60", "40"],
          c: ["50"],
          d: ["80"],
          e: ["60"],
          f: ["120", "80"],
          g: ["20"],
        },
        a: null,
        r: "70",
        t: "20",
        example,
      }
    : {
        parts: { start: ["", ""], end: ["", ""], b: [""], c: [""], d: [""], e: [""], f: [""], g: [""] },
        a: "",
        r: "",
        t: "",
        example,
      };
}

// 保留旧版的空格按 0 计、.5 和 1. 录入方式，精度和范围沿用正式工资页。
function numericInput(value: string) {
  const text = value.trim() || "0";
  return text.replace(/^(-?)\.(?=\d)/, (_, sign) => sign + "0.").replace(/^(-?\d+)\.$/, "$1");
}

function readInputs(input: Inputs) {
  const invalid = new Map<string, string>();
  function reject(key: string, message: string, index?: number) {
    invalid.set(key, message);
    if (index !== undefined) invalid.set(`${key}-${index}`, message);
  }
  const totals = {} as Record<PartKey, number | null>;
  for (const key of ["start", "end", ...itemLetters] as const) {
    let sum = 0;
    input.parts[key].forEach((text, i) => {
      const cents = moneyInput(numericInput(text));
      if (cents === null) {
        reject(key, `${partName(key)}须为有效的非负金额，最多保留两位小数`, i);
      } else {
        sum += cents;
        if (!Number.isSafeInteger(sum)) reject(key, partName(key) + "合计过大", i);
      }
    });
    totals[key] = invalid.has(key) ? null : sum;
  }

  const diff = totals.start === null || totals.end === null ? null : totals.end - totals.start;
  const values = { a: input.a ?? centsToYuanInput(diff), r: input.r, t: input.t } as Record<
    FormulaLetter,
    string
  >;
  const variables = {} as Variables;
  for (const { letter, variable, label } of formulaFields) {
    if (letter !== "a" && letter !== "r" && letter !== "t") {
      const cells = input.parts[letter];
      const total = totals[letter];
      values[letter] = cells.length === 1 ? cells[0] : centsToYuanInput(total);
      if (total !== null) variables[variable] = total;
      continue;
    }
    const raw = numericInput(values[letter]);
    const n = letter === "r" ? parsePercentToRateBp(raw) : moneyInput(raw, letter === "a");
    if (n === null) {
      reject(
        letter,
        letter === "r"
          ? "提成比例须为 0–100%，最多保留两位小数"
          : `${label}须为有效${letter === "a" ? "" : "的非负"}金额，最多保留两位小数`,
      );
    } else {
      variables[variable] = n;
    }
  }
  const error = invalid.values().next().value ?? null;
  return { variables: invalid.size ? null : variables, error, invalid, values, totals, diff };
}

export function useFormulaInputs() {
  const [input, setInput] = useState(() => initialInputs(true));
  const [focused, setFocused] = useState<FormulaLetter | null>(null);
  const parsed = useMemo(() => readInputs(input), [input]);
  function setValue(key: FormulaLetter, text: string) {
    setInput((old) => {
      const next = { ...old, example: false };
      if (key === "r" || key === "t") return { ...next, [key]: text };
      if (key !== "a") return { ...next, parts: { ...old.parts, [key]: [text] } };
      const cents = moneyInput(numericInput(text), true);
      if (cents === null) return { ...next, a: text };
      const start = [centsToYuanInput(Math.max(0, -cents)), "0"];
      const end = [centsToYuanInput(Math.max(0, cents)), "0"];
      return { ...next, a: text, parts: { ...old.parts, start, end } };
    });
  }
  function setParts(key: PartKey, cells: string[]) {
    if (!cells.length || cells.length > partLimit(key)) return;
    setInput((old) => ({
      ...old,
      parts: { ...old.parts, [key]: cells },
      example: false,
      a: key === "start" || key === "end" ? null : old.a,
    }));
  }
  return {
    ...parsed,
    parts: input.parts,
    example: input.example,
    focused,
    setFocused,
    reset: (example: boolean) => setInput(initialInputs(example)),
    setValue,
    setParts,
  };
}

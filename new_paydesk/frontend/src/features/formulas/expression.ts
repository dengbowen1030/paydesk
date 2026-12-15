import type { Formula } from "@/api/m4";
import { formulaFields } from "./formulaInputs";

export const BASE = "ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)";
export type FormulaStyle = "cn" | "letters";

// The built-in formula includes its version in the stored name. The UI
// renders a separate version badge without changing the underlying record.
export function displayName(formula: Pick<Formula, "version" | "name">) {
  const suffix = new RegExp(`[\\s·]*v${formula.version}$`, "i");
  return formula.name.trimEnd().replace(suffix, "") || formula.name;
}

// Match complete identifiers, just as the formula engine does. For example,
// the letter "a" inside "adSpend" must never be translated on its own.
export const identifierPattern = /[A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*/g;
const aliases = new Map<string, (typeof formulaFields)[number]>();
for (const field of formulaFields) {
  for (const alias of [field.key, field.letter, field.name, field.alias]) {
    if (alias) aliases.set(alias, field);
  }
}

export function fieldForAlias(text: string) {
  return aliases.get(text);
}

export function translate(expr: string, style: FormulaStyle) {
  return expr.replace(identifierPattern, (token) => {
    const field = fieldForAlias(token);
    if (!field) return token;
    return style === "letters" ? field.letter : field.name;
  });
}

export function normalize(expr: string) {
  return expr.replace(/[（）＋－，＊／×÷−＞＜＝！]/g, (token) => {
    if (token === "×") return "*";
    if (token === "÷") return "/";
    if (token === "−") return "-";
    return String.fromCharCode(token.charCodeAt(0) - 0xfee0);
  });
}

// The editor only inserts text. The server validates and evaluates the result.
export function insertion(key: string, selected: string, style: FormulaStyle) {
  const x = selected || translate("a", style);
  let text: string;
  switch (key) {
    case "ROUND":
      text = `ROUND(${x}, 2)`;
      break;
    case "ABS":
      text = `ABS(${x})`;
      break;
    case "MIN":
    case "MAX":
      text = `${key}(${x}, 0)`;
      break;
    case "IF":
      text = `IF(${x} > 0, ${x}, 0)`;
      break;
    default:
      return { text: translate(key, style) };
  }
  const start = key.length + 1;
  return { text, select: selected ? undefined : { start, end: start + x.length } };
}

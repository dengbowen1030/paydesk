import { useRef, useState } from "react";
import {
  Calculator,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  GitCompareArrows,
  ListPlus,
  RotateCcw,
  Sigma,
} from "lucide-react";
import { toast } from "sonner";
import { sumCents } from "@/components/pay/ManagerPay";
import { centsToYuanInput, formatCents, formatRateBp } from "@/lib/format";
import { BASE, fieldForAlias, identifierPattern, translate } from "./expression";
import { FormulaComparison } from "./FormulaComparison";
import { FormulaInputs } from "./FormulaInputGrid";
import { formulaFields } from "./formulaInputs";
import type { FormulasData } from "./useEmployerFormulasData";

const modes = [
  ["fast", Calculator, "快捷试算"],
  ["parts", ListPlus, "分项录入"],
  ["compare", GitCompareArrows, "方案对比"],
] as const;
const simplified = (expr: string) => translate(expr, "letters").replace(/\s/g, "");
const standard = simplified(BASE);

function Breakdown({ d }: { d: FormulasData }) {
  const used = new Set<string>();
  const substituted = d.expr.replace(identifierPattern, (text) => {
    const field = fieldForAlias(text);
    if (!field) return text;
    used.add(field.letter);
    const value = d.preview!.normalizedVariables[field.key];
    if (value == null) return text;
    return value.startsWith("-") ? "(" + value + ")" : value;
  });
  const unused = formulaFields.filter((f) => !used.has(f.letter));
  return (
    <div className="reveal">
      <code>{substituted}</code>
      <small>最终舍入前 {d.preview!.unroundedYuan} 元，工资按四舍五入保留两位小数。</small>
      {unused.length > 0 && <p>未使用的参数　{unused.map((f) => f.label).join("、")}</p>}
    </div>
  );
}

function Result({ d }: { d: FormulasData }) {
  const [expanded, setExpanded] = useState(false);
  const { preview, inputs, previewError } = d;
  const v = inputs.variables;
  const problem = inputs.error ?? previewError;
  if (problem)
    return (
      <div role="alert" className="invalid">
        <CircleAlert />
        {problem}
        {d.failed && (
          <button className="link" onClick={d.retry}>
            重试试算
          </button>
        )}
      </div>
    );
  if (!preview || !v) return <div className="result pending">正在试算…</div>;
  // Only explain the base for the standard expression. The wage always comes from the server.
  const base =
    simplified(d.expr) === standard
      ? sumCents([
          v.commuteCents,
          -v.refundCents,
          v.transferCents,
          v.commissionCents,
          -v.depositCents,
          -v.costCents,
          -v.afterSalesCents,
        ])
      : null;
  const negative = preview.amountCents < 0;
  return (
    <>
      <div className={negative ? "result negative" : "result"}>
        <div>
          <div className="resultCaption">
            <Sigma />
            本班试算工资
          </div>
          <strong className="num">{formatCents(preview.amountCents)}</strong>
        </div>
        <div className="calc">
          <small>{base == null ? "舍入前金额（元）" : "提成基数 × 提成比例 − 投流费"}</small>
          <div className="num">
            {base == null
              ? preview.unroundedYuan
              : centsToYuanInput(base) +
                " × " +
                formatRateBp(v.rateBp) +
                " − " +
                centsToYuanInput(v.adSpendCents)}
          </div>
        </div>
        <button
          className="link"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
            if (!expanded)
              requestAnimationFrame(() =>
                document.getElementById("output")?.scrollIntoView?.({ block: "nearest" }),
              );
          }}
        >
          代入明细{expanded ? <ChevronUp /> : <ChevronDown />}
        </button>
      </div>
      {negative && <p className="extra neg">结果为负工资，请检查公式和输入。</p>}
      {expanded && <Breakdown d={d} />}
    </>
  );
}

export function FormulaTrial({ d }: { d: FormulasData }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const { mode, inputs, preview } = d;
  const locked = d.mutation.locked;
  const source = inputs.example ? "示例数据" : "手动录入";
  function focusField(invalid: boolean) {
    const input = wrapper.current?.querySelector<HTMLInputElement>(
      invalid ? "input[aria-invalid=true]" : "input",
    );
    const details = input?.closest("details");
    if (details) details.open = true;
    input?.focus();
  }
  function changeMode(next: FormulasData["mode"]) {
    if (mode === next) return;
    if (inputs.error) {
      focusField(true);
      toast.error(inputs.error);
    } else d.setMode(next);
  }
  const fields = <FormulaInputs inputs={inputs} disabled={locked} split={mode === "parts"} />;
  return (
    <section id="trial" className="panel" data-mode={mode} aria-label="公式试算">
      <div className="row trialHead">
        <h2>
          <Calculator />
          公式试算
        </h2>
        <span className="grow" />
        <div className="row segment" role="group" aria-label="试算方式">
          {modes.map(([key, Icon, label]) => (
            <button key={key} aria-pressed={key === mode} onClick={() => changeMode(key)} disabled={locked}>
              <Icon />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="row sample">
        <span id="sampleText">
          <span className="sourceLabel">{source} · 单店单班</span>
          <span className="quickSum">
            {preview ? (
              <>
                试算{" "}
                <b className={preview.amountCents < 0 ? "num neg" : "num"}>
                  {formatCents(preview.amountCents)}
                </b>
              </>
            ) : (
              source
            )}
          </span>
        </span>
        <span className="grow" />
        <button
          className="link muted"
          disabled={locked}
          onClick={() => {
            inputs.reset(false);
            focusField(false);
          }}
        >
          清空
        </button>
        <span className="divider" />
        <button className="link" disabled={locked} onClick={() => inputs.reset(true)}>
          <RotateCcw />
          恢复示例
        </button>
      </div>
      <div id="inputs" ref={wrapper}>
        {mode === "compare" ? (
          <>
            {!inputs.error && <FormulaComparison d={d} />}
            <details className="compareInputs">
              <summary>调整试算参数</summary>
              {fields}
            </details>
          </>
        ) : (
          fields
        )}
      </div>
      <div id="output" aria-live="polite">
        <Result key={d.editor ? "edit" : d.current?.id} d={d} />
      </div>
    </section>
  );
}

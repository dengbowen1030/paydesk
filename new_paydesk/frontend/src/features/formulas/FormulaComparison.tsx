import { useState } from "react";
import type { Formula } from "@/api/m4";
import { formatCents } from "@/lib/format";
import { displayName, translate } from "./expression";
import { FormulaDialog } from "./FormulaDialog";
import type { FormulasData } from "./useEmployerFormulasData";

// Both salaries are individually safe integers, but their difference may exceed that range.
function difference(amount: number, baseline: number) {
  const delta = BigInt(amount) - BigInt(baseline);
  const absolute = delta < 0n ? -delta : delta;
  return (
    (delta < 0n ? "-" : delta > 0n ? "+" : "") +
    "¥" +
    (absolute / 100n).toLocaleString("en-US") +
    "." +
    String(absolute % 100n).padStart(2, "0")
  );
}

export function FormulaComparison({ d }: { d: FormulasData }) {
  const [inspect, setInspect] = useState<Formula | null>(null);
  const entries = [...d.compare, ...(d.editor ? [null] : [])].map((item) => {
    const trial = d.trialFor(item?.expr ?? d.expr);
    return { item, amount: trial.preview?.amountCents, error: trial.previewError };
  });
  const baseline = entries.find((row) => row.item?.isDefault)?.amount;
  const scale = Math.max(1, ...entries.map((row) => Math.abs(row.amount ?? 0)));
  function pick(item: Formula | null) {
    if (!item) document.getElementById("expr")?.focus();
    else if (d.editor) setInspect(item);
    else d.choose(item.id);
  }
  return (
    <>
      <div className="compareHead">
        <span>公式方案</span>
        <span />
        <span>试算工资</span>
        <span>与默认差额</span>
      </div>
      {entries.map(({ item, amount, error }) => {
        const active = d.editor ? !item : item?.id === d.current?.id;
        const showDelta = !item?.isDefault && amount != null && baseline != null;
        return (
          <button
            key={item?.id ?? "draft"}
            className={active ? "comparison active" : "comparison"}
            onClick={() => pick(item)}
            aria-pressed={active}
            disabled={d.mutation.locked}
            title={error ?? undefined}
          >
            <span className="name">
              {item ? <span className="ver">v{item.version}</span> : <span className="tag draft">草稿</span>}
              {item ? displayName(item) : d.draft.name.trim() || "未命名公式"}
              {item?.isDefault && <span className="tag">默认</span>}
              {item?.status === "archived" && <span className="tag gray">已归档</span>}
            </span>
            <span className="track" aria-hidden="true">
              <i
                className={amount != null && amount < 0 ? "minus" : ""}
                style={{ width: (100 * Math.abs(amount ?? 0)) / scale + "%" }}
              />
            </span>
            <span className={amount != null && amount < 0 ? "num neg" : "num"}>
              {amount != null ? formatCents(amount) : error ? "无效" : "…"}
            </span>
            <span
              className={
                "num " + (!showDelta || amount === baseline ? "muted" : amount > baseline ? "pos" : "neg")
              }
            >
              {showDelta ? difference(amount, baseline) : "—"}
            </span>
          </button>
        );
      })}
      {d.failed && !d.previewError && (
        <div className="extra neg">
          部分方案试算失败。
          <button className="link" onClick={d.retry}>
            重试试算
          </button>
        </div>
      )}
      {inspect && (
        <FormulaDialog
          title={displayName(inspect) + " · v" + inspect.version}
          onClose={() => setInspect(null)}
          footer={
            <button className="btn primary" onClick={() => setInspect(null)}>
              知道了
            </button>
          }
        >
          <div className="preview">{translate(inspect.expr, d.style)}</div>
          {inspect.note && <p>{inspect.note}</p>}
          <p className="note">正在编辑的草稿会保留。</p>
        </FormulaDialog>
      )}
    </>
  );
}

import { useState } from "react";
import { MutationNotice } from "@/components/pay/PayShared";
import { formatCents } from "@/lib/format";
import { FormulaDialog } from "./FormulaDialog";
import { displayName } from "./expression";
import type { FormulasData } from "./useEmployerFormulasData";

export function FormulaActions({ d }: { d: FormulasData }) {
  const [actionReason, setActionReason] = useState("");
  const { action, discard, draft, mutation, preview } = d;
  if (discard) {
    return (
      <FormulaDialog
        title="放弃未保存的修改？"
        onClose={() => d.setDiscard(null)}
        footer={
          <>
            <button className="btn" onClick={() => d.setDiscard(null)}>
              继续编辑
            </button>
            <button
              className="btn warn"
              onClick={() => {
                d.setDiscard(null);
                discard();
              }}
            >
              放弃修改
            </button>
          </>
        }
      >
        <p>本次编辑还没有保存为新版本。离开后，原公式仍然保留。</p>
      </FormulaDialog>
    );
  }
  if (!action) return null;
  const saving = action.action === "save";
  const archive = action.action === "archive";
  const title = saving ? "保存新版本" : archive ? "归档公式" : "设为默认公式";
  const reason = saving ? draft.reason : actionReason;
  const currentDefault = d.active.find((f) => f.isDefault);
  const disabled = mutation.locked;
  return (
    <FormulaDialog
      title={title}
      onClose={d.closeAction}
      locked={disabled}
      footer={
        <>
          <button className="btn" onClick={d.closeAction} disabled={disabled}>
            取消
          </button>
          <button
            className={archive ? "btn warn" : "btn primary"}
            disabled={disabled || mutation.conflict || (saving && !preview)}
            onClick={() => d.confirmAction(reason)}
          >
            {mutation.isSubmitting ? "正在提交…" : saving ? title : archive ? "确认归档" : "确认切换"}
          </button>
        </>
      }
    >
      <div className="preview">
        {saving ? draft.name.trim() : displayName(action.formula) + " · v" + action.formula.version}
        <small>{saving ? d.expr : action.formula.expr}</small>
        {saving && preview && (
          <div>
            本班试算工资 <b className="num">{formatCents(preview.amountCents)}</b>
          </div>
        )}
      </div>
      {saving ? (
        preview && preview.amountCents < 0 && <p className="neg">试算工资为负，请核对后再保存。</p>
      ) : (
        <p>
          {archive
            ? "归档后不再用于新的核算。历史记录仍可查看，后续可复制为新版本。"
            : (currentDefault ? "当前默认为「" + displayName(currentDefault) + "」。" : "") +
              "切换后，新核算默认使用所选版本，已确认工资保持不变。"}
        </p>
      )}
      <div className="form extra">
        {saving && (
          <label className="wide">
            备注（选填）
            <textarea
              maxLength={2000}
              rows={2}
              value={draft.note}
              placeholder="例如适用门店或班次"
              disabled={disabled}
              onChange={(e) => d.patch({ note: e.target.value })}
            />
          </label>
        )}
        <label className="wide">
          操作原因
          <textarea
            required
            rows={2}
            maxLength={500}
            value={reason}
            placeholder="填写本次调整的原因"
            disabled={disabled}
            onChange={(e) => {
              if (!mutation.conflict) mutation.setError(null);
              if (saving) d.patch({ reason: e.target.value });
              else setActionReason(e.target.value);
            }}
          />
        </label>
        {saving && (
          <label className="tick wide">
            <input
              type="checkbox"
              checked={draft.setAsDefault}
              disabled={disabled}
              onChange={(e) => d.patch({ setAsDefault: e.target.checked })}
            />
            保存后设为默认公式
          </label>
        )}
      </div>
      {saving && <p className="note">保存后保留原版本，已确认工资不会改变。</p>}
      <MutationNotice
        mutation={mutation}
        refresh={() => {
          d.closeAction();
          void d.query.refetch();
        }}
      />
    </FormulaDialog>
  );
}

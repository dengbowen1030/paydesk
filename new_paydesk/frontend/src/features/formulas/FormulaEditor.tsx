import { useRef, useState } from "react";
import { BookOpen, Copy, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { formatBeijingDateTime, formatCents } from "@/lib/format";
import { displayName, fieldForAlias, identifierPattern, insertion, translate } from "./expression";
import { FormulaDialog } from "./FormulaDialog";
import { formulaFields } from "./formulaInputs";
import type { FormulasData } from "./useEmployerFormulasData";

type Props = { d: FormulasData };
const operators = ["+", "-", "*", "/", "(", ")", ",", ">", "<"];
const tokens = new RegExp(`(${identifierPattern.source})`, "g");
const expressionLimit = 1000;

function Reference({ d, insert }: Props & { insert: (key: string) => void }) {
  return (
    <>
      <p>公式支持中文名、字母和英文名。编辑时可点击变量或函数插入表达式。</p>
      <div className="guide">
        {formulaFields.map(({ letter, name, key, alias, tip }) => {
          const token = <span className="token">{letter}</span>;
          return (
            <div className="row" key={letter}>
              <div>
                {d.editor ? (
                  <button className="link" onClick={() => insert(letter)}>
                    {token}
                    {name}
                  </button>
                ) : (
                  <>
                    {token}　<b>{name}</b>
                  </>
                )}
                <small>
                  {key}
                  {alias && " · " + alias}
                </small>
                <small>{tip}</small>
              </div>
            </div>
          );
        })}
      </div>
      <h3>常用函数</h3>
      <div className="functions">
        {d.query.data?.supportedFunctions.map(({ name, signature, description }) => (
          <div key={name} className="row">
            {d.editor ? (
              <button className="link" onClick={() => insert(name)}>
                {signature}
              </button>
            ) : (
              <code>{signature}</code>
            )}
            <span>{description}</span>
          </div>
        ))}
      </div>
      <p className="note">
        还可使用 +、-、*、/ 和比较运算符 &gt;、&lt;、&gt;=、&lt;=、==、!=。
        投流费按门店和班次扣除，奖惩在月度工资中单独计算。
      </p>
    </>
  );
}

function StylePicker({ d }: Props) {
  return (
    <div className="row segment" role="group" aria-label="公式显示方式">
      <button aria-pressed={d.style === "cn"} onClick={() => d.setStyle("cn")}>
        中文
      </button>
      <button aria-pressed={d.style === "letters"} onClick={() => d.setStyle("letters")}>
        字母
      </button>
    </div>
  );
}

function FormulaSummary({ d }: Props) {
  const [copyText, setCopyText] = useState("");
  const formula = d.current;
  if (!formula) return null;
  const expression = translate(formula.expr, d.style);
  const locked = d.mutation.locked;
  const close = () => setCopyText("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(expression);
      toast.success("表达式已复制");
    } catch {
      setCopyText(expression);
    }
  }
  return (
    <>
      <div className="sectionHead row">
        <h2>{displayName(formula)}</h2>
        <span className="ver">v{formula.version}</span>
        <div className="actions">
          {!formula.isDefault && formula.status === "active" && (
            <>
              <button
                className="link muted"
                disabled={locked}
                onClick={() => d.setAction({ formula, action: "archive" })}
              >
                归档
              </button>
              <button
                className="btn"
                disabled={locked}
                onClick={() => d.setAction({ formula, action: "set-default" })}
              >
                设为默认
              </button>
            </>
          )}
          <button className="btn copy" disabled={locked} onClick={() => d.open(formula)}>
            <Copy />
            复制为新版本
          </button>
        </div>
      </div>
      <div className="meta">
        <span>
          {formula.createdByName ?? "系统"}创建 ·{" "}
          {formatBeijingDateTime(formula.createdAt).slice(0, 10).replaceAll("-", ".")}
        </span>
        {formula.note && <span>{formula.note}</span>}
      </div>
      <div className="formulaBox">
        <strong>工资 =</strong>
        <code className="syntax grow">
          {expression.split(tokens).map((text, index) => {
            if (!text) return null;
            const field = fieldForAlias(text);
            if (!field)
              return (
                <span key={index} className={index % 2 ? "fn" : "op"}>
                  {text}
                </span>
              );
            return (
              <mark key={index} className={field.letter === d.inputs.focused ? "match" : undefined}>
                {text}
              </mark>
            );
          })}
        </code>
        <button className="bare" aria-label="复制表达式" title="复制表达式" onClick={copy}>
          <Copy />
        </button>
      </div>
      {copyText && (
        <FormulaDialog
          title="复制表达式"
          onClose={close}
          footer={
            <button className="btn primary" onClick={close}>
              知道了
            </button>
          }
        >
          <label className="field">
            选中后按 Ctrl+C 或长按复制
            <textarea
              readOnly
              autoFocus
              rows={4}
              value={copyText}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        </FormulaDialog>
      )}
    </>
  );
}

export function FormulaEditor({ d }: Props) {
  const [guide, setGuide] = useState(false);
  const expressionRef = useRef<HTMLTextAreaElement>(null);
  const locked = d.mutation.locked;
  const canSave = !locked && !d.evaluating && !d.previewError && !d.inputs.error && !!d.preview;
  const closeGuide = () => setGuide(false);
  const guideButton = (
    <button className="link" onClick={() => setGuide(true)}>
      <BookOpen />
      变量与函数
    </button>
  );

  function insert(key: string) {
    const area = expressionRef.current;
    if (!area || locked) return;
    const { selectionStart: start, selectionEnd: end, value } = area;
    const { text, select } = insertion(key, value.slice(start, end), d.style);
    const expr = value.slice(0, start) + text + value.slice(end);
    if (expr.length > expressionLimit) {
      toast.error("公式最多 1000 个字符");
      return;
    }
    closeGuide();
    d.patch({ expr });
    requestAnimationFrame(() => {
      if (expressionRef.current !== area || area.value !== expr) return;
      area.focus();
      area.setSelectionRange(start + (select?.start ?? text.length), start + (select?.end ?? text.length));
    });
  }

  return (
    <section id="formula" className={d.editor ? "panel editing" : "panel"} aria-label="当前公式">
      {!d.editor ? (
        <FormulaSummary d={d} />
      ) : (
        <>
          <div className="sectionHead row">
            <h2>{d.draft.parentFormulaId ? "复制为新版本" : "新建公式"}</h2>
            <div className="actions">
              <button className="btn" disabled={locked} onClick={d.cancel}>
                取消
              </button>
              <button className="btn primary" disabled={!canSave} onClick={d.requestSave}>
                保存新版本
              </button>
            </div>
          </div>
          <label className="editField">
            <span>公式名称</span>
            <input
              id="formula-name"
              autoFocus
              maxLength={80}
              disabled={locked}
              value={d.draft.name}
              placeholder="填写公式名称"
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => d.patch({ name: event.target.value })}
            />
          </label>
          <div className="editField">
            <span>
              <label htmlFor="expr">公式表达式</label>
              <span id="liveEditor" className="quickSum">
                {d.preview && (
                  <>
                    <span>试算 </span>
                    <b className={d.preview.amountCents < 0 ? "num neg" : "num"}>
                      {formatCents(d.preview.amountCents)}
                    </b>
                  </>
                )}
              </span>
              <span className="grow" />
              {guideButton}
            </span>
            <textarea
              ref={expressionRef}
              id="expr"
              value={d.draft.expr}
              disabled={locked}
              maxLength={expressionLimit}
              rows={2}
              spellCheck={false}
              autoCorrect="off"
              placeholder="例如 (a - b + c - f) * r - t"
              aria-describedby="exprError"
              aria-invalid={!!d.previewError}
              onChange={(event) => d.patch({ expr: event.target.value })}
              onKeyDown={(event) => {
                if (
                  (event.ctrlKey || event.metaKey) &&
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  if (canSave) d.requestSave();
                }
              }}
            />
          </div>
          <p className="error" id="exprError" aria-live="polite">
            {d.previewError}
          </p>
          <div className="tools">
            {formulaFields.map(({ letter, name }) => (
              <button key={letter} disabled={locked} title={"插入" + name} onClick={() => insert(letter)}>
                <b>{letter}</b>
                {name}
              </button>
            ))}
          </div>
          <div className="tools ops">
            {operators.map((op) => (
              <button key={op} disabled={locked} onClick={() => insert(op)}>
                {op}
              </button>
            ))}
            {d.query.data?.supportedFunctions.map(({ name, signature }) => (
              <button
                key={name}
                className="func"
                title={signature}
                disabled={locked}
                onClick={() => insert(name)}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="exprFoot row">
        <StylePicker d={d} />
        <span className="grow" />
        {d.editor ? (
          <button
            className="link muted"
            disabled={locked}
            onClick={() => {
              d.patch({ expr: d.draft.initial });
              expressionRef.current?.focus();
            }}
          >
            <RotateCcw />
            还原表达式
          </button>
        ) : (
          guideButton
        )}
      </div>
      {guide && (
        <FormulaDialog
          title="变量与函数"
          onClose={closeGuide}
          footer={
            <button className="btn primary" onClick={closeGuide}>
              知道了
            </button>
          }
        >
          <Reference d={d} insert={insert} />
        </FormulaDialog>
      )}
    </section>
  );
}

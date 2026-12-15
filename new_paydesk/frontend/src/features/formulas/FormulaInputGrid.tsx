import { useEffect, useRef, type KeyboardEvent } from "react";
import { Plus, X } from "lucide-react";
import { formatCents } from "@/lib/format";
import {
  formulaFields,
  itemLetters,
  partLimit,
  partName,
  type PartKey,
  type useFormulaInputs,
} from "./formulaInputs";

type Props = {
  inputs: ReturnType<typeof useFormulaInputs>;
  split: boolean;
  disabled: boolean;
};

function moveOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  const el = event.currentTarget;
  const container = el.closest("#inputs");
  if (!container) return;
  event.preventDefault();
  const fields = Array.from(container.querySelectorAll<HTMLInputElement>("input:not(:disabled)"));
  const next = fields[fields.indexOf(el) + (event.shiftKey ? -1 : 1)];
  if (next) {
    next.focus();
    next.select();
  } else {
    el.blur();
    document.getElementById("output")?.scrollIntoView?.({ block: "nearest" });
  }
}

function subtotal(cents: number | null) {
  return cents === null ? "—" : formatCents(cents);
}

export function FormulaInputs({ inputs, split, disabled }: Props) {
  const focusAfterResize = useRef<string | null>(null);
  useEffect(() => {
    if (focusAfterResize.current) {
      document.getElementById(focusAfterResize.current)?.focus();
      focusAfterResize.current = null;
    }
  }, [inputs.parts]);

  const common = {
    inputMode: "decimal",
    maxLength: 19,
    autoComplete: "off",
    placeholder: "0",
    disabled,
    onKeyDown: moveOnEnter,
    onBlur: () => inputs.setFocused(null),
  } as const;

  function field({ letter, label, tip, alias }: (typeof formulaFields)[number]) {
    return (
      <label key={letter} className="field" title={tip}>
        <span>
          <span className="token" aria-hidden="true">
            {letter}
          </span>
          {label}
          {(letter === "d" || letter === "e") && (
            <small className={letter === "d" ? "hideSmall" : undefined}>{alias}</small>
          )}
        </span>
        <span className="inputWrap">
          <input
            {...common}
            id={`v-${letter}`}
            aria-label={label}
            aria-invalid={inputs.invalid.has(letter)}
            value={inputs.values[letter]}
            onFocus={() => inputs.setFocused(letter)}
            onChange={(e) => inputs.setValue(letter, e.currentTarget.value)}
          />
          <span>{letter === "r" ? "%" : "元"}</span>
        </span>
      </label>
    );
  }

  function part(key: PartKey) {
    const cells = inputs.parts[key];
    const name = partName(key);
    const letter = key === "start" || key === "end" ? "a" : key;
    function resize(next: string[], index: number) {
      focusAfterResize.current = `cell-${key}-${Math.min(index, next.length - 1)}`;
      inputs.setParts(key, next);
    }
    return (
      <div className="part" key={key}>
        <div className="partName">
          {letter !== "a" && (
            <span className="token" aria-hidden="true">
              {letter}
            </span>
          )}
          {name}
        </div>
        <div className="lineCells">
          {cells.map((value, index) => (
            <div key={index} className="rowInput">
              <input
                {...common}
                id={`cell-${key}-${index}`}
                aria-label={`${name}第${index + 1}笔`}
                aria-invalid={inputs.invalid.has(`${key}-${index}`)}
                value={value}
                onFocus={() => inputs.setFocused(letter)}
                onChange={(e) =>
                  inputs.setParts(
                    key,
                    cells.map((cell, i) => (i === index ? e.currentTarget.value : cell)),
                  )
                }
              />
              {cells.length > 1 && (
                <button
                  type="button"
                  className="bare"
                  aria-label={`删除${name}第${index + 1}笔`}
                  disabled={disabled}
                  onClick={() =>
                    resize(
                      cells.filter((_, i) => i !== index),
                      index,
                    )
                  }
                >
                  <X aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
          {cells.length < partLimit(key) && (
            <button
              type="button"
              className="add"
              aria-label={`添加${name}格子`}
              disabled={disabled}
              onClick={() => resize([...cells, ""], cells.length)}
            >
              <Plus aria-hidden="true" />
              添加格子
            </button>
          )}
        </div>
        <div className="num" id={`sub-${key}`}>
          {subtotal(inputs.totals[key])}
        </div>
      </div>
    );
  }

  if (!split) return <div className="fields">{formulaFields.map(field)}</div>;
  return (
    <>
      <div className="split">
        {part("start")}
        {part("end")}
        <div className="sumDiff">
          <span className="token" aria-hidden="true">
            a
          </span>
          下班合计 − 上班合计
          <strong className="num" id="sub-a">
            {subtotal(inputs.diff)}
          </strong>
        </div>
        {itemLetters.map(part)}
      </div>
      <div className="compactFields">
        {formulaFields.filter((f) => f.letter === "r" || f.letter === "t").map(field)}
      </div>
    </>
  );
}

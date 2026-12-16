import { ArrowLeftRight } from "lucide-react";
import type { BusinessEntryItem } from "@/api/types";
import { MoneyText } from "@/components/shared/MoneyText";
import type { useBusinessEntryEditor } from "@/features/handoff/useBusinessEntryEditor";
import { salaryPeerOf } from "@/features/handoff/handoffMeta";

type Editor = ReturnType<typeof useBusinessEntryEditor>;
type Props = { editor: Editor; paired: boolean; onToggle: () => void };

// 订单始终由所选同事交给原提交人。切换方向只改变两人的工资符号。
export function OrderHandoff({ sender, other }: { sender: string; other: string }) {
  return <span className="break-words text-[13px] text-[#6f5e7b]">订单 {other} → {sender}</span>;
}

export function SalaryDirectionTools({ editor }: { editor: Editor }) {
  const draft = editor.draft;
  if (!draft) return null;
  const sender = editor.employeeFlow ? "我" : editor.editingEntry?.submitterName;
  const plus = draft.salaryDirection === "senderPlus";
  return (
    <div className="pd-salary-direction" role="group" aria-label="调薪方向">
      <button type="button" aria-pressed={plus} disabled={editor.isLocked}
        onClick={() => editor.patchDraft({ salaryDirection: "senderPlus" })}>
        {sender}加，对方减
      </button>
      <button type="button" aria-pressed={!plus} disabled={editor.isLocked}
        onClick={() => editor.patchDraft({ salaryDirection: "senderMinus" })}>
        {sender}减，对方加
      </button>
    </div>
  );
}

function Impact({ sender, other, cents, plus, flip, disabled }: {
  sender: string;
  other: string;
  cents: number | null;
  plus: boolean;
  flip?: () => void;
  disabled?: boolean;
}) {
  function person(name: string, positive: boolean) {
    return (
      <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span className="break-all">{name}</span>
        {cents === null ? (
          <span className={positive ? "text-emerald-700" : "text-rose-700"}>
            {positive ? "增加" : "扣减"}
          </span>
        ) : <MoneyText signed cents={positive ? cents : -cents} className="whitespace-nowrap" />}
      </span>
    );
  }
  return (
    <span className={flip ? "pd-salary-pair" : "inline-flex flex-wrap gap-x-4 gap-y-1"}>
      {person(sender, plus)}
      {flip && (
        <button type="button" aria-label="调换加减" title="调换加减" disabled={disabled} onClick={flip}>
          <ArrowLeftRight aria-hidden="true" className="size-4" />
        </button>
      )}
      {person(other, !plus)}
    </span>
  );
}

export function SalaryPreview({ editor, paired, amount, onToggle }: Props & { amount: number | null }) {
  const draft = editor.draft;
  if (!draft) return null;
  const plus = draft.salaryDirection === "senderPlus";
  const sender = editor.editingEntry?.submitterName ?? editor.sourceContext?.employeeName ?? "我";
  const selected = editor.employeeTargets.find(person => person.employeeId === draft.targetEmployeeId);
  const other = selected?.employeeName || draft.targetEmployeeName || "对方";
  return (
    <div className="pd-salary-preview">
      <div className="pd-salary-values" aria-live="polite">
        <Impact
          sender={sender}
          other={other}
          cents={amount}
          plus={plus}
          disabled={editor.isLocked}
          flip={paired ? () => editor.patchDraft({ salaryDirection: plus ? "senderMinus" : "senderPlus" }) : undefined}
        />
        {draft.targetEmployeeId && <OrderHandoff sender={sender} other={other} />}
        <span>{amount && draft.targetEmployeeId ? "合计 ¥0.00 · " : ""}店长核对后生效</span>
      </div>
      <button type="button" className="pd-salary-switch" onClick={onToggle}>
        {paired ? "单行录入" : "双人对照"}
      </button>
    </div>
  );
}

export function SalaryImpact({ entry }: { entry: BusinessEntryItem }) {
  if (entry.type !== "salaryTransfer" || !entry.salaryDirection) return null;
  return <Impact sender={entry.submitterName} other={salaryPeerOf(entry).employeeName}
    cents={entry.amountCents} plus={entry.salaryDirection === "senderPlus"} />;
}

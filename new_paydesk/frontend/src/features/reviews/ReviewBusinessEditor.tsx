import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, CircleAlert, Expand, FilePlus2, ImagePlus, Info, PencilLine, Store, X } from "lucide-react";
import { m3Api } from "@/api/m3";
import type { BusinessEntryItem, BusinessType, SaveBusinessEntryRequest, ShiftBrief } from "@/api/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  BUSINESS_TYPE_META, BUSINESS_TYPE_ORDER, generateDraftBusinessEntryId, salaryPeerOf, validateImageFileClientSide,
} from "@/features/handoff/handoffMeta";
import { useM4Mutation } from "@/features/pay/useM4Mutation";
import { formatBeijingDateTime, formatCents, parseYuanToCents, SHIFT_META } from "@/lib/format";
import { md } from "./useReviewWeek";
import "./review-business-editor.css";

type Shift = Pick<ShiftBrief, "id" | "employeeId" | "employeeName" | "date" | "slot">;
type Props = {
  entry?: BusinessEntryItem;
  source: Shift;
  shop: { shopId: string; shopName: string };
  locked: boolean;
  onSaved: (entry: BusinessEntryItem) => void;
  close: () => void;
};
type Direction = NonNullable<BusinessEntryItem["salaryDirection"]>;
const salary = "salaryTransfer";
const allTypes: readonly BusinessType[] = [...BUSINESS_TYPE_ORDER, salary];
const identity = (shift: Shift) =>
  shift.employeeName + " · " + md(shift.date) + " " + SHIFT_META[shift.slot].label;

function summary(entry: BusinessEntryItem) {
  const amount = formatCents(entry.amountCents);
  if (entry.type !== salary) return BUSINESS_TYPE_META[entry.type].label + " " + amount + " · " + identity(entry.targetShift);
  const plus = entry.salaryDirection === "senderPlus";
  return "换号调薪 · " + entry.sourceShift.employeeName + (plus ? " +" : " −") + amount +
    "，" + salaryPeerOf(entry).employeeName + (plus ? " −" : " +") + amount;
}

function initialDraft(source: Shift, entry?: BusinessEntryItem) {
  return {
    type: entry?.type ?? "refund" as BusinessType,
    amount: entry ? formatCents(entry.amountCents, { showSymbol: false }).replaceAll(",", "") : "",
    target: entry?.targetShiftId ?? source.id,
    peer: entry?.type === salary ? salaryPeerOf(entry).employeeId : "",
    direction: entry?.salaryDirection ?? "senderPlus" as Direction,
    files: entry?.fileIds ?? [],
    reason: "",
    note: entry?.note ?? "",
  };
}

function label(title: string, optional = false) {
  return <span className="field-label">{title}{optional ? <small>选填</small> : <em> *</em>}</span>;
}

function Picker({ title, value, disabled, options, onChange, placeholder }: {
  title: string;
  value: string;
  disabled: boolean;
  options: [string, string][];
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      {label(title)}
      <Select value={value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger aria-label={title} className="rv-picker">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="rv-business-options">
          {options.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ReviewBusinessEditor({ entry, source, shop, locked, onSaved, close }: Props) {
  const { shopId, shopName } = shop;
  const [entryId] = useState(() => entry?.id ?? generateDraftBusinessEntryId());
  const [initial] = useState(() => initialDraft(source, entry));
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState("");
  const [discard, setDiscard] = useState(false);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const mutation = useM4Mutation("review-business:" + entryId);
  const client = useQueryClient();
  const targets = useQuery({
    queryKey: ["handoff", "review-targets", source.id, shopId, entry?.id, entry?.version],
    queryFn: () => m3Api.getBusinessTargets(source.id, { shopId, date: source.date, entryId: entry?.id }),
  });
  useEffect(() => {
    if (mutation.conflict) void client.invalidateQueries({ queryKey: ["m4", "review"] });
  }, [client, mutation.conflict]);

  const busy = uploading || mutation.isSubmitting;
  const blocked = locked || mutation.conflict;
  const disabled = busy || blocked || mutation.retryable;
  const pair = draft.type === salary;
  const plus = draft.direction === "senderPlus";
  const types = !entry ? allTypes : pair ? [salary] as const : BUSINESS_TYPE_ORDER;
  const peers = targets.data?.salaryEmployeeTargets ?? [];
  const peer = peers.find(person => person.employeeId === draft.peer);
  const shifts = targets.data?.reviewShiftTargets ?? [];
  const selected = shifts.find(shift => shift.id === draft.target);
  const amount = parseYuanToCents(draft.amount);
  const reasonLabel = entry ? "修改原因" : "代录原因";
  const changed = draft.type !== initial.type || draft.note.trim() !== initial.note.trim() ||
    (amount ?? 0) !== (entry?.amountCents ?? 0) ||
    (pair ? draft.direction !== initial.direction || draft.peer !== initial.peer : draft.target !== initial.target) ||
    draft.files.length !== initial.files.length || draft.files.some((id, i) => id !== initial.files[i]);
  const dirty = changed || draft.amount !== initial.amount || !!draft.reason.trim();

  function patch(values: Partial<typeof draft>) {
    if (disabled) return;
    if (mutation.error) mutation.clear();
    setDraft(old => ({ ...old, ...values }));
  }
  function cancel() {
    if (busy) return;
    if (dirty) setDiscard(true);
    else close();
  }
  function validate() {
    if (!amount || amount > 99_999_999_999) return "请填写大于 0 的金额，最多 9 位整数、2 位小数";
    if (targets.isFetching) return "正在加载可选员工和班次…";
    if (pair && !draft.peer) return "请选择对方员工";
    if (pair && !peer) return "对方员工已不可选，请重新选择";
    if (!pair && !selected) return "请重新选择计薪归属";
    if (!draft.files.length) return "请添加至少一张业务截图";
    if (entry && !changed) return "请先修改业务内容";
    if (!draft.reason.trim()) return "请填写" + reasonLabel;
    return "";
  }
  const invalid = validate();
  const error = mutation.error || (blocked ? "核对数据已变化，请关闭抽屉并刷新后重试" : "") ||
    uploadError || (targets.isError ? "员工和班次加载失败" : "") || (attempted && invalid);

  async function attach(files: FileList) {
    if (disabled || !files.length) return;
    const batch = Array.from(files);
    if (batch.length + draft.files.length > 3) {
      setUploadError("每笔业务最多上传 3 张截图");
      return;
    }
    const invalidFile = batch.map(validateImageFileClientSide).find(Boolean);
    if (invalidFile) {
      setUploadError(invalidFile);
      return;
    }
    setUploading(true);
    setUploadError("");
    const ids = new Set(draft.files);
    try {
      for (const file of batch) {
        const result = await m3Api.uploadBusinessImage({ entryId, sourceShiftId: source.id, shopId, file });
        if (ids.has(result.fileId)) setUploadError("相同截图只需上传一次");
        ids.add(result.fileId);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "截图上传失败，请重试");
    } finally {
      patch({ files: [...ids] });
      setUploading(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (mutation.retryable) {
      mutation.retry();
      return;
    }
    setAttempted(true);
    if (disabled || targets.isError || invalid || !amount) return;
    const body: SaveBusinessEntryRequest = {
      version: entry?.version ?? 0,
      sourceShiftId: source.id,
      shopId,
      type: draft.type,
      amountCents: amount,
      note: draft.note.trim(),
      fileIds: draft.files,
      reason: draft.reason.trim(),
      ...(!entry && { reviewOnBehalfOfEmployeeId: source.employeeId }),
      ...(pair ? {
        attributionMode: "employee" as const,
        targetEmployeeId: draft.peer,
        salaryDirection: draft.direction,
      } : {
        attributionMode: "manual" as const,
        targetShiftId: draft.target,
      }),
    };
    void mutation.run(
      requestId => m3Api.saveBusinessEntry(entryId, body, requestId),
      entry ? "修改已保存，等待核对" : "已新建业务，等待核对",
      ({ entry: saved }) => {
        onSaved(saved);
        close();
      },
    );
  }

  function impact(name: string, increase: boolean) {
    return <span>{name} <b className={increase ? "incr" : "decr"}>
      {increase ? "+" : "−"}{formatCents(amount ?? 0)}
    </b></span>;
  }
  const explanation = pair
    ? "保存后等待整笔通过，双方工资暂不变动。"
    : "保存后进入待核对，点击通过后计入业绩。";
  return (
    <Sheet open onOpenChange={open => { if (!open) cancel(); }}>
      <SheetContent
        side="right"
        className="review-sheet"
        onPaste={event => {
          if (!event.clipboardData.files.length) return;
          event.preventDefault();
          void attach(event.clipboardData.files);
        }}
      >
        <SheetHeader className="drawer-top">
          <SheetTitle>{entry ? <PencilLine /> : <FilePlus2 />}{entry ? "编辑分类业务" : "新建分类业务"}</SheetTitle>
          <SheetDescription>
            {entry
              ? (entry.reviewOnBehalfOfEmployeeId ? "店长补录" : entry.submitterName + "提交") +
                " · " + formatBeijingDateTime(entry.firstSubmittedAt) + " · v" + entry.version
              : "为当前班次补录员工遗漏的业务"}
          </SheetDescription>
        </SheetHeader>
        <form className="review-form" onSubmit={submit}
          onKeyDown={event => { if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault(); }}>
          <fieldset className="drawer-fields" disabled={disabled}>
            <div className="d-context">
              <span className="d-avatar">{source.employeeName.slice(-1)}</span>
              <span>
                <b>{source.employeeName}</b>
                <span className="d-context-shift">{SHIFT_META[source.slot].label}</span>
                <small>{source.date}　{SHIFT_META[source.slot].timeRange}</small>
              </span>
              <span className="d-store"><Store size={16} />{shopName}</span>
            </div>
            {entry && <div className="before-note"><span>原记录</span><b>{summary(entry)}</b></div>}
            <div className="two-col">
              <Picker title="业务类型" value={draft.type} disabled={disabled || (!!entry && pair)}
                options={types.map(t => [t, BUSINESS_TYPE_META[t].label])}
                onChange={type => patch({ type: type as BusinessType })} />
              <label>
                {label(pair ? "调薪金额" : "业务金额")}
                <span className="money-field">
                  <span>¥</span>
                  <input aria-label="金额" autoComplete="off" placeholder="0.00" inputMode="decimal"
                    value={draft.amount} onChange={event => patch({ amount: event.target.value })} />
                </span>
              </label>
            </div>
            {pair ? (
              <>
                <Picker title="对方员工" disabled={disabled || targets.isLoading}
                  value={peer?.employeeId ?? ""} placeholder={targets.isLoading ? "正在加载…" : "选择对方员工"}
                  options={peers.map(p => [p.employeeId, p.employeeName])}
                  onChange={id => patch({ peer: id })} />
                <div>
                  {label("调薪方向")}
                  <div className="direction" role="group" aria-label="调薪方向">
                    <button type="button" aria-pressed={plus} onClick={() => patch({ direction: "senderPlus" })}>
                      {source.employeeName}加，对方减
                    </button>
                    <button type="button" aria-pressed={!plus} onClick={() => patch({ direction: "senderMinus" })}>
                      {source.employeeName}减，对方加
                    </button>
                  </div>
                  <div className="effects">
                    {impact(source.employeeName, plus)}
                    <ArrowLeftRight size={16} />
                    {impact(peer?.employeeName ?? "对方", !plus)}
                    <small>合计 ¥0.00</small>
                  </div>
                </div>
              </>
            ) : (
              <Picker title="计薪归属" disabled={disabled || targets.isLoading} value={selected?.id ?? ""}
                placeholder={targets.isLoading ? "正在加载…" : "选择计薪班次"}
                options={shifts.map(s => [s.id, identity(s) + (s.id === source.id ? "　（本班）" : "")])}
                onChange={id => patch({ target: id })} />
            )}
            <div
              onDragOver={event => { event.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={event => {
                event.preventDefault();
                setDrag(false);
                void attach(event.dataTransfer.files);
              }}
            >
              <div className="d-row">{label("凭证截图")}<small>{draft.files.length} / 3 张</small></div>
              <input type="file" ref={fileInput} hidden multiple aria-label="选择业务截图" accept="image/png,image/jpeg,image/webp"
                onChange={event => {
                  if (event.target.files) void attach(event.target.files);
                  event.target.value = "";
                }} />
              <div className={"gallery" + (drag ? " drag" : "")}>
                {draft.files.map((id, i) => (
                  <div className="evidence" key={id}>
                    <button type="button" aria-label={"放大截图 " + (i + 1)} onClick={() => setPreview(id)}>
                      <img src={m3Api.getBusinessFileUrl(id)} alt={"凭证 " + (i + 1)} />
                      <Expand size={15} />
                    </button>
                    <button className="d-delete" type="button" aria-label={"删除截图 " + (i + 1)}
                      onClick={() => {
                        setUploadError("");
                        patch({ files: draft.files.filter(file => file !== id) });
                      }}>
                      <X size={13} />
                    </button>
                  </div>
                ))}
                {draft.files.length < 3 && (
                  <button type="button" className={"upload" + (draft.files.length ? "" : " large")}
                    onClick={() => fileInput.current?.click()}>
                    <ImagePlus size={24} />
                    <span>
                      {uploading ? "正在上传…" : draft.files.length ? "添加截图" : "点击上传截图，或拖入图片"}
                      {!draft.files.length && <small>支持 Ctrl + V 粘贴，最多 3 张</small>}
                    </span>
                  </button>
                )}
              </div>
            </div>
            <label>
              {label(reasonLabel)}
              <textarea aria-label={reasonLabel} rows={2} maxLength={500} value={draft.reason}
                onChange={event => patch({ reason: event.target.value })}
                placeholder={entry ? "说明本次修改的原因" : "例如，员工下班后发现遗漏，已核对凭证"} />
            </label>
            <label>
              {label("业务备注", true)}
              <input aria-label="业务备注" className="notes" maxLength={2000} placeholder="填写业务说明"
                value={draft.note} onChange={event => patch({ note: event.target.value })} />
            </label>
          </fieldset>
          <footer className="drawer-foot">
            {error ? (
              <p role="alert"><CircleAlert size={15} />{error}
                {targets.isError && <button type="button" onClick={() => void targets.refetch()}>重新加载</button>}
              </p>
            ) : <p><Info size={15} />{explanation}</p>}
            <div className="drawer-buttons">
              <button type="button" disabled={busy} className="cancel-btn" onClick={cancel}>取消</button>
              <button type="submit" className="primary-btn" disabled={busy || (blocked && !mutation.retryable)}>
                {mutation.isSubmitting ? "正在保存…" : mutation.retryable ? "重试保存" : entry ? "保存修改" : "新建业务"}
              </button>
            </div>
          </footer>
        </form>
        {discard && (
          <Dialog open onOpenChange={open => { if (!open) setDiscard(false); }}>
            <DialogContent className="rv-discard">
              <DialogHeader>
                <DialogTitle>放弃本次填写？</DialogTitle>
                <DialogDescription>{mutation.retryable ? "提交结果暂未确认，请优先重试保存。关闭后请先核实原记录，以免重复补录。" : "未保存的内容将丢失。"}</DialogDescription>
              </DialogHeader>
              <div className="drawer-buttons">
                <button className="cancel-btn" type="button" onClick={() => setDiscard(false)}>取消</button>
                <button className="primary-btn" type="button" onClick={close}>放弃填写</button>
              </div>
            </DialogContent>
          </Dialog>
        )}
        {preview && (
          <Dialog open onOpenChange={open => { if (!open) setPreview(""); }}>
            <DialogContent className="rv-business-photo">
              <DialogHeader>
                <DialogTitle>业务凭证</DialogTitle>
                <DialogDescription className="sr-only">查看业务截图原图</DialogDescription>
              </DialogHeader>
              <img src={m3Api.getBusinessFileUrl(preview)} alt="业务凭证原图" />
            </DialogContent>
          </Dialog>
        )}
      </SheetContent>
    </Sheet>
  );
}

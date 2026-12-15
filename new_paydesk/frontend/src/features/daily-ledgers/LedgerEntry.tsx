import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, History, Link2, RotateCcw, SquarePen } from "lucide-react";
import type { Ledger, M5 } from "@/api/m5";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { MutationNotice } from "@/components/pay/PayShared";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { moneyInput } from "@/features/pay/shared";
import { formatBeijingDateTime, formatCents, SHIFT_META } from "@/lib/format";
import { dailyFields, type useEmployerDailyLedgersData } from "./useEmployerDailyLedgersData";
import "./ledger-entry.css";

type Data = ReturnType<typeof useEmployerDailyLedgersData>;
type Draft = NonNullable<Data["draft"]>;
type Amount = (typeof dailyFields)[number][0];
type Missing = M5["MissingLedgerDay"];
type Props = {
  data: Data;
  shopId: string;
  date: string;
  ledger?: Ledger;
  missing?: Missing;
  pay: number | null;
  previousProfit: number | null;
  hasNext: boolean;
  onSaved: (next: boolean) => void;
  onDirty: (dirty: boolean) => void;
};
const linkedFields = ["transferCents", "refundCents", "costCents"] as const;
const messages: Record<string, string> = {
  create: "录入流水",
  update: "修改流水",
  restore: "恢复流水",
  void: "作废流水",
};

function references(source: Ledger | Missing) {
  return [
    ["已核转账", source.referenceTransferCents],
    ["已核退款", source.referenceRefundCents],
    ["已核成本", source.referenceCostCents],
  ] as const;
}

function total(...parts: number[]) {
  const value = Number(parts.reduce((sum, part) => sum + BigInt(part), 0n));
  return Number.isSafeInteger(value) ? value : null;
}
function cash(value: number | null) {
  return value == null ? "—" : formatCents(value);
}
function line(label: string, value: number | null, style = "") {
  return (
    <div className={"pair " + style}>
      <span>{label}</span>
      <span className={"num" + (value != null && value < 0 ? " neg" : "")}>{cash(value)}</span>
    </div>
  );
}

function SourceInfo({ data, shopId, ledger, missing, pay }: Props) {
  const shifts = (data.schedules.data?.items ?? [])
    .filter((s) => s.shopIds.includes(shopId))
    .sort((a, b) => SHIFT_META[a.slot].order - SHIFT_META[b.slot].order);
  const reference = ledger ?? missing;
  return (
    <>
      {ledger && (
        <div className="le-source-rows">
          {dailyFields.map(([key, label]) => (
            <div key={key}>
              <span>
                {label}
                <small>
                  {ledger.isHistorical
                    ? "历史导入"
                    : ledger.linkedBusiness && linkedFields.some((k) => k === key)
                      ? "已核对业务"
                      : "人工填写"}
                </small>
              </span>
              <b>{cash(ledger[key])}</b>
            </div>
          ))}
          <div>
            <span>
              员工工资<small>按归属门店核算</small>
            </span>
            <b>{cash(pay)}</b>
          </div>
          <div>
            <span>扣薪后利润</span>
            <b>{cash(pay == null ? null : total(ledger.ledgerProfitCents, -pay))}</b>
          </div>
        </div>
      )}
      {reference && (
        <div className="le-source-box">
          {references(reference).map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <b>{cash(value)}</b>
            </div>
          ))}
        </div>
      )}
      <section>
        <h3>当日排班</h3>
        <ErrorNotice error={data.schedules.error} retry={() => void data.schedules.refetch()} />
        {shifts.length ? (
          <div className="le-source-box">
            {shifts.map((s) => (
              <div key={s.id}>
                <small>
                  {SHIFT_META[s.slot].label}
                  {s.isHistorical ? " · 历史" : ""}
                </small>
                <b>{s.employeeName}</b>
              </div>
            ))}
          </div>
        ) : (
          !data.schedules.isError && <p>{data.schedules.isPending ? "正在读取排班…" : "当日暂无排班"}</p>
        )}
      </section>
      <p>
        已核转账、退款和成本按业务归属班次的日期汇总。关联业务更正后会自动更新，保存时以最新核对结果为准。租号分成不参与利润计算。
      </p>
    </>
  );
}

function HistoryInfo({ ledger }: { ledger?: Ledger }) {
  return ledger?.history?.length ? (
    <ol className="le-events">
      {ledger.history.map((event) => (
        <li key={event.id}>
          <b>{messages[event.action] ?? "更新流水"}</b>
          <p>{event.reason || "无备注"}</p>
          <small>
            {event.actorName} · {formatBeijingDateTime(event.createdAt)}
          </small>
        </li>
      ))}
    </ol>
  ) : (
    <p>暂无操作历史</p>
  );
}

function Breakdown({
  ledger,
  pay,
  previousProfit,
}: {
  ledger: Ledger;
  pay: number | null;
  previousProfit: number | null;
}) {
  const diff =
    previousProfit == null || ledger.voided ? null : total(ledger.ledgerProfitCents, -previousProfit);
  return (
    <>
      {ledger.voided && <p className="le-note">这笔流水已从汇总中移除。恢复后可继续编辑。</p>}
      <div className="stack">
        {line("闲鱼流水", ledger.revenueCents)}
        {line("＋ 转账", ledger.transferCents)}
        {line("－ 退款", ledger.refundCents)}
        {line("实际营收", ledger.actualRevenueCents, "total")}
        {line("－ 经营成本", ledger.costCents)}
        {line("－ 投流费", ledger.adSpendCents)}
        {line("流水利润", ledger.ledgerProfitCents, "total")}
        {line("－ 员工工资", pay)}
        {line("扣薪后利润", pay == null ? null : total(ledger.ledgerProfitCents, -pay), "total emphasis")}
        {line("租号分成（仅参考）", ledger.shareCents, "le-share")}
      </div>
      {diff != null && (
        <p className="le-diff">
          流水利润较前一日{" "}
          <b className={diff < 0 ? "num neg" : "num"}>{formatCents(diff, { showPlusSign: true })}</b>
        </p>
      )}
      {ledger.note && <p className="le-note">{ledger.note}</p>}
      {pay == null && !ledger.voided && <p className="le-hint">工资核对完成后显示扣薪后利润。</p>}
    </>
  );
}

// Mirror the server's linked/manual switch. A blank draft is never a zero entry.
function calculatePreview(draft: Draft, reference: Ledger | Missing, pay: number | null) {
  const revenue = moneyInput(draft.revenueCents),
    ad = moneyInput(draft.adSpendCents);
  const transfer = draft.linkedBusiness ? reference.referenceTransferCents : moneyInput(draft.transferCents);
  const refund = draft.linkedBusiness ? reference.referenceRefundCents : moneyInput(draft.refundCents);
  const cost = draft.linkedBusiness ? reference.referenceCostCents : moneyInput(draft.costCents);
  const actual =
    revenue == null || transfer == null || refund == null ? null : total(revenue, transfer, -refund);
  const gross = actual == null || cost == null ? null : total(actual, -cost);
  const profit = gross == null || ad == null ? null : total(gross, -ad);
  const after = profit == null || pay == null ? null : total(profit, -pay);
  return { actual, profit, after };
}

function LedgerForm({
  data,
  draft,
  reference,
  ledger,
  pay,
  hasNext,
  showSource,
  onSaved,
  onDirty,
}: Props & {
  draft: Draft;
  reference: Ledger | Missing;
  showSource: () => void;
}) {
  const [discard, setDiscard] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const locked = data.mutation.locked || data.mutation.conflict || data.historicalConfirm;
  const canLink =
    ledger &&
    !ledger.linkedBusiness &&
    !ledger.isHistorical &&
    !ledger.sourceRecordId &&
    !ledger.legacyLocked;
  const preview = calculatePreview(draft, reference, pay);
  const inputs = dailyFields.filter(
    ([k]) => !draft.linkedBusiness || !linkedFields.some((field) => field === k),
  );
  const invalid = (key: Amount) =>
    !(key === "shareCents" && !draft[key].trim()) && moneyInput(draft[key]) === null;
  // The panel can remount as a mobile sheet while the draft remains in the page hook.
  const changed =
    !ledger ||
    !!draft.reason ||
    draft.note !== ledger.note ||
    draft.linkedBusiness !== ledger.linkedBusiness ||
    draft.refundManual !== ledger.refundManual ||
    draft.transferManual !== ledger.transferManual ||
    dailyFields.some(([key]) => moneyInput(draft[key]) !== ledger[key]);
  const wrong = inputs.find(([key]) => invalid(key) && (attempted || !!draft[key].trim()));
  const error = wrong
    ? wrong[1] + "请填写非负金额，最多两位小数"
    : attempted && preview.profit == null
      ? "金额过大，请检查录入金额"
      : attempted && !draft.reason.trim()
        ? "请填写操作原因"
        : "";

  function patch(values: Partial<Draft>) {
    if (locked) return;
    onDirty(true);
    data.patch(values);
  }
  function cancel() {
    setDiscard(false);
    onDirty(false);
    data.close();
  }
  function submit(next: boolean) {
    if (locked) return;
    setAttempted(true);
    const key = inputs.find(([k]) => invalid(k))?.[0];
    if (key || !draft.reason.trim()) {
      const field = form.current?.querySelector<HTMLInputElement>('[name="' + (key ?? "reason") + '"]');
      const section = field?.closest("details");
      if (section) section.open = true;
      field?.focus();
      return;
    }
    if (preview.profit == null) return;
    data.save(false, () => {
      onDirty(false);
      onSaved(next);
    });
  }
  function amount(key: Amount, label: string, ariaLabel = label) {
    return (
      <label className="le-field">
        <span>
          {label}
          {key === "shareCents" && <small> 仅参考</small>}
        </span>
        <span className="le-input">
          <input
            name={key}
            inputMode="decimal"
            autoComplete="off"
            maxLength={17}
            placeholder="0.00"
            aria-label={ariaLabel + "（元）"}
            aria-invalid={invalid(key) && (attempted || !!draft[key].trim())}
            value={draft[key]}
            onChange={(event) =>
              patch({
                [key]: event.target.value,
                ...(key === "refundCents"
                  ? { refundManual: true }
                  : key === "transferCents"
                    ? { transferManual: true }
                    : {}),
              })
            }
          />
          <span>元</span>
        </span>
      </label>
    );
  }
  return (
    <>
      <form
        noValidate
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          submit(false);
        }}
        onKeyDown={(event) => {
          const target = event.target;
          if (
            event.key !== "Enter" ||
            event.nativeEvent.isComposing ||
            !(target instanceof HTMLInputElement) ||
            target.type === "checkbox"
          )
            return;
          const fields = Array.from(
            event.currentTarget.querySelectorAll<HTMLInputElement>("input:not([type=checkbox])"),
          ).filter((el) => !el.closest("details:not([open])"));
          const next = fields[fields.indexOf(target) + 1];
          if (next) {
            event.preventDefault();
            next.focus();
          }
        }}
      >
        <fieldset disabled={locked}>
          {draft.historical && <p className="le-note">修订会更新历史账目，并保留原始记录和修改版本。</p>}
          <div className="le-inputs">
            {amount("revenueCents", "闲鱼流水")}
            {amount("adSpendCents", "投流费", "投流")}
          </div>
          {canLink && (
            <label className="le-check">
              <input
                type="checkbox"
                checked={draft.linkedBusiness}
                onChange={(event) => patch({ linkedBusiness: event.target.checked })}
              />
              改用已核对业务金额
            </label>
          )}
          {!draft.linkedBusiness && (
            <>
              <div className="le-inputs le-manual">
                {amount("transferCents", "转账")}
                {amount("refundCents", "退款")}
                {amount("costCents", "成本")}
              </div>
              <div className="le-flags">
                {(["transferManual", "refundManual"] as const).map((k) => (
                  <label className="le-check" key={k}>
                    <input
                      type="checkbox"
                      checked={draft[k]}
                      onChange={(event) => patch({ [k]: event.target.checked })}
                    />
                    {k === "refundManual" ? "退款" : "转账"}使用手工金额
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="le-references">
            <div className="row le-title">
              <Link2 />
              {draft.linkedBusiness ? "已核对业务" : "已核对业务参考"}
              <span className="grow" />
              <button type="button" className="link" onClick={showSource}>
                查看来源
                <ChevronRight />
              </button>
            </div>
            <div className="le-values">
              {references(reference).map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <b className="num">{cash(value)}</b>
                </div>
              ))}
            </div>
          </div>
          <details className="le-optional">
            <summary>
              <ChevronRight />
              租号分成与备注 <small>选填</small>
            </summary>
            {amount("shareCents", "租号分成")}
            <label className="le-field le-text">
              备注
              <textarea
                rows={2}
                value={draft.note}
                maxLength={2000}
                onChange={(event) => patch({ note: event.target.value })}
                placeholder="补充当日情况"
              />
            </label>
          </details>
          <div className="le-preview">
            {line("实际营收", preview.actual)}
            {line("流水利润", preview.profit, "le-profit")}
            {pay == null ? <small>工资待核对，暂不计算扣薪后利润</small> : line("扣薪后利润", preview.after)}
          </div>
          <label className="le-field le-text">
            操作原因
            <input
              name="reason"
              value={draft.reason}
              onChange={(event) => patch({ reason: event.target.value })}
              maxLength={500}
              aria-invalid={attempted && !draft.reason.trim()}
              required
              placeholder={draft.id ? "请说明本次调整原因" : "例如，登记当日经营流水"}
            />
          </label>
          {error && (
            <p role="alert" className="le-error">
              {error}
            </p>
          )}
        </fieldset>
        <div className="row le-actions">
          {draft.id ? (
            <button
              type="button"
              className="btn"
              disabled={data.mutation.locked}
              onClick={() => (changed ? setDiscard(true) : cancel())}
            >
              取消
            </button>
          ) : (
            hasNext && (
              <button type="button" className="btn" disabled={locked} onClick={() => submit(true)}>
                保存并继续
              </button>
            )
          )}
          <button type="submit" className="btn primary" disabled={locked}>
            <Check />
            {data.mutation.isSubmitting ? "正在保存…" : draft.id ? "保存修改" : "保存流水"}
          </button>
        </div>
      </form>
      <ConfirmActionDialog
        contentClassName="le-confirm"
        open={discard}
        onOpenChange={setDiscard}
        title="放弃未保存的流水？"
        description="已输入的修改将被清除。"
        cancelLabel="继续填写"
        confirmLabel="放弃修改"
        destructive
        onConfirm={cancel}
      />
    </>
  );
}

export function LedgerEntry(props: Props) {
  const { data, shopId, date, ledger, missing, pay, previousProfit, onSaved, onDirty } = props;
  const [info, setInfo] = useState<"sources" | "history" | null>(null);
  const shop = data.shops.find((s) => s.id === shopId);
  const reference = ledger ?? missing;
  const draft = data.draft?.shopId === shopId && data.draft.date === date ? data.draft : null;
  const hasMissing = !ledger && missing?.state === "not_recorded";
  const inactive = shop?.status !== "active";
  const locked = data.mutation.locked;
  const restore = data.action?.kind === "restore";
  const historyTitle = info === "history" ? "操作历史" : "流水来源";
  const description = (shop?.name ?? reference?.shopName ?? "") + " · " + date;
  const canStart =
    hasMissing &&
    !data.draft &&
    !inactive &&
    !data.query.isFetching &&
    !data.query.isError &&
    !locked &&
    !data.mutation.conflict &&
    date <= data.today;
  useEffect(() => {
    if (canStart) data.open(undefined, date, shopId);
  }, [canStart, date, shopId, data.open]);
  function refresh() {
    onDirty(false);
    void data.refresh();
  }
  function request(kind: "void" | "restore") {
    if (ledger && !locked) {
      data.mutation.clear();
      data.setAction({ item: ledger, kind });
    }
  }
  return (
    <div className="ledger-entry">
      {draft && reference ? (
        <LedgerForm {...props} draft={draft} reference={reference} showSource={() => setInfo("sources")} />
      ) : ledger ? (
        <>
          <Breakdown ledger={ledger} pay={pay} previousProfit={previousProfit} />
          <div className="row le-links">
            <button type="button" className="link" onClick={() => setInfo("sources")}>
              <Link2 />
              查看来源
            </button>
            <span className="grow" />
            <button type="button" className="link muted" onClick={() => setInfo("history")}>
              <History />
              操作历史
            </button>
          </div>
          <div className="row le-actions">
            {ledger.voided ? (
              <button
                type="button"
                className="btn primary"
                disabled={locked}
                onClick={() => request("restore")}
              >
                <RotateCcw />
                恢复流水
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn le-void"
                  disabled={locked}
                  onClick={() => request("void")}
                >
                  作废
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={locked || data.query.isError}
                  onClick={() => data.open(ledger)}
                >
                  <SquarePen />
                  {ledger.isHistorical ? "修订历史" : "编辑流水"}
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="le-hint">
          {inactive
            ? "停用门店不能新增流水。"
            : data.query.isFetching || canStart
              ? "正在读取流水…"
              : "当日流水暂不可用，请刷新后重试。"}
        </p>
      )}
      <Dialog
        open={info !== null}
        onOpenChange={(open) => {
          if (!open) setInfo(null);
        }}
      >
        <DialogContent className="le-info">
          <DialogTitle>{historyTitle}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
          {info === "history" ? <HistoryInfo ledger={ledger} /> : <SourceInfo {...props} />}
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog
        contentClassName="le-confirm"
        open={data.historicalConfirm}
        onOpenChange={(open) => {
          if (!locked) data.setHistoricalConfirm(open);
        }}
        title="确认修订历史流水"
        description={
          <>
            <p>{description}</p>
            <p>本次修订会更新经营汇总并保留修改前的版本，原始记录不变。</p>
            <MutationNotice mutation={data.mutation} refresh={refresh} />
          </>
        }
        confirmLabel="确认修订"
        cancelLabel="返回修改"
        isSubmitting={locked}
        onConfirm={() =>
          data.save(true, () => {
            onDirty(false);
            onSaved(false);
          })
        }
      />
      <ConfirmActionDialog
        contentClassName="le-confirm"
        open={!!data.action}
        onOpenChange={(open) => {
          if (!open && !locked) data.setAction(null);
        }}
        title={restore ? "恢复流水" : "作废流水"}
        description={
          <>
            <p>{description}</p>
            <p>流水利润 {cash(data.action?.item.ledgerProfitCents ?? null)}</p>
            <p>
              {restore
                ? "恢复后将重新计入本期汇总，并可继续编辑。"
                : "作废后将从汇总中移除，保留操作历史，可稍后恢复。"}
            </p>
            <MutationNotice mutation={data.mutation} refresh={refresh} />
          </>
        }
        destructive={!restore}
        withReason
        reasonRequired
        maxReasonLength={500}
        reasonLabel="操作原因"
        reasonPlaceholder="请填写操作原因"
        confirmLabel={restore ? "确认恢复" : "确认作废"}
        isSubmitting={locked}
        onConfirm={data.performAction}
      />
    </div>
  );
}

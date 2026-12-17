import { SalaryImpact } from "@/components/handoff/SalaryTransfer";
import { useState } from "react";
import { Check, CircleCheck, CornerUpLeft, Expand, History, PencilLine, Plus, ReceiptText, Undo2 } from "lucide-react";
import { m3Api } from "@/api/m3";
import type { M4Schemas } from "@/api/m4";
import { ArtifactHistory } from "@/components/handoff/HandoffDetails";
import { money } from "@/components/pay/ManagerPay";
import { BUSINESS_TYPE_META, salaryPeerOf } from "@/features/handoff/handoffMeta";
import { SHIFT_META, formatBeijingDateTime } from "@/lib/format";
import { ReviewDialog } from "./ReviewDialog";
import { ReviewBusinessEditor } from "./ReviewBusinessEditor";
import { md, type Reviews } from "./useReviewWeek";
import { businessReasons, proofReasons } from "./useEmployerReviewsData";

const automaticReasons = new Set([...Object.values(proofReasons), ...Object.values(businessReasons)]);
type Entry = M4Schemas["ReviewBusinessItem"];
type Shop = M4Schemas["ReviewShopItem"];
type Event = M4Schemas["ReviewEventItem"];
type Props = { d: Reviews; shop: Shop; entries: Entry[]; locked: boolean };
const label = (entry: Entry) => BUSINESS_TYPE_META[entry.type].label;
const clock = (value: string) => formatBeijingDateTime(value).slice(11);
const identity = (s: Entry["targetShift"]) =>
  s.employeeName + " · " + md(s.date) + " " + SHIFT_META[s.slot].label;

type Decision = { entry: Entry; action: M4Schemas["BusinessReviewAction"] };

function SalaryDecision({ decision, close, d, locked }: {
  decision: Decision;
  close: () => void;
  d: Reviews;
  locked: boolean;
}) {
  const [reason, setReason] = useState("");
  const { entry, action } = decision;
  const confirm = action === "confirm";
  const title = confirm ? "核对双方工资" : action === "reset" ? "撤销整笔调薪" : "退回换号调薪";
  const submit = confirm ? "确认通过" : action === "reset" ? "确认撤销" : "确认退回";
  return (
    <ReviewDialog title={title} close={close} footer={
      <>
        <button type="button" className="btn" onClick={close}>返回</button>
        <button type="button" className="btn primary" disabled={locked || (!confirm && !reason.trim())}
          onClick={() => {
            d.reviewBusiness(entry, action, reason);
            close();
          }}>{submit}</button>
      </>
    }>
      <p>{entry.shopName} · {entry.sourceShift.date} · {SHIFT_META[entry.sourceShift.slot].label}</p>
      <div className="rv-transfer-amounts"><SalaryImpact entry={entry} /><small>合计 {money(0)}</small></div>
      <p>{confirm ? "通过后，双方应发工资同时调整，不乘提成比例。"
        : action === "reset" ? "撤销后，双方上述调整同时取消，此记录回到待核对。"
        : "退回后由提交人修正重交，双方工资保持不变。"}</p>
      {!confirm && (
        <label>{action === "reset" ? "撤销原因" : "退回原因"}
          <input className="rv-transfer-reason" maxLength={200} required value={reason}
            onChange={(event) => setReason(event.target.value)} />
        </label>
      )}
    </ReviewDialog>
  );
}

export function BusinessPanel({ d, shop, entries, locked }: Props) {
  const [editor, setEditor] = useState<{ entry?: Entry } | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const current = decision && entries.some((row) =>
    row.id === decision.entry.id && row.version === decision.entry.version);

  return (
    <section className="panel biz">
      <div className="sectionhead row">
        <h2>
          <ReceiptText />
          分类业务<span className="count">{entries.length}</span>
        </h2>
        <button type="button" className="btn primary new-action"
          disabled={locked || d.detail.data?.shift.status !== "active"} onClick={() => setEditor({})}>
          <Plus />新建
        </button>
      </div>
      {!entries.length && (
        <p className="note" id="noBiz">
          本班未提交分类业务
        </p>
      )}
      {entries.map((entry) => {
        const checked = entry.checkedStatus === "confirmed",
          returned = !!entry.rejectionReason;
        const attributed = entry.isAttributedToShift;
        const transfer = entry.type === "salaryTransfer";
        const decide = (action: Decision["action"]) => transfer
          ? setDecision({ entry, action })
          : d.reviewBusiness(entry, action);
        return (
          <article className="rv-entry" key={entry.id}>
            <div className={transfer ? "bizcontent row rv-transfer" : "bizcontent row"}>
              {entry.fileIds.length > 0 && (
                <div className="receiptImages">
                  {entry.fileIds.map((id, index) => {
                    const url = m3Api.getBusinessFileUrl(id),
                      title = label(entry) + "凭证 " + (index + 1);
                    return (
                      <button
                        type="button"
                        className="thumb"
                        key={id}
                        aria-label={"查看" + title}
                        onClick={() => d.setPreview({ url, title })}
                      >
                        <img src={url} alt={title} loading="lazy" />
                        <Expand />
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="bizinfo">
                <div className="row">
                  <b>{label(entry)}</b>
                  {!transfer && <strong className="num">{money(entry.amountCents)}</strong>}
                </div>
                <small>
                  {entry.reviewOnBehalfOfEmployeeId ? "店长补录" : entry.submitterName + "提交"} · {formatBeijingDateTime(entry.firstSubmittedAt).slice(5)}
                </small>
              </div>
              {transfer ? (
                <div className="owner">
                  <div className="rv-transfer-amounts">
                    <SalaryImpact entry={entry} />
                    <small>合计 {money(0)}</small>
                  </div>
                  <small>
                    订单交接 {salaryPeerOf(entry).employeeName} → {entry.submitterName} · {checked ? "已计入月薪" : "工资未变"}
                  </small>
                </div>
              ) : (
                <div className="owner">
                  <small>计薪归属{!attributed && " · 不计入本班"}</small>
                  <b>{identity(entry.targetShift)}</b>
                </div>
              )}
              <span className="grow" />
              {checked || returned ? (
                <div className="row actions">
                  <span className={checked ? "st ok" : "st bad"}>{checked ? "已通过" : "待重交"}</span>
                  {checked && transfer && (
                    <button type="button" className="btn" disabled={locked} onClick={() => decide("reset")}>
                      <Undo2 />撤销核对
                    </button>
                  )}
                </div>
              ) : (
                <div className="row actions">
                  <button
                    className="btn"
                    type="button"
                    disabled={locked}
                    onClick={() => decide("reject")}
                  >
                    <CornerUpLeft />
                    退回
                  </button>
                  <button
                    className="btn edit-action"
                    type="button"
                    disabled={locked || !entry.canEdit || !!entry.withdrawnAt}
                    onClick={() => setEditor({ entry })}
                  >
                    <PencilLine />
                    编辑
                  </button>
                  <button
                    className="btn positive"
                    type="button"
                    disabled={locked}
                    onClick={() => decide("confirm")}
                  >
                    <Check />
                    {transfer ? "整笔通过" : "通过"}
                  </button>
                </div>
              )}
            </div>
            {entry.note && <p className="rv-entry-note">{entry.note}</p>}
            {returned && <p className="err">{entry.rejectionReason}</p>}
          </article>
        );
      })}
      {current && decision && (
        <SalaryDecision decision={decision} close={() => setDecision(null)} d={d} locked={locked} />
      )}
      {editor && d.detail.data && (
        <ReviewBusinessEditor
          entry={editor.entry}
          source={editor.entry?.sourceShift ?? d.detail.data.shift}
          shop={shop}
          locked={locked}
          onSaved={d.applyBusiness}
          close={() => setEditor(null)}
        />
      )}
    </section>
  );
}

type HistoryRow = { event: Event; title: string; info: string; active: boolean; undo: () => void };
function reviewRows({ shop, entries, d }: Props) {
  const rows: HistoryRow[] = shop.history.map((event) => {
    const { status, startCents, endCents, version } = event.after;
    const info =
      typeof startCents === "number" && typeof endCents === "number"
        ? "差额 " + money(endCents - startCents)
        : "";
    return {
      event,
      title:
        status === "checked"
          ? "凭证已通过"
          : event.before?.status === "checked"
            ? "已撤回凭证确认"
            : "暂存凭证金额",
      info,
      active: shop.status === "checked" && status === "checked" && version === shop.version,
      undo: () => d.save(shop.shopId, "draft"),
    };
  });
  for (const entry of entries) {
    for (const event of entry.reviewHistory) {
      const { action, version, checkedStatus, amountCents } = event.after;
      const checked = action === "confirm" || checkedStatus === "confirmed";
      const returned = action === "reject";
      rows.push({
        event,
        title: label(entry) + (checked ? "已通过" : returned ? "已退回" : "恢复待核"),
        info: typeof amountCents === "number" ? money(amountCents) : "",
        active:
          !(checked && entry.type === "salaryTransfer") &&
          version === entry.version &&
          ((checked && entry.checkedStatus === "confirmed") || (returned && !!entry.rejectionReason)),
        undo: () => d.reviewBusiness(entry, "reset"),
      });
    }
  }
  return rows.sort((a, b) => b.event.id - a.event.id);
}

function ExtraHistory({ snapshot }: { snapshot: Event["after"] }) {
  const lines = (["start", "end"] as const).flatMap(side => {
    const items = snapshot[`${side}ExtraItems`];
    if (!Array.isArray(items) || items.length === 0) return [];
    const amounts: string[] = [];
    const standalone = snapshot[`${side}ExtraCents`];
    if (typeof standalone === "number") amounts.push("未分类 " + money(standalone, true));
    for (const item of items) {
      if (typeof item?.name === "string" && typeof item.amountCents === "number")
        amounts.push(item.name + " " + money(item.amountCents, true));
    }
    return amounts.length ? (
      <div key={side}>
        <p>{side === "start" ? "上班额外" : "下班额外"}　{amounts.join(" · ")}</p>
      </div>
    ) : [];
  });
  return <>{lines}</>;
}

export function ReviewHistory(props: Props & { close: () => void }) {
  const { shop, entries, d, locked, close } = props;
  const shift = d.detail.data!.shift;
  const rows = reviewRows(props);
  const proofs = [...shop.proofs].sort((a, b) => b.phase.localeCompare(a.phase));
  return (
    <ReviewDialog
      title="核对记录"
      close={close}
      footer={
        <button className="btn" type="button" onClick={close}>
          关闭
        </button>
      }
    >
      <p>
        {shop.shopName} · {identity(shift)}
      </p>
      {rows.length > 0 ? (
        <div className="loglist">
          {rows.map(({ event, title, info, active, undo }) => (
            <div className={"logrow" + (active ? " active" : "")} key={event.id}>
              {active ? <CircleCheck /> : <History />}
              <div>
                <b>{title}</b>
                {info && <p>{info}</p>}
                <ExtraHistory snapshot={event.after} />
                <time dateTime={event.createdAt}>
                  {event.actorName} · {formatBeijingDateTime(event.createdAt).slice(5)}
                </time>
                {event.reason && !automaticReasons.has(event.reason) && <p>{event.reason}</p>}
              </div>
              {active && (
                <button
                  className="withdraw"
                  type="button"
                  disabled={locked}
                  aria-label={"撤回" + title}
                  onClick={() => {
                    close();
                    undo();
                  }}
                >
                  <Undo2 />
                  撤回
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p>暂无核对记录</p>
      )}
      <div className="detail">
        {proofs.map((p) => (
          <div key={p.id} className="calcRow">
            <span>{p.phase === "start" ? "上班" : "下班"}凭证</span>
            <b>{clock(p.firstSubmittedAt)}</b>
          </div>
        ))}
        {entries.map((e) => (
          <div key={e.id} className="calcRow">
            <span>
              {label(e)} · {money(e.amountCents)}
            </span>
            <b>{clock(e.firstSubmittedAt)}</b>
          </div>
        ))}
      </div>
      {proofs
        .filter((p) => p.history.length > 1)
        .map((p) => (
          <div key={p.id}>
            <b>{p.phase === "start" ? "上班" : "下班"}凭证</b>
            <ArtifactHistory history={p.history} kind="proof" onPreview={d.setPreview} />
          </div>
        ))}
      {entries
        .filter((e) => e.history.length > 1)
        .map((e) => (
          <div key={e.id}>
            <b>
              {label(e)} · {money(e.amountCents)}
            </b>
            <ArtifactHistory history={e.history} kind="business" onPreview={d.setPreview} />
          </div>
        ))}
    </ReviewDialog>
  );
}

export function ReceiptPreview({ d }: { d: Reviews }) {
  const [zoom, setZoom] = useState(false);
  const img = d.preview;
  if (!img) return null;
  return (
    <ReviewDialog title={img.title} className="receiptPreview" close={() => d.setPreview(null)}>
      <button
        type="button"
        className={zoom ? "zoomed" : ""}
        aria-label={zoom ? "缩小" : "放大"}
        onClick={() => setZoom(!zoom)}
      >
        <img src={img.url} alt={img.title} />
      </button>
    </ReviewDialog>
  );
}

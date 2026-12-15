import { ChevronDown, ChevronUp, ReceiptText, SquarePen, Store } from "lucide-react";
import type { Adjustment } from "@/api/m4";
import { money, sumCents } from "@/components/pay/ManagerPay";
import { formatBeijingDateTime } from "@/lib/format";
import { monthLabel } from "./AdjustmentFilters";
import type { useEmployerAdjustmentsData } from "./useEmployerAdjustmentsData";

export type Layout = "list" | "person" | "shop";
type LedgerProps = {
  data: ReturnType<typeof useEmployerAdjustmentsData>;
  items: Adjustment[];
  view: Layout;
  groupId: string;
  expanded: string;
  selectGroup: (id: string) => void;
  selectRecord: (id: string) => void;
  clear?: () => void;
  create: () => void;
};
const actions = { create: "新增", update: "修改", void: "作废" };
function Employee({ name, index }: { name: string; index: number }) {
  return (
    <span className="person">
      <span className={"avatar a" + (index % 5)} aria-hidden>
        {Array.from(name).at(-1)}
      </span>
      {name}
    </span>
  );
}

function RecordDetails({ item, data: d }: { item: Adjustment; data: LedgerProps["data"] }) {
  const historical = item.isHistorical || item.legacyLocked;
  const locked = item.canModify === false;
  const title = item.voided
    ? "已作废，不计入工资"
    : locked
      ? "历史记录，仅可查看"
      : "计入 " + monthLabel(item.month) + "工资";
  return (
    <div className="details">
      <div>
        <h3>{title}</h3>
        <p>
          {item.date} · {item.shopName}
        </p>
        <p className="note">备注　{item.note || "无"}</p>
      </div>
      <div>
        <h3>操作记录</h3>
        {item.history.map((event) => {
          const cents = event.after.signedAmountCents;
          return (
            <div className="event" key={event.id}>
              <small>
                {formatBeijingDateTime(event.createdAt).slice(0, 16)} · {event.actorName} ·{" "}
                {actions[event.action]}
                {typeof cents === "number" && " " + money(cents, true)}
              </small>
              <p>{event.reason}</p>
            </div>
          );
        })}
        {!item.history.length && <p>{historical ? "历史导入，暂无操作记录" : "暂无操作记录"}</p>}
      </div>
      {!item.voided && !locked && (
        <div className="actions">
          <button className="btn" disabled={d.mutation.locked} onClick={() => d.open(item)}>
            <SquarePen />
            {historical ? "修订历史" : "编辑"}
          </button>
          <button className="btn neg" disabled={d.mutation.locked} onClick={() => d.setVoidTarget(item)}>
            作废
          </button>
        </div>
      )}
    </div>
  );
}

function Rows({
  items,
  ledger,
  colors,
}: {
  items: Adjustment[];
  ledger: LedgerProps;
  colors: Map<string, number>;
}) {
  return (
    <>
      <div className="grid record headings">
        <span>员工</span>
        <span>归属日期</span>
        <span>归属门店</span>
        <span>奖惩类型</span>
        <span>操作原因</span>
        <span className="end">奖惩金额</span>
        <span />
      </div>
      {items.map((item) => {
        const open = ledger.expanded === item.id;
        const cl = item.nature === "bonus" ? "pos" : "neg";
        const reason = item.history.find((event) => event.action !== "void")?.reason || "—";
        const flag = item.voided
          ? "已作废"
          : item.canModify === false
            ? "已锁定"
            : item.isHistorical || item.legacyLocked
              ? "历史"
              : "";
        const weekday = "日一二三四五六"[new Date(item.date + "T12:00:00Z").getUTCDay()];
        return (
          <article
            key={item.id}
            id={"adjustment-" + item.id}
            className={`item${open ? " open" : ""}${item.voided ? " cancelled" : ""}`}
          >
            <button
              className="line grid record"
              aria-expanded={open}
              disabled={ledger.data.mutation.locked}
              onClick={() => ledger.selectRecord(open ? "" : item.id)}
            >
              <Employee name={item.empNameSnapshot} index={colors.get(item.employeeId) ?? 0} />
              <span className="date num">
                {item.date.slice(5).replace("-", "/")}
                <small>周{weekday}</small>
              </span>
              <span className="shop">{item.shopName}</span>
              <span className={"pill " + cl}>{item.type}</span>
              <span className="reason" title={reason}>
                {flag && <small>{flag}</small>}
                {reason}
              </span>
              <span className={"amt end num " + cl}>{money(item.signedAmountCents, true)}</span>
              {open ? <ChevronUp /> : <ChevronDown />}
            </button>
            {open && <RecordDetails item={item} data={ledger.data} />}
          </article>
        );
      })}
    </>
  );
}

export function AdjustmentLedger(props: LedgerProps) {
  const { items, view, groupId, data: d } = props;
  if (!items.length)
    return (
      <div className="empty">
        <ReceiptText />
        <h3>该范围暂无奖惩记录</h3>
        {props.clear ? (
          <button className="btn" onClick={props.clear}>
            清除筛选
          </button>
        ) : (
          <button className="soft" onClick={props.create}>
            新增第一笔
          </button>
        )}
      </div>
    );
  const colors = new Map<string, number>();
  for (const item of d.query.data?.items ?? [])
    if (!colors.has(item.employeeId)) colors.set(item.employeeId, colors.size);
  if (view === "list") return <Rows items={items} ledger={props} colors={colors} />;
  const person = view === "person";
  const groups = new Map<string, Adjustment[]>();
  for (const item of items) {
    const id = person ? item.employeeId : item.shopId;
    const group = groups.get(id);
    if (group) group.push(item);
    else groups.set(id, [item]);
  }
  return (
    <>
      <div className="grid aggregate headings">
        <span>{person ? "员工" : "归属门店"}</span>
        <span>有效笔数</span>
        <span className="end">奖金</span>
        <span className="end">扣款</span>
        <span className="end">奖惩净额</span>
        <span />
      </div>
      {Array.from(groups, ([id, records]) => {
        const [first] = records,
          open = groupId === id;
        const valid = records.filter((row) => !row.voided);
        const bonus = sumCents(valid.filter((row) => row.nature === "bonus").map((row) => row.amountCents));
        const deduction = sumCents(
          valid.filter((row) => row.nature === "deduction").map((row) => row.amountCents),
        );
        return (
          <article className={open ? "item open" : "item"} key={id}>
            <button
              className="line grid aggregate"
              disabled={d.mutation.locked}
              aria-expanded={open}
              onClick={() => props.selectGroup(open ? "" : id)}
            >
              {person ? (
                <Employee name={first.employeeName || first.empNameSnapshot} index={colors.get(id) ?? 0} />
              ) : (
                <span className="person">
                  <Store />
                  {first.shopName}
                </span>
              )}
              <span className="valid">{valid.length} 笔</span>
              <span className="num pos end">{money(bonus)}</span>
              <span className="num neg end">{money(deduction)}</span>
              <span className="amt num end">
                {money(sumCents(valid.map((row) => row.signedAmountCents)), true)}
              </span>
              {open ? <ChevronUp /> : <ChevronDown />}
            </button>
            {open && (
              <div className="sub">
                <Rows items={records} ledger={props} colors={colors} />
              </div>
            )}
          </article>
        );
      })}
    </>
  );
}

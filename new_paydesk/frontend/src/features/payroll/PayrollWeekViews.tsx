import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock3,
  History,
  List,
  Maximize2,
  Minimize2,
  ReceiptText,
  Search,
  Table2,
} from "lucide-react";
import type { PayrollWeekItem } from "@/api/m4";
import { money, sumCents, weekdays } from "@/components/pay/ManagerPay";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { formatBeijingDateTime, formatCents, SHIFT_META } from "@/lib/format";
import { md, shiftPay, statusLabels, weekLabel, type EmployeeWeek, type PayStatus } from "./weeklyPayroll";
import type { useEmployerPayrollData } from "./useEmployerPayrollData";
import { PayrollShiftDetail } from "./PayrollShiftDetail";
import {
  AmountCells,
  AmountHeaders,
  AmountHelp,
  amountDescription,
  shiftAmounts,
  totalAmounts,
} from "./PayrollAmounts";
import "./payroll-ledger.css";

type Data = ReturnType<typeof useEmployerPayrollData>;
export type Desk = {
  data: Data;
  people: EmployeeWeek[];
  locked: boolean;
  select: (employeeId: string, shiftId?: string) => void;
  history: (employeeId: string) => void;
  review: (row: PayrollWeekItem, shopId?: string) => void;
};

function Avatar({ employee: e }: { employee: EmployeeWeek }) {
  return (
    <span className={`avatar a${e.index % 5}`} aria-hidden>
      {e.name.at(-1)}
    </span>
  );
}
function Tag({ status }: { status: PayStatus }) {
  const Icon =
    status === "ok"
      ? CircleCheck
      : status === "ready"
        ? Clock3
        : status === "wait"
          ? CircleDashed
          : CircleAlert;
  return (
    <span className={`tag ${status}`}>
      <Icon />
      {statusLabels[status]}
    </span>
  );
}

export function EmployeeList({
  desk,
  current,
  mobile = false,
}: {
  desk: Desk;
  current: string;
  mobile?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState(false);
  const people = desk.people.filter(
    (e) => e.name.toLowerCase().includes(search.trim().toLowerCase()) && (!pending || e.status !== "ok"),
  );
  return (
    <div className={mobile ? "mobileList" : "people panel"}>
      {!mobile && (
        <div className="phead row">
          <h2>
            员工 <span className="nStaff">{people.length}</span>
          </h2>
          <div className="grow" />
          <label className="tick">
            <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} />
            仅未确认
          </label>
        </div>
      )}
      <label className="lookup">
        <Search />
        <input
          type="search"
          placeholder="搜索员工"
          aria-label="搜索员工"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="roster">
        {people.map((e) => (
          <button
            key={e.id}
            className="person"
            aria-label={e.name}
            disabled={desk.locked}
            aria-pressed={current === e.id}
            onClick={() => desk.select(e.id)}
          >
            <Avatar employee={e} />
            <span>
              <strong>{e.name}</strong>
              <small className={`weekState ${e.status}`}>
                {e.status === "wait"
                  ? `待核对 ${e.pending.length} 班`
                  : e.status === "stale"
                    ? statusLabels.stale
                    : `${statusLabels[e.status]} · ${e.rows.length} 班`}
              </small>
            </span>
            <span className="num">{money(e.amount)}</span>
          </button>
        ))}
        {!people.length && (
          <div className="nothing">
            <h3>暂无匹配员工</h3>
            <button
              className="link"
              onClick={() => {
                setSearch("");
                setPending(false);
              }}
            >
              清除筛选
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type EmployeeProps = { desk: Desk; employee: EmployeeWeek };
function WeekAction({ desk, employee: e, mini = false }: EmployeeProps & { mini?: boolean }) {
  const { data: d } = desk;
  if (e.status === "ok")
    return (
      <button
        className="btn positive weeklyAction"
        onClick={() => desk.history(e.id)}
        title={e.name + "的周工资确认记录"}
      >
        <CircleCheck />
        {mini ? "已确认" : "周工资已确认"}
      </button>
    );
  if (e.status === "overflow") return <span className="red">金额超出范围</span>;
  const title = `${e.name} · ${weekLabel(d.days)} · 全部门店 ${e.rows.length} 班`;
  const next = e.pending[0],
    setup = e.setup;
  const caption = next
    ? mini
      ? "去核对"
      : `去核对 ${e.pending.length} 班`
    : setup
      ? "调整参数"
      : e.status === "stale"
        ? mini
          ? "重新确认"
          : "重新确认周工资"
        : mini
          ? "确认周工资"
          : "一键确认周工资";
  return (
    <button
      className={`btn weeklyAction ${mini ? "mini" : "primary"} ${e.status}`}
      title={title}
      disabled={!d.canConfirmWeek}
      onClick={(event) => {
        if (next) desk.review(next);
        else if (setup) desk.select(e.id, setup.shift.id);
        else if (event.detail <= 1) d.confirmWeek(e.id);
      }}
    >
      {!mini && (next || setup ? <ArrowRight /> : <Check />)}
      {caption}
    </button>
  );
}

function Summary({ desk, employee: e, showPeople }: EmployeeProps & { showPeople: () => void }) {
  const k = e.status,
    days = desk.data.days;
  const previous = e.history[0],
    difference = previous && e.amount !== null ? sumCents([e.amount, -previous.totalCents]) : null;
  const blocker = e.pending[0] ?? e.setup;
  return (
    <section className="panel salaryPanel" aria-label="周工资汇总">
      <div className="row mainPrice">
        <div className="wage">
          <div className="sum-title row">
            {e.name}的周工资
            <Tag status={k} />
            <button className="swap link" onClick={showPeople}>
              切换员工 <ChevronDown />
            </button>
          </div>
          <div className="price">
            {e.amount === null ? (
              "—"
            ) : (
              <>
                <em>{e.amount < 0 ? "-" : ""}¥</em>
                {formatCents(Math.abs(e.amount), { showSymbol: false })}
              </>
            )}
          </div>
        </div>
        <div className="confirmScope">
          {blocker ? (
            <b className="amber">
              <CircleAlert />
              {e.pending.length ? `还有 ${e.pending.length} 班待核对` : "计薪参数未齐"}
            </b>
          ) : (
            <b className="green">
              <CircleCheck />
              {e.rows.length} 班提成已全部核对
            </b>
          )}
          <small>
            {md(days[0])} – {md(days[6])} · 全部 {e.shops.size} 家门店
          </small>
        </div>
        <WeekAction desk={desk} employee={e} />
      </div>
      {blocker ? (
        <div className="totalsLine">
          <span>
            可核算 {e.availableCount} 班小计 <span className="num">{money(e.subtotal)}</span>
          </span>
          <button className="link" disabled={desk.locked} onClick={() => desk.select(e.id, blocker.shift.id)}>
            {e.pending.length ? "定位待核班次" : "查看缺失参数"}
            <ChevronDown />
          </button>
        </div>
      ) : e.performance !== null && e.ad !== null && e.commission !== null ? (
        <div className="totalsLine">
          <span>
            计提业绩 <span className="num">{money(e.performance)}</span>
          </span>
          <span>
            提成合计 <span className="num">{money(e.commission)}</span>
          </span>
          <span>
            投流费 <span className="num">{money(e.ad)}</span>
          </span>
        </div>
      ) : null}
      {k === "stale" && previous && (
        <p className="warning stale">
          核算数据有变动，上次确认 {money(previous.totalCents)}
          {difference !== null && `，本次相差 ${money(difference, true)}`}。
        </p>
      )}
    </section>
  );
}

export function PersonView({
  desk,
  employee: e,
  showPeople,
  advance,
}: EmployeeProps & { showPeople: () => void; advance: () => void }) {
  const { data: d } = desk;
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setExpanded(false);
    }
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [expanded]);

  const rows = e.rows.map((row) => ({ row, amounts: shiftAmounts(row) }));
  const available = rows.map(({ amounts }) => amounts).filter((amounts) => amounts != null);
  const complete = available.length === rows.length;
  const zoomLabel = expanded ? "退出全屏" : "放大班次明细";
  return (
    <>
      <Summary desk={desk} employee={e} showPeople={showPeople} />
      <section className={expanded ? "panel ledger immersive" : "panel ledger"} aria-label="班次业务明细">
        <div className="blockhead row">
          <h2>
            <ReceiptText />
            班次明细 <span className="counter">{rows.length}</span>
          </h2>
          <AmountHelp />
          <div className="grow" />
          <button className="link muted" onClick={() => desk.history(e.id)}>
            <History />
            确认记录
          </button>
          {desk.people.length > 1 && (
            <button className="soft" disabled={desk.locked} onClick={advance}>
              下一位员工 <ArrowRight />
            </button>
          )}
          <button
            type="button"
            className="bare wideButton"
            aria-label={zoomLabel}
            title={zoomLabel}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
        <div className="listing">
          <div className="ledgerScroll" tabIndex={0} role="region" aria-label="各项金额（元）">
            <div className="ledgerRows">
              <div className="moneyrow thead">
                <span className="date">
                  日期<small className="shortName"> / 员工</small>
                </span>
                <span className="staff">员工</span>
                <span className="slot">
                  班次<small className="shortShop"> / 门店</small>
                </span>
                <span className="shopname">门店</span>
                <AmountHeaders />
                <span className="state">核对</span>
              </div>
              {rows.map(({ row, amounts }) => {
                const { shift } = row;
                const open = d.shiftId === shift.id;
                const slot = SHIFT_META[shift.slot];
                const shops = shift.shopNames.join("、");
                return (
                  <article key={shift.id} className={open ? "item open" : "item"}>
                    <button
                      className="moneyrow"
                      aria-expanded={open}
                      aria-label={`${e.name} · ${slot.label} ${shift.date}`}
                      aria-description={
                        shops +
                        "，" +
                        (amountDescription(amounts) ?? (row.reviewComplete ? "待配置" : "待核对"))
                      }
                      disabled={desk.locked}
                      onClick={() => d.setShiftId(open ? "" : shift.id)}
                    >
                      <span className="date">
                        <span className="num">{md(shift.date)}</span>
                        <small className="weekday">{weekdays[d.days.indexOf(shift.date)]}</small>
                        <small className="shortName" title={e.name}>
                          {e.name}
                        </small>
                      </span>
                      <span className="staff" title={e.name}>
                        {e.name}
                      </span>
                      <span className="slot">
                        {slot.label}
                        <small className="shortShop" title={shops}>
                          {shift.shopNames.length > 1 ? `${shift.shopNames.length} 家门店` : shops}
                        </small>
                      </span>
                      <span className="shopname" title={shops}>
                        <ShopNames names={shift.shopNames} />
                      </span>
                      <AmountCells values={amounts} />
                      <span className="state">
                        {!row.reviewComplete ? (
                          <Tag status="wait" />
                        ) : !row.readyForSnapshot ? (
                          <Tag status="setup" />
                        ) : row.stale ? (
                          <span className="tag stale">
                            <CircleAlert />
                            有变动
                          </span>
                        ) : (
                          <span className="clearMark">
                            <CircleCheck />
                            已核对
                          </span>
                        )}
                      </span>
                      {open ? <ChevronUp /> : <ChevronDown />}
                    </button>
                    {open && <PayrollShiftDetail data={d} onReview={(shopId) => desk.review(row, shopId)} />}
                  </article>
                );
              })}
              <div className="moneyrow sumRow">
                <b>{complete ? "整周合计" : "可核算小计"}</b>
                <span className="staff" title={e.name}>
                  {e.name}
                </span>
                <span className="slot">
                  {available.length} 班
                  {complete && <small className="shortShop">{e.shops.size} 家门店</small>}
                </span>
                <span className="shopname">{complete && `${e.shops.size} 家门店`}</span>
                <AmountCells values={totalAmounts(available)} />
                <span className="doneRatio">
                  {available.length} / {rows.length} 班
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
export function WeekHistory({
  employee: e,
  days,
  close,
}: {
  employee: EmployeeWeek;
  days: string[];
  close: () => void;
}) {
  return (
    <ReviewDialog
      title="周工资确认记录"
      className="pw-dialog"
      close={close}
      footer={
        <button className="btn" onClick={close}>
          关闭
        </button>
      }
    >
      <div className="context row">
        <Avatar employee={e} />
        <div>
          <h3>{e.name}</h3>
          <small>{weekLabel(days)} · 全部门店</small>
        </div>
      </div>
      {e.history.map((log, index) => {
        const effective =
          e.status === "ok" &&
          index === 0 &&
          log.items.length === e.rows.length &&
          log.items.every((item) =>
            e.rows.some((r) => r.shift.id === item.shiftId && r.latestRevision === item.revision),
          );
        return (
          <div className="history" key={index}>
            <div className="row">
              <h3>
                {effective ? "已确认" : "历史记录"} · 第 {e.history.length - index} 次
              </h3>
              <span className="grow" />
              <small>
                {log.actorName} · {formatBeijingDateTime(log.createdAt)}
              </small>
            </div>
            {log.items.map((item) => (
              <div key={item.shiftId} className="line">
                <span>
                  {md(item.date)} {SHIFT_META[item.slot].label} · {item.shopNames.join("、")}
                </span>
                <span className="num">{money(item.amountCents)}</span>
              </div>
            ))}
            <div className="line total last">
              <span>周工资合计</span>
              <span className="num">{money(log.totalCents)}</span>
            </div>
          </div>
        );
      })}
      {!e.history.length && (
        <div className="nothing">
          <h3>{e.status === "ok" ? "已按班次确认，请在班次明细中查看历史记录" : "本周尚无整周确认记录"}</h3>
        </div>
      )}
    </ReviewDialog>
  );
}

export function GridView({ desk }: { desk: Desk }) {
  const { people, data: d } = desk,
    done = people.filter((e) => e.status === "ok");
  return (
    <section className="panel overview">
      <div className="blockhead row">
        <h2>
          <Table2 />
          全员周表
        </h2>
        <span className="muted">
          已确认 {done.length} / {people.length} 人
        </span>
        <span className="grow" />
        <div className="row legend">
          <span className="dot ready">提成已核对</span>
          <span className="dot wait">提成待核对</span>
          <span className="dot stale">有变动</span>
          <span className="dot ok">周工资已确认</span>
        </div>
      </div>
      <div className="matrix">
        <table>
          <thead>
            <tr>
              <th>员工</th>
              {d.days.map((day, index) => (
                <th key={day}>
                  {weekdays[index]} <span className="num">{md(day)}</span>
                </th>
              ))}
              <th>周工资</th>
              <th>整周确认</th>
            </tr>
          </thead>
          <tbody>
            {people.map((e) => (
              <tr key={e.id}>
                <th>
                  <button disabled={desk.locked} onClick={() => desk.select(e.id)}>
                    <Avatar employee={e} />
                    {e.name}
                  </button>
                </th>
                {d.days.map((day) => {
                  const items = e.rows.filter((r) => r.shift.date === day);
                  return (
                    <td key={day}>
                      {items.length ? (
                        items.map((row) => {
                          const { shift } = row,
                            k = !row.reviewComplete
                              ? "wait"
                              : !row.readyForSnapshot
                                ? "setup"
                                : row.stale
                                  ? "stale"
                                  : e.status === "ok"
                                    ? "ok"
                                    : "ready";
                          const label = k === "ready" ? "已核对" : k === "stale" ? "有变动" : statusLabels[k],
                            slot = SHIFT_META[shift.slot].label;
                          const value = shiftPay(row);
                          return (
                            <button
                              key={shift.id}
                              className={`cell ${k}`}
                              disabled={desk.locked}
                              onClick={() => desk.select(e.id, shift.id)}
                              title={[e.name, md(day), slot, shift.shopNames.join("、"), label].join(" · ")}
                              aria-label={[e.name, md(day), slot, label, money(value)].join(" · ")}
                            >
                              <span className={`dot ${k}`}>{slot}</span>
                              <b className="num">
                                {value == null
                                  ? k === "setup"
                                    ? "待配置"
                                    : "—"
                                  : formatCents(value, { showSymbol: false })}
                              </b>
                            </button>
                          );
                        })
                      ) : (
                        <span className="dash">—</span>
                      )}
                    </td>
                  );
                })}
                <td>
                  <button className="weekAmount" disabled={desk.locked} onClick={() => desk.select(e.id)}>
                    <span className="num">{money(e.amount)}</span>
                    <small>{e.rows.length} 班</small>
                  </button>
                </td>
                <td>
                  <WeekAction desk={desk} employee={e} mini />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={8}>已确认 {done.length} 人</th>
              <td colSpan={2}>
                <span className="num">{money(sumCents(done.map((e) => e.amount!)))}</span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

export function TasksView({ desk, grid }: { desk: Desk; grid: () => void }) {
  const [tab, setTab] = useState<PayStatus | "all">("all");
  const queue = desk.people.filter((e) => e.status !== "ok"),
    list = queue.filter((e) => tab === "all" || e.status === tab);
  const keys = (["all", "ready", "wait", "setup", "stale", "overflow"] as const).filter(
    (k) => k === tab || (k !== "setup" && k !== "overflow") || queue.some((e) => e.status === k),
  );
  return (
    <section className="panel queue">
      <div className="blockhead row">
        <h2>
          <List />
          待处理员工
        </h2>
        <span className="grow" />
        <div className="row tabs">
          {keys.map((k) => (
            <button key={k} disabled={desk.locked} onClick={() => setTab(k)} aria-pressed={k === tab}>
              {k === "all" ? "全部" : k === "stale" ? "有变动" : statusLabels[k]}{" "}
              <b>{k === "all" ? queue.length : queue.filter((e) => e.status === k).length}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="listing">
        {!list.length ? (
          <div className="nothing">
            <CalendarCheck2 />
            <h3>当前范围没有待处理员工</h3>
            <button className="btn" onClick={grid}>
              查看全员周表
            </button>
          </div>
        ) : (
          <div className="job thead">
            <span>员工</span>
            <span>提成已核班次</span>
            <span>门店</span>
            <span>状态</span>
            <span>周工资</span>
            <span>整周确认</span>
          </div>
        )}
        {list.map((e) => (
          <div className="job" key={e.id}>
            <button className="name" disabled={desk.locked} onClick={() => desk.select(e.id)}>
              <Avatar employee={e} />
              {e.name}
              <ChevronRight />
            </button>
            <span className="when">
              {e.rows.length - e.pending.length} / {e.rows.length} 班
            </span>
            <span className="shopname">
              <ShopNames names={[...e.shops.values()]} />
            </span>
            <span>
              <Tag status={e.status} />
            </span>
            <span className="num">{money(e.amount)}</span>
            <div>
              <WeekAction desk={desk} employee={e} mini />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ShopNames({ names }: { names: string[] }) {
  return names.map((name, index) => (
    <span key={index} className="shopLabel">
      {name}
      {index < names.length - 1 && "、"}
    </span>
  ));
}

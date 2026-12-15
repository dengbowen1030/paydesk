import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  HandCoins,
  ReceiptText,
  ChartNoAxesCombined,
  Search,
} from "lucide-react";
import { money } from "@/components/pay/ManagerPay";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { Skeleton } from "@/components/ui/skeleton";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { paymentMethods } from "@/features/pay/shared";
import { AnnualAmounts } from "./WageComparison";
import { monthLabel, type WageView } from "./WageToolbar";
import {
  wageStage,
  avatarClass,
  stageLabels,
  actionLabels,
  hasWageData,
  type AnnualEmployee,
  type WageRow,
} from "./wageView";
import type { PaymentRecord } from "./WagePayments";

type Status = keyof typeof stageLabels;
type Entry =
  | { type: "list"; item: WageRow; status: Status }
  | { type: "annual"; item: AnnualEmployee; status: Status }
  | { type: "pay"; item: PaymentRecord; status: Status };
type Open = (id: string) => void;

const titles = { list: "员工工资", annual: "年度工资", pay: "发放记录" };
const icons = { list: ReceiptText, annual: ChartNoAxesCombined, pay: HandCoins };
function Name({ name, id, total, open }: { name: string; id: string; total?: number | null; open: Open }) {
  return (
    <button
      className="person"
      onClick={(e) => {
        e.stopPropagation();
        open(id);
      }}
      aria-label={name + (total != null ? " 最新应发 " + money(total) : " 工资明细")}
    >
      <span className={avatarClass(id)} aria-hidden="true">
        {Array.from(name).at(-1)}
      </span>
      <span>{name}</span>
    </button>
  );
}
function GridHead({ view, desc, toggle }: { view: WageView; desc: boolean; toggle: () => void }) {
  const label = view === "annual" ? "年度应发" : "本月应发";
  const Sort = desc ? ChevronDown : ChevronUp;
  const amount = (
    <button onClick={toggle} aria-label={"按" + label + (desc ? "升序" : "降序") + "排列"}>
      {label}
      <Sort />
    </button>
  );
  return (
    <div className={"wg-grid headings " + view}>
      <span>员工</span>
      {view === "pay" ? (
        <>
          <span>发放日期</span>
          <span>方式</span>
          <span>登记原因</span>
          <span className="end">发放金额</span>
        </>
      ) : (
        <>
          {view === "annual" && <span className="end">有记录月份</span>}
          <span className="end">班次工资</span>
          <span className="end">奖惩净额</span>
          {amount}
          {view === "annual" ? (
            <span className="end">月均应发</span>
          ) : (
            <>
              <span className="end">已登记发放</span>
              <span className="end">剩余待发</span>
            </>
          )}
        </>
      )}
      <span className="center">{view === "annual" ? "核算进度" : "状态"}</span>
      {view !== "annual" && <span className="center">操作</span>}
      <span className="tail" />
    </div>
  );
}

function Net({ amount, annual = false }: { amount: number | null; annual?: boolean }) {
  return (
    <span
      className={
        "num end " + (annual ? "annualNet" : "adj") + (amount ? (amount > 0 ? " pos" : " neg") : " dash")
      }
      data-mobile="奖惩净额"
    >
      {amount ? money(amount, true) : "—"}
    </span>
  );
}
function StatusTag({ status }: { status: Status }) {
  return <span className={"pill " + status}>{stageLabels[status]}</span>;
}
function AnnualDetail({
  employee,
  inspect,
  close,
}: {
  employee: AnnualEmployee;
  inspect: (month: string) => void;
  close: () => void;
}) {
  return (
    <ReviewDialog
      title={employee.employeeName + " · " + employee.items[0].month.slice(0, 4) + " 年"}
      className="wg-popup"
      close={close}
    >
      <AnnualAmounts items={employee.items} />
      <h3 className="mt-5 mb-2">月度明细</h3>
      {employee.items
        .slice()
        .reverse()
        .map(({ month, row }) => (
          <div className="row annual-period" key={month}>
            <span>{monthLabel(month)}</span>
            <StatusTag status={wageStage(row)} />
            <button className="purple" onClick={() => inspect(month)}>
              查看当月
            </button>
          </div>
        ))}
    </ReviewDialog>
  );
}

type Props = {
  view: WageView;
  rows: WageRow[];
  records: PaymentRecord[];
  employees: AnnualEmployee[];
  open: Open;
  quick: (row: WageRow) => void;
  viewRecord: (record: PaymentRecord) => void;
  inspect: (month: string, id: string) => void;
  loading: boolean;
  error: unknown;
  retry: () => void;
  busyId?: string;
};
export function WageLedger({
  view,
  rows,
  records,
  employees,
  open,
  quick,
  viewRecord,
  inspect,
  loading,
  error,
  retry,
  busyId,
}: Props) {
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [desc, setDesc] = useState(true);
  const [annualId, setAnnualId] = useState("");
  const annualEmployee = employees.find((r) => r.employeeId === annualId);
  const TitleIcon = icons[view];
  const entries: Entry[] =
    view === "list"
      ? rows
          .slice()
          .sort((a, b) => (a.latestTotalCents - b.latestTotalCents) * (desc ? -1 : 1))
          .map((item) => ({ type: "list", item, status: hasWageData(item) ? wageStage(item) : "empty" }))
      : view === "annual"
        ? employees
            .slice()
            .sort((a, b) => ((a.total ?? 0) - (b.total ?? 0)) * (desc ? -1 : 1))
            .map((item) => ({ type: "annual", item, status: item.provisional ? "issue" : "ready" }))
        : records.map((item) => ({ type: "pay", item, status: item.status }));
  const statuses = new Map<Status, number>();
  for (const { status } of entries) statuses.set(status, (statuses.get(status) ?? 0) + 1);
  const selected = filter !== "all" && statuses.has(filter) ? filter : "all";
  const search = term.trim().toLowerCase();
  const visible = entries.filter(
    ({ item, status }) =>
      (status === selected || selected === "all") && item.employeeName.toLowerCase().includes(search),
  );
  const more = <ChevronRight className="more" aria-hidden="true" />;
  return (
    <section className="panel book">
      <div className="row head">
        <h2>
          <TitleIcon />
          {titles[view]}
          {!error && !loading && (
            <span className="counter">
              {visible.length} {view === "pay" ? "笔" : "人"}
            </span>
          )}
        </h2>
        <div className="grow" />
        <label className="store">
          <select
            aria-label="筛选状态"
            value={selected}
            onChange={(e) => setFilter(e.target.value as Status | "all")}
          >
            <option value="all">全部状态</option>
            {Array.from(statuses, ([key, n]) => (
              <option value={key} key={key}>
                {stageLabels[key]}（{n}）
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <label className="search row">
          <Search />
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="搜索员工姓名"
            aria-label="搜索员工姓名"
          />
        </label>
      </div>
      {error ? (
        <ErrorNotice error={error} retry={retry} />
      ) : loading ? (
        <Skeleton className="h-48" />
      ) : !visible.length ? (
        <div className="empty">
          <FileText />
          <h3>
            {entries.length
              ? "没有符合条件的记录"
              : view === "pay"
                ? "该工资月暂无发放记录"
                : view === "annual"
                  ? "该年暂无工资记录"
                  : "该月暂无工资记录"}
          </h3>
          {!!entries.length && (
            <button
              className="soft"
              onClick={() => {
                setTerm("");
                setFilter("all");
              }}
            >
              清除筛选
            </button>
          )}
        </div>
      ) : (
        <>
          <GridHead view={view} desc={desc} toggle={() => setDesc(!desc)} />
          {visible.map((entry) => {
            const { employeeId: id, employeeName: name } = entry.item;
            if (entry.type === "pay") {
              const { payment: t, reason } = entry.item;
              return (
                <div
                  key={t.id}
                  className={"wg-grid line pay" + (t.voided ? " void" : "")}
                  onClick={() => viewRecord(entry.item)}
                >
                  <Name name={name} id={id} open={open} />
                  <span className="payDate" data-mobile="发放日期">
                    {t.paidOn}
                  </span>
                  <span className="method" data-mobile="方式">
                    {paymentMethods[t.method]}
                  </span>
                  <span className="ellip" title={reason}>
                    {reason}
                  </span>
                  <span className="num end amt">{money(t.amountCents)}</span>
                  <StatusTag status={entry.status} />
                  <button className="run plain">查看记录</button>
                  {more}
                </div>
              );
            }
            if (entry.type === "annual") {
              const r = entry.item;
              return (
                <div key={id} className="wg-grid line annual" onClick={() => setAnnualId(id)}>
                  <Name name={name} id={id} open={setAnnualId} total={r.total} />
                  <span className="monthsWorked num end" data-mobile="有记录月份">
                    {r.months} 个月
                  </span>
                  <span className="num end base">{money(r.base)}</span>
                  <Net amount={r.net} annual />
                  <span className="num end amt">
                    {money(r.total)}
                    {r.provisional && <small>暂计</small>}
                  </span>
                  <span className="num end hidePhone">{money(r.average)}</span>
                  <StatusTag status={entry.status} />
                  {more}
                </div>
              );
            }
            const r = entry.item;
            const state = wageStage(r),
              noSource = entry.status === "empty";
            const plain = noSource || state === "issue" || state === "done" || state === "recover";
            return (
              <div
                key={id}
                className={"wg-grid list line" + (r.hasPublished ? " pub" : "")}
                onClick={() => open(id)}
              >
                <Name name={name} id={id} total={r.latestTotalCents} open={open} />
                <span className="num end base" data-mobile="班次工资">
                  {money(r.shiftCommissionCents)}
                </span>
                <Net amount={r.netAdjustmentCents} />
                <span className="num end amt">
                  {money(r.latestTotalCents)}
                  {entry.status === "issue" && <small>暂计</small>}
                </span>
                <span className="num end paid" data-mobile="已登记发放">
                  {money(r.hasPublished ? r.paidCents : null)}
                </span>
                <span
                  className={"num end due" + (r.positiveRemainingCents && r.hasPublished ? " warm" : "")}
                  data-mobile="剩余待发"
                >
                  {money(r.hasPublished ? r.positiveRemainingCents : null)}
                </span>
                <StatusTag status={entry.status} />
                <button
                  className={"run" + (plain ? " plain" : "")}
                  disabled={Boolean(busyId)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (plain) open(id);
                    else quick(r);
                  }}
                >
                  {busyId === id ? "读取中…" : noSource ? "查看详情" : actionLabels[state]}
                </button>
                {more}
              </div>
            );
          })}
        </>
      )}
      {annualEmployee && (
        <AnnualDetail
          employee={annualEmployee}
          inspect={(month) => inspect(month, annualId)}
          close={() => setAnnualId("")}
        />
      )}
    </section>
  );
}

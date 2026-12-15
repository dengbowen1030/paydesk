import { useEffect, useRef, useState } from "react";
import { CircleHelp, LayoutList, Minus, Plus, ReceiptText, Store, Users, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import type { Adjustment } from "@/api/m4";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { money } from "@/components/pay/ManagerPay";
import { Skeleton } from "@/components/ui/skeleton";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { useEmployerAdjustmentsData } from "@/features/adjustments/useEmployerAdjustmentsData";
import { AdjustmentFilters, monthLabel } from "@/features/adjustments/AdjustmentFilters";
import { AdjustmentLedger, type Layout } from "@/features/adjustments/AdjustmentLedger";
import { AdjustmentDialogs } from "@/features/adjustments/AdjustmentDialogs";
import "@/styles/employer-adjustments.css";

const tabs = [
  ["list", "明细", LayoutList],
  ["person", "按员工", Users],
  ["shop", "按门店", Store],
] as const;
const titles = { list: "奖惩明细", person: "员工汇总", shop: "门店汇总" };
const metrics = [
  ["bonus", "奖金", Plus],
  ["deduction", "扣款", Minus],
] as const;
type Kind = "all" | Adjustment["nature"];
type Data = ReturnType<typeof useEmployerAdjustmentsData>;

function Overview({ data: d, kind, filter }: { data: Data; kind: Kind; filter: (kind: Kind) => void }) {
  const [info, setInfo] = useState(false);
  const summary = d.query.data?.summary;
  const active = d.query.data?.items.filter((item) => !item.voided);
  const scope = [
    monthLabel(d.month),
    d.employeeId === "all"
      ? "全部员工"
      : (d.users.find((user) => user.id === d.employeeId)?.name ?? "所选员工"),
    d.shopId === "all" ? "全部门店" : (d.shops.find((shop) => shop.id === d.shopId)?.name ?? "所选门店"),
  ];
  return (
    <section className="summary panel" aria-label="当月有效奖惩">
      <div className="net">
        <div className="row">
          {Number(d.month.slice(-2))} 月奖惩净额
          <button
            className="hint"
            aria-label="净额计算说明"
            title="有效奖金减去有效扣款，按归属日期计入月度工资"
            onClick={() => setInfo(true)}
          >
            <CircleHelp />
          </button>
        </div>
        <span className="num">{money(summary?.netAdjustmentCents, true)}</span>
      </div>
      {metrics.map(([type, label, Icon]) => {
        const positive = type === "bonus",
          count = active?.filter((item) => item.nature === type).length;
        return (
          <div key={type}>
            <button
              className={"metric " + (positive ? "pos" : "neg")}
              title={"筛选" + label + "记录"}
              disabled={d.mutation.locked}
              aria-pressed={type === kind}
              onClick={() => filter(type === kind ? "all" : type)}
            >
              <span className="mark">
                <Icon />
              </span>
              <span>
                <span className="row">
                  {label}
                  <small>{count ?? "—"} 笔</small>
                </span>
                <span className="num">
                  {money(positive ? summary?.activeBonusCents : summary?.activeDeductionCents)}
                </span>
              </span>
            </button>
          </div>
        );
      })}
      {info && (
        <ReviewDialog
          title="奖惩净额"
          className="pa-popup"
          close={() => setInfo(false)}
          footer={
            <button className="btn primary" onClick={() => setInfo(false)}>
              知道了
            </button>
          }
        >
          <div className="explain">
            {scope.join(" · ")}
            {summary && (
              <strong className="num">
                {money(summary.activeBonusCents)} − {money(summary.activeDeductionCents)} ={" "}
                {money(summary.netAdjustmentCents)}
              </strong>
            )}
          </div>
          <p>奖金增加当月应发工资，扣款减少当月应发工资。按归属日期计算，作废记录不计入。</p>
          <p>周工资保持不变。若月度工资已公布，后续按差额处理。</p>
        </ReviewDialog>
      )}
    </section>
  );
}

function Desk() {
  const [view, setView] = useState<Layout>("list");
  const [kind, setKind] = useState<Kind>("all");
  const [groupId, setGroup] = useState("");
  const [expanded, setExpanded] = useState("");
  const ledger = useRef<HTMLDivElement>(null);
  const reveal = useRef<Pick<Adjustment, "id" | "version"> | null>(null);
  function selectGroup(id: string) {
    setGroup(id);
    setExpanded("");
  }
  function reset(clearKind = false) {
    reveal.current = null;
    selectGroup("");
    if (clearKind) setKind("all");
  }
  const d = useEmployerAdjustmentsData((saved) => {
    reveal.current = { id: saved.id, version: saved.version };
    setKind("all");
    selectGroup(view === "list" ? "" : view === "person" ? saved.employeeId : saved.shopId);
  });
  const all = d.query.data?.items ?? [];
  const items = kind === "all" ? all : all.filter((item) => item.nature === kind);
  const count =
    view === "list"
      ? items.length
      : new Set(items.map((item) => (view === "person" ? item.employeeId : item.shopId))).size;
  const filtered = kind !== "all" || d.employeeId !== "all" || d.shopId !== "all" || !d.includeVoided;
  function filter(value: Kind) {
    setKind(value);
    reset();
  }
  function clear() {
    reset(true);
    d.setEmployeeId("all");
    d.setShopId("all");
    d.setIncludeVoided(true);
  }
  function create() {
    d.open(undefined, kind === "deduction" ? "deduction" : "bonus");
  }
  // Wait for the saved version before locating the row, especially when it moved to another month.
  useEffect(() => {
    const saved = reveal.current;
    if (!saved || !d.query.data?.items.some((r) => r.id === saved.id && r.version === saved.version)) return;
    reveal.current = null;
    const row = document.getElementById("adjustment-" + saved.id);
    row?.scrollIntoView?.({ block: "nearest" });
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
      row?.animate?.([{ backgroundColor: "#eee0ff" }, { backgroundColor: "transparent" }], 1450);
  }, [d.query.data]);
  useEffect(() => {
    if (expanded)
      ledger.current
        ?.querySelector(".item.open > .line.record")
        ?.parentElement?.scrollIntoView?.({ block: "nearest" });
  }, [expanded]);

  return (
    <div className="pa">
      <AdjustmentFilters data={d} reset={reset} create={create} />
      {d.usersQuery.error && (
        <ErrorNotice error={d.usersQuery.error} retry={() => void d.usersQuery.refetch()} />
      )}
      {d.shopsQuery.error && (
        <ErrorNotice error={d.shopsQuery.error} retry={() => void d.shopsQuery.refetch()} />
      )}
      <Overview data={d} kind={kind} filter={filter} />
      <section className="panel book">
        <div className="row head">
          <h2>
            <ReceiptText />
            {titles[view]}
            {d.query.data && <span className="counter">{count}</span>}
          </h2>
          <label className="row tick">
            <input
              type="checkbox"
              checked={d.includeVoided}
              disabled={d.mutation.locked}
              onChange={(e) => {
                d.setIncludeVoided(e.target.checked);
                reset();
              }}
            />
            显示已作废
          </label>
          <div className="grow" />
          <div className="row segment" role="group" aria-label="显示方式">
            {tabs.map(([key, text, Icon]) => (
              <button
                key={key}
                disabled={d.mutation.locked}
                aria-pressed={key === view}
                onClick={() => {
                  setView(key);
                  reset();
                }}
              >
                <Icon />
                {text}
              </button>
            ))}
          </div>
        </div>
        {kind !== "all" && (
          <div className="activeFilter">
            <button disabled={d.mutation.locked} onClick={() => filter("all")}>
              只看{kind === "bonus" ? "奖金" : "扣款"}
              <X />
            </button>
          </div>
        )}
        <div ref={ledger} className="ledger" aria-busy={d.query.isFetching}>
          {d.query.isError ? (
            <ErrorNotice error={d.query.error} retry={() => void d.query.refetch()} />
          ) : d.query.isPending ? (
            <Skeleton className="h-56 rounded-xl" />
          ) : (
            <AdjustmentLedger
              data={d}
              items={items}
              view={view}
              groupId={groupId}
              expanded={expanded}
              selectGroup={selectGroup}
              selectRecord={setExpanded}
              create={create}
              clear={filtered ? clear : undefined}
            />
          )}
        </div>
      </section>
      <AdjustmentDialogs data={d} />
    </div>
  );
}

export function EmployerAdjustmentsPage() {
  const { user } = useAuth();
  return <Desk key={user?.id} />;
}

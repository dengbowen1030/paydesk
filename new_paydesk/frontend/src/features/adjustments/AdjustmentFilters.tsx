import { useState, useEffect, useRef } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Search, Store, Users } from "lucide-react";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { monthAt } from "@/features/pay/shared";
import { getBeijingTodayYmd } from "@/lib/format";
import type { useEmployerAdjustmentsData } from "./useEmployerAdjustmentsData";

type Data = ReturnType<typeof useEmployerAdjustmentsData>;
export const monthLabel = (value: string) => value.slice(0, 4) + "年" + Number(value.slice(5)) + "月";

function MonthDialog({
  month,
  close,
  pick,
}: {
  month: string;
  close: () => void;
  pick: (value: string) => void;
}) {
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  return (
    <ReviewDialog
      className="pa-popup"
      title="选择月份"
      close={close}
      footer={
        <>
          <input
            aria-label="跳转到月份"
            className="jumpMonth"
            type="month"
            min="0001-01"
            max="9999-12"
            value={month}
            onChange={(event) => {
              const value = event.target.value;
              if (value.length === 7 && event.target.validity.valid) pick(value);
            }}
          />
          <span className="grow" />
          <button className="soft" onClick={() => pick(getBeijingTodayYmd().slice(0, 7))}>
            回到本月
          </button>
        </>
      }
    >
      <div className="year row">
        <button className="bare" aria-label="上一年" disabled={year <= 1} onClick={() => setYear(year - 1)}>
          <ChevronLeft />
        </button>
        <h3 className="num">{year} 年</h3>
        <button
          className="bare"
          aria-label="下一年"
          disabled={year >= 9999}
          onClick={() => setYear(year + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="months">
        {Array.from({ length: 12 }, (_, i) => {
          const key = String(year).padStart(4, "0") + "-" + String(i + 1).padStart(2, "0");
          return (
            <button key={key} aria-pressed={key === month} onClick={() => pick(key)}>
              {i + 1} 月
            </button>
          );
        })}
      </div>
    </ReviewDialog>
  );
}

function EmployeeFilter({ data: d, choose }: { data: Data; choose: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const employees = new Map(d.users.filter((u) => u.role === "employee").map((u) => [u.id, u.name]));
  for (const row of d.query.data?.items ?? [])
    if (!employees.has(row.employeeId))
      employees.set(row.employeeId, row.employeeName || row.empNameSnapshot);
  const names = new Map<string, string>([["all", "全部员工"], ...employees]);
  const selected = names.get(d.employeeId) ?? "所选员工";
  const results = Array.from(names).filter(([, name]) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function select(id: string) {
    close();
    choose(id);
  }
  return (
    <div
      className="choose"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") close();
      }}
    >
      <button
        ref={trigger}
        className="store"
        title={selected}
        aria-expanded={open}
        disabled={d.mutation.locked}
        onClick={() => {
          setSearch("");
          setOpen(!open);
        }}
      >
        <Users />
        <span>{selected}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="stafflist panel">
          <label className="search row">
            <Search />
            <input
              autoFocus
              type="search"
              aria-label="搜索员工"
              placeholder="搜索员工"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && results.length) select(results[0][0]);
              }}
            />
          </label>
          <div className="results">
            {results.map(([id, name]) => (
              <button key={id} aria-pressed={d.employeeId === id} onClick={() => select(id)}>
                {name}
                {d.employeeId === id && <Check />}
              </button>
            ))}
            {!results.length && <p>没有匹配的员工</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdjustmentFilters({
  data: d,
  reset,
  create,
}: {
  data: Data;
  reset: (month?: boolean) => void;
  create: () => void;
}) {
  const [calendar, setCalendar] = useState(false);
  const disabled = d.mutation.locked;
  const shops = new Map(d.shops.map((s) => [s.id, s.name]));
  for (const row of d.query.data?.items ?? [])
    if (!shops.has(row.shopId)) shops.set(row.shopId, row.shopName);
  function change(value: string) {
    d.setMonth(value);
    setCalendar(false);
    reset(true);
  }
  return (
    <>
      <section className="panel bar row" aria-label="筛选与新增">
        <div className="row calendar">
          <button
            className="bare"
            disabled={disabled || d.month === "0001-01"}
            aria-label="上个月"
            title="上个月"
            onClick={() => change(monthAt(d.month, -1))}
          >
            <ChevronLeft />
          </button>
          <button
            className="picker"
            aria-label="选择月份"
            disabled={disabled}
            onClick={() => setCalendar(true)}
          >
            <span>{monthLabel(d.month)}</span>
            <ChevronDown />
          </button>
          <button
            className="bare"
            disabled={disabled || d.month === "9999-12"}
            aria-label="下个月"
            title="下个月"
            onClick={() => change(monthAt(d.month, 1))}
          >
            <ChevronRight />
          </button>
        </div>
        <button className="soft" disabled={disabled} onClick={() => change(getBeijingTodayYmd().slice(0, 7))}>
          本月
        </button>
        <label className="store shops">
          <Store />
          <select
            aria-label="门店"
            value={d.shopId}
            disabled={disabled}
            onChange={(e) => {
              d.setShopId(e.target.value);
              reset();
            }}
          >
            <option value="all">全部门店</option>
            {Array.from(shops, ([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <EmployeeFilter
          data={d}
          choose={(id) => {
            d.setEmployeeId(id);
            reset();
          }}
        />
        <div className="grow" />
        <button className="btn primary addRecord" disabled={disabled} onClick={create}>
          <Plus />
          新增奖惩
        </button>
      </section>
      {calendar && <MonthDialog month={d.month} close={() => setCalendar(false)} pick={change} />}
    </>
  );
}

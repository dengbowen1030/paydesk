import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  ListChecks,
  Store,
  Table2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { MutationNotice } from "@/components/pay/PayShared";
import { Skeleton } from "@/components/ui/skeleton";
import {
  EmployeeList,
  GridView,
  PersonView,
  TasksView,
  WeekHistory,
  type Desk,
} from "@/features/payroll/PayrollWeekViews";
import { useEmployerPayrollData } from "@/features/payroll/useEmployerPayrollData";
import { weekLabel } from "@/features/payroll/weeklyPayroll";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { addDaysYmd, getBeijingTodayYmd } from "@/lib/format";
import "@/styles/employer-payroll.css";

const tabs = [
  ["person", "员工核算", LayoutList],
  ["grid", "全员周表", Table2],
  ["tasks", "待处理", ListChecks],
] as const;
type View = (typeof tabs)[number][0];
type Target = { date: string; employeeId: string; shiftId: string };

function WeekPicker({
  date,
  close,
  pick,
}: {
  date: string;
  close: () => void;
  pick: (value: string) => void;
}) {
  const [value, setValue] = useState(date);
  return (
    <ReviewDialog
      title="选择核算周"
      className="pw-dialog"
      close={close}
      footer={
        <>
          <button className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!value} onClick={() => pick(value)}>
            跳转到该周
          </button>
        </>
      }
    >
      <div className="row quickWeeks">
        {["前两周", "上周", "本周"].map((label, i) => (
          <button
            key={label}
            className="soft"
            onClick={() => pick(addDaysYmd(getBeijingTodayYmd(), (i - 2) * 7))}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="jumpDate">
        跳转到日期
        <input type="date" value={value} onChange={(event) => setValue(event.target.value)} />
      </label>
    </ReviewDialog>
  );
}

function PayrollDesk({ initial }: { initial?: Target }) {
  const d = useEmployerPayrollData(initial?.date, initial?.shiftId);
  const navigate = useNavigate();
  const [view, setView] = useState<View>("person");
  const [employeeId, setEmployeeId] = useState(initial?.employeeId ?? "");
  const [historyId, setHistoryId] = useState("");
  const [dialog, setDialog] = useState<"people" | "calendar" | null>(null);
  const locked = d.mutation.locked || d.weekMutation.locked;
  const shops = new Map(d.shops.map((shop) => [shop.id, shop.name]));
  for (const employee of d.employees) employee.shops.forEach((name, id) => shops.set(id, name));
  const people = d.employees.filter((e) => d.shopId === "all" || e.shops.has(d.shopId));
  const current = people.find((e) => e.id === employeeId) ?? people[0];
  const history = people.find((e) => e.id === historyId);
  const pending = people.filter((e) => e.status !== "ok").length;
  function changeWeek(date: string) {
    d.setDate(date);
    setDialog(null);
  }
  function switchView(next: View) {
    if (view !== next) d.setShiftId("");
    setView(next);
  }
  const desk: Desk = {
    data: d,
    people,
    locked,
    history: setHistoryId,
    select: (id, shiftId = "") => {
      setEmployeeId(id);
      d.setShiftId(shiftId);
      setView("person");
      setDialog(null);
    },
    review: (row, shopId) =>
      navigate("/employer/reviews", {
        state: { payroll: { date: row.shift.date, shiftId: row.shift.id, shopId } },
      }),
  };
  function advance() {
    const index = people.indexOf(current);
    const rest = [...people.slice(index + 1), ...people.slice(0, index)];
    const next = rest.find((e) => e.canConfirm) ?? rest.find((e) => e.status !== "ok") ?? rest[0];
    if (next) desk.select(next.id);
  }
  useEffect(() => {
    if (d.shiftId && current)
      document.querySelector(".pw .item.open")?.scrollIntoView?.({ block: "nearest" });
  }, [d.shiftId, current?.id]);

  return (
    <div className="pw">
      <section className="bar panel row" aria-label="核算范围">
        <div className="calendar row">
          <button
            className="bare"
            disabled={locked}
            aria-label="上一周"
            title="上一周"
            onClick={() => changeWeek(addDaysYmd(d.date, -7))}
          >
            <ChevronLeft />
          </button>
          <button
            className="picker"
            disabled={locked}
            aria-label="选择周次"
            onClick={() => setDialog("calendar")}
          >
            <span>{weekLabel(d.days)}</span>
            <ChevronDown />
          </button>
          <button
            className="bare"
            disabled={locked}
            aria-label="下一周"
            title="下一周"
            onClick={() => changeWeek(addDaysYmd(d.date, 7))}
          >
            <ChevronRight />
          </button>
        </div>
        <button className="soft" disabled={locked} onClick={() => changeWeek(getBeijingTodayYmd())}>
          本周
        </button>
        <label className="store">
          <Store />
          <select
            aria-label="门店"
            disabled={locked}
            value={d.shopId}
            onChange={(e) => d.setShopId(e.target.value)}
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
        <div className="grow" />
        <div className="segment row" role="group" aria-label="切换核算视图">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              disabled={locked}
              className={view === id ? "active" : ""}
              aria-pressed={view === id}
              aria-label={label}
              onClick={() => switchView(id)}
            >
              <Icon />
              {label}
              {id === "tasks" && <b aria-hidden>{pending}</b>}
            </button>
          ))}
        </div>
      </section>
      {d.shopId !== "all" && (
        <div className="scope">仅显示在{shops.get(d.shopId)}有排班的员工，周工资包含全部门店。</div>
      )}
      {d.weekMutation.error && (
        <MutationNotice mutation={d.weekMutation} refresh={() => void d.refreshWeek()} />
      )}
      {d.outOfSync &&
        !d.weekMutation.conflict &&
        !d.week.isFetching &&
        !d.detail.isFetching &&
        !d.week.isError && (
          <ErrorNotice
            error="班次明细和周汇总的版本不一致，请刷新后再确认周工资。"
            retry={() => void d.refreshWeek()}
          />
        )}
      {d.week.isError && <ErrorNotice error={d.week.error} retry={() => void d.refreshWeek()} />}
      {d.week.isPending ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : !d.week.data ? null : !current ? (
        <section className="nothing panel">
          <CalendarDays />
          <h2>{d.employees.length ? "这家门店本周暂无排班" : "本周暂无算薪班次"}</h2>
          <button
            className="btn"
            disabled={locked}
            onClick={() => (d.employees.length ? d.setShopId("all") : changeWeek(addDaysYmd(d.date, -7)))}
          >
            {d.employees.length ? "查看全部门店" : "上一周班次"}
          </button>
        </section>
      ) : (
        <div className={view === "person" ? "work" : "work full"}>
          {view === "person" && <EmployeeList desk={desk} current={current.id} />}
          <section className="right" aria-label="周工资详情">
            {view === "person" ? (
              <PersonView
                desk={desk}
                employee={current}
                showPeople={() => setDialog("people")}
                advance={advance}
              />
            ) : view === "grid" ? (
              <GridView desk={desk} />
            ) : (
              <TasksView desk={desk} grid={() => switchView("grid")} />
            )}
          </section>
        </div>
      )}
      {dialog === "calendar" && <WeekPicker date={d.date} close={() => setDialog(null)} pick={changeWeek} />}
      {dialog === "people" && current && (
        <ReviewDialog title="切换员工" className="pw-dialog" close={() => setDialog(null)}>
          <EmployeeList desk={desk} current={current.id} mobile />
        </ReviewDialog>
      )}
      {history && <WeekHistory employee={history} days={d.days} close={() => setHistoryId("")} />}
    </div>
  );
}

export function EmployerPayrollPage() {
  const { user } = useAuth();
  const { state, key } = useLocation();
  return <PayrollDesk key={user?.id + ":" + key} initial={state?.review} />;
}

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  LayoutList,
  Search,
  Store,
  UserRound,
} from "lucide-react";
import { SHIFT_META, SHIFT_ORDER, addDaysYmd, getBeijingTodayYmd, getWeekMondayYmd } from "@/lib/format";
import { weekdays } from "@/components/pay/ManagerPay";
import { monthAt } from "@/features/pay/shared";
import { ReviewDialog } from "./ReviewDialog";
import { md, taskTitle, countShifts, type ReviewTask, type ReviewWeekModel as Model } from "./useReviewWeek";

function WeekCalendar({ w, close }: { w: Model; close: () => void }) {
  const today = w.today || getBeijingTodayYmd();
  const [month, setMonth] = useState(w.days[0].slice(0, 7));
  const first = month + "-01";
  const offset = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const count =
    new Date(monthAt(month, 1) + "-01T00:00:00Z").getTime() - new Date(first + "T00:00:00Z").getTime();
  function go(date: string) {
    w.changeWeek(date);
    close();
  }
  return (
    <ReviewDialog
      title="选择周次"
      close={close}
      footer={
        <>
          <button type="button" className="btn" onClick={() => go(addDaysYmd(today, -7))}>
            上周
          </button>
          <button type="button" className="btn primary" onClick={() => go(today)}>
            本周
          </button>
        </>
      }
    >
      <div className="calendar row">
        <button
          type="button"
          className="bare"
          aria-label="上个月"
          onClick={() => setMonth(monthAt(month, -1))}
        >
          <ChevronLeft />
        </button>
        <b>
          {month.slice(0, 4)} 年 {Number(month.slice(5))} 月
        </b>
        <button
          type="button"
          className="bare"
          aria-label="下个月"
          onClick={() => setMonth(monthAt(month, 1))}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="dates">
        {Array.from("一二三四五六日", (v) => (
          <small key={v}>{v}</small>
        ))}
        {Array.from({ length: offset }, (_, n) => (
          <span key={n} />
        ))}
        {Array.from({ length: count / 86400000 }, (_, n) => {
          const date = addDaysYmd(first, n);
          return (
            <button
              type="button"
              key={date}
              aria-label={date}
              className={date === today ? "mark" : ""}
              aria-pressed={getWeekMondayYmd(date) === w.days[0]}
              onClick={() => go(date)}
            >
              {n + 1}
            </button>
          );
        })}
      </div>
    </ReviewDialog>
  );
}

function People({ w, close }: { w: Model; close: () => void }) {
  const [search, setSearch] = useState("");
  const items = [...w.people].filter(([, name]) => name.includes(search.trim()));
  function pick(id: string) {
    w.setEmployee(id);
    w.setDay("");
    w.setFolded(false);
    close();
  }
  return (
    <ReviewDialog
      title="按员工核对"
      className="staffPicker"
      close={close}
      footer={
        <>
          <button type="button" className="btn" onClick={() => pick("")}>
            全部员工
          </button>
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
        </>
      }
    >
      <label className="findStaff">
        <Search />
        <input
          type="search"
          autoFocus
          placeholder="搜索员工姓名"
          aria-label="搜索员工姓名"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="peopleGrid">
        {items.map(([id, name], index) => {
          const tasks = w.all.filter(
            (r) =>
              r.shift.employeeId === id &&
              (!w.shop || r.shopId === w.shop) &&
              (!w.slot || r.shift.slot === w.slot),
          );
          const remaining = tasks.filter((r) => !r.done).length;
          return (
            <button
              className="pickerPerson"
              key={id}
              aria-pressed={w.employee === id}
              type="button"
              onClick={() => pick(id)}
            >
              <b className={"avatar tone" + (index % 4)}>{name.at(-1)}</b>
              <span>
                <strong>{name}</strong>
                <small>
                  {tasks.length
                    ? countShifts(tasks) + " 班 · " + (remaining ? "待核 " + remaining + " 项" : "已核完")
                    : "本周无匹配班次"}
                </small>
              </span>
            </button>
          );
        })}
        {!items.length && <p>没有匹配的员工</p>}
      </div>
    </ReviewDialog>
  );
}

function Task({ w, item, solo = false }: { w: Model; item: ReviewTask; solo?: boolean }) {
  const { shift, done, returned } = item;
  const state = done ? "done" : returned ? "needs" : "todo";
  const status = done ? "已核" : returned ? "待重交" : "待核";
  const icon = done ? <CircleCheck /> : returned ? <CircleAlert /> : <span className="todoDot" />;
  const title = taskTitle(item) + " · " + status;
  return (
    <button
      type="button"
      data-task={item.key}
      className={(solo ? "personalTask " : "task ") + state}
      disabled={w.locked}
      aria-label={title}
      title={title}
      aria-pressed={w.current?.key === item.key}
      onClick={() => w.select(item, true)}
    >
      {solo ? (
        <>
          <span className="perTitle">
            {md(shift.date)} {weekdays[w.days.indexOf(shift.date)]}
            <span>
              {icon}
              {status}
            </span>
          </span>
          <strong>{SHIFT_META[shift.slot].label}</strong>
          <small>{item.shopName}</small>
        </>
      ) : (
        <>
          {icon}
          <span>{shift.employeeName}</span>
        </>
      )}
    </button>
  );
}

function ShopGrid({ w }: { w: Model }) {
  const filtered = w.shop || w.slot || w.day || w.only;
  const grouped = new Map<string, ReviewTask[]>();
  const cellKey = (shop: string, slot: string, date: string) => JSON.stringify([shop, slot, date]);
  for (const item of w.all) {
    const key = cellKey(item.shopId, item.shift.slot, item.shift.date);
    const cell = grouped.get(key) ?? [];
    cell.push(item);
    grouped.set(key, cell);
  }
  const visible = new Set(w.visible);
  return (
    <div className="wscroll">
      <table className="weekgrid" aria-label="按门店、时段和日期选择员工">
        <thead>
          <tr>
            <th>
              {filtered ? (
                <button type="button" className="clear" aria-label="清除筛选" onClick={w.clear}>
                  清除筛选
                </button>
              ) : (
                <span>班次 / 时间</span>
              )}
            </th>
            {w.days.map((date, i) => (
              <th key={date}>
                <button
                  type="button"
                  aria-pressed={w.day === date}
                  onClick={() => w.setDay(w.day === date ? "" : date)}
                >
                  {weekdays[i]}
                  <span>{md(date)}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        {[...w.shops].map(([id, name]) => {
          if (w.shop && w.shop !== id) return null;
          const group = w.rows.filter((r) => r.shopId === id),
            open = w.expanded.has(id);
          return (
            <tbody key={id}>
              <tr className="storeRow">
                <th colSpan={8} scope="rowgroup">
                  <button type="button" aria-expanded={open} onClick={() => w.toggle(id)}>
                    {open ? <ChevronDown /> : <ChevronRight />}
                    <Store />
                    <b>{name}</b>
                    <small>
                      已核 {group.filter((r) => r.done).length} / {group.length}
                    </small>
                    {!open && w.current?.shopId === id && <em>当前班次</em>}
                  </button>
                </th>
              </tr>
              {open &&
                SHIFT_ORDER.filter((slot) => !w.slot || w.slot === slot).map((slot) => (
                  <tr key={slot}>
                    <th scope="row">
                      <button
                        type="button"
                        aria-pressed={slot === w.slot}
                        onClick={() => w.setSlot(slot === w.slot ? "" : slot)}
                      >
                        <b>{SHIFT_META[slot].label}</b>
                        <small>{SHIFT_META[slot].timeRange}</small>
                      </button>
                    </th>
                    {w.days.map((date) => {
                      const cell = grouped.get(cellKey(id, slot, date)),
                        items = cell?.filter((r) => visible.has(r));
                      return (
                        <td key={date}>
                          {w.day && date !== w.day ? (
                            <span className="masked">·</span>
                          ) : !cell ? (
                            <span className="dash">
                              {date >= (w.today ?? getBeijingTodayYmd()) ? "—" : "空班"}
                            </span>
                          ) : items?.length ? (
                            items.map((item) => <Task key={item.key} w={w} item={item} />)
                          ) : (
                            <span className="masked">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function EmployeeRow({ w }: { w: Model }) {
  const name = w.people.get(w.employee) ?? "";
  return (
    <div id="solo">
      <div className="soloTop row">
        <b className="avatar">{name.at(-1)}</b>
        <b>{name}</b>
        <span>{countShifts(w.rows)} 班</span>
        <span className="grow" />
        <button type="button" onClick={() => w.setEmployee("")}>
          <LayoutList />
          返回门店周表
        </button>
      </div>
      {!!w.visible.length && (
        <div className="personalRows">
          {w.visible.map((item) => (
            <Task key={item.key} w={w} item={item} solo />
          ))}
        </div>
      )}
    </div>
  );
}

export function ReviewWeek({ w }: { w: Model }) {
  const [dialog, setDialog] = useState<"staff" | "date" | null>(null);
  const close = () => setDialog(null);
  const first = w.days[0],
    last = w.days[6];
  const count = w.rows.filter((r) => r.done).length;
  const only = (
    <label className="only">
      <input
        type="checkbox"
        checked={w.only}
        onChange={(e) => {
          w.setOnly(e.target.checked);
          w.setFolded(false);
        }}
      />
      只看待核
    </label>
  );
  return (
    <section className="panel weekly" aria-label="每周核对导航">
      <fieldset disabled={w.locked}>
        <div className="filters row">
          <div className="calendar row">
            <button
              type="button"
              className="bare"
              aria-label="上一周"
              onClick={() => w.changeWeek(addDaysYmd(first, -7))}
            >
              <ChevronLeft />
            </button>
            <button type="button" id="picker" aria-label="选择周次" onClick={() => setDialog("date")}>
              <span>
                {first.replaceAll("-", ".")} –{" "}
                {last.slice(first.slice(0, 4) === last.slice(0, 4) ? 5 : 0).replaceAll("-", ".")}
              </span>
              <ChevronDown />
            </button>
            <button
              type="button"
              className="bare"
              aria-label="下一周"
              onClick={() => w.changeWeek(addDaysYmd(first, 7))}
            >
              <ChevronRight />
            </button>
          </div>
          <button
            type="button"
            className="thisweek"
            onClick={() => w.changeWeek(w.today ?? getBeijingTodayYmd())}
          >
            本周
          </button>
          <div className="filterset">
            <label>
              <Store />
              <select
                id="shop"
                aria-label="选择门店"
                value={w.shop}
                onChange={(e) => {
                  w.setShop(e.target.value);
                  w.setFolded(false);
                }}
              >
                <option value="">全部门店</option>
                {[...w.shops].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <button
              type="button"
              id="staffBtn"
              className={w.employee ? "chosen" : ""}
              aria-haspopup="dialog"
              onClick={() => setDialog("staff")}
            >
              <UserRound />
              <span>{w.people.get(w.employee) ?? "全部员工"}</span>
              <ChevronDown />
            </button>
            <label>
              <Clock3 />
              <select
                id="slot"
                aria-label="选择班次"
                value={w.slot}
                onChange={(e) => {
                  w.setSlot(e.target.value);
                  w.setFolded(false);
                }}
              >
                <option value="">全部班次</option>
                {SHIFT_ORDER.map((slot) => (
                  <option key={slot} value={slot}>
                    {SHIFT_META[slot].label}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
          </div>
          {only}
          <span className="grow" />
          <button
            type="button"
            id="fold"
            aria-expanded={!w.folded}
            aria-controls="tableWrap"
            onClick={() => w.setFolded(!w.folded)}
          >
            {w.folded ? (
              <>
                展开周表
                <ChevronDown />
              </>
            ) : (
              <>
                收起周表
                <ChevronUp />
              </>
            )}
          </button>
        </div>
        <div id="tableWrap" hidden={w.folded}>
          {!w.loading &&
            !w.failure &&
            (w.employee ? <EmployeeRow w={w} /> : w.all.length > 0 && <ShopGrid w={w} />)}
          {!w.loading && !w.failure && (
            <div className="navfoot row">
              {only}
              {!w.employee && (
                <span className="scopeInfo">
                  {new Set(w.rows.map((r) => r.shift.employeeId)).size} 人 · {countShifts(w.rows)} 班
                </span>
              )}
              <span className="grow" />
              <span className="st">待核</span>
              <span className="st ok">已核</span>
              <span className="st bad">待重交</span>
              {!w.employee && <span className="freeLegend">空班</span>}
              <span className="rule" />
              <span id="progressText">
                已核 {count} / {w.rows.length} 项
              </span>
              <div className="track">
                <span style={{ width: (w.rows.length ? (count / w.rows.length) * 100 : 0) + "%" }} />
              </div>
            </div>
          )}
        </div>
      </fieldset>
      {dialog === "staff" && <People w={w} close={close} />}
      {dialog === "date" && <WeekCalendar w={w} close={close} />}
    </section>
  );
}

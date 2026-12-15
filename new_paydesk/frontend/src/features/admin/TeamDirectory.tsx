import { useState, useEffect, useRef, useSyncExternalStore, type ReactNode, type MouseEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Ellipsis,
  LayoutGrid,
  List,
  Search,
  Store,
} from "lucide-react";
import type { ManagerShop, UserPublic } from "@/api/types";
import { TableSkeleton } from "@/components/shared/TableSkeleton";
import { AdminDialog, adminDate } from "./AdminUI";
import "@/styles/employer-team.css";

type Entry = UserPublic | ManagerShop;
type State = Entry["status"];
type Layout = "split" | "list" | "cards";
type Display = { layout: Layout; dense: boolean; schedule: boolean };
const modes = {
  split: { title: "分栏", long: "左右分栏", Icon: Columns2 },
  list: { title: "列表", long: "完整列表", Icon: List },
  cards: { title: "卡片", long: "分组卡片", Icon: LayoutGrid },
};
const states: Record<State, string> = {
  approved: "已通过",
  pending: "待审核",
  disabled: "已停用",
  rejected: "已拒绝",
  active: "在营",
  inactive: "已停用",
};
const roles = { employee: "员工", manager: "店长" };
const statuses: Record<"staff" | "shops", State[]> = {
  staff: ["pending", "approved", "disabled", "rejected"],
  shops: ["active", "inactive"],
};
const prefKey = "paydesk.team.display.v1";

function readDisplay(): Display {
  const standard: Display = { layout: "split", dense: false, schedule: true };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(prefKey) ?? "null");
    if (
      saved &&
      typeof saved === "object" &&
      "layout" in saved &&
      (saved.layout === "list" || saved.layout === "split" || saved.layout === "cards")
    ) {
      return {
        layout: saved.layout,
        dense: "dense" in saved && saved.dense === true,
        schedule: !("schedule" in saved) || saved.schedule !== false,
      };
    }
  } catch {
    /* Storage may be disabled in a private window. */
  }
  return standard;
}
const narrow = "(max-width:960px)";
function watchWidth(notify: () => void) {
  const media = window.matchMedia?.(narrow);
  media?.addEventListener?.("change", notify);
  return () => media?.removeEventListener?.("change", notify);
}
function isSmall() {
  return window.matchMedia?.(narrow)?.matches ?? false;
}

export function TeamAvatar({ item, size = "" }: { item: Entry; size?: "tiny" | "big" | "" }) {
  const letters = Array.from(item.name);
  const tone = letters.reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0) % 7;
  return (
    <span aria-hidden="true" className={`avatar c${tone} ${size}`}>
      {"role" in item ? letters.at(-1) : <Store />}
    </span>
  );
}
export function TeamBadge({ status }: { status: State }) {
  return <span className={`status ${status}`}>{states[status]}</span>;
}
export function TeamIdentity({ item, onManage }: { item: Entry; onManage: () => void }) {
  return (
    <div className="identity">
      <TeamAvatar item={item} size="big" />
      <div className="grow">
        <div className="row">
          <h2 title={item.name}>{item.name}</h2>
          <TeamBadge status={item.status} />
        </div>
        <small>
          {"role" in item ? roles[item.role] + " · " : ""}创建于 {adminDate(item.createdAt).slice(0, 10)}
        </small>
      </div>
      <button
        type="button"
        className="icon"
        onClick={onManage}
        aria-label={"role" in item ? "更多账号操作" : "更多门店操作"}
      >
        <Ellipsis />
      </button>
    </div>
  );
}
export function TeamSelect({
  label,
  value,
  onChange,
  options,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (readonly [string, string])[];
  className?: string;
}) {
  return (
    <label className={`select ${className}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([key, title]) => (
          <option key={key} value={key}>
            {title}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden />
    </label>
  );
}

type Cell<T> = (item: T) => ReactNode;
interface DirectoryProps<T extends Entry> {
  kind: "staff" | "shops";
  items: readonly T[];
  counts?: readonly T[];
  filter: string;
  onFilter: (key: string) => void;
  query: string;
  onQuery: (text: string) => void;
  onReset: () => void;
  controls?: ReactNode;
  overview?: ReactNode;
  currentUserId?: string;
  focusId?: string | null;
  loading: boolean;
  error?: ReactNode;
  renderRate: Cell<T>;
  renderWeek?: Cell<T>;
  renderFees?: Cell<T>;
  renderActions: Cell<T>;
  renderDetail: (item: T, context: { schedule: boolean; close: () => void }) => ReactNode;
}

function LayoutSettings({
  open,
  close,
  display,
  setDisplay,
  isStaff,
}: {
  open: boolean;
  close: () => void;
  display: Display;
  setDisplay: (value: Display) => void;
  isStaff: boolean;
}) {
  return (
    <AdminDialog title="显示设置" open={open} close={close}>
      <div className="pd-team stack">
        <div className="modes" role="group" aria-label="页面布局">
          {(Object.keys(modes) as Layout[]).map((layout) => {
            const { Icon, long } = modes[layout];
            return (
              <button
                type="button"
                key={layout}
                aria-pressed={display.layout === layout}
                onClick={() => setDisplay({ ...display, layout })}
              >
                <Icon />
                {long}
              </button>
            );
          })}
        </div>
        {display.layout !== "cards" && (
          <label className="check">
            <input
              type="checkbox"
              checked={display.dense}
              onChange={(e) => setDisplay({ ...display, dense: e.target.checked })}
            />
            紧凑显示列表
          </label>
        )}
        {isStaff && (
          <label className="check">
            <input
              type="checkbox"
              checked={display.schedule}
              onChange={(e) => setDisplay({ ...display, schedule: e.target.checked })}
            />
            显示本周排班
          </label>
        )}
        <div className="row">
          <small>窄屏下点击{isStaff ? "姓名" : "门店名"}查看详情。</small>
          <span className="space" />
          <button type="button" className="btn primary" onClick={close}>
            完成
          </button>
        </div>
      </div>
    </AdminDialog>
  );
}

export function TeamDirectory<T extends Entry>(props: DirectoryProps<T>) {
  const {
    kind,
    items,
    counts,
    filter,
    onFilter,
    query,
    onQuery,
    onReset,
    controls,
    overview,
    currentUserId,
    focusId,
    loading,
    error,
    renderRate,
    renderActions,
    renderWeek,
    renderFees,
    renderDetail,
  } = props;
  const staff = kind === "staff";
  const title = staff ? "人员" : "门店";
  const [params] = useSearchParams();
  const target = params.get(staff ? "userId" : "shopId");
  const [display, setDisplay] = useState(readDisplay);
  const [settings, setSettings] = useState(false);
  const small = useSyncExternalStore(watchWidth, isSmall);
  const split = display.layout === "split" && !small;
  const cards = display.layout === "cards";
  const directory = useRef<HTMLElement>(null);
  const editingDefaults = !staff && params.get("tab") === "defaults";
  const [selected, setSelected] = useState(target);
  const [detailId, setDetailId] = useState(split || editingDefaults ? null : target);
  const [page, setPage] = useState(0);
  const perPage = display.dense ? 12 : staff ? 9 : 8;
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const index = items.findIndex((item) => item.id === selected);
  const current = index < 0 ? Math.min(page, pages - 1) : Math.floor(index / perPage);
  const visible = cards ? items : items.slice(current * perPage, (current + 1) * perPage);
  const chosen = items[index] ?? visible[0];
  const { Icon, title: modeTitle } = modes[display.layout];
  const hasRows = !!chosen && !error && !loading;
  const showWeek = staff && display.schedule && !!renderWeek;
  function focus(id: string | null) {
    setSelected(id);
    setDetailId(split || editingDefaults ? null : id);
    setPage(0);
  }
  useEffect(() => {
    focus(target);
  }, [target]);
  useEffect(() => {
    if (focusId) focus(focusId);
  }, [focusId]);
  useEffect(() => {
    if (split) setDetailId(null);
  }, [split]);
  function adjust(next: Display) {
    setDisplay(next);
    try {
      localStorage.setItem(prefKey, JSON.stringify(next));
    } catch {
      /* Still usable without persistence. */
    }
  }
  function select(item: T) {
    setSelected(item.id);
    if (!split) setDetailId(item.id);
  }
  function go(next: number) {
    setPage(next);
    setSelected(null);
    setDetailId(null);
    const panel = directory.current;
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: "start" });
  }
  function onRowClick(e: MouseEvent, item: T) {
    if (e.target instanceof Element && !e.target.closest("button,a,input,select")) select(item);
  }
  function name(item: T) {
    return (
      <button
        type="button"
        onClick={() => select(item)}
        className="name"
        title={item.name}
        aria-label={"查看" + item.name}
      >
        <TeamAvatar item={item} />
        <b className="clip">{item.name}</b>
        {staff && item.id === currentUserId && <small className="self">本人</small>}
      </button>
    );
  }
  function table() {
    return (
      <table
        aria-label={staff ? "人员名单" : "门店档案"}
        className={kind + (display.layout === "list" ? " wide" : "")}
      >
        <thead>
          <tr>
            <th>{staff ? "姓名" : "门店名称"}</th>
            {staff && <th>角色</th>}
            <th>{staff ? "账号状态" : "状态"}</th>
            <th>{staff ? "专属提成" : "提成比例"}</th>
            {showWeek && <th className="weekly">本周排班</th>}
            {!staff && <th className="adlabel">投流费</th>}
            <th className="extra">{staff ? "创建日期" : "管理备注"}</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((item) => (
            <tr
              key={item.id}
              data-item={item.id}
              data-selected={split && chosen?.id === item.id}
              onClick={(e) => onRowClick(e, item)}
            >
              <td>{name(item)}</td>
              {"role" in item && <td>{roles[item.role]}</td>}
              <td>
                <TeamBadge status={item.status} />
              </td>
              <td className={staff ? undefined : "storeRate"}>{renderRate(item)}</td>
              {showWeek && <td className="weekly">{renderWeek(item)}</td>}
              {!staff && <td className="adlabel">{renderFees?.(item)}</td>}
              {"role" in item ? (
                <td className="extra">{adminDate(item.createdAt).slice(0, 10)}</td>
              ) : (
                <td className="extra clip" title={item.note ?? ""}>
                  {item.note || "—"}
                </td>
              )}
              <td>
                <div className="ops">{renderActions(item)}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  function grouped() {
    return statuses[kind].map((key) => {
      const rows = items.filter((item) => item.status === key);
      if (!rows.length) return null;
      return (
        <section key={key}>
          <h3 className="category">
            {states[key]} <small>{rows.length}</small>
          </h3>
          <div className="cards">
            {rows.map((item) => (
              <article data-item={item.id} key={item.id} onClick={(e) => onRowClick(e, item)}>
                <div className="row">
                  {name(item)}
                  <span className="space" />
                  <TeamBadge status={item.status} />
                </div>
                <div className="row meta">
                  {"role" in item ? roles[item.role] : renderFees?.(item)}
                  <span className="space" />
                  {"role" in item ? (item.role === "manager" ? "" : "专属提成") : "提成"}
                  {renderRate(item)}
                </div>
                <div className="row">
                  <small>{adminDate(item.createdAt).slice(0, 10)}</small>
                  <span className="space" />
                  {renderActions(item)}
                </div>
              </article>
            ))}
          </div>
        </section>
      );
    });
  }
  const close = () => setDetailId(null);
  const preview =
    hasRows && (split || chosen.id === detailId)
      ? renderDetail(chosen, { schedule: display.schedule, close })
      : null;
  const search = staff ? "搜索姓名" : "搜索门店名称";
  const keys = ["all", ...statuses[kind]];
  const start = Math.max(0, Math.min(current - 1, pages - 3));
  return (
    <div className={"pd-team" + (display.dense ? " dense" : "")}>
      {overview}
      <div className={"team-grid" + (split && hasRows ? " two" : "")}>
        <section ref={directory} className="panel directory">
          <div className="tabs" role="group" aria-label={staff ? "账号状态" : "门店状态"}>
            {keys.map((k) => {
              const count = k === "all" ? counts?.length : counts?.filter((item) => item.status === k).length;
              return (
                <button
                  key={k}
                  type="button"
                  data-status={k}
                  aria-pressed={filter === k}
                  onClick={() => {
                    focus(null);
                    onFilter(k);
                  }}
                >
                  {k === "all" ? "全部" + title : states[k as State]}
                  {count != null && (
                    <span className={"count" + (k === "pending" && count ? " gold" : "")}>{count}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="filters" onChangeCapture={() => focus(null)}>
            <label className="search">
              <Search aria-hidden />
              <input
                type="search"
                aria-label={search}
                placeholder={search}
                maxLength={staff ? 20 : 80}
                value={query}
                onChange={(e) => onQuery(e.target.value)}
              />
            </label>
            {controls}
            <div className="space" />
            <button
              type="button"
              className="display"
              aria-label="切换布局"
              aria-haspopup="dialog"
              onClick={() => setSettings(true)}
            >
              <Icon />
              <span>{modeTitle}</span>
              <ChevronDown />
            </button>
          </div>
          {loading ? (
            <TableSkeleton />
          ) : (
            error ||
            (!hasRows ? (
              <div className="empty">
                <Search />
                <h3>
                  {counts?.length === 0 ? "暂无" : "没有匹配的"}
                  {title}
                </h3>
                {counts?.length !== 0 && (
                  <button
                    className="link"
                    onClick={() => {
                      focus(null);
                      onReset();
                    }}
                  >
                    重置筛选
                  </button>
                )}
              </div>
            ) : (
              <>
                {cards ? grouped() : table()}
                <div className="pager">
                  <span className="muted" aria-live="polite">
                    共 {items.length} {staff ? "人" : "家门店"}
                  </span>
                  {!cards && pages > 1 && (
                    <>
                      <span className="space" />
                      <button
                        className="icon"
                        aria-label="上一页"
                        disabled={!current}
                        onClick={() => go(current - 1)}
                      >
                        <ChevronLeft />
                      </button>
                      {Array.from({ length: Math.min(3, pages) }, (_, n) => n + start).map((n) => (
                        <button
                          key={n}
                          className={"icon" + (current === n ? " present" : "")}
                          aria-current={current === n ? "page" : undefined}
                          onClick={() => go(n)}
                        >
                          {n + 1}
                        </button>
                      ))}
                      <button
                        className="icon"
                        aria-label="下一页"
                        disabled={current >= pages - 1}
                        onClick={() => go(current + 1)}
                      >
                        <ChevronRight />
                      </button>
                    </>
                  )}
                </div>
              </>
            ))
          )}
        </section>
        {split && hasRows && (
          <aside aria-label={title + "详情"} className="panel team-detail">
            {preview}
          </aside>
        )}
      </div>
      <AdminDialog open={!split && !!preview} title={title + "详情"} close={close}>
        <div className="pd-team">
          <div className="inside">{!split && preview}</div>
        </div>
      </AdminDialog>
      <LayoutSettings
        open={settings}
        close={() => setSettings(false)}
        display={display}
        setDisplay={adjust}
        isStaff={staff}
      />
    </div>
  );
}

import { useState } from "react";
import { Archive, ChevronDown, ChevronRight, ChevronUp, History, LayoutList, Plus } from "lucide-react";
import type { Formula, M4Schemas } from "@/api/m4";
import { formatBeijingDateTime } from "@/lib/format";
import { displayName, translate } from "./expression";
import { FormulaDialog } from "./FormulaDialog";
import type { FormulasData } from "./useEmployerFormulasData";

const historyLabels = {
  create: "新建公式",
  clone: "复制为新版本",
  set_default: "设为默认",
  archive: "归档公式",
};
function FormulaHistory({ events }: { events: M4Schemas["FormulaEventItem"][] }) {
  if (!events.length) return <p>暂无操作记录</p>;
  return (
    <>
      {events.map(({ id, action, actorName, reason, createdAt, after }) => {
        const name = typeof after.name === "string" ? after.name : "";
        const version = typeof after.version === "number" ? after.version : null;
        return (
          <div className="record" key={id}>
            <div className="row">
              <strong>
                {historyLabels[action]}
                {(action === "create" || action === "clone") && after.isDefault === true && "并设为默认"}
              </strong>
              {version && <span className="ver">v{version}</span>}
              {name}
            </div>
            <p>{reason}</p>
            <small>
              {formatBeijingDateTime(createdAt)} · {actorName}
            </small>
          </div>
        );
      })}
    </>
  );
}

export function FormulaLibrary({ d }: { d: FormulasData }) {
  const [view, setView] = useState<"versions" | "history" | null>(null);
  const locked = d.mutation.locked;
  const close = () => setView(null);
  const choice = (item: Formula) => (
    <button
      key={item.id}
      className="choice"
      title={item.name}
      disabled={locked}
      aria-pressed={!d.editor && d.current?.id === item.id}
      onClick={() => {
        close();
        d.choose(item.id);
      }}
    >
      <span className="row">
        <span className="ver">v{item.version}</span>
        <strong>{displayName(item)}</strong>
        <span className="grow" />
        {item.isDefault && <span className="tag">默认</span>}
        {item.status === "archived" && <span className="tag gray">已归档</span>}
      </span>
      <span className="exprText">{translate(item.expr, d.style)}</span>
    </button>
  );
  const choices = (
    <>
      <div className="choices">
        {d.active.map(choice)}
        {d.archived.length > 0 && (
          <div className="archives">
            <button aria-expanded={d.archivedOpen} onClick={() => d.setArchivedOpen(!d.archivedOpen)}>
              <Archive />
              已归档<span className="counter">{d.archived.length}</span>
              <span className="grow" />
              {d.archivedOpen ? <ChevronUp /> : <ChevronDown />}
            </button>
            {d.archivedOpen && d.archived.map(choice)}
          </div>
        )}
      </div>
      <button className="history" onClick={() => setView("history")}>
        <History />
        操作历史
        <span className="grow" />
        <ChevronRight />
      </button>
    </>
  );
  return (
    <aside id="library" className="panel" aria-label="公式方案">
      <h2 className="libTitle">
        <LayoutList />
        公式方案<span className="counter">{d.active.length + d.archived.length}</span>
      </h2>
      <button className="btn choose" onClick={() => setView("versions")} aria-label="选择公式方案">
        <LayoutList />
        <span>
          {d.editor ? "正在编辑" : d.current ? displayName(d.current) + " v" + d.current.version : "公式方案"}
        </span>
        <ChevronDown />
      </button>
      <button className="btn primary new" disabled={locked} onClick={() => d.open()}>
        <Plus />
        新建公式
      </button>
      {choices}
      {view === "versions" && (
        <FormulaDialog title="公式方案" onClose={close}>
          {choices}
        </FormulaDialog>
      )}
      {view === "history" && (
        <FormulaDialog
          title="操作历史"
          onClose={close}
          footer={
            <button className="btn primary" onClick={close}>
              知道了
            </button>
          }
        >
          <FormulaHistory events={d.query.data?.events ?? []} />
        </FormulaDialog>
      )}
    </aside>
  );
}

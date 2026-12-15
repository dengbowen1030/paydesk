import { useMemo, useState } from "react";
import type { ManagerGrabPlanItem } from "@/api/types";
import { PageActions } from "@/components/employer/PageActions";
import { ShopMultiSelect, WeekScheduleGrid } from "@/components/employer/WeekScheduleGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { useEmployerGrabPlansData } from "@/features/grab/useEmployerGrabPlansData";
import {
  SHIFT_META,
  formatBeijingDateTime,
  formatBeijingHHmm,
  getBeijingTodayYmd,
  listDateRangeYmd,
  parseBeijingDateTimeMs,
} from "@/lib/format";
import "@/styles/employer-ops.css";

type GrabData = ReturnType<typeof useEmployerGrabPlansData>;
const icons = import.meta.env.BASE_URL + "figma/employer-ops/";
const actions = { create: "创建计划", update: "修改计划", close: "提前关闭计划", claim: "抢得" };
const shortDay = (date: string) => Number(date.slice(5, 7)) + "月" + Number(date.slice(8, 10)) + "日";
const pad = (n: number) => String(n).padStart(2, "0");

function RoundTime({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [date, time] = draft.split("T");
  const [hour, minute] = time.split(":");
  return (
    <div>
      <span>{label}</span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setDraft(value);
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="pd-grab-time" aria-label={label + " " + value}>
            {value.replace(/-/g, ".").replace("T", " ")}
            <img alt="" width="16" src={icons + "clock.svg"} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="pd-grab-clock" aria-label={label}>
          <div className="pd-ops-between">
            <strong>{label}</strong>
            <strong>{time}</strong>
          </div>
          <Input
            aria-label={label + "日期"}
            type="date"
            value={date}
            onChange={(e) => setDraft(e.target.value + "T" + time)}
          />
          <div className="flex items-center gap-3">
            <label>
              时
              <select
                aria-label="时"
                value={hour}
                onChange={(e) => setDraft(date + "T" + e.target.value + ":" + minute)}
              >
                {Array.from({ length: 24 }, (_, n) => (
                  <option key={n}>{pad(n)}</option>
                ))}
              </select>
            </label>
            <label>
              分
              <select
                aria-label="分"
                value={minute}
                onChange={(e) => setDraft(date + "T" + hour + ":" + e.target.value)}
              >
                {Array.from({ length: 60 }, (_, n) => (
                  <option key={n}>{pad(n)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={!date}
              onClick={() => {
                onChange(draft);
                setOpen(false);
              }}
            >
              确定
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function PlanForm({ data }: { data: GrabData }) {
  const [showGrid, setShowGrid] = useState(false);
  const { editingPlan, refillPlan, isSavingPlan, cells } = data;
  return (
    <Sheet open={data.planDialogOpen} onOpenChange={data.handlePlanDialogOpenChange}>
      <SheetContent className="pd-grab-drawer">
        <SheetTitle>{editingPlan ? "编辑计划" : refillPlan ? "补发空班" : "新建计划"}</SheetTitle>
        <SheetDescription className="sr-only">设置排班门店、日期、抢班时间及每轮名额</SheetDescription>
        <form onSubmit={data.handleSavePlan}>
          <fieldset disabled={isSavingPlan}>
            <h3>计划范围</h3>
            <label>
              计划名称
              <Input maxLength={80} value={data.name} onChange={(event) => data.setName(event.target.value)} />
            </label>
            <div className="pd-grab-scope">
              <div>
                <span>排班日期</span>
                <div className="flex items-center gap-2">
                  <Input
                    type="date"
                    aria-label="排班开始日期"
                    min={refillPlan?.startDate}
                    max={refillPlan?.endDate}
                    value={data.startDate}
                    onChange={(e) => data.setStartDate(e.target.value)}
                  />
                  –
                  <Input
                    type="date"
                    aria-label="排班结束日期"
                    min={refillPlan?.startDate}
                    max={refillPlan?.endDate}
                    value={data.endDate}
                    onChange={(e) => data.setEndDate(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <span>参与门店</span>
                <ShopMultiSelect shops={data.formShops} value={data.batchShopIds} onChange={data.selectShops} />
              </div>
            </div>
            <details open={showGrid} onToggle={(e) => setShowGrid(e.currentTarget.open)}>
              <summary className="pd-ops-link cursor-pointer">
                开放班次 · {data.openCount} 个
                {data.assignedCount > 0 && (
                  <span className="ml-3">已排班 {data.assignedCount} 个，自动跳过</span>
                )}
              </summary>
              {showGrid && cells.length > 0 && (
                <div className="pd-grab-capacity mt-2 divide-y divide-[#E7DFED] rounded-lg border border-[#E7DFED] px-3">
                  {cells.map((c) => {
                    const key = c.date + c.slot + c.shopId;
                    const employee = data.assigned.get(key);
                    return (
                      <label key={key} className={employee ? "cursor-not-allowed" : "cursor-pointer"}>
                        <input
                          type="checkbox"
                          checked={c.capacity > 0}
                          disabled={employee !== undefined}
                          className="shrink-0 accent-[#7C2EE6]"
                          onChange={(e) => data.updateCellCapacity(c.date, c.slot, c.shopId, e.target.checked)}
                        />
                        {c.date} · {SHIFT_META[c.slot].label} · {data.shopNameMap.get(c.shopId) ?? c.shopId}
                        {employee && <span className="pd-ops-status ml-auto">已排班 · {employee}</span>}
                        {c.capacity > 1 && <strong>原名额 {c.capacity} 人，请重新选择</strong>}
                      </label>
                    );
                  })}
                </div>
              )}
            </details>
            <p>
              {refillPlan ? "仅补发原计划中的空班，已有排班不变。" : "已公开的周排班也可发布抢班计划，仅开放空班。"}
            </p>
            <div className="pd-ops-between">
              <h3>三轮时间与额度</h3>
              <span>北京时间</span>
            </div>
            <p>每轮额度分别计算，均为本轮可新增抢到的班次数。</p>
            {data.rounds.map((round, index) => (
              <section key={index} className="pd-grab-edit-round">
                <div className="pd-ops-between">
                  <strong>第 {index + 1} 轮</strong>
                  <label>
                    本轮每人最多
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      required
                      value={round.quota}
                      onChange={(e) => data.updateRoundField(index, "quota", e.target.value)}
                    />
                    班
                  </label>
                </div>
                <div className="pd-grab-times">
                  <RoundTime
                    label="开始时间"
                    value={round.opens}
                    onChange={(v) => data.updateRoundField(index, "opens", v)}
                  />
                  <RoundTime
                    label="结束时间"
                    value={round.closes}
                    onChange={(v) => data.updateRoundField(index, "closes", v)}
                  />
                </div>
              </section>
            ))}
            <label>
              操作原因
              <Textarea maxLength={500} value={data.reason} onChange={(e) => data.setReason(e.target.value)} />
            </label>
          </fieldset>
          <footer>
            {data.scopeError ? (
              <p role="status">
                {data.scopeError}
                {data.rosterFailed && (
                  <button type="button" className="pd-ops-link ml-2" onClick={() => void data.refreshRoster()}>
                    重新加载
                  </button>
                )}
              </p>
            ) : data.formError && <p role="alert">{data.formError}</p>}
            <Button
              type="button"
              variant="outline"
              disabled={isSavingPlan}
              onClick={() => data.handlePlanDialogOpenChange(false)}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={isSavingPlan || Boolean(data.scopeError)}
              aria-label={editingPlan ? "保存计划修改" : "发布抢班计划"}
            >
              {isSavingPlan ? "保存中…" : editingPlan ? "保存修改" : "发布计划"}
            </Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function PlanResults({ plan, data }: { plan: ManagerGrabPlanItem; data: GrabData }) {
  const [shopIds, setShopIds] = useState<string[]>([]);
  const [offset, setOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { shops, cells, events } = useMemo(
    () => ({
      shops: Array.from(
        new Map(plan.cells.map((c) => [c.shopId, { id: c.shopId, name: c.shopName }])).values(),
      ),
      cells: new Map(plan.cells.map((c) => [c.date + c.slot + c.shopId, c])),
      events: [...plan.events].sort((a, b) => b.id - a.id),
    }),
    [plan],
  );
  const days = listDateRangeYmd(plan.startDate, plan.endDate, 31);
  const dates = days.slice(offset, offset + 7);
  const eventDay = events.length ? formatBeijingDateTime(events[0].createdAt).slice(0, 10) : "";
  const closed = plan.closed || data.selectedPlanMeta?.status.phase === "ended";
  return (
    <>
      <section className="pd-card pd-grab-rounds" aria-label="抢班进度">
        {plan.rounds.map((round, index) => {
          const ended = parseBeijingDateTimeMs(round.closes) <= data.nowMs;
          const active = !closed && !ended && plan.currentRound === index + 1;
          const waiting = parseBeijingDateTimeMs(round.opens) > data.nowMs;
          return (
            <div key={index} data-active={active}>
              <h3>
                <b>0{index + 1}</b>第 {index + 1} 轮
              </h3>
              <div>
                <div className="pd-ops-between">
                  <span>
                    {shortDay(round.opens)}
                    {round.opens.slice(0, 10) !== round.closes.slice(0, 10) && " – " + shortDay(round.closes)}
                  </span>
                  <span>
                    {ended
                      ? "已结束"
                      : plan.closed
                        ? "已关闭"
                        : active
                          ? "进行中 · " + round.closes.slice(11, 16) + " 截止"
                          : waiting
                            ? "待开放"
                            : "同步中"}
                  </span>
                </div>
                <strong>
                  {round.opens.slice(11, 16)}—{round.closes.slice(11, 16)}
                </strong>
                <div>
                  每人最多 <b>{round.quota}</b> 班
                </div>
              </div>
            </div>
          );
        })}
      </section>
      <section className="pd-panel pd-grab-results">
        <div className="pd-ops-between mb-2">
          <div>
            <h3>抢班结果</h3>
            <small>
              {dates[0]?.slice(0, 4)}年{shortDay(dates[0])}–{shortDay(dates[dates.length - 1])}
            </small>
          </div>
          {days.length > 7 && (
            <div className="pd-toolbar">
              <button className="pd-ops-link" disabled={!offset} onClick={() => setOffset(offset - 7)}>
                上周
              </button>
              <button
                className="pd-ops-link"
                disabled={offset + 7 >= days.length}
                onClick={() => setOffset(offset + 7)}
              >
                下周
              </button>
            </div>
          )}
          <div className="pd-toolbar">
            <small className="pd-grab-key">
              <i />
              已抢
              <img alt="" width="16" src={icons + "grab-add.svg"} />
              {closed ? "未抢" : "待抢"}
            </small>
            <ShopMultiSelect shops={shops} value={shopIds} onChange={setShopIds} />
          </div>
        </div>
        <WeekScheduleGrid
          shops={shops.filter((shop) => !shopIds.length || shopIds.includes(shop.id))}
          dates={dates}
          today={getBeijingTodayYmd(data.nowMs)}
          renderSummary={(id) => {
            const scoped = plan.cells.filter((c) => c.shopId === id && dates.includes(c.date));
            const used = scoped.reduce((total, c) => total + c.used, 0);
            const remaining = scoped.reduce((total, c) => total + (c.shopActive ? c.remaining : 0), 0);
            return (
              <small className="ml-auto">
                已抢 {used} 班 · {closed ? "未抢" : "待抢"} {remaining} 班
              </small>
            );
          }}
          renderCell={(id, date, slot) => {
            const cell = cells.get(date + slot + id);
            if (!cell || !cell.capacity) return "—";
            if (!cell.assignees.length && !cell.shopActive) return <small>停用</small>;
            if (!cell.assignees.length && !cell.remaining) return <small>已占用</small>;
            if (!cell.assignees.length)
              return (
                <img
                  alt={closed ? "未抢" : "待抢"}
                  width="20"
                  className="mx-auto"
                  src={icons + "grab-add.svg"}
                />
              );
            return cell.assignees.map((a) => (
              <span className="pd-grab-name" key={a.employeeId} title={"第 " + a.roundNumber + " 轮"}>
                {a.employeeName}
              </span>
            ));
          }}
        />
      </section>
      <section className="pd-panel">
        <div className="pd-ops-between mb-3">
          <h3>抢班动态</h3>
          <small>{eventDay && shortDay(eventDay)}</small>
        </div>
        {!events.length && <small>暂无抢班动态</small>}
        {(expanded ? events : events.slice(0, 3)).map((event, index) => {
          const day = formatBeijingDateTime(event.createdAt).slice(0, 10);
          return (
            <div key={event.id} className="pd-grab-event">
              <time>
                {day !== eventDay && shortDay(day) + " "}
                {formatBeijingHHmm(event.createdAt)}
              </time>
              <strong>{event.actorName}</strong>
              <span>{actions[event.action]}</span>
              {event.date && shortDay(event.date)}
              {event.shopIds?.map((id) => (
                <span key={id}>
                  <img alt="" width="16" src={icons + "shop.svg"} />
                  {data.shopNameMap.get(id) ?? id}
                </span>
              ))}
              {event.slot && <b>{SHIFT_META[event.slot].label}</b>}
              {event.reason && <small>{event.reason}</small>}
              {!index && <small className="ml-auto">最新</small>}
            </div>
          );
        })}
        {events.length > 3 && (
          <button className="pd-ops-link" onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起" : "查看全部动态"}
          </button>
        )}
      </section>
    </>
  );
}

export function EmployerGrabPlansPage() {
  const data = useEmployerGrabPlansData();
  const [listOpen, setListOpen] = useState(false);
  const plan = data.selectedPlan;
  return (
    <div className="pd-ops">
      <PageActions>
        {plan && (
          <Select value={plan.id} onValueChange={data.setSelectedPlanId}>
            <SelectTrigger className="w-[248px] max-w-full" aria-label="选择抢班计划">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data.plansWithStatus.map((item) => (
                <SelectItem key={item.plan.id} value={item.plan.id}>
                  {item.plan.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <button className="pd-ops-link ml-auto" disabled={!plan} onClick={() => setListOpen(true)}>
          查看全部计划
        </button>
        {data.canRefill ? (
          <Button variant="outline" onClick={data.openRefillPlanDialog}>
            补发空班
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={!plan || plan.closed || data.selectedPlanMeta?.status.phase === "ended"}
            onClick={() => data.setClosingPlan(plan)}
          >
            提前关闭计划
          </Button>
        )}
        <Button
          aria-label="新建抢班计划"
          disabled={data.isLoading || !data.activeShops.length}
          onClick={data.openCreatePlanDialog}
        >
          新建计划
        </Button>
      </PageActions>
      {data.isLoading ? (
        <div role="status">正在加载抢班计划…</div>
      ) : data.error ? (
        <div className="pd-panel" role="alert">
          {data.error.message}{" "}
          <button className="pd-ops-link" onClick={data.refetch}>
            重试
          </button>
        </div>
      ) : plan ? (
        <PlanResults key={plan.id + ":" + plan.startDate + ":" + plan.endDate} plan={plan} data={data} />
      ) : (
        <EmptyState
          title="尚未创建三轮抢班计划"
          description={!data.activeShops.length ? "请先启用门店。" : undefined}
        />
      )}
      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent className="pd-grab-drawer">
          <SheetTitle>全部计划</SheetTitle>
          <SheetDescription className="sr-only">查看计划或修改尚未开始的计划</SheetDescription>
          {data.plansWithStatus.map((item) => (
            <div key={item.plan.id} className="pd-ops-between px-6 py-3 border-b">
              <button
                className="text-left"
                onClick={() => {
                  data.setSelectedPlanId(item.plan.id);
                  setListOpen(false);
                }}
              >
                <strong>{item.plan.name}</strong>
                <p>
                  {item.plan.startDate} – {item.plan.endDate} · 已抢 {item.totalUsed} / {item.totalCapacity}
                </p>
              </button>
              <span>{item.status.managerBadgeLabel}</span>
              {item.canEdit && (
                <button
                  className="pd-ops-mini"
                  onClick={() => {
                    setListOpen(false);
                    data.openEditPlanDialog(item.plan);
                  }}
                >
                  编辑
                </button>
              )}
            </div>
          ))}
        </SheetContent>
      </Sheet>
      <PlanForm data={data} />
      <ConfirmActionDialog
        open={Boolean(data.closingPlan)}
        onOpenChange={(open) => !open && data.setClosingPlan(null)}
        title={`确认提前关闭抢班计划「${data.closingPlan?.name ?? ""}」？`}
        description="关闭后员工将立即无法在该计划下继续抢班（已成功锁定的排班仍保留）。此操作不可撤销，请填写关闭原因。"
        confirmLabel="确认关闭计划"
        destructive
        withReason
        reasonRequired
        maxReasonLength={500}
        reasonLabel="关闭原因（必填，1~500 字）"
        reasonPlaceholder="请输入提前关闭该抢班计划的原因..."
        onReasonChange={() => data.resetClosePlanIntent()}
        isSubmitting={data.isClosingPlan}
        onConfirm={data.handleConfirmClosePlan}
      />
    </div>
  );
}

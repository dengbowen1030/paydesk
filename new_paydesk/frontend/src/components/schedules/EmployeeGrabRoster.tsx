import { useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import type { EmployeeGrabCell, EmployeeGrabPlanItem, ShiftKey } from "@/api/types";
import { DayScheduleGrid, ScheduleRangeControls, WeekScheduleGrid } from "@/components/schedules/ScheduleGrid";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { useEmployeeGrabData } from "@/features/grab/useEmployeeGrabData";
import { SHIFT_META, addDaysYmd, getBeijingTodayYmd, getWeekMondayYmd, listDateRangeYmd } from "@/lib/format";
import "@/styles/employee-roster.css";
import "@/styles/employee-grab.css";

type GrabData = ReturnType<typeof useEmployeeGrabData>;
type Props = { data: GrabData; plan: EmployeeGrabPlanItem };

function indexPlan(cells: EmployeeGrabCell[]) {
  const shops = new Map<string, string>();
  const bySlot = new Map<string, Map<string, EmployeeGrabCell>>();
  const mySlots = new Set<string>();
  for (const cell of cells) {
    const key = cell.date + cell.slot;
    shops.set(cell.shopId, cell.shopName);
    if (cell.mine) mySlots.add(key);
    const group = bySlot.get(key) ?? new Map<string, EmployeeGrabCell>();
    group.set(cell.shopId, cell);
    bySlot.set(key, group);
  }
  return { shops: Array.from(shops, ([id, name]) => ({ id, name })), bySlot, mySlots };
}

export function EmployeeGrabRoster({ data, plan }: Props) {
  const [view, setView] = useState<"daily" | "week">("week");
  const [selectedDate, setSelectedDate] = useState(plan.startDate);
  const [shopFilter, setShopFilter] = useState("all");
  const { shops, bySlot, mySlots } = useMemo(() => indexPlan(plan.cells), [plan.cells]);
  const { runtimeStatus, isSubmitting, retryableError } = data;
  const selection = data.selection?.planId === plan.id ? data.selection : null;
  const selectedGroup = selection ? bySlot.get(selection.date + selection.slot) : undefined;
  const frozen = isSubmitting || Boolean(retryableError);
  const isOpen = runtimeStatus?.isOpen && !runtimeStatus.boundaryCrossed;
  const ended = runtimeStatus?.phase === "closed" || runtimeStatus?.phase === "ended";
  const noQuota = data.roundQuotaSummaries.some((r) => r.isCurrent && !r.remaining);
  const hasChargedShift = plan.myUsedByRound.some((used) => used > 0);
  const daily = view === "daily";
  const today = getBeijingTodayYmd(data.nowMs);
  const includesToday = today >= plan.startDate && today <= plan.endDate;
  const monday = getWeekMondayYmd(selectedDate);
  const sunday = addDaysYmd(monday, 6);
  const dates = listDateRangeYmd(monday, sunday, 7);
  const visibleShops = shops.filter((s) => shopFilter === "all" || s.id === shopFilter);

  function availability(cell: EmployeeGrabCell) {
    if (cell.mine) return "本人已抢";
    if (!cell.shopActive) return "已停用";
    if (cell.capacity <= 0) return "未开放";
    if (cell.remaining <= 0) return "已占用";
    if (!isOpen) return ended ? "已结束" : "待开抢";
    // A transferred seat also has mine=true. The server verifies the original charge on submit.
    if (noQuota && (!hasChargedShift || !mySlots.has(cell.date + cell.slot))) return "额度已满";
    return "可抢";
  }

  const hasVacancy = plan.cells.some((c) => c.shopActive && c.capacity > 0 && c.remaining > 0);
  const summary = new Map<string, { available: number; mine: number; offered: boolean }>();
  for (const cell of plan.cells) {
    if (cell.date < monday || cell.date > sunday) continue;
    const count = summary.get(cell.shopId) ?? { available: 0, mine: 0, offered: false };
    if (cell.shopActive && cell.capacity > 0) count.offered = true;
    if (cell.mine) count.mine++;
    if (availability(cell) === "可抢") count.available++;
    summary.set(cell.shopId, count);
  }
  const staleSelection =
    isOpen &&
    !frozen &&
    selection?.shopIds.some((id) => {
      const cell = selectedGroup?.get(id);
      return !cell || availability(cell) !== "可抢";
    });

  function navigate(date: string, nextView = view) {
    if (frozen) return;
    const next = date || (includesToday ? today : plan.startDate);
    if (
      selection &&
      (nextView === "daily"
        ? selection.date !== next
        : getWeekMondayYmd(selection.date) !== getWeekMondayYmd(next))
    )
      data.clearSelection();
    setSelectedDate(next);
    setView(nextView);
  }

  function renderCell(shopId: string, date: string, slot: ShiftKey) {
    const cell = bySlot.get(date + slot)?.get(shopId);
    if (!cell)
      return (
        <span className="pd-empty-slot" aria-hidden="true">
          —
        </span>
      );
    const status = availability(cell);
    const available = status === "可抢";
    const selected = Boolean(
      selection?.date === date && selection.slot === slot && selection.shopIds.includes(shopId),
    );
    const label = !available ? status : selected ? "已选" : noQuota ? "加店" : "可抢";
    return (
      <div className="pd-slot">
        <button
          type="button"
          className="pd-grab-cell"
          data-mine={cell.mine}
          aria-label={[cell.shopName, date, SHIFT_META[slot].label, label].join(" ")}
          aria-pressed={selected && available}
          disabled={frozen || !available}
          onClick={() => data.toggleShopSelection(date, slot, cell)}
        >
          {available && (selected ? <Check size={15} /> : <Plus size={15} />)}
          {label}
        </button>
      </div>
    );
  }

  return (
    <div className="pd-roster pd-employee-roster pd-grab-roster">
      <ScheduleRangeControls
        daily={daily}
        selectedDate={selectedDate}
        mondayYmd={monday}
        sundayYmd={sunday}
        minDate={plan.startDate}
        maxDate={plan.endDate}
        disabled={frozen}
        resetLabel={includesToday ? undefined : daily ? "首日" : "首周"}
        setSelectedDate={navigate}
        setViewMode={(mode) => navigate(selection?.date ?? selectedDate, mode)}
      >
        <Select value={shopFilter} onValueChange={setShopFilter} disabled={frozen}>
          <SelectTrigger aria-label="筛选抢班门店">
            <SelectValue placeholder="全部门店" />
          </SelectTrigger>
          <SelectContent className="pd-employee-select-content">
            <SelectItem value="all">全部门店</SelectItem>
            {shops.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ScheduleRangeControls>

      <section className="pd-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="pd-type-section-title">{daily ? "当日抢班" : "本周抢班"}</h2>
          <div className="pd-roster-legend">
            <span>本人已抢</span>
            <span>{isOpen && noQuota ? "加店" : "可抢"}</span>北京时间
          </div>
        </div>
        {!visibleShops.length ? (
          <p className="pd-type-secondary">本计划暂无门店班次</p>
        ) : daily ? (
          <DayScheduleGrid shops={visibleShops} date={selectedDate} renderCell={renderCell} />
        ) : (
          <WeekScheduleGrid
            key={monday + ":" + shopFilter}
            shops={visibleShops}
            dates={dates}
            today={today}
            initialShopId={
              visibleShops.find((s) => summary.get(s.id)?.available)?.id ??
              visibleShops.find((s) => summary.get(s.id)?.mine)?.id ??
              visibleShops.find((s) => summary.get(s.id)?.offered)?.id
            }
            renderCell={renderCell}
            isDateDisabled={(day) => frozen || day < plan.startDate || day > plan.endDate}
            onDate={(day) => navigate(day, "daily")}
            renderSummary={(id) => {
              const counts = summary.get(id);
              if (!counts) return null;
              return (
                <small className="ml-auto">
                  {[
                    counts.mine ? "已抢 " + counts.mine + " 班" : "",
                    isOpen ? (noQuota ? "可申请加店 " : "可抢 ") + counts.available + " 班" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              );
            }}
          />
        )}

        <section className="pd-grab-selection" aria-label="选择门店与提交">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {selection ? (
                <>
                  <h3 className="pd-type-label pd-numeric">
                    {selection.date} · {SHIFT_META[selection.slot].label} {SHIFT_META[selection.slot].timeRange}
                  </h3>
                  <p className="pd-type-secondary break-all" aria-live="polite">
                    已选 {selection.shopIds.length} 家门店 · {data.selectedShopNames.join("、")}
                  </p>
                </>
              ) : (
                <p className="pd-type-secondary">
                  {runtimeStatus?.boundaryCrossed
                    ? "正在同步最新轮次，请稍候。"
                    : ended
                      ? "本计划已结束。"
                      : !isOpen
                        ? "尚未开抢，请留意下一轮开放时间。"
                        : !hasVacancy
                          ? "本计划暂无空班。"
                          : noQuota
                            ? "本轮额度已用完，可查看已抢班次能否加选门店。"
                            : "点击「可抢」选择门店，同一天同一班次可以多选。"}
                </p>
              )}
            </div>
            <div className="pd-grab-submit">
              {selection && !frozen && (
                <Button variant="ghost" onClick={data.clearSelection}>
                  清空选择
                </Button>
              )}
              <Button
                className="pd-primary min-w-[111px]"
                disabled={!selection || !isOpen || frozen || staleSelection}
                onClick={() => void data.submitClaim()}
              >
                {isSubmitting ? "提交中…" : "提交抢班"}
              </Button>
            </div>
          </div>
          {selection && selectedGroup && (
            <div className="pd-grab-options">
              {Array.from(selectedGroup.values(), (cell) => {
                const checked = selection.shopIds.includes(cell.shopId);
                const status = availability(cell);
                return (
                  <label key={cell.shopId}>
                    <Checkbox
                      aria-label={"选择 " + cell.shopName}
                      checked={checked || cell.mine}
                      disabled={frozen || status !== "可抢"}
                      onCheckedChange={() => data.toggleShopSelection(cell.date, cell.slot, cell)}
                    />
                    <span>{cell.shopName}</span>
                    {status !== "可抢" && <small>{status}</small>}
                  </label>
                );
              })}
            </div>
          )}
          {staleSelection && (
            <p role="alert" className="text-amber-900">
              所选班次余位或额度已变化，请清空后重新选择。
            </p>
          )}
          {noQuota && selection && !staleSelection && isOpen && (
            <p className="pd-type-secondary">
              本轮额度已用完。只有原班次仍占用你的抢班额度时才能加店，提交时系统会再次核对。
            </p>
          )}
          {selection && !isOpen && !frozen && <p role="status">当前轮次已结束，请重新确认开放时间。</p>}
          {retryableError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              <span>发送结果待确认：{retryableError}。重试会复用原请求，不重复扣额。</span>
              <Button onClick={() => void data.submitClaim()} disabled={isSubmitting}>
                重试本次抢班
              </Button>
            </div>
          )}
          <p className="pd-type-secondary">
            每轮额度单独计算，门店余位三轮共用。同日同班抢多家店只扣 1
            班，保留原抢班名额时加店不再扣额。任一门店已满，本次提交全部不生效。
          </p>
        </section>
      </section>
    </div>
  );
}

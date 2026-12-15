import { useMemo, useState } from "react";
import type { PublicScheduleItem } from "@/api/m55";
import type { EmployeeScheduleItem, ShiftKey } from "@/api/types";
import { ScheduleLockBadges, ShopCheckinList } from "@/components/shared/ShopCheckinBadges";
import { DayScheduleGrid, ScheduleRangeControls, WeekScheduleGrid } from "@/components/schedules/ScheduleGrid";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { useEmployeeSchedulesData } from "@/features/schedules/useEmployeeSchedulesData";
import { SHIFT_META, formatYmdWithWeekday } from "@/lib/format";
import "@/styles/employee-roster.css";

type Data = ReturnType<typeof useEmployeeSchedulesData>;
type Entry = { mine: true; shift: EmployeeScheduleItem } | { mine: false; shift: PublicScheduleItem };

interface Props {
  data: Data;
  userId?: string;
  setSelectedDate: (date: string) => void;
}

type RosterData = Pick<
  Data,
  "shops" | "shopFilter" | "weekItems" | "publicItems" | "selectedDate" | "weekDates"
>;

function buildRoster(data: RosterData, userId: string | undefined, daily: boolean) {
  const { shops, shopFilter, weekItems, publicItems, selectedDate, weekDates } = data;
  // Public entries never supply attendance or lock information, even for the current employee.
  const personalIds = new Set(weekItems.map((item) => item.id));
  const entries: Entry[] = [];
  for (const shift of weekItems) {
    if (shift.employeeId === userId) entries.push({ mine: true, shift });
  }
  for (const shift of publicItems) {
    if (shift.employeeId !== userId && !personalIds.has(shift.id)) entries.push({ mine: false, shift });
  }

  const names = new Map(
    shops
      .filter((shop) => shop.status === "active" || shop.id === shopFilter)
      .map((shop) => [shop.id, shop.name]),
  );
  const cells = new Map<string, Entry[]>();
  const counts = new Map<string, number>();
  const visible = entries.filter(
    ({ shift }) =>
      (daily ? shift.date === selectedDate : weekDates.includes(shift.date)) &&
      (shopFilter === "all" || shift.shopIds.includes(shopFilter)),
  );
  for (const entry of visible) {
    const { shopIds, shopNames, date, slot } = entry.shift;
    shopIds.forEach((shopId, index) => {
      if (shopFilter !== "all" && shopFilter !== shopId) return;
      // A historical shop may no longer appear in the active directory.
      if (!names.has(shopId)) names.set(shopId, shopNames[index] || "历史门店");
      const key = [shopId, date, slot].join(":");
      const list = cells.get(key) ?? [];
      list.push(entry);
      cells.set(key, list);
      if (entry.mine) counts.set(shopId, (counts.get(shopId) ?? 0) + 1);
    });
  }

  const visibleShops = Array.from(names, ([id, name]) => ({ id, name })).filter(
    ({ id }) => shopFilter === "all" || id === shopFilter,
  );
  const preferred =
    visible.find((entry) => entry.mine && entry.shift.date === selectedDate) ??
    visible.find((entry) => entry.mine);
  return { visible, preferred, visibleShops, names, cells, counts };
}

export function EmployeeRoster({ data, userId, setSelectedDate }: Props) {
  const [view, setView] = useState<"week" | "daily">(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "daily" : "week",
  );
  const daily = view === "daily";
  const { selectedDate, shopFilter, weekDates, shops, weekItems, publicItems } = data;
  const roster = useMemo(
    () => buildRoster({ shops, shopFilter, weekItems, publicItems, selectedDate, weekDates }, userId, daily),
    [userId, daily, selectedDate, shopFilter, weekDates, shops, weekItems, publicItems],
  );
  const [selectedId, setSelectedId] = useState<string>();
  const selected = roster.visible.find(({ shift }) => shift.id === selectedId) ?? roster.preferred;
  const selectedShift = selected?.mine ? selected.shift : undefined;
  const selectedPublicShift = selected?.mine === false ? selected.shift : undefined;

  function navigate(date: string) {
    setSelectedId(undefined);
    setSelectedDate(date);
  }

  function renderCell(shopId: string, date: string, slot: ShiftKey) {
    const items = roster.cells.get([shopId, date, slot].join(":"));
    if (!items?.length)
      return (
        <span className="pd-empty-slot" aria-hidden="true">
          —
        </span>
      );
    return (
      <div className="pd-slot">
        {items.map(({ shift, mine }) => (
          <button
            type="button"
            key={shift.id}
            className="pd-assignee"
            data-mine={mine}
            aria-pressed={selected?.shift.id === shift.id}
            aria-label={
              [roster.names.get(shopId), date, SHIFT_META[slot].label, shift.employeeName].join(" ") +
              (mine ? "（我的班次）" : "")
            }
            onClick={() => setSelectedId(shift.id)}
          >
            {shift.employeeName}
            {mine && shift.isHistorical && " · 历史"}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="pd-roster pd-employee-roster">
      <ScheduleRangeControls
        daily={daily}
        selectedDate={selectedDate}
        mondayYmd={data.mondayYmd}
        sundayYmd={data.sundayYmd}
        setSelectedDate={navigate}
        setViewMode={setView}
      >
        <Select
          value={shopFilter}
          onValueChange={(value) => {
            setSelectedId(undefined);
            data.setShopFilter(value);
          }}
        >
          <SelectTrigger aria-label="筛选负责门店">
            <SelectValue placeholder="全部门店" />
          </SelectTrigger>
          <SelectContent className="pd-employee-select-content">
            <SelectItem value="all">全部门店</SelectItem>
            {shops.map((shop) => (
              <SelectItem key={shop.id} value={shop.id}>
                {shop.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => data.openHistoryDrawer(selectedShift?.date ?? selectedDate)}>
          变更记录
        </Button>
      </ScheduleRangeControls>
      <section className="pd-card space-y-3 p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="pd-type-section-title">{daily ? "当日排班" : "本周排班"}</h2>
            <p className="mt-1 text-xs text-[color:var(--pd-muted)]">
              {data.publicError
                ? "公开状态不可用"
                : data.isLoadingPublic
                  ? "正在读取公开状态…"
                  : data.published
                    ? "本周已公开"
                    : "本周尚未公开，当前只显示我的排班。"}
            </p>
          </div>
          <div className="pd-roster-legend">
            <span>我的班次</span>
            <span>同事班次</span>
            北京时间
          </div>
        </div>
        {(data.weekError || data.publicError || data.shopsError) && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            <span>
              {data.weekError
                ? "本人排班加载失败"
                : data.publicError
                  ? "公开排班加载失败，当前仅显示已读取的本人排班"
                  : "门店列表加载失败，当前仅显示排班中的门店"}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void data.refetch()}>
              重新加载
            </Button>
          </div>
        )}

        {data.isLoadingWeek ? (
          <Skeleton className="h-[340px] w-full" />
        ) : (
          <>
            {daily ? (
              <DayScheduleGrid shops={roster.visibleShops} date={selectedDate} renderCell={renderCell} />
            ) : (
              <WeekScheduleGrid
                key={data.mondayYmd + ":" + shopFilter}
                shops={roster.visibleShops}
                dates={weekDates}
                today={data.todayYmd}
                initialShopId={roster.preferred?.shift.shopIds.find(
                  (id) => shopFilter === "all" || shopFilter === id,
                )}
                renderCell={renderCell}
                renderSummary={(id) => roster.counts.has(id) && <small>我的 {roster.counts.get(id)} 班</small>}
                onDate={(day) => {
                  navigate(day);
                  setView("daily");
                }}
              />
            )}
            {!roster.visible.length && !data.isLoadingPublic && !data.weekError && !data.publicError && (
              <p className="pd-type-body py-3 text-center text-[color:var(--pd-muted)]">
                {daily ? "当天暂无排班" : "本周暂无排班"}
              </p>
            )}
            {selectedPublicShift && (
              <div className="rounded-lg bg-[#f7f6f8] px-[14px] py-3 text-sm">
                <strong className="pd-type-label pd-numeric">
                  {selectedPublicShift.employeeName} · {selectedPublicShift.date} ·{" "}
                  {SHIFT_META[selectedPublicShift.slot].label}
                </strong>
                <p className="pd-type-secondary pd-numeric mt-1">
                  {selectedPublicShift.shopNames.join("、")} · {SHIFT_META[selectedPublicShift.slot].timeRange}
                </p>
              </div>
            )}
            {selectedShift && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#f7f6f8] px-[14px] py-3">
                <div className="space-y-1">
                  <h3 className="pd-type-label pd-numeric">
                    {formatYmdWithWeekday(selectedShift.date)} · {SHIFT_META[selectedShift.slot].label}{" "}
                    {SHIFT_META[selectedShift.slot].timeRange}
                  </h3>
                  <ShopCheckinList
                    shopCheckins={selectedShift.shopCheckins}
                    shopIds={selectedShift.shopIds}
                    shopNames={selectedShift.shopNames}
                    isHistorical={selectedShift.isHistorical}
                  />
                </div>
                <ScheduleLockBadges
                  workStarted={selectedShift.workStarted}
                  isHistorical={selectedShift.isHistorical}
                  status={selectedShift.status}
                  viewerRole="employee"
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

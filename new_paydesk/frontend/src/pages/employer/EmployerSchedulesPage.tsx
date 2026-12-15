import { useState } from "react";
import { History, Plus } from "lucide-react";
import type { ManagerScheduleItem, ShiftKey } from "@/api/types";
import { DayScheduleGrid, ScheduleRangeControls, WeekScheduleGrid } from "@/components/schedules/ScheduleGrid";
import { ShopMultiSelect } from "@/components/employer/WeekScheduleGrid";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { PublishWeekButton } from "@/components/schedules/PublishWeekButton";
import { EmptyState } from "@/components/shared/EmptyState";
import { MoneyText } from "@/components/shared/MoneyText";
import { ScheduleLockBadges, ShopCheckinList } from "@/components/shared/ShopCheckinBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { sumCents } from "@/features/finance/shared";
import { useEmployerSchedulesData } from "@/features/schedules/useEmployerSchedulesData";
import { SHIFT_META, formatBeijingDateTime, formatYmdWithWeekday } from "@/lib/format";
import "@/styles/employer-ops.css";

const icons = import.meta.env.BASE_URL + "figma/employer-ops/";
type Data = ReturnType<typeof useEmployerSchedulesData>;

function renderManagerWageInfo(item: ManagerScheduleItem) {
  if (item.isHistorical) {
    const amounts = Object.values(item.historyWages ?? {}).filter(
      (value): value is number => typeof value === "number" && Number.isSafeInteger(value),
    );
    let calculated = item.wageDisplay?.amountCents ?? null;
    try {
      if (amounts.length) calculated = sumCents(amounts);
    } catch {
      calculated = null;
    }
    return (
      <div className="space-y-1 text-xs">
        <div className="flex flex-wrap gap-1.5">
          <span className="text-slate-500">历史计算值：</span>
          <MoneyText cents={calculated} signed />
        </div>
        <p className="text-slate-500">完成、公布和付款状态未知</p>
        {Boolean(item.historicalIncompleteCount || item.historicalFutureCount) && (
          <p className="tabular-nums text-amber-700">
            不完整输入 {item.historicalIncompleteCount ?? 0} · 未来 {item.historicalFutureCount ?? 0}
          </p>
        )}
      </div>
    );
  }
  if (item.wageDisplay) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-400">班次工资：</span>
        <MoneyText cents={item.wageDisplay.amountCents} signed />
        {item.wageDisplay.stale && (
          <Badge variant="rose" className="px-1.5 py-0 text-[10px]">
            待重算 (stale)
          </Badge>
        )}
      </div>
    );
  }

  return null;
}

function CellEditor({ data }: { data: Data }) {
  const { cell, isSaving, retry, conflict } = data;
  const [keyword, setKeyword] = useState("");
  const [reason, setReason] = useState("");
  if (!cell) return null;
  const { previous, cancel, date, slot, shopName } = cell;
  const people = data.employees.filter(
    (person) =>
      person.id !== previous?.employeeId && person.name.toLowerCase().includes(keyword.trim().toLowerCase()),
  );
  const locked = Boolean(retry || isSaving || conflict);
  const published = data.publication.data?.published;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) data.openCell(null);
      }}
    >
      <DialogContent className="pd-ops-dialog pd-cell-editor" hideCloseButton={Boolean(retry || isSaving)}>
        <DialogTitle>
          {cancel ? "取消" + previous?.employeeName + "的班次？" : previous ? "更换员工" : "添加员工"}
        </DialogTitle>
        <DialogDescription className={cancel ? "" : "sr-only"}>
          {shopName} · {date} · {SHIFT_META[slot].label}
          {cancel && (
            <span className="block mt-1">
              {published === undefined
                ? "按实际公开状态发送通知"
                : published
                  ? "取消后通知" + previous?.employeeName
                  : "本周未公开，仅保存，不发送通知"}
            </span>
          )}
        </DialogDescription>
        {cancel ? (
          <>
            <Label htmlFor="cell-reason">取消原因</Label>
            <Textarea
              id="cell-reason"
              required
              maxLength={500}
              disabled={locked}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="请输入 1–500 字取消原因"
            />
            {!retry && !conflict && (
              <Button disabled={isSaving || !reason.trim()} onClick={() => void data.submit(null, reason)}>
                {isSaving ? "提交中…" : published ? "确认取消并通知" : "确认取消"}
              </Button>
            )}
          </>
        ) : (
          <>
            <label className="pd-cell-search">
              <img src={import.meta.env.BASE_URL + "figma/employer-admin/search.svg"} alt="" />
              <input
                type="search"
                placeholder="搜索员工姓名"
                aria-label="搜索员工姓名"
                disabled={locked}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </label>
            <div className="pd-cell-people">
              {people.map((person) => (
                <button key={person.id} disabled={locked} onClick={() => void data.submit(person.id)}>
                  {person.name}
                </button>
              ))}
              {!people.length && <p className="pd-muted">暂无匹配的可选员工</p>}
            </div>
          </>
        )}
        {data.error && (
          <p role="alert" className="text-rose-700">
            {data.error}
          </p>
        )}
        {retry && (
          <Button disabled={isSaving} onClick={() => void data.submit(retry.employeeId, retry.reason)}>
            {isSaving ? "确认中…" : "重试本次操作"}
          </Button>
        )}
        {conflict && (
          <Button variant="outline" onClick={() => data.openCell(null)}>
            返回查看最新排班
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Assignee({
  data,
  item,
  shopId,
  shopName,
  readOnly,
  multiple,
}: {
  data: Data;
  item: ManagerScheduleItem;
  shopId: string;
  shopName: string;
  readOnly: boolean;
  multiple: boolean;
}) {
  const [open, setOpen] = useState(false);
  const choose = (cancel: boolean) => {
    setOpen(false);
    data.openCell({ shopId, shopName, date: item.date, slot: item.slot, previous: item, cancel });
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="pd-assignee" data-today={item.date === data.todayYmd}>
          {item.employeeName}
          {item.isHistorical && " · 历史"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="pd-cell-actions">
        {readOnly ? (
          <>
            <ScheduleLockBadges
              workStarted={item.workStarted}
              isHistorical={item.isHistorical}
              status={item.status}
              viewerRole="manager"
            />
            <ShopCheckinList
              shopCheckins={item.shopCheckins}
              shopIds={item.shopIds}
              shopNames={item.shopNames}
              isHistorical={item.isHistorical}
            />
            {renderManagerWageInfo(item)}
            <span>该班次只读</span>
          </>
        ) : (
          <>
            {multiple ? (
              <p>该班次有多名员工，请先取消多余排班</p>
            ) : (
              <button onClick={() => choose(false)}>
                <img src={icons + "change.svg"} alt="" />
                换人
              </button>
            )}
            <button onClick={() => choose(true)}>
              <img src={icons + "cancel.svg"} alt="" />
              取消班次
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function RangeControl({ data }: { data: Data }) {
  return (
    <ScheduleRangeControls
      daily={data.daily}
      selectedDate={data.selectedDate}
      mondayYmd={data.mondayYmd}
      sundayYmd={data.sundayYmd}
      setSelectedDate={data.setSelectedDate}
      setViewMode={data.setViewMode}
    >
      <Select value={data.employeeFilter} onValueChange={data.setEmployeeFilter}>
        <SelectTrigger aria-label="按员工筛选">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="all">全部员工</SelectItem>
            {data.employees.map((person) => (
              <SelectItem key={person.id} value={person.id}>
                {person.name}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Button variant="outline" onClick={data.openHistoryDrawer}>
        查看历史
      </Button>
    </ScheduleRangeControls>
  );
}

export function EmployerSchedulesPage() {
  const data = useEmployerSchedulesData();
  const { daily, selectedDate, visibleShops, publication, history } = data;
  // Include all owners even when the employee filter hides part of a legacy collision.
  const conflicts = Array.from(data.bySlot.values()).flatMap((items) => {
    const active = items.filter((item) => item.status === "active" && !item.isHistorical);
    if (active.length < 2) return [];
    return data.allShops.flatMap((shop) => {
      const owners = active.filter((item) => item.shopIds.includes(shop.id));
      if (owners.length < 2) return [];
      const { date, slot } = owners[0];
      return [{ date, slot, shop, names: owners.map((item) => item.employeeName).join("、") }];
    });
  });
  const renderCell = (shopId: string, date: string, slot: ShiftKey) => {
    const shop = visibleShops.find((s) => s.id === shopId);
    if (!shop) return null;
    const items = (data.bySlot.get(date + ":" + slot) ?? []).filter((item) => item.shopIds.includes(shopId));
    const active = items.filter((item) => item.status === "active" && !item.isHistorical);
    const visible = items.filter(
      (item) => data.employeeFilter === "all" || item.employeeId === data.employeeFilter,
    );
    if (!visible.length && items.length) return <span aria-label="已被其他员工占用">—</span>;
    return (
      <div className="pd-slot">
        {visible.map((item) => (
          <Assignee
            key={item.id}
            data={data}
            shopId={shopId}
            shopName={shop.name}
            item={item}
            readOnly={item.workStarted || item.status !== "active" || item.version == null || item.isHistorical}
            multiple={active.length > 1}
          />
        ))}
        {!items.length && shop.status === "active" && (
          <button
            className="pd-slot-add"
            aria-label={shop.name + " " + date + " " + SHIFT_META[slot].label + " 添加员工"}
            onClick={() => data.openCell({ shopId, shopName: shop.name, date, slot })}
          >
            <Plus size={14} strokeWidth={4} />
          </button>
        )}
      </div>
    );
  };
  const range = (day: string) => Number(day.slice(5, 7)) + "月" + Number(day.slice(8)) + "日";
  return (
    <div className="pd-ops pd-roster">
      <RangeControl data={data} />
      {!!conflicts.length && (
        <details className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <summary className="cursor-pointer">
            {daily ? "当天" : "本周"}有 {conflicts.length} 个门店班次安排了多人，查看名单
          </summary>
          <p className="my-2">原排班均已保留。未开工的班次可以逐人取消，其他门店不受影响。</p>
          {conflicts.map(({ date, slot, shop, names }) => (
            <button
              key={date + slot + shop.id}
              className="block py-1 text-left underline underline-offset-4"
              onClick={() => {
                data.setShopIds([shop.id]);
                data.setEmployeeFilter("all");
                data.setSelectedDate(date);
                data.setViewMode("daily");
              }}
            >
              {date} · {shop.name} · {SHIFT_META[slot].label} · {names}
            </button>
          ))}
        </details>
      )}
      <section className="pd-panel">
        <div className="pd-ops-between pd-roster-heading">
          <div>
            <h2>{daily ? "当日排班" : "本周排班"}</h2>
            <small>
              {daily
                ? formatYmdWithWeekday(selectedDate)
                : data.mondayYmd.slice(0, 4) +
                  "年" +
                  range(data.mondayYmd) +
                  "–" +
                  (data.mondayYmd.slice(0, 4) !== data.sundayYmd.slice(0, 4)
                    ? data.sundayYmd.slice(0, 4) + "年"
                    : "") +
                  range(data.sundayYmd)}
            </small>
          </div>
          <ShopMultiSelect shops={data.allShops} value={data.shopIds} onChange={data.setShopIds} />
        </div>
        {data.loadError ? (
          <ErrorNotice error={data.loadError} retry={() => void data.reload()} />
        ) : data.isLoading ? (
          <Skeleton className="h-64" />
        ) : !visibleShops.length ? (
          <EmptyState title="暂无可查看的门店" description="请检查门店范围或营业状态。" />
        ) : daily ? (
          <>
            <DayScheduleGrid shops={visibleShops} date={selectedDate} renderCell={renderCell} />
            {Array.from(data.bySlot.values())
              .flat()
              .filter(
                (item) =>
                  item.shopIds.some((id) => visibleShops.some((shop) => shop.id === id)) &&
                  (data.employeeFilter === "all" || item.employeeId === data.employeeFilter),
              )
              .map((item) => (
                <div className="pd-roster-checkin" key={item.id}>
                  <strong>
                    {item.employeeName} · {SHIFT_META[item.slot].label}
                  </strong>
                  <ScheduleLockBadges
                    workStarted={item.workStarted}
                    isHistorical={item.isHistorical}
                    status={item.status}
                    viewerRole="manager"
                  />
                  <ShopCheckinList
                    shopCheckins={item.shopCheckins}
                    shopIds={item.shopIds}
                    shopNames={item.shopNames}
                    isHistorical={item.isHistorical}
                  />
                  {renderManagerWageInfo(item)}
                </div>
              ))}
          </>
        ) : (
          <WeekScheduleGrid
            shops={visibleShops}
            dates={data.weekDates}
            today={data.todayYmd}
            renderCell={renderCell}
            onDate={(day) => {
              data.setSelectedDate(day);
              data.setViewMode("daily");
            }}
          />
        )}
        <div className="pd-ops-between pd-roster-publication">
          <span>
            {publication.isError
              ? "公开状态不可用"
              : !publication.data
                ? "正在读取公开状态…"
                : publication.data.published
                  ? "本周已公开"
                  : "本周未公开"}
          </span>
          <PublishWeekButton monday={data.mondayYmd} compact />
        </div>
      </section>
      {data.cell && <CellEditor data={data} />}
      {/* 全店排班变更历史抽屉 */}
      <Sheet open={data.historyOpen} onOpenChange={data.setHistoryOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-4 w-4" />
              全店排班变更历史
            </SheetTitle>
            <SheetDescription>
              按日期查看全店所有排班新建、修改、取消及员工退转/换班前后快照留痕
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mgr-history-date">选择排班日期</Label>
              <Input
                id="mgr-history-date"
                type="date"
                value={data.historyDate}
                onChange={(e) => data.setHistoryDate(e.target.value)}
                className="min-h-[44px] tabular-nums"
              />
            </div>

            {history.error ? (
              <ErrorNotice error={history.error} retry={() => void history.refetch()} />
            ) : history.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : (history.data?.items ?? []).length === 0 ? (
              <EmptyState
                title="该日期暂无排班变更记录"
                description="切换日期可查看其他排班日的完整变更流水。"
                className="py-8"
              />
            ) : (
              <div className="space-y-3">
                {(history.data?.items ?? []).map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {{ create: "新建", cancel: "取消", update: "修改" }[h.action]}
                        </Badge>
                        <span className="font-semibold text-slate-900">{h.actorName}</span>
                      </div>
                      <span className="text-slate-500 tabular-nums">{formatBeijingDateTime(h.createdAt)}</span>
                    </div>

                    {h.reason && <div className="text-slate-600">原因：{h.reason}</div>}

                    <div className="grid gap-2 rounded-md border border-slate-200 bg-white p-2.5 sm:grid-cols-2">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-400">变更前</div>
                        {h.before ? (
                          <div className="text-slate-700 tabular-nums">
                            {h.before.employeeName} · {h.before.date} {SHIFT_META[h.before.slot].label}（
                            {h.before.shopNames.join("、") || "无门店"}）
                          </div>
                        ) : (
                          <div className="text-slate-400">新建排班</div>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div className="font-semibold text-emerald-700">变更后</div>
                        <div className="font-medium text-slate-900 tabular-nums">
                          {h.after.employeeName} · {h.after.date} {SHIFT_META[h.after.slot].label}（
                          {h.after.shopNames.join("、") || "已取消清空"} ·{" "}
                          {h.after.status === "cancelled" ? "已取消" : "有效"}）
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

import * as React from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  WeekTimeline,
  type TimelineItem,
} from "@/components/schedules/WeekTimeline";
import { useEmployeeGrabData } from "@/features/grab/useEmployeeGrabData";
import {
  SHIFT_META,
  SHIFT_ORDER,
  addDaysYmd,
  getBeijingTodayYmd,
  getWeekMondayYmd,
  listDateRangeYmd,
  formatGrabRoundTime,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export function EmployeeGrabPage() {
  const data = useEmployeeGrabData();
  const [weekAnchor, setWeekAnchor] = React.useState<string | null>(null);
  const [groupKey, setGroupKey] = React.useState<string | null>(null);
  const [menuDate, setMenuDate] = React.useState<string | null>(null);
  const plan = data.activePlan;
  React.useEffect(() => {
    setWeekAnchor(null);
    setGroupKey(null);
    setMenuDate(null);
  }, [plan?.id]);
  const monday = getWeekMondayYmd(
    weekAnchor ?? plan?.startDate ?? getBeijingTodayYmd(),
  );
  const sunday = addDaysYmd(monday, 6);
  const dates = listDateRangeYmd(monday, sunday, 7);
  const group = data.shiftGroups.find((g) => g.key === groupKey);
  const isOpen = Boolean(
    data.runtimeStatus?.isOpen && !data.runtimeStatus.boundaryCrossed,
  );
  const frozen = data.isSubmitting || Boolean(data.retryableError);
  const chooseGroup = (key: string) => {
    if (frozen) return;
    if (key !== groupKey) data.clearSelection();
    setGroupKey(key);
    setMenuDate(null);
  };
  const timelineItems: TimelineItem[] = data.shiftGroups.map((g) => {
    const available = g.cells.filter(
      (c) => c.shopActive && c.remaining > 0 && !c.mine,
    ).length;
    const mine = g.cells.some((c) => c.mine);
    return {
      id: g.key,
      date: g.date,
      slot: g.slot,
      title: `${SHIFT_META[g.slot].label} · ${mine ? "本人已抢" : `${available} 店可抢`}`,
      subtitle: mine
        ? g.cells
            .filter((c) => c.mine)
            .map((c) => c.shopName)
            .join("、")
        : g.cells.some((c) => c.used > 0)
          ? "已有同事占位"
          : "暂无占位",
      mine,
      unavailable: !available || !isOpen,
    };
  });
  if (data.isLoading)
    return (
      <div className="pd-scheduling-page space-y-5">
        <h1 className="pd-page-title">三轮抢班中心</h1>
        <Skeleton className="h-52 rounded-[18px]" />
        <Skeleton className="h-80 rounded-[18px]" />
      </div>
    );
  if (data.isError)
    return (
      <div className="pd-scheduling-page pd-card space-y-4 p-8 text-center">
        <h1 className="pd-page-title">三轮抢班中心</h1>
        <p role="alert">
          {data.error instanceof Error
            ? data.error.message
            : "加载抢班计划失败"}
        </p>
        <Button onClick={() => void data.refetch()}>重新加载</Button>
      </div>
    );
  if (!plan)
    return (
      <div className="pd-scheduling-page space-y-5">
        <h1 className="pd-page-title">三轮抢班中心</h1>
        <EmptyState
          title="当前暂无抢班计划"
          description="店长发布计划后，可在这里查看开放轮次和门店余位。"
        />
      </div>
    );
  return (
    <div className="pd-scheduling-page pd-grab-page space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="pd-page-title">三轮抢班中心</h1>
        <Button variant="ghost" size="sm" onClick={() => void data.refetch()}>
          <RefreshCw className="size-3.5" />
          刷新
        </Button>
      </div>
      <section className="pd-card space-y-[18px] px-[22px] py-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="pd-type-card-title">
              {plan.name}
            </h2>
            <p className="pd-type-secondary pd-numeric">
              {plan.startDate} – {plan.endDate} · 开放时间以北京时间为准
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={data.runtimeStatus?.badgeVariant ?? "slate"}>
              {data.runtimeStatus?.employeeBadgeLabel}
            </Badge>
            {data.runtimeStatus?.countdownText && (
              <div className="pd-grab-countdown">
                <img
                  src={`${import.meta.env.BASE_URL}figma/schedules/timer.svg`}
                  alt=""
                />
                <span className="pd-type-metric">
                  {data.runtimeStatus.countdownText}
                </span>
                <span className="pd-type-secondary">
                  {isOpen ? "后截止" : "后开抢"}
                </span>
              </div>
            )}
          </div>
        </div>
        {data.plans.length > 1 && (
          <Select
            value={plan.id}
            onValueChange={data.handleSelectPlan}
            disabled={frozen}
          >
            <SelectTrigger aria-label="选择抢班计划" className="max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="pd-employee-select-content">
              {data.plans.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {data.roundQuotaSummaries.map((r) => (
            <div
              key={r.roundNumber}
              className={cn(
                "pd-grab-round rounded-[11px] border border-[#e7dfed]",
                r.isCurrent ? "border-[#e0d1f3] bg-[#f2eafd]" : "bg-[#f7f6f8]",
              )}
            >
              <div className="pd-grab-round-heading">
                <h3 className="pd-type-label">
                  第 {r.roundNumber} 轮
                </h3>
                <span className="pd-type-secondary pd-numeric">
                  {formatGrabRoundTime(r.opens)} –{" "}
                  {formatGrabRoundTime(r.closes)}
                </span>
              </div>
              <div className="pd-grab-round-quota">
                <strong className="pd-type-metric">
                  剩余 {r.remaining} 班
                </strong>
                <span className="pd-type-secondary pd-numeric whitespace-nowrap">
                  已抢 {r.used} / 限额 {r.quota}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="pd-card space-y-3 px-[22px] py-[14px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="pd-type-section-title">可抢班次</h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label="上一周"
              disabled={frozen}
              onClick={() => setWeekAnchor(addDaysYmd(monday, -7))}
            >
              ‹
            </Button>
            <span className="pd-type-secondary pd-numeric">
              {monday} – {sunday}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="下一周"
              disabled={frozen}
              onClick={() => setWeekAnchor(addDaysYmd(monday, 7))}
            >
              ›
            </Button>
          </div>
          <div className="pd-grab-legend pd-type-secondary pd-numeric">
            <span>□ 同事已占</span>
            <span>▣ 本人已抢</span>
            <span>北京时间 06:00 至次日06:00</span>
          </div>
        </div>
        <WeekTimeline
          compact
          dates={dates}
          today={getBeijingTodayYmd()}
          items={timelineItems}
          selectedId={groupKey ?? undefined}
          onSelect={(item) => chooseGroup(item.id)}
          dateAction={(date) => {
            const hasAvailable =
              isOpen &&
              data.shiftGroups.some(
                (g) =>
                  g.date === date &&
                  g.cells.some(
                    (c) => c.shopActive && c.remaining > 0 && !c.mine,
                  ),
              );
            return (
              <Popover
                open={menuDate === date}
                onOpenChange={(open) => setMenuDate(open ? date : null)}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${date} 选择班次`}
                    disabled={!hasAvailable || frozen}
                    className="flex size-7 shrink-0 items-center justify-center rounded bg-white text-lg text-[#6423c6] disabled:bg-transparent disabled:text-[#b4a6bd]"
                  >
                    +
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="pd-grab-shift-popover w-[286px] max-w-[calc(100vw-32px)] space-y-2 rounded-lg border-[#e7dfed] p-3"
                >
                  <h3 className="pd-type-label pd-numeric">
                    {date} · 选择班次
                  </h3>
                  {SHIFT_ORDER.map((slot) => {
                    const target = data.shiftGroups.find(
                      (g) => g.date === date && g.slot === slot,
                    );
                    const available =
                      target?.cells.filter(
                        (c) => c.shopActive && c.remaining > 0 && !c.mine,
                      ).length ?? 0;
                    return (
                      <button
                        type="button"
                        key={slot}
                        disabled={!available || !isOpen}
                        onClick={() => target && chooseGroup(target.key)}
                        className="flex min-h-12 w-full items-center justify-between gap-2 rounded-md bg-[#f2eafd] px-2 py-1.5 text-left text-[#6423c6] disabled:bg-[#f7f6f8] disabled:text-[color:var(--pd-muted)]"
                      >
                        <span>
                          <strong className="pd-type-shift block">
                            {SHIFT_META[slot].label}
                          </strong>
                          <span className="pd-type-secondary pd-numeric">
                            {SHIFT_META[slot].timeRange}
                          </span>
                        </span>
                        <span className="pd-type-secondary">
                          {available
                            ? `${available} 家门店可抢`
                            : "未开放或已满"}
                        </span>
                      </button>
                    );
                  })}
                </PopoverContent>
              </Popover>
            );
          }}
        />
      </section>
      <section
        className="pd-card pd-grab-selection space-y-3 px-[22px] py-4"
        aria-label="选择门店与提交"
      >
        {group && (
          <h2 className="pd-type-section-title pd-numeric">
            {group.date} · {SHIFT_META[group.slot].label}{" "}
            {SHIFT_META[group.slot].timeRange}
          </h2>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          {group ? (
            <div className="flex flex-wrap gap-[10px]">
              {group.cells.map((cell) => {
                const checked = Boolean(
                  data.selection?.date === group.date &&
                    data.selection.slot === group.slot &&
                    data.selection.shopIds.includes(cell.shopId),
                );
                const unavailable =
                  cell.mine ||
                  !cell.shopActive ||
                  cell.remaining <= 0 ||
                  cell.capacity <= 0 ||
                  !isOpen;
                return (
                  <label
                    key={cell.shopId}
                    className={cn(
                      "flex min-h-[46px] w-full cursor-pointer items-center gap-[9px] rounded-lg border px-[10px] py-2 sm:w-[248px]",
                      checked
                        ? "border-[#7c2ee6] bg-[#f2eafd]"
                        : cell.mine
                          ? "border-[#b6dec7] bg-[#e9f6ee]"
                          : "border-[#e7dfed]",
                      unavailable &&
                        !cell.mine &&
                        "cursor-default bg-[#f7f6f8] text-[color:var(--pd-muted)]",
                    )}
                  >
                    <Checkbox
                      aria-label={`选择 ${cell.shopName}`}
                      checked={checked || cell.mine}
                      disabled={unavailable || frozen}
                      onCheckedChange={() =>
                        data.toggleShopSelection(group.date, group.slot, cell)
                      }
                    />
                    <span className="min-w-0">
                      <strong className="pd-type-label block truncate">
                        {cell.shopName}
                      </strong>
                      <span className="pd-type-secondary pd-numeric block">
                        {cell.mine
                          ? "本人已抢"
                          : !cell.shopActive
                            ? "门店已停用"
                            : `余 ${cell.remaining} 位${cell.used ? " · 已有同事占位" : ""}`}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div>
              <h2 className="pd-type-label">
                选择时间轴上的班次
              </h2>
              <p className="pd-type-secondary mt-1">
                选中班次后，可查看各门店余位并勾选。
              </p>
            </div>
          )}
          <div className="pd-grab-submit">
            <div className="pd-type-secondary pd-numeric max-w-xs">
              {data.selection?.shopIds.length
                ? `已选 ${data.selection.shopIds.length} 家门店：${data.selectedShopNames.join("、")}`
                : group
                  ? "可勾选同日同班的多家门店。"
                  : ""}
            </div>
            <Button
              className="pd-primary min-w-[111px]"
              disabled={
                !data.selection?.shopIds.length ||
                !isOpen ||
                data.isSubmitting ||
                Boolean(data.retryableError)
              }
              onClick={() => void data.submitClaim()}
            >
              {data.isSubmitting ? "提交中…" : "提交抢班"}
            </Button>
          </div>
        </div>
        {data.retryableError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
          >
            <span>
              发送结果待确认：{data.retryableError}
              。重试会复用原请求，不重复扣额。
            </span>
            <Button
              onClick={() => void data.submitClaim()}
              disabled={data.isSubmitting}
            >
              重试本次抢班
            </Button>
          </div>
        )}
        {!isOpen && (
          <p className="pd-type-secondary">
            {data.runtimeStatus?.boundaryCrossed
              ? "正在同步最新轮次，请稍候。"
              : "当前不在开放时段，请等待下一轮或查看其他计划。"}
          </p>
        )}
        <p className="pd-type-secondary">
          三轮个人额度分别计算，不结转；门店余位跨轮共用。同日同班首次成功扣 1
          班，保有有效计费席位时追加门店不重复扣额。任一门店满员，整笔提交不生效。
        </p>
      </section>
    </div>
  );
}

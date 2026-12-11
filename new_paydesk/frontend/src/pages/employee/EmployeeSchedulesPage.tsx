import * as React from "react";
import {
  WeekTimeline,
  type TimelineItem,
} from "@/components/schedules/WeekTimeline";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  Plus,
  Repeat,
  X,
} from "lucide-react";
import type { ShiftChangeKind, ShiftChangeStatus } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  ScheduleLockBadges,
  ShiftChangeKindBadge,
  ShiftChangeStatusBadge,
  ShopCheckinList,
} from "@/components/shared/ShopCheckinBadges";
import { useEmployeeShiftChangesData } from "@/features/exchanges/useEmployeeShiftChangesData";
import { useEmployeeSchedulesData } from "@/features/schedules/useEmployeeSchedulesData";
import {
  SHIFT_META,
  formatBeijingDateTime,
  formatYmdWithWeekday,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const EVENT_ACTION_LABELS: Record<string, string> = {
  create: "发起申请",
  cancel: "撤回申请",
  accept: "接收方同意",
  reject: "接收方拒绝",
  invalid: "复核自动失效",
  applied: "排班交接完成",
};

export function EmployeeSchedulesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab =
    searchParams.get("tab") === "changes" ? "changes" : "schedules";

  const schedulesData = useEmployeeSchedulesData();
  const changesData = useEmployeeShiftChangesData();
  const [selectedShiftId, setSelectedShiftId] = React.useState<string | null>(
    null,
  );
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const selectedShift = selectedShiftId
    ? schedulesData.weekItems.find((s) => s.id === selectedShiftId)
    : schedulesData.weekItems[0];
  const selectedPublicShift =
    selectedShiftId && !selectedShift
      ? schedulesData.publicItems.find((s) => s.id === selectedShiftId)
      : undefined;
  React.useEffect(
    () => setSelectedShiftId(null),
    [schedulesData.mondayYmd, schedulesData.shopFilter],
  );
  const detailItem = changesData.allItems.find((item) => item.id === detailId);
  const timelineItems: TimelineItem[] = React.useMemo(() => {
    const mine = new Set(schedulesData.weekItems.map((s) => s.id));
    return [
      ...schedulesData.publicItems
        .filter((s) => !mine.has(s.id) && s.employeeId !== changesData.user?.id)
        .map((s) => ({
          id: s.id,
          date: s.date,
          slot: s.slot,
          title: `${s.employeeName} · ${SHIFT_META[s.slot].label}`,
          subtitle: `${s.shopNames.join("、")} · ${SHIFT_META[s.slot].timeRange}`,
        })),
      ...schedulesData.weekItems.map((s) => ({
        id: s.id,
        date: s.date,
        slot: s.slot,
        title: `我的班次 · ${SHIFT_META[s.slot].label}`,
        subtitle: `${s.shopNames.join("、")} · ${SHIFT_META[s.slot].timeRange}`,
        mine: true,
      })),
    ];
  }, [
    schedulesData.weekItems,
    schedulesData.publicItems,
    changesData.user?.id,
  ]);
  const viewDetail = (id: string) => {
    setDetailId(id);
    if (!changesData.expandedIds[id]) changesData.toggleExpanded(id);
  };

  const handleTabChange = (nextTab: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === "changes") {
      next.set("tab", "changes");
    } else {
      next.delete("tab");
    }
    setSearchParams(next, { replace: true });
  };

  const renderShiftChangeCard = (
    item: (typeof changesData.allItems)[number],
    highlightPendingForMe = false,
  ) => {
    const isExpanded = Boolean(changesData.expandedIds[item.id]);
    const isRecipientPending =
      item.status === "pending" && item.recipientId === changesData.user?.id;
    const isApplicantPending =
      item.status === "pending" && item.applicantId === changesData.user?.id;

    const sourceShopNames = item.shopIds.map((sid) => {
      const idx = item.source.shopIds.indexOf(sid);
      return idx >= 0 ? (item.source.shopNames[idx] ?? sid) : sid;
    });

    const targetShopNames = item.target
      ? item.targetShopIds.map((sid) => {
          const idx = item.target!.shopIds.indexOf(sid);
          return idx >= 0 ? (item.target!.shopNames[idx] ?? sid) : sid;
        })
      : [];

    return (
      <Card
        key={item.id}
        className={cn(
          highlightPendingForMe && "border-amber-300 bg-amber-50/20",
        )}
      >
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <ShiftChangeKindBadge kind={item.kind} />
              <ShiftChangeStatusBadge status={item.status} />
              <span className="text-xs font-medium text-slate-800">
                {item.applicantName}
                {item.recipientName
                  ? ` → ${item.recipientName}`
                  : "（自助退班）"}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span>v{item.version}</span>
              <span>·</span>
              <span>{formatBeijingDateTime(item.createdAt)}</span>
            </div>
          </div>

          {item.staleReason && (
            <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>原排班变动预警：{item.staleReason}</span>
            </div>
          )}

          <div className="grid gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-slate-500">原班次（退出 / 转出门店）</div>
              <div className="font-semibold text-slate-900 tabular-nums">
                {item.source.date} · {SHIFT_META[item.source.slot].label}
              </div>
              <div className="text-slate-700">
                门店：{sourceShopNames.join("、") || "—"}
              </div>
            </div>

            {item.kind === "swap" && item.target && (
              <div className="space-y-1">
                <div className="text-slate-500">对方交换班次（转出门店）</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {item.target.date} · {SHIFT_META[item.target.slot].label}
                </div>
                <div className="text-slate-700">
                  门店：{targetShopNames.join("、") || "—"}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1 text-xs">
            <div className="text-slate-600">
              <span className="text-slate-400">发起原因：</span>
              {item.reason}
            </div>
            {item.responseReason && (
              <div
                className={cn(
                  item.status === "invalid" || item.status === "rejected"
                    ? "text-rose-700 font-medium"
                    : "text-slate-600",
                )}
              >
                <span className="text-slate-400 font-normal">处理说明：</span>
                {item.responseReason}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-[40px] px-2 text-xs text-slate-600"
              onClick={() => changesData.toggleExpanded(item.id)}
            >
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              流转时间线（
              <span className="tabular-nums">{item.events.length}</span>）
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {isRecipientPending && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="touch"
                    className="sm:h-9 sm:min-h-0"
                    onClick={() => (
                      setDetailId(null),
                      changesData.setRespondTarget({ mode: "reject", item })
                    )}
                  >
                    拒绝
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="touch"
                    className="pd-primary sm:h-9 sm:min-h-0"
                    onClick={() => (
                      setDetailId(null),
                      changesData.setRespondTarget({ mode: "accept", item })
                    )}
                  >
                    {item.kind === "swap" ? "同意换班" : "同意接班"}
                  </Button>
                </>
              )}

              {isApplicantPending && (
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  className="sm:h-9 sm:min-h-0"
                  onClick={() => (
                    setDetailId(null),
                    changesData.setRespondTarget({ mode: "cancel", item })
                  )}
                >
                  撤回申请
                </Button>
              )}
            </div>
          </div>

          {isExpanded && item.events.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
              {item.events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {ev.actorName} ·{" "}
                      {EVENT_ACTION_LABELS[ev.action] ?? ev.action}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {formatBeijingDateTime(ev.createdAt)}
                    </span>
                  </div>
                  {ev.reason && (
                    <div className="text-slate-600">{ev.reason}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="pd-scheduling-page pd-schedules-page space-y-5">
      <h1 className="pd-page-title">排班与调班</h1>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="grid h-[42px] w-[288px] grid-cols-2 rounded-[11px] bg-[#f4f1f6]">
          <TabsTrigger value="schedules" className="min-h-[34px] gap-1.5">
            周排班
          </TabsTrigger>
          <TabsTrigger value="changes" className="min-h-[34px] gap-1.5">
            调班申请
            {changesData.pendingForMeItems.length > 0 && (
              <Badge variant="amber" className="ml-1 px-1.5 py-0 tabular-nums">
                {changesData.pendingForMeItems.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* 面板一：我的排班 */}
        <TabsContent value="schedules" className="pt-0">
          <section className="pd-card space-y-3 p-4 sm:px-[22px] sm:py-[22px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={schedulesData.goThisWeek}
                  className="bg-[#f2eafd] text-[#6423c6]"
                >
                  本周
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="上一周"
                  onClick={schedulesData.goPrevWeek}
                >
                  <span className="rotate-180">
                    <img
                      src={`${import.meta.env.BASE_URL}figma/schedules/chevron.svg`}
                      alt=""
                    />
                  </span>
                </Button>
                <label className="pd-schedule-week-control pd-type-secondary pd-numeric relative flex min-h-10 items-center gap-2 rounded-[10px] border border-[#e7dfed] px-3 py-2">
                  <img
                    src={`${import.meta.env.BASE_URL}figma/schedules/calendar.svg`}
                    alt=""
                  />
                  <span>
                    {schedulesData.mondayYmd.slice(0, 4)}年{Number(schedulesData.mondayYmd.slice(5, 7))}月{Number(schedulesData.mondayYmd.slice(8))}日 – {schedulesData.mondayYmd.slice(0, 4) !== schedulesData.sundayYmd.slice(0, 4) ? `${schedulesData.sundayYmd.slice(0, 4)}年` : ""}{Number(schedulesData.sundayYmd.slice(5, 7))}月{Number(schedulesData.sundayYmd.slice(8))}日
                  </span>
                  <input
                    aria-label="选择排班日期"
                    type="date"
                    className="absolute inset-0 cursor-pointer opacity-0"
                    value={schedulesData.mondayYmd}
                    onClick={(event) => {
                      try { event.currentTarget.showPicker?.(); } catch { /* Native date editing remains available. */ }
                    }}
                    onChange={(e) =>
                      e.target.value &&
                      schedulesData.setAnchorDate(e.target.value)
                    }
                  />
                </label>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="下一周"
                  onClick={schedulesData.goNextWeek}
                >
                  <img
                    src={`${import.meta.env.BASE_URL}figma/schedules/chevron.svg`}
                    alt=""
                  />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={schedulesData.shopFilter}
                  onValueChange={schedulesData.setShopFilter}
                >
                  <SelectTrigger aria-label="筛选负责门店" className="w-44">
                    <SelectValue placeholder="全部门店" />
                  </SelectTrigger>
                  <SelectContent className="pd-employee-select-content">
                    <SelectItem value="all">全部门店</SelectItem>
                    {schedulesData.shops.map((shop) => (
                      <SelectItem key={shop.id} value={shop.id}>
                        {shop.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  onClick={() =>
                    schedulesData.openHistoryDrawer(
                      selectedShift?.date ?? schedulesData.mondayYmd,
                    )
                  }
                >
                  变更记录
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="pd-type-section-title">公共周排班</h2>
              <div className="pd-grab-legend pd-type-secondary pd-numeric">
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#e9f6ee]" />
                  我的班次
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#f2eafd]" />
                  同事班次
                </span>
                <span>北京时间 · 06:00 至次日 06:00</span>
              </div>
            </div>
            {(schedulesData.weekError || schedulesData.publicError) && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <span>
                  {schedulesData.weekError
                    ? "本人排班加载失败"
                    : "公开排班加载失败，当前仅显示已读取的本人排班"}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void schedulesData.refetch()}
                >
                  重新加载
                </Button>
              </div>
            )}
            {!schedulesData.published &&
              !schedulesData.isLoadingPublic &&
              !schedulesData.publicError && (
                <p className="pd-type-secondary">
                  本周尚未公开，当前只显示我的排班。
                </p>
              )}
            {schedulesData.isLoadingWeek ? (
              <Skeleton className="h-[420px] w-full" />
            ) : (
              <>
                <WeekTimeline
                  dates={schedulesData.weekDates}
                  today={schedulesData.todayYmd}
                  items={timelineItems}
                  selectedId={selectedShiftId ?? selectedShift?.id}
                  onSelect={(item) => setSelectedShiftId(item.id)}
                />
                {timelineItems.length === 0 && (
                  <p className="pd-type-body py-3 text-center text-[color:var(--pd-muted)]">
                    本周暂无排班
                  </p>
                )}
                {selectedPublicShift && (
                  <div className="rounded-lg bg-[#f7f6f8] px-[14px] py-3 text-sm">
                    <strong className="pd-type-label pd-numeric">
                      {selectedPublicShift.employeeName} ·{" "}
                      {selectedPublicShift.date} ·{" "}
                      {SHIFT_META[selectedPublicShift.slot].label}
                    </strong>
                    <p className="pd-type-secondary pd-numeric mt-1">
                      {selectedPublicShift.shopNames.join("、")} ·{" "}
                      {SHIFT_META[selectedPublicShift.slot].timeRange}
                    </p>
                  </div>
                )}
                {selectedShift && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#f7f6f8] px-[14px] py-3">
                    <div className="space-y-1">
                      <h3 className="pd-type-label pd-numeric">
                        {formatYmdWithWeekday(selectedShift.date)} ·{" "}
                        {SHIFT_META[selectedShift.slot].label}{" "}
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
        </TabsContent>

        {/* 面板二：退 / 转 / 换班 */}
        <TabsContent
          value="changes"
          className="pd-card space-y-3 px-[22px] py-[22px]"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <div className="sm:w-36">
                <Select
                  value={changesData.statusFilter}
                  onValueChange={(v) =>
                    changesData.setStatusFilter(v as "all" | ShiftChangeStatus)
                  }
                >
                  <SelectTrigger
                    aria-label="按申请状态筛选"
                    className="min-h-[44px] sm:h-9 sm:min-h-0"
                  >
                    <SelectValue placeholder="全部状态" />
                  </SelectTrigger>
                  <SelectContent className="pd-employee-select-content">
                    <SelectItem value="all">全部状态</SelectItem>
                    <SelectItem value="pending">待确认</SelectItem>
                    <SelectItem value="completed">已完成</SelectItem>
                    <SelectItem value="rejected">已拒绝</SelectItem>
                    <SelectItem value="cancelled">已撤回</SelectItem>
                    <SelectItem value="invalid">已失效</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:w-36">
                <Select
                  value={changesData.kindFilter}
                  onValueChange={(v) =>
                    changesData.setKindFilter(v as "all" | ShiftChangeKind)
                  }
                >
                  <SelectTrigger
                    aria-label="按类型筛选"
                    className="min-h-[44px] sm:h-9 sm:min-h-0"
                  >
                    <SelectValue placeholder="全部类型" />
                  </SelectTrigger>
                  <SelectContent className="pd-employee-select-content">
                    <SelectItem value="all">全部类型</SelectItem>
                    <SelectItem value="withdraw">退班</SelectItem>
                    <SelectItem value="transfer">转班</SelectItem>
                    <SelectItem value="swap">换班</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button
              type="button"
              variant="default"
              size="touch"
              className="pd-primary sm:h-9 sm:min-h-0"
              disabled={changesData.myEligibleShifts.length === 0}
              onClick={() => changesData.openCreateDialog()}
            >
              <Plus className="h-4 w-4" />
              发起调班申请
            </Button>
          </div>

          {/* 确认时返回 200 status=invalid 的醒目友好提示 */}
          {changesData.invalidNotice && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-lg border border-rose-300 bg-rose-50 p-4"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-rose-900">
                    该申请已自动失效，未改动任何排班
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">
                    {changesData.invalidNotice.message}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={changesData.clearInvalidNotice}
                aria-label="关闭失效提示"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          {changesData.isLoading ? (
            <Skeleton className="h-56 w-full rounded-xl" />
          ) : changesData.allItems.length === 0 ? (
            <EmptyState
              icon={<Repeat className="h-5 w-5" />}
              title="暂无调班申请"
              description="可在开班前发起退班、转班或换班申请。"
            />
          ) : (
            <div className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="pd-shift-changes-table w-full min-w-[680px] text-left text-[13px] text-[#493953]">
                  <thead className="h-9 bg-[#f7f6f8] text-xs font-normal text-[#83718e]">
                    <tr>
                      {[
                        "申请人／接收人",
                        "类型",
                        "班次",
                        "门店",
                        "状态",
                        "操作",
                      ].map((label) => (
                        <th key={label} className="px-3 font-normal">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {[
                    { label: "待我确认", items: changesData.pendingForMeItems },
                    {
                      label: "待对方确认",
                      items: changesData.allItems.filter(
                        (item) =>
                          item.status === "pending" &&
                          item.applicantId === changesData.user?.id,
                      ),
                    },
                    {
                      label: "已处理",
                      items: changesData.allItems.filter(
                        (item) => item.status !== "pending",
                      ),
                    },
                  ].map((group) => (
                    <tbody
                      key={group.label}
                      className="border-b border-[#e7dfed] last:border-0"
                    >
                      <tr>
                        <th
                          colSpan={6}
                          className="px-3 pb-2 pt-4 text-sm text-[#200936]"
                        >
                          {group.label}
                          <span className="ml-2 rounded bg-[#f4f1f6] px-2 py-0.5 text-xs font-normal">
                            {group.items.length}
                          </span>
                        </th>
                      </tr>
                      {group.items.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-3 py-3 text-xs text-[#83718e]"
                          >
                            暂无记录
                          </td>
                        </tr>
                      )}
                      {group.items.map((item) => (
                        <tr key={item.id} className="h-11 hover:bg-[#f2eafd]">
                          <td className="px-3">
                            <div className="flex items-center gap-2">
                              <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[#f2eafd] text-[11px] font-bold text-[#6423c6]">
                                {item.applicantId === changesData.user?.id
                                  ? "我"
                                  : item.applicantName.slice(0, 1)}
                              </span>
                              <span>
                                {item.applicantId === changesData.user?.id
                                  ? "我"
                                  : item.applicantName}
                                {item.recipientName
                                  ? ` → ${item.recipientId === changesData.user?.id ? "我" : item.recipientName}`
                                  : ""}
                              </span>
                            </div>
                          </td>
                          <td className="px-3">
                            {
                              {
                                withdraw: "退班",
                                transfer: "转班",
                                swap: "换班",
                              }[item.kind]
                            }
                          </td>
                          <td className="px-3">
                            {item.source.date.slice(5).replace("-", "/")} ·{" "}
                            {SHIFT_META[item.source.slot].label}
                          </td>
                          <td className="max-w-[220px] px-3">
                            {item.shopIds
                              .map(
                                (id) =>
                                  item.source.shopNames[
                                    item.source.shopIds.indexOf(id)
                                  ] ?? id,
                              )
                              .join("、")}
                          </td>
                          <td className="px-3">
                            <ShiftChangeStatusBadge status={item.status} />
                          </td>
                          <td className="px-3">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 min-h-0 rounded-md bg-[#f2eafd] px-2 text-xs text-[#6423c6]"
                              onClick={() => viewDetail(item.id)}
                            >
                              {item.status === "pending" &&
                              item.recipientId === changesData.user?.id
                                ? "处理"
                                : item.status === "pending"
                                  ? "撤回／详情"
                                  : "查看"}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(detailItem)}
        onOpenChange={(open) => !open && setDetailId(null)}
      >
        <DialogContent className="pd-employee-schedule-dialog max-h-[90vh] overflow-y-auto rounded-[18px] sm:max-w-[570px]">
          <DialogHeader>
            <DialogTitle>调班申请详情</DialogTitle>
            <DialogDescription>
              查看申请信息、处理原因和流转记录。
            </DialogDescription>
          </DialogHeader>
          {detailItem &&
            renderShiftChangeCard(
              detailItem,
              detailItem.recipientId === changesData.user?.id,
            )}
        </DialogContent>
      </Dialog>

      {/* 排班变更历史抽屉 */}
      <Sheet
        open={schedulesData.historyOpen}
        onOpenChange={schedulesData.setHistoryOpen}
      >
        <SheetContent
          side="right"
          className="pd-employee-history-sheet w-full sm:max-w-lg overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-4 w-4" />
              我的排班变更历史
            </SheetTitle>
            <SheetDescription>
              按日期查询涉及您本人的排班创建、调整、取消及调班记录
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="emp-history-date">选择排班日期</Label>
              <Input
                id="emp-history-date"
                type="date"
                value={schedulesData.historyDate}
                onChange={(e) => schedulesData.setHistoryDate(e.target.value)}
                className="min-h-[44px] tabular-nums"
              />
            </div>

            {schedulesData.isLoadingHistory ? (
              <div className="space-y-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : schedulesData.historyItems.length === 0 ? (
              <EmptyState
                title="所选日期无变更记录"
                description="该日期未查询到涉及您本人的排班变动流水。"
                className="py-8"
              />
            ) : (
              <div className="space-y-3">
                {schedulesData.historyItems.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline">{h.action}</Badge>
                      <span className="text-slate-500 tabular-nums">
                        {formatBeijingDateTime(h.createdAt)}
                      </span>
                    </div>
                    <div className="text-slate-700">
                      操作人：<span className="font-medium">{h.actorName}</span>
                      {h.reason ? ` · 原因：${h.reason}` : ""}
                    </div>
                    <div className="grid gap-2 rounded border border-slate-200 bg-white p-2.5">
                      <div>
                        <span className="text-slate-400">变更前：</span>
                        {h.before
                          ? `${h.before.date} ${SHIFT_META[h.before.slot].label}（${h.before.shopNames.join("、") || "空"}）`
                          : "新建前无记录"}
                      </div>
                      <div>
                        <span className="text-slate-400">变更后：</span>
                        <span className="font-medium text-slate-900">
                          {h.after.date} {SHIFT_META[h.after.slot].label}（
                          {h.after.shopNames.join("、") || "已取消清空"} ·{" "}
                          {h.after.status}）
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* 发起退 / 转 / 换班弹窗 */}
      <Dialog
        open={changesData.createOpen}
        onOpenChange={changesData.handleCreateOpenChange}
      >
        <DialogContent className="pd-employee-schedule-dialog max-h-[90vh] overflow-y-auto rounded-[18px] border-[#e7dfed] sm:max-w-[570px]">
          <DialogHeader>
            <DialogTitle>发起退 / 转 / 换班申请</DialogTitle>
            <DialogDescription>
              仅开班前且未锁定的本人排班可发起操作；退班即时生效，转班与换班由对方同事确认后更新排班。
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={changesData.handleRequestSubmit}
            className="space-y-4"
          >
            {/* 1. 操作类型 */}
            <div className="space-y-1.5">
              <Label>操作类型</Label>
              <div className="pd-change-kind-tabs grid grid-cols-3 gap-1">
                {(
                  [
                    { value: "withdraw", label: "退班（即时）" },
                    { value: "transfer", label: "转班给同事" },
                    { value: "swap", label: "与同事换班" },
                  ] as const
                ).map((opt) => (
                  <Button
                    key={opt.value}
                    type="button"
                    size="touch"
                    variant={
                      changesData.kind === opt.value ? "default" : "outline"
                    }
                    className="px-2 text-xs"
                    aria-pressed={changesData.kind === opt.value}
                    disabled={changesData.isCreating}
                    onClick={() => changesData.setKind(opt.value)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* 2. 选择本人原排班 */}
            <div className="space-y-1.5">
              <Label>选择本人排班</Label>
              <Select
                value={changesData.sourceId}
                onValueChange={changesData.setSourceId}
                disabled={changesData.isCreating}
              >
                <SelectTrigger
                  aria-label="选择本人排班"
                  className="min-h-[44px]"
                >
                  <SelectValue placeholder="请选择本人未开班排班" />
                </SelectTrigger>
                <SelectContent className="pd-employee-select-content">
                  {changesData.myEligibleShifts.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.date} · {SHIFT_META[s.slot].label}（
                      {s.shopNames.join("、")}）
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* 3. 勾选要退出/转出的负责门店 */}
            {changesData.selectedSourceShift && (
              <div className="space-y-1.5">
                <Label>
                  勾选要
                  {changesData.kind === "withdraw" ? "退出的" : "转出的"}
                  负责门店（支持部分或全部）
                </Label>
                <div className="pd-change-shops grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                  {changesData.selectedSourceShift.shopIds.map((sid, idx) => {
                    const sname =
                      changesData.selectedSourceShift?.shopNames[idx] ?? sid;
                    const checked = changesData.selectedShopIds.includes(sid);
                    return (
                      <label
                        key={sid}
                        className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          disabled={changesData.isCreating}
                          onCheckedChange={() =>
                            changesData.toggleSourceShop(sid)
                          }
                        />
                        <span className="truncate font-medium text-slate-900">
                          {sname}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. 转班或换班：选择接收同事 */}
            {(changesData.kind === "transfer" ||
              changesData.kind === "swap") && (
              <div className="space-y-1.5">
                <Label>接收同事</Label>
                <Select
                  value={changesData.recipientId}
                  onValueChange={changesData.setRecipientId}
                  disabled={changesData.isCreating}
                >
                  <SelectTrigger
                    aria-label="选择接收同事"
                    className="min-h-[44px]"
                  >
                    <SelectValue placeholder="请选择在职同事" />
                  </SelectTrigger>
                  <SelectContent className="pd-employee-select-content">
                    {changesData.colleagues.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* 5. 换班专属：选择对方可换排班与要换出的门店 */}
            {changesData.kind === "swap" && changesData.recipientId && (
              <div className="pd-change-target space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="space-y-1.5">
                  <Label>对方可交换班次</Label>
                  {changesData.isLoadingColleagueShifts ? (
                    <Skeleton className="h-11 w-full" />
                  ) : changesData.colleagueEligibleShifts.length === 0 ? (
                    <p className="text-xs text-amber-700">
                      该同事当前没有未开班且可交换的有效排班。
                    </p>
                  ) : (
                    <Select
                      value={changesData.targetId}
                      onValueChange={changesData.setTargetId}
                      disabled={changesData.isCreating}
                    >
                      <SelectTrigger
                        aria-label="选择对方可交换班次"
                        className="min-h-[44px] bg-white"
                      >
                        <SelectValue placeholder="请选择对方可交换的班次" />
                      </SelectTrigger>
                      <SelectContent className="pd-employee-select-content">
                        {changesData.colleagueEligibleShifts.map((ts) => (
                          <SelectItem key={ts.id} value={ts.id}>
                            {ts.date} · {SHIFT_META[ts.slot].label}（
                            {ts.shopNames.join("、")}）
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {changesData.selectedTargetShift && (
                  <div className="space-y-1.5">
                    <Label>勾选对方要转出的门店</Label>
                    <div className="pd-change-shops grid gap-2 sm:grid-cols-2">
                      {changesData.selectedTargetShift.shopIds.map(
                        (sid, idx) => {
                          const sname =
                            changesData.selectedTargetShift?.shopNames[idx] ??
                            sid;
                          const checked =
                            changesData.targetShopIds.includes(sid);
                          return (
                            <label
                              key={sid}
                              className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm"
                            >
                              <Checkbox
                                checked={checked}
                                disabled={changesData.isCreating}
                                onCheckedChange={() =>
                                  changesData.toggleTargetShop(sid)
                                }
                              />
                              <span className="truncate font-medium text-slate-900">
                                {sname}
                              </span>
                            </label>
                          );
                        },
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 6. 原因必填 */}
            <div className="space-y-1.5">
              <Label htmlFor="shift-change-reason">
                申请原因（必填，1~500 字）
              </Label>
              <Textarea
                id="shift-change-reason"
                value={changesData.reason}
                onChange={(e) => changesData.setReason(e.target.value)}
                placeholder="请说明退班、转班或换班原因..."
                maxLength={500}
                disabled={changesData.isCreating}
                className="min-h-[76px]"
              />
            </div>

            {changesData.formError && (
              <p className="text-xs font-medium text-rose-600">
                {changesData.formError}
              </p>
            )}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={changesData.isCreating}
                onClick={() => changesData.handleCreateOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                size="touch"
                className="pd-primary"
                disabled={changesData.isCreating}
              >
                {changesData.isCreating && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {changesData.kind === "withdraw"
                  ? "下一步：确认退班"
                  : "提交申请"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 立即退班二次确认弹窗 */}
      <ConfirmActionDialog
        contentClassName="pd-employee-schedule-confirm pd-withdraw-confirm"
        open={changesData.withdrawConfirmOpen}
        onOpenChange={changesData.setWithdrawConfirmOpen}
        title="确认立即执行退班吗？"
        description={<>
          {changesData.selectedSourceShift && <p className="pd-change-summary">
            {formatYmdWithWeekday(changesData.selectedSourceShift.date)} · {SHIFT_META[changesData.selectedSourceShift.slot].label} {SHIFT_META[changesData.selectedSourceShift.slot].timeRange} · {changesData.selectedSourceShift.shopNames.filter((_, index) => changesData.selectedShopIds.includes(changesData.selectedSourceShift!.shopIds[index])).join("、")}
          </p>}
          <p className="pd-change-warning">确认后立即退出所选门店；抢班仍开放时，空出的名额可供他人抢班。若仍负责本班其他抢来的门店，该班已用额度不会退还；全部退出后退回原轮次，额度不结转到下一轮。</p>
          <p>退班原因 · {changesData.reason}</p>
        </>}
        confirmLabel="确认立即退班"
        destructive
        isSubmitting={changesData.isCreating}
        onConfirm={changesData.handleConfirmWithdraw}
      />

      {/* 同意 / 拒绝 / 撤回申请确认弹窗（必填原因） */}
      <ConfirmActionDialog
        contentClassName="pd-employee-schedule-confirm"
        open={Boolean(changesData.respondTarget)}
        onOpenChange={(open) => !open && changesData.setRespondTarget(null)}
        title={
          changesData.respondTarget?.mode === "accept"
            ? "确认同意该调班申请？"
            : changesData.respondTarget?.mode === "reject"
              ? "确认拒绝该调班申请？"
              : "确认撤回您发起的申请？"
        }
        description={
          changesData.respondTarget?.mode === "accept"
            ? "确认后将更新双方排班；若排班已变动或班次已开始，申请会失效，请重新发起。"
            : changesData.respondTarget?.mode === "reject"
              ? "拒绝后原排班保持不变，并记录您的处理原因。"
              : "撤回后原排班保持不变，您可在开班前重新发起其他申请。"
        }
        confirmLabel={
          changesData.respondTarget?.mode === "accept"
            ? "确认同意"
            : changesData.respondTarget?.mode === "reject"
              ? "确认拒绝"
              : "确认撤回"
        }
        destructive={changesData.respondTarget?.mode === "reject"}
        withReason
        reasonRequired
        maxReasonLength={500}
        defaultReason={
          changesData.respondTarget?.mode === "accept"
            ? "同意接班/换班安排"
            : changesData.respondTarget?.mode === "cancel"
              ? "本人主动撤回申请"
              : ""
        }
        reasonLabel="处理原因（必填，1~500 字）"
        reasonPlaceholder="请输入处理或撤回原因..."
        onReasonChange={() => changesData.resetRespondIntent()}
        isSubmitting={changesData.isResponding}
        onConfirm={changesData.handleConfirmRespond}
      />
    </div>
  );
}

import { PublishWeekButton } from "@/components/schedules/PublishWeekButton";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  LayoutGrid,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Table2,
  XCircle,
} from "lucide-react";
import type { ManagerScheduleItem, ShiftKey } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { MoneyText } from "@/components/shared/MoneyText";
import {
  ScheduleLockBadges,
  ShopCheckinList,
} from "@/components/shared/ShopCheckinBadges";
import { TableSkeleton } from "@/components/shared/TableSkeleton";
import { useEmployerSchedulesData } from "@/features/schedules/useEmployerSchedulesData";
import {
  SHIFT_META,
  SHIFT_ORDER,
  formatBeijingDateTime,
  formatYmdWithWeekday,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { sumCents } from "@/features/finance/shared";

function renderManagerWageInfo(item: ManagerScheduleItem) {
  if (item.isHistorical) {
    const amounts = Object.values(item.historyWages ?? {}).filter((value): value is number => typeof value === "number" && Number.isSafeInteger(value));
    let calculated = item.wageDisplay?.amountCents ?? null;
    try { if (amounts.length) calculated = sumCents(amounts); } catch { calculated = null; }
    return <div className="space-y-1 text-xs"><div className="flex flex-wrap gap-1.5"><span className="text-slate-500">历史计算值：</span><MoneyText cents={calculated} signed /></div><p className="text-slate-500">完成、公布和付款状态未知</p>{Boolean(item.historicalIncompleteCount || item.historicalFutureCount) && <p className="tabular-nums text-amber-700">不完整输入 {item.historicalIncompleteCount ?? 0} · 未来 {item.historicalFutureCount ?? 0}</p>}</div>;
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

export function EmployerSchedulesPage() {
  const data = useEmployerSchedulesData();

  const renderScheduleCard = (item: ManagerScheduleItem) => {
    const slotMeta = SHIFT_META[item.slot];
    const isImmutable =
      item.isHistorical || item.workStarted || item.status !== "active";

    return (
      <Card
        key={item.id}
        className={cn(
          item.isHistorical && "bg-slate-50/70 border-slate-200",
          item.status === "cancelled" && "opacity-65"
        )}
      >
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{slotMeta.label}</Badge>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {slotMeta.timeRange}
              </span>
              <span className="text-sm font-semibold text-slate-900">
                {item.employeeName}
              </span>
              {item.version !== null && (
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  v{item.version}
                </span>
              )}
            </div>

            <ScheduleLockBadges
              workStarted={item.workStarted}
              isHistorical={item.isHistorical}
              status={item.status}
              viewerRole="manager"
            />
          </div>

          <ShopCheckinList
            shopCheckins={item.shopCheckins}
            shopIds={item.shopIds}
            shopNames={item.shopNames}
            isHistorical={item.isHistorical}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <div>
              {renderManagerWageInfo(item) ?? (
                <span className="text-xs text-slate-400">暂无工资快照</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isImmutable ? (
                <span className="text-xs text-slate-400">
                  {item.isHistorical
                    ? "历史账册只读保护"
                    : item.workStarted
                    ? "已使用锁定，禁改派/取消"
                    : "已取消"}
                </span>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="touch"
                    className="sm:h-8 sm:min-h-0 px-3 text-xs"
                    onClick={() => data.openEditDialog(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    编辑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="touch"
                    className="sm:h-8 sm:min-h-0 px-3 text-xs text-rose-600 hover:text-rose-700"
                    onClick={() => data.setCancellingItem(item)}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    取消排班
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      {/* 顶部标题与主操作区 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            全店实时查班与基础排班周表
          </h1>
          <p className="text-sm text-slate-500">
            支持按日实时卡片与全员周表一键切换，逐店直接读取真实点击上班打卡记录（work_entries）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PublishWeekButton monday={data.mondayYmd} />
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="sm:h-9 sm:min-h-0"
            onClick={() => data.openHistoryDrawer(data.selectedDate)}
          >
            <History className="h-4 w-4" />
            排班变更历史
          </Button>
          <Button
            type="button"
            variant="default"
            size="touch"
            className="sm:h-9 sm:min-h-0"
            onClick={() => data.openCreateDialog({ date: data.selectedDate })}
          >
            <Plus className="h-4 w-4" />
            新增排班
          </Button>
        </div>
      </div>

      {/* 视图切换与手机/电脑自适应筛选栏 */}
      <Card>
        <CardContent className="p-3.5 sm:p-4 space-y-3.5">
          {/* 第一行：视图切换 + 日期翻页 */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto">
              <Button
                type="button"
                size="touch"
                variant={data.viewMode === "daily" ? "default" : "ghost"}
                className="sm:h-8 sm:min-h-0 px-3 text-xs"
                onClick={() => data.setViewMode("daily")}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                按日实时卡片视图
              </Button>
              <Button
                type="button"
                size="touch"
                variant={data.viewMode === "week" ? "default" : "ghost"}
                className="sm:h-8 sm:min-h-0 px-3 text-xs"
                onClick={() => data.setViewMode("week")}
              >
                <Table2 className="h-3.5 w-3.5" />
                全员周排班表视图
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="sm:h-9 sm:min-h-0 px-2.5 text-xs"
                onClick={data.stepPrev}
              >
                <ChevronLeft className="h-4 w-4" />
                {data.viewMode === "daily" ? "前一天" : "上一周"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="touch"
                className="sm:h-9 sm:min-h-0 px-3 text-xs"
                onClick={data.jumpToday}
              >
                今天
              </Button>
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="sm:h-9 sm:min-h-0 px-3 text-xs md:hidden"
                onClick={data.jumpTomorrow}
              >
                明天
              </Button>
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="sm:h-9 sm:min-h-0 px-2.5 text-xs"
                onClick={data.stepNext}
              >
                {data.viewMode === "daily" ? "后一天" : "下一周"}
                <ChevronRight className="h-4 w-4" />
              </Button>

              {/* 手机端底部筛选抽屉触发器 */}
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="md:hidden ml-auto px-3 text-xs"
                onClick={() => data.setMobileFilterOpen(true)}
              >
                <Filter className="h-3.5 w-3.5" />
                筛选
              </Button>
            </div>
          </div>

          {/* 当前展示日期提示（手机端直观可见） */}
          <div className="flex items-center justify-between text-xs text-slate-600 md:hidden">
            <span className="font-medium text-slate-900 tabular-nums">
              {data.viewMode === "daily"
                ? `当前日期：${formatYmdWithWeekday(data.selectedDate)}`
                : `当前周：${data.mondayYmd} ~ ${data.sundayYmd}`}
            </span>
            {!data.includeHistorical && (
              <Badge variant="slate">已隐藏历史排班</Badge>
            )}
          </div>

          {/* 电脑端平铺多维筛选栏 (>= 768px) */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-5 gap-3 border-t border-slate-100 pt-3 items-end">
            <div className="space-y-1">
              <Label htmlFor="emp-sched-date" className="text-xs text-slate-600">
                指定日期
              </Label>
              <Input
                id="emp-sched-date"
                type="date"
                value={data.selectedDate}
                onChange={(e) => data.setSelectedDate(e.target.value)}
                className="h-9 tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-slate-600">门店筛选</Label>
              <Select
                value={data.shopFilter}
                onValueChange={data.setShopFilter}
              >
                <SelectTrigger aria-label="门店筛选" className="h-9">
                  <SelectValue placeholder="全部门店" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部门店</SelectItem>
                  {data.allShops.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-slate-600">员工筛选</Label>
              <Select
                value={data.employeeFilter}
                onValueChange={data.setEmployeeFilter}
              >
                <SelectTrigger aria-label="员工筛选" className="h-9">
                  <SelectValue placeholder="全部员工" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部员工</SelectItem>
                  {data.allUsers
                    .filter((u) => u.role === "employee")
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-slate-600">班次时段</Label>
              <Select
                value={data.slotFilter}
                onValueChange={(v) => data.setSlotFilter(v as "all" | ShiftKey)}
              >
                <SelectTrigger aria-label="班次时段" className="h-9">
                  <SelectValue placeholder="全部班次" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部班次</SelectItem>
                  {SHIFT_ORDER.map((sk) => (
                    <SelectItem key={sk} value={sk}>
                      {SHIFT_META[sk].label}（{SHIFT_META[sk].timeRange}）
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 h-9">
              <label
                htmlFor="desktop-hist-switch"
                className="cursor-pointer text-xs font-medium text-slate-700"
              >
                含历史排班
              </label>
              <div className="flex items-center gap-2">
                <Switch
                  id="desktop-hist-switch"
                  checked={data.includeHistorical}
                  onCheckedChange={data.setIncludeHistorical}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="重置筛选条件"
                  onClick={data.resetFilters}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 主体内容区：按日卡片视图 vs 全员周排班表视图 */}
      {data.isLoading ? (
        <TableSkeleton columns={5} rows={6} />
      ) : data.viewMode === "daily" ? (
        data.dailyItems.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title={`${data.selectedDate} 暂无匹配的排班记录`}
            description="您可以切换其他日期、调整筛选条件，或点击右上角「新增排班」直接安排值班人员。"
            action={
              <Button
                size="touch"
                onClick={() =>
                  data.openCreateDialog({ date: data.selectedDate })
                }
              >
                <Plus className="h-4 w-4" />
                为该日新增排班
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {data.dailyItems.map((item) => renderScheduleCard(item))}
          </div>
        )
      ) : (
        /* 全员周排班表视图 */
        <>
          {/* 窄屏/平板纵向按日分组卡片 (< 1024px，确保手机端零横向滚动条！) */}
          <div className="space-y-4 lg:hidden">
            {data.weekItems.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title={`${data.mondayYmd} ~ ${data.sundayYmd} 暂无排班`}
                description="当前周筛选条件下没有日常或历史排班记录。"
              />
            ) : (
              data.weekDates.map((dateYmd) => {
                const dayList = data.weekItemsByDate.get(dateYmd) ?? [];
                return (
                  <Card key={dateYmd}>
                    <CardHeader className="flex flex-row items-center justify-between pb-2.5">
                      <CardTitle className="text-sm tabular-nums">
                        {formatYmdWithWeekday(dateYmd)}
                      </CardTitle>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => data.openCreateDialog({ date: dateYmd })}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        排班
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {dayList.length === 0 ? (
                        <p className="text-xs text-slate-400 py-1">
                          当日暂无排班
                        </p>
                      ) : (
                        dayList.map((item) => renderScheduleCard(item))
                      )}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          {/* 电脑宽屏周一至周日 × 4 班次矩阵表格 (>= 1024px) */}
          <div className="hidden lg:block rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[128px]">班次时段</TableHead>
                  {data.weekDates.map((d) => (
                    <TableHead
                      key={d}
                      className={cn(
                        "align-top",
                        d === data.todayYmd && "bg-slate-100/80 text-slate-900"
                      )}
                    >
                      <div className="font-semibold tabular-nums">
                        {formatYmdWithWeekday(d, true)}
                      </div>
                      <div className="text-[11px] font-normal text-slate-400 tabular-nums">
                        {d}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {SHIFT_ORDER.filter((sk) =>
                  data.slotFilter === "all" ? true : sk === data.slotFilter
                ).map((slotKey) => {
                  const slotMeta = SHIFT_META[slotKey];
                  return (
                    <TableRow key={slotKey} className="align-top">
                      <TableCell className="bg-slate-50/70 align-top">
                        <div className="font-semibold text-slate-900">
                          {slotMeta.label}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          {slotMeta.timeRange}
                        </div>
                      </TableCell>
                      {data.weekDates.map((dateYmd) => {
                        const cellItems =
                          data.weekCellMap.get(`${dateYmd}__${slotKey}`) ?? [];
                        return (
                          <TableCell
                            key={`${dateYmd}__${slotKey}`}
                            className="align-top p-2 space-y-2 min-w-[132px]"
                          >
                            {cellItems.map((item) => {
                              const canModify =
                                item.status === "active" &&
                                !item.isHistorical &&
                                !item.workStarted;
                              return (
                                <div
                                  key={item.id}
                                  className={cn(
                                    "rounded-md border p-2 space-y-1.5 text-xs",
                                    item.isHistorical
                                      ? "border-slate-200 bg-slate-50"
                                      : "border-slate-200 bg-white shadow-sm"
                                  )}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="font-semibold text-slate-900">
                                      {item.employeeName}
                                    </span>
                                    <ScheduleLockBadges
                                      workStarted={item.workStarted}
                                      isHistorical={item.isHistorical}
                                      status={item.status}
                                      viewerRole="manager"
                                    />
                                  </div>
                                  <ShopCheckinList
                                    shopCheckins={item.shopCheckins}
                                    shopIds={item.shopIds}
                                    shopNames={item.shopNames}
                                    isHistorical={item.isHistorical}
                                    compact
                                  />
                                  {renderManagerWageInfo(item)}
                                  {canModify && (
                                    <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-100">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 px-1.5 text-[11px]"
                                        onClick={() => data.openEditDialog(item)}
                                      >
                                        编辑
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 px-1.5 text-[11px] text-rose-600"
                                        onClick={() =>
                                          data.setCancellingItem(item)
                                        }
                                      >
                                        取消
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-full justify-center text-[11px] text-slate-400 hover:text-slate-800"
                              onClick={() =>
                                data.openCreateDialog({
                                  date: dateYmd,
                                  slot: slotKey,
                                })
                              }
                            >
                              <Plus className="h-3 w-3" />
                              加排班
                            </Button>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {/* 手机端底部多条件筛选抽屉 Sheet (side="bottom") */}
      <Sheet
        open={data.mobileFilterOpen}
        onOpenChange={data.setMobileFilterOpen}
      >
        <SheetContent side="bottom" className="rounded-t-xl px-4 pb-6 pt-4">
          <SheetHeader className="text-left pb-3 border-b border-slate-100">
            <SheetTitle>多维排班筛选</SheetTitle>
            <SheetDescription>
              按日期、门店、员工、班次或历史投影快速过滤全店排班
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="mob-sched-date">查询日期</Label>
              <Input
                id="mob-sched-date"
                type="date"
                value={data.selectedDate}
                onChange={(e) => data.setSelectedDate(e.target.value)}
                className="min-h-[44px] tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label>门店筛选</Label>
              <Select
                value={data.shopFilter}
                onValueChange={data.setShopFilter}
              >
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue placeholder="全部门店" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部门店</SelectItem>
                  {data.allShops.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>员工筛选</Label>
              <Select
                value={data.employeeFilter}
                onValueChange={data.setEmployeeFilter}
              >
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue placeholder="全部员工" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部员工</SelectItem>
                  {data.allUsers
                    .filter((u) => u.role === "employee")
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>班次时段</Label>
              <Select
                value={data.slotFilter}
                onValueChange={(v) => data.setSlotFilter(v as "all" | ShiftKey)}
              >
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue placeholder="全部班次" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部班次</SelectItem>
                  {SHIFT_ORDER.map((sk) => (
                    <SelectItem key={sk} value={sk}>
                      {SHIFT_META[sk].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-h-[44px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
              <Label htmlFor="mob-hist-switch" className="text-sm">
                包含历史账册投影排班
              </Label>
              <Switch
                id="mob-hist-switch"
                checked={data.includeHistorical}
                onCheckedChange={data.setIncludeHistorical}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={data.resetFilters}
              >
                重置条件
              </Button>
              <Button
                type="button"
                variant="default"
                size="touch"
                onClick={() => data.setMobileFilterOpen(false)}
              >
                完成筛选
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* 新增 / 编辑排班弹窗 */}
      <Dialog open={data.editorOpen} onOpenChange={data.handleEditorOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {data.editingItem ? "编辑排班安排" : "新增基础排班"}
            </DialogTitle>
            <DialogDescription>
              同一员工在同一日同一班次最多 1 条有效排班，可跨店合并负责多家门店；人工排班不占用抢班名额。
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={data.handleSaveSchedule} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sched-form-date">排班日期</Label>
                <Input
                  id="sched-form-date"
                  type="date"
                  value={data.formDate}
                  onChange={(e) => data.setFormDate(e.target.value)}
                  disabled={data.isSaving}
                  className="min-h-[44px] tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label>标准班次</Label>
                <Select
                  value={data.formSlot}
                  onValueChange={(v) => data.setFormSlot(v as ShiftKey)}
                  disabled={data.isSaving}
                >
                  <SelectTrigger aria-label="标准班次" className="min-h-[44px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHIFT_ORDER.map((sk) => (
                      <SelectItem key={sk} value={sk}>
                        {SHIFT_META[sk].label}（{SHIFT_META[sk].timeRange}）
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>值班员工（在职已通过）</Label>
              {data.selectableEmployees.length === 0 ? (
                <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>当前尚无已通过审核的在职员工，请先前往人员管理创建或审批。</span>
                </div>
              ) : (
                <Select
                  value={data.formEmployeeId}
                  onValueChange={data.setFormEmployeeId}
                  disabled={data.isSaving}
                >
                  <SelectTrigger aria-label="值班员工" className="min-h-[44px]">
                    <SelectValue placeholder="请选择值班员工" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.selectableEmployees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>负责门店（可多选跨店同班）</Label>
              {data.selectableShops.length === 0 ? (
                <p className="text-xs text-amber-700">当前无可用在营门店。</p>
              ) : (
                <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                  {data.selectableShops.map((shop) => {
                    const checked = data.formShopIds.includes(shop.id);
                    return (
                      <label
                        key={shop.id}
                        className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          disabled={data.isSaving}
                          onCheckedChange={() => data.toggleFormShopId(shop.id)}
                        />
                        <span className="truncate font-medium text-slate-900">
                          {shop.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sched-form-reason">
                操作原因（必填，1~500 字）
              </Label>
              <Textarea
                id="sched-form-reason"
                value={data.formReason}
                onChange={(e) => data.setFormReason(e.target.value)}
                placeholder="如：日常基础排班安排 / 临时调配顶班..."
                maxLength={500}
                disabled={data.isSaving}
                className="min-h-[76px]"
              />
            </div>

            {data.formError && (
              <p className="text-xs font-medium text-rose-600">
                {data.formError}
              </p>
            )}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="touch"
                disabled={data.isSaving}
                onClick={() => data.handleEditorOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" size="touch" disabled={data.isSaving}>
                {data.isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                {data.editingItem ? "保存排班变更" : "确认新增排班"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 取消排班二次确认弹窗 */}
      <ConfirmActionDialog
        open={Boolean(data.cancellingItem)}
        onOpenChange={(open) => !open && data.setCancellingItem(null)}
        title={`确认取消「${data.cancellingItem?.employeeName ?? ""}」的排班？`}
        description={
          data.cancellingItem
            ? `日期：${data.cancellingItem.date} · ${
                SHIFT_META[data.cancellingItem.slot].label
              }（${data.cancellingItem.shopNames.join(
                "、"
              )}）。取消后若包含抢班席位将自动永久释放占位，并记录至排班变更历史与审计表。`
            : ""
        }
        confirmLabel="确认取消排班"
        destructive
        withReason
        reasonRequired
        maxReasonLength={500}
        reasonLabel="取消原因（必填，1~500 字）"
        reasonPlaceholder="请输入取消该排班的原因..."
        onReasonChange={() => data.resetCancelIntent()}
        isSubmitting={data.isCancelling}
        onConfirm={data.handleConfirmCancel}
      />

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

            {data.isLoadingHistory ? (
              <div className="space-y-2">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : data.historyItems.length === 0 ? (
              <EmptyState
                title="该日期暂无排班变更记录"
                description="切换日期可查看其他排班日的完整变更流水。"
                className="py-8"
              />
            ) : (
              <div className="space-y-3">
                {data.historyItems.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{h.action}</Badge>
                        <span className="font-semibold text-slate-900">
                          {h.actorName}
                        </span>
                      </div>
                      <span className="text-slate-500 tabular-nums">
                        {formatBeijingDateTime(h.createdAt)}
                      </span>
                    </div>

                    {h.reason && (
                      <div className="text-slate-600">原因：{h.reason}</div>
                    )}

                    <div className="grid gap-2 rounded-md border border-slate-200 bg-white p-2.5 sm:grid-cols-2">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-400">
                          变更前 (before)
                        </div>
                        {h.before ? (
                          <div className="text-slate-700 tabular-nums">
                            {h.before.employeeName} · {h.before.date}{" "}
                            {SHIFT_META[h.before.slot].label}（
                            {h.before.shopNames.join("、") || "无门店"}）
                          </div>
                        ) : (
                          <div className="text-slate-400">null（新建排班）</div>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <div className="font-semibold text-emerald-700">
                          变更后 (after)
                        </div>
                        <div className="font-medium text-slate-900 tabular-nums">
                          {h.after.employeeName} · {h.after.date}{" "}
                          {SHIFT_META[h.after.slot].label}（
                          {h.after.shopNames.join("、") || "已取消清空"} ·{" "}
                          {h.after.status}）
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

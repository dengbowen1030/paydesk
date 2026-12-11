import {
  Ban,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Timer,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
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
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useEmployerGrabPlansData } from "@/features/grab/useEmployerGrabPlansData";
import {
  SHIFT_META,
  formatBeijingDateTime,
  formatGrabRoundTime,
  formatYmdWithWeekday,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const GRAB_EVENT_LABELS: Record<string, string> = {
  create: "创建计划",
  update: "修改计划",
  close: "提前关闭计划",
  claim: "员工抢班占位",
};

export function EmployerGrabPlansPage() {
  const data = useEmployerGrabPlansData();

  return (
    <div className="space-y-6">
      {/* 页头 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            三轮自动抢班管理
          </h1>
          <p className="text-sm text-slate-500">
            配置三轮依次开放的抢班窗口与单轮个人限额，批量生成门店班次名额矩阵并追踪占位名单
          </p>
        </div>

        <Button
          type="button"
          variant="default"
          size="touch"
          className="sm:h-9 sm:min-h-0"
          onClick={data.openCreatePlanDialog}
        >
          <Plus className="h-4 w-4" />
          新建抢班计划
        </Button>
      </div>

      {data.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      ) : data.plansWithStatus.length === 0 ? (
        <EmptyState
          icon={<Timer className="h-5 w-5" />}
          title="尚未创建三轮抢班计划"
          description="点击右上角「新建抢班计划」即可按门店与日期范围一键生成三轮抢班名额矩阵。"
          action={
            <Button size="touch" onClick={data.openCreatePlanDialog}>
              <Plus className="h-4 w-4" />
              新建抢班计划
            </Button>
          }
        />
      ) : (
        <>
          {/* 计划卡片选择列表 */}
          <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {data.plansWithStatus.map(
              ({ plan, status, totalCapacity, totalUsed }) => {
                const isSelected = data.selectedPlan?.id === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => data.setSelectedPlanId(plan.id)}
                    className={cn(
                      "flex flex-col justify-between rounded-lg border bg-white p-4 text-left shadow-sm transition-colors",
                      isSelected
                        ? "border-slate-900 ring-1 ring-slate-900"
                        : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <div className="space-y-2 w-full">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {plan.name}
                        </span>
                        <Badge variant={status.badgeVariant} className="shrink-0">
                          {status.managerBadgeLabel}
                        </Badge>
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        排班范围：{plan.startDate} ~ {plan.endDate} · v
                        {plan.version}
                      </div>
                      {status.countdownText && (
                        <div className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700 tabular-nums">
                          <Clock className="h-3 w-3 text-slate-500" />
                          <span>{status.countdownLabel}：</span>
                          <span className="font-mono font-semibold">
                            {status.countdownText}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs w-full tabular-nums">
                      <span className="text-slate-500">已抢 / 开放总席位</span>
                      <span className="font-semibold text-slate-900">
                        {totalUsed} / {totalCapacity}
                      </span>
                    </div>
                  </button>
                );
              }
            )}
          </div>

          {/* 选中计划详情 */}
          {data.selectedPlan && data.selectedPlanMeta && (
            <div className="space-y-5">
              <Card>
                <CardHeader className="border-b border-slate-100 pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-lg">
                          {data.selectedPlan.name}
                        </CardTitle>
                        <Badge
                          variant={data.selectedPlanMeta.status.badgeVariant}
                        >
                          {data.selectedPlanMeta.status.managerBadgeLabel}
                        </Badge>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          v{data.selectedPlan.version}
                        </span>
                      </div>
                      <CardDescription className="tabular-nums">
                        排班覆盖日期：{data.selectedPlan.startDate} ~{" "}
                        {data.selectedPlan.endDate} · 已抢席位{" "}
                        {data.selectedPlanMeta.totalUsed} / 总名额{" "}
                        {data.selectedPlanMeta.totalCapacity}
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {data.selectedPlanMeta.canEdit ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="touch"
                          className="sm:h-9 sm:min-h-0"
                          onClick={() =>
                            data.openEditPlanDialog(data.selectedPlan!)
                          }
                        >
                          <Pencil className="h-4 w-4" />
                          编辑计划
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {data.selectedPlan.closed
                            ? "计划已提前关闭"
                            : "已进入开抢周期，锁定不可编辑"}
                        </span>
                      )}

                      {!data.selectedPlan.closed && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="touch"
                          className="sm:h-9 sm:min-h-0"
                          onClick={() =>
                            data.setClosingPlan(data.selectedPlan!)
                          }
                        >
                          <Ban className="h-4 w-4" />
                          提前关闭计划
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-5">
                  {/* 三轮时间窗口与每轮限额 */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    {data.selectedPlan.rounds.map((r, idx) => {
                      const rNum = idx + 1;
                      const isCurrent =
                        !data.selectedPlan!.closed &&
                        data.selectedPlan!.currentRound === rNum;
                      return (
                        <div
                          key={rNum}
                          className={cn(
                            "rounded-lg border p-3.5 space-y-1.5",
                            isCurrent
                              ? "border-emerald-300 bg-emerald-50/40"
                              : "border-slate-200 bg-slate-50/60"
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-900 tabular-nums">
                              第 {rNum} 轮开放窗口
                            </span>
                            <Badge
                              variant={isCurrent ? "emerald" : "secondary"}
                              className="tabular-nums"
                            >
                              每人限额 {r.quota}
                            </Badge>
                          </div>
                          <div className="font-mono text-xs text-slate-600 tabular-nums">
                            开启：{formatGrabRoundTime(r.opens)}
                          </div>
                          <div className="font-mono text-xs text-slate-600 tabular-nums">
                            截止：{formatGrabRoundTime(r.closes)}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 名额矩阵与占位员工详情 */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Users className="h-4 w-4 text-slate-600" />
                      门店班次名额与已抢员工名单
                    </div>

                    {/* 手机端自适应卡片 (< 768px) */}
                    <div className="space-y-3 md:hidden">
                      {data.selectedPlanGroups.map((group) => (
                        <div
                          key={group.key}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-900 tabular-nums">
                              {formatYmdWithWeekday(group.date)}
                            </span>
                            <Badge variant="default">
                              {SHIFT_META[group.slot].label}
                            </Badge>
                          </div>
                          <div className="space-y-2">
                            {group.cells.map((cell) => (
                              <div
                                key={cell.shopId}
                                className="rounded-md border border-slate-200 bg-white p-2.5 space-y-1.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-slate-900">
                                    {cell.shopName}
                                  </span>
                                  <span className="font-mono tabular-nums text-slate-700">
                                    已占 {cell.used} / 名额 {cell.capacity}（剩{" "}
                                    {cell.remaining}）
                                  </span>
                                </div>
                                {cell.assignees.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {cell.assignees.map((a) => (
                                      <Badge
                                        key={`${a.employeeId}-${a.roundNumber}`}
                                        variant="emerald"
                                        className="tabular-nums"
                                      >
                                        {a.employeeName} · 第{a.roundNumber}轮
                                      </Badge>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-slate-400">
                                    暂无员工抢占
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 电脑端名额矩阵表格 (>= 768px) */}
                    <div className="hidden md:block rounded-lg border border-slate-200 bg-white">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>排班日期</TableHead>
                            <TableHead>班次</TableHead>
                            <TableHead>门店</TableHead>
                            <TableHead className="text-right">
                              已抢 / 总名额
                            </TableHead>
                            <TableHead className="text-right">
                              剩余名额
                            </TableHead>
                            <TableHead>已抢员工名单（仅店长可见）</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.selectedPlan.cells.map((cell) => (
                            <TableRow
                              key={`${cell.date}-${cell.slot}-${cell.shopId}`}
                            >
                              <TableCell className="font-medium text-slate-900 tabular-nums">
                                {formatYmdWithWeekday(cell.date)}
                              </TableCell>
                              <TableCell>
                                <Badge variant="secondary">
                                  {SHIFT_META[cell.slot].label}
                                </Badge>
                              </TableCell>
                              <TableCell className="space-x-1.5">
                                <span className="font-medium text-slate-900">
                                  {cell.shopName}
                                </span>
                                {!cell.shopActive && (
                                  <StatusBadge
                                    kind="shopStatus"
                                    value="inactive"
                                  />
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-slate-700 tabular-nums">
                                {cell.used} / {cell.capacity}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                <Badge
                                  variant={
                                    cell.remaining > 0 ? "emerald" : "rose"
                                  }
                                  className="tabular-nums"
                                >
                                  {cell.remaining}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {cell.assignees.length === 0 ? (
                                  <span className="text-xs text-slate-400">
                                    —
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {cell.assignees.map((a) => (
                                      <Badge
                                        key={`${a.employeeId}-${a.roundNumber}`}
                                        variant="emerald"
                                        className="tabular-nums"
                                      >
                                        {a.employeeName}（第{a.roundNumber}轮）
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* 计划操作与抢班事件流水 */}
                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <div className="text-sm font-semibold text-slate-900">
                      计划操作与抢班事件流水（
                      <span className="tabular-nums">
                        {data.selectedPlan.events.length}
                      </span>
                      ）
                    </div>
                    {data.selectedPlan.events.length === 0 ? (
                      <p className="text-xs text-slate-400">暂无事件记录</p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                        {data.selectedPlan.events.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex flex-col gap-0.5 border-b border-slate-200/70 pb-2 last:border-b-0 last:pb-0 text-xs sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline">
                                {GRAB_EVENT_LABELS[ev.action] ?? ev.action}
                              </Badge>
                              <span className="font-medium text-slate-900">
                                {ev.actorName}
                              </span>
                              {ev.reason && (
                                <span className="text-slate-600">
                                  · {ev.reason}
                                </span>
                              )}
                            </div>
                            <span className="text-slate-400 tabular-nums">
                              {formatBeijingDateTime(ev.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* 新建 / 编辑抢班计划弹窗 */}
      <Dialog
        open={data.planDialogOpen}
        onOpenChange={data.handlePlanDialogOpenChange}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {data.editingPlan ? "编辑三轮抢班计划" : "新建三轮抢班计划"}
            </DialogTitle>
            <DialogDescription>
              覆盖 1~31 天，三轮依次开放且不重叠，第 3 轮须在排班首日 00:00 前结束。可使用批量配置器一键生成全部名额格。
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={data.handleSavePlan} className="space-y-4">
            {/* 计划名称与排班起止日期 */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-1">
                <Label htmlFor="grab-plan-name">计划名称</Label>
                <Input
                  id="grab-plan-name"
                  value={data.name}
                  onChange={(e) => data.setName(e.target.value)}
                  placeholder="如：12月第一周抢班计划"
                  maxLength={80}
                  disabled={data.isSavingPlan}
                  className="min-h-[44px]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="grab-plan-start">排班首日</Label>
                <Input
                  id="grab-plan-start"
                  type="date"
                  value={data.startDate}
                  onChange={(e) => data.setStartDate(e.target.value)}
                  disabled={data.isSavingPlan}
                  className="min-h-[44px] tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="grab-plan-end">排班末日</Label>
                <Input
                  id="grab-plan-end"
                  type="date"
                  value={data.endDate}
                  onChange={(e) => data.setEndDate(e.target.value)}
                  disabled={data.isSavingPlan}
                  className="min-h-[44px] tabular-nums"
                />
              </div>
            </div>

            {/* 三轮时间窗口与每轮限额 */}
            <div className="space-y-2">
              <Label>三轮北京时间开放窗口与每人限抢额度</Label>
              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                {data.rounds.map((r, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2.5 sm:grid-cols-7 items-end border-b border-slate-200/70 pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <div className="sm:col-span-3 space-y-1">
                      <Label
                        htmlFor={`round-open-${idx}`}
                        className="text-xs text-slate-600 tabular-nums"
                      >
                        第 {idx + 1} 轮开启（北京时间）
                      </Label>
                      <Input
                        id={`round-open-${idx}`}
                        type="datetime-local"
                        value={r.opens}
                        onChange={(e) =>
                          data.updateRoundField(idx, "opens", e.target.value)
                        }
                        disabled={data.isSavingPlan}
                        className="h-10 bg-white tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <Label
                        htmlFor={`round-close-${idx}`}
                        className="text-xs text-slate-600 tabular-nums"
                      >
                        第 {idx + 1} 轮截止（北京时间）
                      </Label>
                      <Input
                        id={`round-close-${idx}`}
                        type="datetime-local"
                        value={r.closes}
                        onChange={(e) =>
                          data.updateRoundField(idx, "closes", e.target.value)
                        }
                        disabled={data.isSavingPlan}
                        className="h-10 bg-white tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-1 space-y-1">
                      <Label
                        htmlFor={`round-quota-${idx}`}
                        className="text-xs text-slate-600"
                      >
                        每人限额
                      </Label>
                      <Input
                        id={`round-quota-${idx}`}
                        type="number"
                        min={0}
                        max={1000}
                        value={r.quota}
                        onChange={(e) =>
                          data.updateRoundField(idx, "quota", e.target.value)
                        }
                        disabled={data.isSavingPlan}
                        className="h-10 bg-white text-right tabular-nums"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 便捷名额格批量配置器 */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">
                  便捷名额格配置器（所选在营门店 × 日期范围 × 4 标准班次）
                </div>
                <Badge variant="secondary" className="tabular-nums">
                  当前共 {data.draftCellsInRange.length} 格
                </Badge>
              </div>

              <div className="flex flex-wrap gap-2">
                {data.activeShops.map((shop) => {
                  const checked = data.batchShopIds.includes(shop.id);
                  return (
                    <label
                      key={shop.id}
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-800"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={data.isSavingPlan}
                        onCheckedChange={() => data.toggleBatchShop(shop.id)}
                      />
                      <span>{shop.name}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-end gap-2.5">
                <div className="w-32 space-y-1">
                  <Label
                    htmlFor="batch-default-cap"
                    className="text-xs text-slate-600"
                  >
                    默认每格名额
                  </Label>
                  <Input
                    id="batch-default-cap"
                    type="number"
                    min={0}
                    max={1000}
                    value={data.batchDefaultCapacity}
                    onChange={(e) =>
                      data.setBatchDefaultCapacity(e.target.value)
                    }
                    disabled={data.isSavingPlan}
                    className="h-9 bg-white text-right tabular-nums"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="touch"
                  className="sm:h-9 sm:min-h-0"
                  disabled={data.isSavingPlan}
                  onClick={data.generateBatchCells}
                >
                  <Sparkles className="h-4 w-4" />
                  一键生成名额格
                </Button>
              </div>

              {/* 逐格微调矩阵 */}
              {data.draftCellsInRange.length > 0 && (
                <div className="max-h-52 overflow-y-auto rounded-md border border-slate-200 bg-white">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>日期</TableHead>
                        <TableHead>班次</TableHead>
                        <TableHead>门店</TableHead>
                        <TableHead className="w-[120px] text-right">
                          开放名额
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.draftCellsInRange.map((c) => (
                        <TableRow key={`${c.date}-${c.slot}-${c.shopId}`}>
                          <TableCell className="text-xs tabular-nums">
                            {c.date}
                          </TableCell>
                          <TableCell className="text-xs">
                            {SHIFT_META[c.slot].label}
                          </TableCell>
                          <TableCell className="text-xs font-medium text-slate-900">
                            {data.shopNameMap.get(c.shopId) ?? c.shopId}
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min={0}
                              max={1000}
                              aria-label={`名额 ${c.date} ${SHIFT_META[c.slot].label} ${data.shopNameMap.get(c.shopId) ?? c.shopId}`}
                              value={c.capacity}
                              onChange={(e) =>
                                data.updateCellCapacity(
                                  c.date,
                                  c.slot,
                                  c.shopId,
                                  e.target.value
                                )
                              }
                              disabled={data.isSavingPlan}
                              className="ml-auto h-8 w-20 text-right tabular-nums"
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            {/* 操作原因 */}
            <div className="space-y-1.5">
              <Label htmlFor="grab-plan-reason">
                操作原因（必填，1~500 字）
              </Label>
              <Textarea
                id="grab-plan-reason"
                value={data.reason}
                onChange={(e) => data.setReason(e.target.value)}
                placeholder="如：发布下周三轮自动抢班计划..."
                maxLength={500}
                disabled={data.isSavingPlan}
                className="min-h-[72px]"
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
                disabled={data.isSavingPlan}
                onClick={() => data.handlePlanDialogOpenChange(false)}
              >
                取消
              </Button>
              <Button
                type="submit"
                size="touch"
                disabled={data.isSavingPlan}
              >
                {data.isSavingPlan && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {data.editingPlan ? "保存计划修改" : "发布抢班计划"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 提前关闭计划二次确认弹窗 */}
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

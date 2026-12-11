import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  Repeat,
  RotateCcw,
} from "lucide-react";
import type { ShiftChangeKind, ShiftChangeStatus } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  ShiftChangeKindBadge,
  ShiftChangeStatusBadge,
} from "@/components/shared/ShopCheckinBadges";
import { useEmployerShiftChangesData } from "@/features/exchanges/useEmployerShiftChangesData";
import { SHIFT_META, formatBeijingDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const EVENT_ACTION_LABELS: Record<string, string> = {
  create: "发起申请",
  cancel: "发起人撤回",
  accept: "接收方同意",
  reject: "接收方拒绝",
  invalid: "复核自动失效",
  applied: "排班交接完成",
};

export function EmployerShiftChangesPage() {
  const {
    isLoading,
    statusFilter,
    setStatusFilter,
    kindFilter,
    setKindFilter,
    resetFilters,
    items,
    expandedIds,
    toggleExpanded,
  } = useEmployerShiftChangesData();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">
          退转/换班只读记录
        </h1>
        <p className="text-sm text-slate-500">
          全店员工自助退班、转班与换班全流程溯源查阅
        </p>
      </div>

      {/* 严格只读治理规则提示条 */}
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-sm">
        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
        <span>
          退/转/换班由员工之间自主发起与确认，店长端实时只读留痕监管（不提供代审批同意或拒绝入口；如需强制调整值班人员，请前往「实时查班与排班周表」直接编辑排班）。
        </span>
      </div>

      {/* 筛选栏 */}
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 sm:grid-cols-3 items-end">
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">申请状态</Label>
              <Select
                value={statusFilter}
                onValueChange={(v) =>
                  setStatusFilter(v as "all" | ShiftChangeStatus)
                }
              >
                <SelectTrigger
                  aria-label="按申请状态筛选"
                  className="min-h-[44px] sm:h-9 sm:min-h-0"
                >
                  <SelectValue placeholder="全部状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="pending">待确认</SelectItem>
                  <SelectItem value="completed">已完成</SelectItem>
                  <SelectItem value="rejected">已拒绝</SelectItem>
                  <SelectItem value="cancelled">已撤回</SelectItem>
                  <SelectItem value="invalid">已失效</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">调班类型</Label>
              <Select
                value={kindFilter}
                onValueChange={(v) =>
                  setKindFilter(v as "all" | ShiftChangeKind)
                }
              >
                <SelectTrigger
                  aria-label="按调班类型筛选"
                  className="min-h-[44px] sm:h-9 sm:min-h-0"
                >
                  <SelectValue placeholder="全部类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部类型</SelectItem>
                  <SelectItem value="withdraw">退班</SelectItem>
                  <SelectItem value="transfer">转班</SelectItem>
                  <SelectItem value="swap">换班</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="w-full sm:w-auto sm:h-9 sm:min-h-0"
                onClick={resetFilters}
              >
                <RotateCcw className="h-4 w-4" />
                重置筛选
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 只读申请与事件时间线列表 */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-5 w-5" />}
          title="未检索到退转/换班记录"
          description="当前筛选条件下暂无员工发起的退班、转班或换班申请。"
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isExpanded = Boolean(expandedIds[item.id]);
            const sourceShopNames = item.shopIds.map((sid) => {
              const idx = item.source.shopIds.indexOf(sid);
              return idx >= 0 ? item.source.shopNames[idx] ?? sid : sid;
            });
            const targetShopNames = item.target
              ? item.targetShopIds.map((sid) => {
                  const idx = item.target!.shopIds.indexOf(sid);
                  return idx >= 0 ? item.target!.shopNames[idx] ?? sid : sid;
                })
              : [];

            return (
              <Card key={item.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShiftChangeKindBadge kind={item.kind} />
                      <ShiftChangeStatusBadge status={item.status} />
                      <span className="text-sm font-semibold text-slate-900">
                        {item.applicantName}
                        {item.recipientName
                          ? ` → ${item.recipientName}`
                          : "（自助退班）"}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 tabular-nums">
                      v{item.version} · {formatBeijingDateTime(item.createdAt)}
                    </div>
                  </div>

                  {item.staleReason && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>排班变动预警：{item.staleReason}</span>
                    </div>
                  )}

                  <div className="grid gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-2">
                    <div className="space-y-1">
                      <div className="text-slate-500">
                        原班次（退出 / 转出门店）
                      </div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {item.source.date} · {SHIFT_META[item.source.slot].label}
                      </div>
                      <div className="text-slate-700">
                        涉及门店：{sourceShopNames.join("、") || "—"}
                      </div>
                    </div>

                    {item.kind === "swap" && item.target && (
                      <div className="space-y-1">
                        <div className="text-slate-500">
                          目标交换班次（对方转出门店）
                        </div>
                        <div className="font-semibold text-slate-900 tabular-nums">
                          {item.target.date} ·{" "}
                          {SHIFT_META[item.target.slot].label}
                        </div>
                        <div className="text-slate-700">
                          涉及门店：{targetShopNames.join("、") || "—"}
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
                          item.status === "invalid" ||
                            item.status === "rejected"
                            ? "text-rose-700 font-medium"
                            : "text-slate-600"
                        )}
                      >
                        <span className="text-slate-400 font-normal">
                          处理说明：
                        </span>
                        {item.responseReason}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-[40px] px-2 text-xs text-slate-600"
                      onClick={() => toggleExpanded(item.id)}
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      展开流转事件时间线（
                      <span className="tabular-nums">{item.events.length}</span>
                      ）
                    </Button>
                    {item.resolvedAt && (
                      <span className="text-xs text-slate-400 tabular-nums">
                        结案时间：{formatBeijingDateTime(item.resolvedAt)}
                      </span>
                    )}
                  </div>

                  {isExpanded && item.events.length > 0 && (
                    <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
                      {item.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-x-1.5">
                            <span className="font-medium text-slate-900">
                              {ev.actorName}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-700">
                              {EVENT_ACTION_LABELS[ev.action] ?? ev.action}
                            </span>
                            {ev.reason && (
                              <span className="text-slate-500">
                                （{ev.reason}）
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
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { EmployeeGrabRoster } from "@/components/schedules/EmployeeGrabRoster";
import { useEmployeeGrabData } from "@/features/grab/useEmployeeGrabData";
import { formatGrabRoundTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function EmployeeGrabPage() {
  const data = useEmployeeGrabData();
  const plan = data.activePlan;
  const isOpen = data.runtimeStatus?.isOpen && !data.runtimeStatus.boundaryCrossed;
  const frozen = data.isSubmitting || Boolean(data.retryableError);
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
        <p role="alert">{data.error instanceof Error ? data.error.message : "加载抢班计划失败"}</p>
        <Button onClick={() => void data.refetch()}>重新加载</Button>
      </div>
    );
  if (!plan)
    return (
      <div className="pd-scheduling-page space-y-5">
        <h1 className="pd-page-title">三轮抢班中心</h1>
        <EmptyState title="当前暂无抢班计划" description="店长发布计划后，可在这里查看开放轮次和门店余位。" />
      </div>
    );
  return (
    <div className="pd-scheduling-page pd-grab-page space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="pd-page-title">三轮抢班中心</h1>
        <Button variant="ghost" size="sm" aria-label="刷新" onClick={() => void data.refetch()}>
          <RefreshCw className="size-3.5" />
          刷新
        </Button>
      </div>
      <section className="pd-card space-y-3 px-[22px] py-[14px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-1 break-words">
            <h2 className="pd-type-card-title">{plan.name}</h2>
            <p className="pd-type-secondary pd-numeric">
              {plan.startDate}
              {plan.startDate !== plan.endDate && " – " + plan.endDate} · 北京时间
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={data.runtimeStatus?.badgeVariant ?? "slate"}>
              {data.runtimeStatus?.employeeBadgeLabel}
            </Badge>
            {data.runtimeStatus?.countdownText && (
              <div className="pd-grab-countdown">
                <img src={`${import.meta.env.BASE_URL}figma/schedules/timer.svg`} alt="" />
                <span className="pd-type-metric">{data.runtimeStatus.countdownText}</span>
                <span className="pd-type-secondary">{isOpen ? "后截止" : "后开抢"}</span>
              </div>
            )}
          </div>
        </div>
        {data.plans.length > 1 && (
          <Select value={plan.id} onValueChange={data.handleSelectPlan} disabled={frozen}>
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
        <div className="grid grid-cols-3 gap-3">
          {data.roundQuotaSummaries.map((r) => (
            <div
              key={r.roundNumber}
              className={cn(
                "pd-grab-round rounded-[11px] border border-[#e7dfed]",
                r.isCurrent ? "border-[#e0d1f3] bg-[#f2eafd]" : "bg-[#f7f6f8]",
              )}
            >
              <div className="pd-grab-round-heading">
                <h3 className="pd-type-label">第 {r.roundNumber} 轮</h3>
                <span className="pd-type-secondary pd-numeric">
                  {formatGrabRoundTime(r.opens)} – {formatGrabRoundTime(r.closes)}
                </span>
              </div>
              <div className="pd-grab-round-quota">
                <strong className="pd-type-metric">剩余 {r.remaining} 班</strong>
                <span className="pd-type-secondary pd-numeric whitespace-nowrap">
                  已抢 {r.used} / 限额 {r.quota}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
      <EmployeeGrabRoster key={plan.id} data={data} plan={plan} />
    </div>
  );
}

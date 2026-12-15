import { CheckCircle2, Clock, Lock } from "lucide-react";
import type {
  Role,
  ShiftChangeKind,
  ShiftChangeStatus,
  ShopCheckinItem,
} from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { formatBeijingHHmm } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ShopCheckinListProps {
  shopCheckins: ShopCheckinItem[];
  shopIds?: string[];
  shopNames?: string[];
  isHistorical?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * 红线 4 专用：严格按 work_entries (shopCheckins) 逐店展示真实上班打卡状态与北京时间 HH:mm
 * 绝不以 workStarted 锁定标记冒充“已打卡/已上班”
 */
export function ShopCheckinList({
  shopCheckins,
  shopIds = [],
  shopNames = [],
  isHistorical = false,
  compact = false,
  className,
}: ShopCheckinListProps) {
  const normalizedItems: ShopCheckinItem[] =
    shopCheckins.length > 0
      ? shopCheckins
      : shopIds.map((id, idx) => ({
          shopId: id,
          shopName: shopNames[idx] ?? id,
          checkedIn: false,
          enteredAt: null,
          checkedOut: false,
        }));

  if (normalizedItems.length === 0) {
    return <span className="text-xs text-slate-400">无负责门店</span>;
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {normalizedItems.map((item) => {
        const isCheckedIn = !isHistorical && Boolean(item.checkedIn);
        return (
          <Badge
            key={item.shopId}
            variant={isCheckedIn ? "emerald" : "slate"}
            className={cn(
              "gap-1 font-normal",
              compact ? "px-1.5 py-0 text-[11px]" : "px-2 py-0.5 text-xs"
            )}
          >
            {isCheckedIn ? (
              <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
            ) : (
              <Clock className="h-3 w-3 shrink-0 text-slate-400" />
            )}
            <span className="font-medium">{item.shopName}</span>
            <span className="opacity-50">·</span>
            {isCheckedIn ? (
              <span className="tabular-nums font-medium">
                已打卡 {formatBeijingHHmm(item.enteredAt)}
                {item.checkedOut && <> · 已下班 {formatBeijingHHmm(item.exitedAt)}</>}
              </span>
            ) : (
              <span>未打卡</span>
            )}
          </Badge>
        );
      })}
    </div>
  );
}

export interface ScheduleLockBadgesProps {
  workStarted: boolean;
  isHistorical: boolean;
  status: "active" | "cancelled" | "historical";
  viewerRole?: Role;
  className?: string;
}

/**
 * 红线 4 专用：workStarted 仅渲染为排班防改派/防退改锁定徽章，严禁显示为“已打卡/已上班”
 */
export function ScheduleLockBadges({
  workStarted,
  isHistorical,
  status,
  viewerRole = "employee",
  className,
}: ScheduleLockBadgesProps) {
  const showHistorical = isHistorical || status === "historical";
  const showCancelled = status === "cancelled";
  const showLocked = workStarted && !showHistorical && !showCancelled;

  if (!showHistorical && !showCancelled && !showLocked) {
    return null;
  }

  return (
    <div className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      {showHistorical && <Badge variant="slate">历史</Badge>}
      {showCancelled && <Badge variant="rose">已取消</Badge>}
      {showLocked && (
        <Badge variant="amber" className="gap-1">
          <Lock className="h-3 w-3 shrink-0" />
          <span>
            {viewerRole === "employee" ? "已锁定（不可退改）" : "排班已锁定"}
          </span>
        </Badge>
      )}
    </div>
  );
}

const SHIFT_CHANGE_KIND_LABELS: Record<ShiftChangeKind, string> = {
  withdraw: "退班",
  transfer: "转班",
  swap: "换班",
};

const SHIFT_CHANGE_STATUS_META: Record<
  ShiftChangeStatus,
  { label: string; variant: "amber" | "emerald" | "rose" | "slate" }
> = {
  pending: { label: "待确认", variant: "amber" },
  completed: { label: "已完成", variant: "emerald" },
  rejected: { label: "已拒绝", variant: "rose" },
  cancelled: { label: "已撤回", variant: "slate" },
  invalid: { label: "已失效", variant: "rose" },
};

export function ShiftChangeKindBadge({ kind }: { kind: ShiftChangeKind }) {
  return (
    <Badge variant="outline" className="font-medium">
      {SHIFT_CHANGE_KIND_LABELS[kind] ?? kind}
    </Badge>
  );
}

export function ShiftChangeStatusBadge({
  status,
}: {
  status: ShiftChangeStatus;
}) {
  const meta = SHIFT_CHANGE_STATUS_META[status] ?? {
    label: status,
    variant: "slate" as const,
  };
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type UserStatusType = "approved" | "pending" | "rejected" | "disabled";
export type ShopStatusType = "active" | "inactive";
export type RoleType = "manager" | "employee";

const USER_STATUS_MAP: Record<
  UserStatusType,
  { label: string; variant: "emerald" | "amber" | "rose" | "slate" }
> = {
  approved: { label: "已通过", variant: "emerald" },
  pending: { label: "待审核", variant: "amber" },
  rejected: { label: "已拒绝", variant: "rose" },
  disabled: { label: "已停用", variant: "slate" },
};

const SHOP_STATUS_MAP: Record<
  ShopStatusType,
  { label: string; variant: "emerald" | "slate" }
> = {
  active: { label: "营业中", variant: "emerald" },
  inactive: { label: "已停用", variant: "slate" },
};

const ROLE_MAP: Record<
  RoleType,
  { label: string; variant: "indigo" | "secondary" }
> = {
  manager: { label: "店长", variant: "indigo" },
  employee: { label: "员工", variant: "secondary" },
};

export interface StatusBadgeProps {
  kind: "userStatus" | "shopStatus" | "role";
  value: string;
  className?: string;
}

export function StatusBadge({ kind, value, className }: StatusBadgeProps) {
  if (kind === "userStatus") {
    const cfg = USER_STATUS_MAP[value as UserStatusType] ?? {
      label: value,
      variant: "slate" as const,
    };
    return (
      <Badge variant={cfg.variant} className={cn("gap-1.5", className)}>
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            cfg.variant === "emerald" && "bg-emerald-500",
            cfg.variant === "amber" && "bg-amber-500",
            cfg.variant === "rose" && "bg-rose-500",
            cfg.variant === "slate" && "bg-slate-400"
          )}
        />
        {cfg.label}
      </Badge>
    );
  }

  if (kind === "shopStatus") {
    const cfg = SHOP_STATUS_MAP[value as ShopStatusType] ?? {
      label: value,
      variant: "slate" as const,
    };
    return (
      <Badge variant={cfg.variant} className={cn("gap-1.5", className)}>
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            cfg.variant === "emerald" ? "bg-emerald-500" : "bg-slate-400"
          )}
        />
        {cfg.label}
      </Badge>
    );
  }

  const cfg = ROLE_MAP[value as RoleType] ?? {
    label: value,
    variant: "secondary" as const,
  };
  return (
    <Badge variant={cfg.variant} className={className}>
      {cfg.label}
    </Badge>
  );
}

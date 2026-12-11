import { cn } from "@/lib/utils";
import { formatCents } from "@/lib/format";

export interface MoneyTextProps {
  cents: number | null | undefined;
  signed?: boolean;
  fallback?: string;
  className?: string;
}

export function MoneyText({
  cents,
  signed = false,
  fallback = "未配置",
  className,
}: MoneyTextProps) {
  if (cents === null || cents === undefined) {
    return (
      <span className={cn("text-slate-400 text-xs font-normal", className)}>
        {fallback}
      </span>
    );
  }

  const semanticColor = signed
    ? cents > 0
      ? "text-emerald-600"
      : cents < 0
      ? "text-rose-600"
      : "text-slate-700"
    : cents < 0
    ? "text-rose-600"
    : "text-slate-900";

  return (
    <span className={cn("tabular-nums font-medium", semanticColor, className)}>
      {formatCents(cents, { showPlusSign: signed })}
    </span>
  );
}

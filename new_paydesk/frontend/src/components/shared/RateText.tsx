import { cn } from "@/lib/utils";
import { formatRateBp } from "@/lib/format";

export interface RateTextProps {
  rateBp: number | null | undefined;
  fallback?: string;
  className?: string;
}

export function RateText({
  rateBp,
  fallback = "继承默认",
  className,
}: RateTextProps) {
  if (rateBp === null || rateBp === undefined) {
    return (
      <span className={cn("text-slate-400 text-xs font-normal", className)}>
        {fallback}
      </span>
    );
  }

  return (
    <span className={cn("tabular-nums font-medium text-slate-900", className)}>
      {formatRateBp(rateBp)}
    </span>
  );
}

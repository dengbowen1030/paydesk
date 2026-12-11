import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { M5 } from "@/api/m5";

export function FinanceWarnings({ warnings }: { warnings: (M5["FinanceWarning"] | string)[] }) {
  if (!warnings.length) return null;
  return <div role="status" className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{warnings.map((warning, index) => <p key={index} className="break-words">{typeof warning === "string" ? warning : warning.message}</p>)}</div>;
}
export function HistoricalNote({ children }: { children?: ReactNode }) {
  return <p className="rounded-md bg-slate-100 p-3 text-sm text-slate-600">{children ?? "历史计算值不代表已完成或已发薪；公布和付款状态未知。修订会保留版本，原始备份不变。"}</p>;
}
export function LegacyState({ inputState, isFuture }: { inputState?: string; isFuture?: boolean }) {
  return <div className="flex flex-wrap gap-1.5"><Badge variant="slate">历史</Badge>{inputState && <Badge variant={inputState === "recorded" ? "outline" : "amber"}>{({ blank: "空白输入", partial: "部分输入", recorded: "已录入输入" } as Record<string, string>)[inputState] ?? inputState}</Badge>}{isFuture && <Badge variant="amber">未来班次</Badge>}<Badge variant="slate">完成状态未知</Badge></div>;
}

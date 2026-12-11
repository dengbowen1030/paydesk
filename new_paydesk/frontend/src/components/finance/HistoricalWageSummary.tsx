import { Badge } from "@/components/ui/badge";
import { AmountRow } from "@/components/pay/PayShared";
import { MoneyText } from "@/components/shared/MoneyText";
import type { M5 } from "@/api/m5";

type Summary = { historicalCalculatedCents?: number; historicalRecordCount?: number; historicalIncompleteCount?: number; historicalFutureCount?: number; historicalItems?: M5["HistoricalWageSourceItem"][] };
export function HistoricalWageSummary({ data, expanded = false }: { data: Summary; expanded?: boolean }) {
  if (!data.historicalRecordCount) return null;
  return <div className="min-w-0 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"><AmountRow label="历史计算值（旧口径）" cents={data.historicalCalculatedCents} signed /><p className="text-xs tabular-nums text-slate-500">历史输入 {data.historicalRecordCount} 条 · 不完整 {data.historicalIncompleteCount ?? 0} 条 · 未来 {data.historicalFutureCount ?? 0} 条</p><div className="flex flex-wrap gap-1.5"><Badge variant="slate">完成状态未知</Badge><Badge variant="slate">历史公布状态未知</Badge><Badge variant="slate">历史付款状态未知</Badge></div>{expanded && <><p className="text-xs text-slate-500">导入计算值独立展示，不自动形成已确认或已公布工资；历史修订保留版本。</p>{!!data.historicalItems?.length && <details><summary className="min-h-[44px] cursor-pointer py-3">查看历史计算来源</summary><div className="space-y-2">{data.historicalItems.map(item => <div key={item.recordId} className="flex flex-wrap justify-between gap-2 border-t pt-2"><span className="tabular-nums">{item.date} · {item.inputState === "blank" ? "空白输入" : item.inputState === "partial" ? "部分输入" : "已录入输入"}</span><MoneyText cents={item.calculatedCents} signed /></div>)}</div></details>}</>}</div>;
}

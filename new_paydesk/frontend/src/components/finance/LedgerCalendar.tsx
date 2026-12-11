import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Ledger, M5 } from "@/api/m5";
import { cn } from "@/lib/utils";

export function LedgerCalendar({ month, items, missing, selected, onSelect }: { month: string; items: Ledger[]; missing: M5["MissingLedgerDay"][]; selected: string; onSelect: (date: string) => void }) {
  const [year, number] = month.split("-").map(Number);
  const offset = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return <Card className="min-w-0"><CardHeader className="pb-3"><CardTitle className="tabular-nums">{month}</CardTitle></CardHeader><CardContent><div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-500">{["一", "二", "三", "四", "五", "六", "日"].map(day => <span key={day}>{day}</span>)}{Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: days }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    const recorded = items.filter(item => item.date === date && !item.voided).length, absent = missing.filter(item => item.date === date).length;
    return <Button key={date} type="button" variant="ghost" aria-label={`${date} ${recorded ? `已录${recorded}店` : "未录入"}${absent && recorded ? `，缺${absent}店` : ""}`} aria-pressed={date === selected} onClick={() => onSelect(date)} className={cn("h-auto min-h-[48px] min-w-0 flex-col gap-0.5 px-0 py-1 tabular-nums", recorded ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-500", absent && recorded && "bg-amber-50 text-amber-800", date === selected && "ring-2 ring-inset ring-slate-900")}><span>{index + 1}</span><span className="text-[9px]">{recorded ? absent ? "缺部分" : "已录" : "未录"}</span></Button>;
  })}</div></CardContent></Card>;
}

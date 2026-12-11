import type { ReactNode } from "react";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { MoneyText } from "@/components/shared/MoneyText";
import { formatBeijingDateTime } from "@/lib/format";

export function PayTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <header className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1 className="text-xl font-semibold text-slate-900">{title}</h1><p className="mt-1 text-sm text-slate-500">{description}</p></div>{action}</header>;
}
export function Field({ id, label, value, onChange, type = "text", disabled, max, maxLength, placeholder }: { id: string; label: string; value: string; onChange: (value: string) => void; type?: string; disabled?: boolean; max?: string; maxLength?: number; placeholder?: string }) {
  return <div className="min-w-0 space-y-1.5"><Label htmlFor={id}>{label}</Label><Input id={id} value={value} type={type} onChange={event => onChange(event.target.value)} disabled={disabled} max={max} maxLength={maxLength} placeholder={placeholder} className="min-h-[44px] min-w-0 tabular-nums" /></div>;
}
export function NoteField({ id, label = "操作原因", value, onChange, disabled, maxLength = 500 }: { id: string; label?: string; value: string; onChange: (value: string) => void; disabled?: boolean; maxLength?: number }) {
  return <div className="min-w-0 space-y-1.5"><Label htmlFor={id}>{label}</Label><Textarea id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} maxLength={maxLength} /></div>;
}
export function Choice({ id, label, value, onChange, options, disabled, placeholder = "请选择" }: { id: string; label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string; disabled?: boolean }[]; disabled?: boolean; placeholder?: string }) {
  return <div className="min-w-0 space-y-1.5"><Label htmlFor={id}>{label}</Label><Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger id={id} aria-label={label} className="min-h-[44px] min-w-0"><SelectValue placeholder={placeholder} /></SelectTrigger><SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>)}</SelectContent></Select></div>;
}
export function PayFilters({ open, onOpen, children }: { open: boolean; onOpen: (open: boolean) => void; children: ReactNode }) {
  return <><div className="hidden min-w-0 flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm md:flex">{!open && children}</div><Button className="w-full md:hidden" size="touch" variant="outline" onClick={() => onOpen(true)}><Filter />筛选条件</Button><Sheet open={open} onOpenChange={onOpen}><SheetContent side="bottom"><SheetHeader><SheetTitle>筛选条件</SheetTitle><SheetDescription>选择范围后查看对应记录。</SheetDescription></SheetHeader><div className="grid min-w-0 gap-4">{children}</div><Button size="touch" onClick={() => onOpen(false)}>查看结果</Button></SheetContent></Sheet></>;
}
export function MutationNotice({ mutation, refresh }: { mutation: { error: string | null; retryable: boolean; conflict: boolean; isSubmitting: boolean; retry: () => void }; refresh?: () => void }) {
  return <div className="space-y-2"><ErrorNotice error={mutation.error} />{mutation.retryable && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><p>提交结果尚未确认，重试会原样核实本次操作。</p><Button size="touch" variant="outline" className="mt-2" disabled={mutation.isSubmitting} onClick={mutation.retry}>{mutation.isSubmitting ? "正在重试…" : "重试本次操作"}</Button></div>}{mutation.conflict && refresh && <div className="text-sm text-rose-700"><p>数据版本已变化。请刷新并重新检查；本次操作不会自动重发。</p><Button size="touch" variant="outline" className="mt-2" onClick={refresh}>刷新并重新检查</Button></div>}</div>;
}
export function AmountRow({ label, cents, signed = false }: { label: string; cents: number | null | undefined; signed?: boolean }) {
  return <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"><span className="text-slate-500">{label}</span><MoneyText cents={cents} signed={signed} className="text-right" /></div>;
}
type HistoryEvent = { id: number; actorName: string; createdAt: string; reason: string; action?: string; kind?: string; before?: unknown; after?: unknown };
const eventLabels: Record<string, string> = { create: "新建", clone: "复制新版本", set_default: "切换默认", archive: "归档", update: "修改", void: "作废", confirm: "确认", reset: "退回", publish: "公布", cancel: "撤销", draft: "保存草稿" };
export function EventHistory({ events, title = "操作历史" }: { events: HistoryEvent[]; title?: string }) {
  return <details className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3"><summary className="min-h-[44px] cursor-pointer py-2 text-sm font-medium text-slate-700">{title} <span className="tabular-nums">（{events.length}）</span></summary>{events.length ? <ol className="space-y-3 border-t border-slate-200 pt-3">{events.map(event => <li key={event.id} className="min-w-0 text-sm"><p className="break-words font-medium">{event.actorName} · {eventLabels[event.action ?? event.kind ?? ""] ?? "记录更新"}</p><p className="text-xs tabular-nums text-slate-500">{formatBeijingDateTime(event.createdAt)}</p><p className="mt-1 break-words text-slate-600">{event.reason || "无备注"}</p></li>)}</ol> : <p className="text-sm text-slate-500">暂无历史记录</p>}</details>;
}

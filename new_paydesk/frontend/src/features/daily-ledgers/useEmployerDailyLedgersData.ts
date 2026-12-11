import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import { m5Api, type Ledger, type M5 } from "@/api/m5";
import { getBeijingTodayYmd, centsToYuanInput } from "@/lib/format";
import { requireReason } from "@/features/pay/shared";
import { cents, monthRange, monthNames } from "@/features/finance/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";

export const dailyFields = [
  ["revenueCents", "闲鱼流水"], ["transferCents", "转账"], ["refundCents", "退款"],
  ["costCents", "成本"], ["adSpendCents", "投流"], ["shareCents", "租号分成（仅参考）"],
] as const;
type AmountKey = typeof dailyFields[number][0];
type Draft = { id: string | null; version: number; historical: boolean; shopId: string; date: string; note: string; reason: string; refundManual: boolean; transferManual: boolean; referenceRefundCents: number | null; referenceTransferCents: number | null } & Record<AmountKey, string>;
export type LedgerView = "daily" | "month" | "half" | "year";
export function useEmployerDailyLedgersData() {
  const today = getBeijingTodayYmd();
  const [month, setMonthValue] = React.useState(today.slice(0, 7));
  const [view, setView] = React.useState<LedgerView>("daily"), [shopId, setShopId] = React.useState("all");
  const [selectedDate, setSelectedDate] = React.useState(today), [includeVoided, setIncludeVoided] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false), [draft, setDraft] = React.useState<Draft | null>(null);
  const [action, setAction] = React.useState<{ item: Ledger; kind: "void" | "restore" } | null>(null);
  const [historicalConfirm, setHistoricalConfirm] = React.useState(false);
  const year = Number(month.slice(0, 4)), months = view === "year" ? monthNames(year) : view === "half" ? monthNames(year, Number(month.slice(5)) <= 6 ? 1 : 7, 6) : [month];
  const range = { dateFrom: monthRange(months[0]).dateFrom, dateTo: monthRange(months[months.length - 1]).dateTo };
  const mutation = useM5Mutation(`ledgers:${month}:${view}:${shopId}:${draft?.id ?? "new"}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const query = useQuery({ queryKey: ["m5", "ledgers", range.dateFrom, range.dateTo, shopId, includeVoided], queryFn: () => m5Api.ledgers({ ...range, shopId: shopId === "all" ? undefined : shopId, includeVoided }), enabled: /^\d{4}-\d{2}$/.test(month) });
  const schedules = useQuery({ queryKey: ["schedules", "ledger-day", selectedDate, shopId], queryFn: () => m2Api.getSchedules({ date: selectedDate, shopId: shopId === "all" ? undefined : shopId, includeHistorical: true }), enabled: Boolean(selectedDate) });
  function close() { if (!mutation.locked) { setDraft(null); setHistoricalConfirm(false); mutation.clear(); } }
  function open(item?: Ledger, date = selectedDate) {
    if (mutation.locked) return;
    mutation.clear(); setHistoricalConfirm(false);
    setDraft(item ? { id: item.id, version: item.version, historical: item.isHistorical, shopId: item.shopId, date: item.date, note: item.note, reason: "", refundManual: item.refundManual, transferManual: item.transferManual, referenceRefundCents: item.referenceRefundCents, referenceTransferCents: item.referenceTransferCents, ...Object.fromEntries(dailyFields.map(([key]) => [key, centsToYuanInput(item[key])])) } as Draft : { id: null, version: 0, historical: false, shopId: shopId === "all" ? "" : shopId, date, note: "", reason: "", refundManual: false, transferManual: false, referenceRefundCents: null, referenceTransferCents: null, revenueCents: "", transferCents: "0", refundCents: "0", costCents: "0", adSpendCents: "0", shareCents: "0" });
  }
  function save(confirmed = false) {
    if (!draft || mutation.locked || mutation.conflict) return;
    try {
      if (!draft.shopId || !draft.date) throw new Error("请选择门店和日期");
      const amounts = Object.fromEntries(dailyFields.map(([key, label]) => [key, cents(draft[key], label)])) as Pick<M5["CreateDailyLedgerRequest"], AmountKey>;
      const body: M5["UpdateDailyLedgerRequest"] = { ...amounts, shopId: draft.shopId, date: draft.date, refundManual: draft.refundManual, transferManual: draft.transferManual, note: draft.note, reason: requireReason(draft.reason), version: draft.version };
      if (draft.historical && !confirmed) { setHistoricalConfirm(true); return; }
      const target = draft.id;
      void mutation.run(requestId => m5Api.saveLedger(target, body, requestId), target ? "流水修订已保存" : "流水已录入", () => { setDraft(null); setHistoricalConfirm(false); });
    } catch (error) { mutation.setError((error as Error).message); }
  }
  function performAction(reason = "") {
    if (!action || mutation.locked) return;
    try {
      const target = action, body = { version: target.item.version, reason: requireReason(reason) };
      void mutation.run(requestId => m5Api.ledgerAction(target.item.id, target.kind, body, requestId), target.kind === "void" ? "流水已作废" : "流水已恢复", () => setAction(null));
    } catch (error) { mutation.setError((error as Error).message); }
  }
  return { month, setMonth: (value: string) => { if (value) { setMonthValue(value); setSelectedDate(`${value}-01`); setDraft(null); } }, view, setView, months, shopId, setShopId, selectedDate, setSelectedDate, includeVoided, setIncludeVoided, mobileOpen, setMobileOpen, shops: shops.data?.items ?? [], query, schedules, draft, open, close, patch: (patch: Partial<Draft>) => { if (!mutation.locked && !mutation.conflict) setDraft(current => current ? { ...current, ...patch } : current); }, save, mutation, action, setAction, performAction, historicalConfirm, setHistoricalConfirm,
    refresh: async () => { setDraft(null); setAction(null); setHistoricalConfirm(false); mutation.clear(); await query.refetch(); } };
}

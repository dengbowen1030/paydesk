import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m5Api, type Expense, type M5 } from "@/api/m5";
import { useManagerToday } from "@/components/employer/useManagerToday";
import { centsToYuanInput } from "@/lib/format";
import { requireReason } from "@/features/pay/shared";
import { cents } from "@/features/finance/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";

type Draft = { id: string | null; version: number; historical: boolean; shopId: string; date: string; nature: "income" | "expense"; type: string; amount: string; note: string; reason: string };
export function useEmployerExpensesData() {
  const today = useManagerToday();
  const [selectedMonth, setMonth] = React.useState<string | null>(null);
  const month = selectedMonth ?? today.slice(0, 7);
  const [shopId, setShopId] = React.useState("all");
  const [includeVoided, setIncludeVoided] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft | null>(null), [voidTarget, setVoidTarget] = React.useState<Expense | null>(null), [historicalConfirm, setHistoricalConfirm] = React.useState(false);
  const mutation = useM5Mutation(`expenses:${month}:${shopId}:${draft?.id ?? "new"}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listManagerShops });
  const query = useQuery({ queryKey: ["m5", "expenses", month, shopId, includeVoided], queryFn: () => m5Api.expenses({ month: month || undefined, shopId: shopId === "all" ? undefined : shopId, includeVoided }) });
  function open(item?: Expense) {
    if (mutation.locked || item?.voided) return; mutation.clear();
    setDraft(item ? { id: item.id, version: item.version, historical: item.isHistorical, shopId: item.shopId, date: item.date, nature: item.nature, type: item.type, amount: centsToYuanInput(item.amountCents), note: item.note, reason: "" } : { id: null, version: 0, historical: false, shopId: shopId === "all" ? "" : shopId, date: today, nature: "expense", type: "其他", amount: "", note: "", reason: "" });
  }
  function close() { if (!mutation.locked) { setDraft(null); setHistoricalConfirm(false); mutation.clear(); } }
  function save(confirmed = false) {
    if (!draft || mutation.locked || mutation.conflict) return;
    try {
      const amountCents = cents(draft.amount); if (amountCents <= 0) throw new Error("收支金额须大于0");
      if (draft.date > today) throw new Error("收支日期不能晚于今天");
      if (!draft.shopId || !draft.date || !draft.type.trim()) throw new Error("请选择门店、日期并填写分类");
      const target = draft.id, body: M5["UpdateExpenseRequest"] = { shopId: draft.shopId, date: draft.date, nature: draft.nature, type: draft.type.trim(), amountCents, note: draft.note, reason: requireReason(draft.reason), version: draft.version };
      if (draft.historical && !confirmed) { setHistoricalConfirm(true); return; }
      void mutation.run(requestId => m5Api.saveExpense(target, body, requestId), "收支记录已保存", () => { setDraft(null); setHistoricalConfirm(false); });
    } catch (error) { mutation.setError((error as Error).message); }
  }
  function voidRecord(reason = "") {
    if (!voidTarget || voidTarget.voided || mutation.locked || mutation.conflict) return;
    try { const target = voidTarget, body = { version: target.version, reason: requireReason(reason) }; void mutation.run(requestId => m5Api.voidExpense(target.id, body, requestId), "收支记录已作废", () => setVoidTarget(null)); } catch (error) { mutation.setError((error as Error).message); }
  }
  return { today, month, setMonth, shopId, setShopId, includeVoided, setIncludeVoided, shopsQuery: shops, query, shops: shops.data?.items ?? [], draft, open, close, patch: (patch: Partial<Draft>) => { if (!mutation.locked && !mutation.conflict) setDraft(value => value ? { ...value, ...patch } : value); }, save, mutation, voidTarget, setVoidTarget, voidRecord, historicalConfirm, setHistoricalConfirm,
    refresh: async () => { setDraft(null); setVoidTarget(null); setHistoricalConfirm(false); mutation.clear(); await query.refetch(); } };
}

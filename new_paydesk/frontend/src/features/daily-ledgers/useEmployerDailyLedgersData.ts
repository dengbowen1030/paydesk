import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { getWeekMondayYmd, addDaysYmd } from "@/lib/format";
import { m2Api } from "@/api/m2";
import { m5Api, type Ledger, type M5 } from "@/api/m5";
import { useManagerToday } from "@/components/employer/useManagerToday";
import { centsToYuanInput } from "@/lib/format";
import { requireReason } from "@/features/pay/shared";
import { cents, monthRange, monthNames } from "@/features/finance/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";

export const dailyFields = [
  ["revenueCents", "闲鱼流水"],
  ["transferCents", "转账"],
  ["refundCents", "退款"],
  ["costCents", "成本"],
  ["adSpendCents", "投流"],
  ["shareCents", "租号分成（仅参考）"],
] as const;
type AmountKey = (typeof dailyFields)[number][0];
type Draft = {
  linkedBusiness: boolean;
  id: string | null;
  version: number;
  historical: boolean;
  shopId: string;
  date: string;
  note: string;
  reason: string;
  refundManual: boolean;
  transferManual: boolean;
  referenceRefundCents: number | null;
  referenceTransferCents: number | null;
} & Record<AmountKey, string>;
export type LedgerView = "week" | "month" | "year";
export function useEmployerDailyLedgersData() {
  const today = useManagerToday();
  const client = useQueryClient();
  const [view, setView] = React.useState<LedgerView>("month");
  const [manualDate, setSelectedDate] = React.useState("");
  const selectedDate = manualDate || today,
    month = selectedDate.slice(0, 7);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [action, setAction] = React.useState<{ item: Ledger; kind: "void" | "restore" } | null>(null);
  const [historicalConfirm, setHistoricalConfirm] = React.useState(false);
  const year = Number(month.slice(0, 4)),
    months = view === "year" ? monthNames(year) : [month];
  const monday = getWeekMondayYmd(selectedDate);
  const range =
    view === "week"
      ? { dateFrom: monday, dateTo: addDaysYmd(monday, 6) }
      : { dateFrom: monthRange(months[0]).dateFrom, dateTo: monthRange(months[months.length - 1]).dateTo };
  if (range.dateTo > today) range.dateTo = today;
  if (range.dateFrom < "1900-01-01") range.dateFrom = "1900-01-01";
  const mutation = useM5Mutation(
    `ledgers:${selectedDate}:${view}:${draft?.shopId ?? ""}:${draft?.id ?? "new"}`,
  );
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  // Use the same snapshot for the store picker, all-store totals and individual entries.
  const ledgerKey = ["m5", "ledgers", range.dateFrom, range.dateTo, "all", true];
  const query = useQuery({
    queryKey: ledgerKey,
    queryFn: () => m5Api.ledgers({ ...range, includeVoided: true }),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });
  const schedules = useQuery({
    queryKey: ["schedules", "ledger-day", selectedDate, "all"],
    queryFn: () =>
      m2Api.getSchedules({
        date: selectedDate,
        includeHistorical: true,
      }),
    enabled: Boolean(selectedDate) && view !== "year",
  });
  function close() {
    if (!mutation.locked) {
      setDraft(null);
      setHistoricalConfirm(false);
      mutation.clear();
    }
  }
  function open(item?: Ledger, date = selectedDate, targetShop = "") {
    if (mutation.locked) return;
    setSelectedDate(item?.date ?? date);
    mutation.clear();
    setHistoricalConfirm(false);
    setDraft(
      item
        ? ({
            linkedBusiness: item.linkedBusiness,
            id: item.id,
            version: item.version,
            historical: item.isHistorical,
            shopId: item.shopId,
            date: item.date,
            note: item.note,
            reason: "",
            refundManual: item.refundManual,
            transferManual: item.transferManual,
            referenceRefundCents: item.referenceRefundCents,
            referenceTransferCents: item.referenceTransferCents,
            ...Object.fromEntries(dailyFields.map(([key]) => [key, centsToYuanInput(item[key])])),
          } as Draft)
        : {
            linkedBusiness: true,
            id: null,
            version: 0,
            historical: false,
            shopId: targetShop,
            date,
            note: "",
            reason: "",
            refundManual: false,
            transferManual: false,
            referenceRefundCents: null,
            referenceTransferCents: null,
            revenueCents: "",
            transferCents: "0",
            refundCents: "0",
            costCents: "0",
            adSpendCents: "",
            shareCents: "0",
          },
    );
  }
  function save(confirmed = false, onSaved?: () => void) {
    if (!draft || mutation.locked || mutation.conflict) return;
    try {
      if (!draft.shopId || !draft.date) throw new Error("请选择门店和日期");
      if (draft.date > today) throw new Error("实际经营记录不能录入未来日期");
      const amounts = Object.fromEntries(
        dailyFields.map(([key, label]) => {
          // Linked amounts are recomputed from confirmed business at write time.
          const linked = draft.linkedBusiness && ["transferCents", "refundCents", "costCents"].includes(key);
          const optional = key === "shareCents" && !draft[key].trim();
          return [key, linked || optional ? 0 : cents(draft[key], label)];
        }),
      ) as Pick<M5["CreateDailyLedgerRequest"], AmountKey>;
      const body: M5["UpdateDailyLedgerRequest"] = {
        ...amounts,
        linkedBusiness: draft.linkedBusiness,
        shopId: draft.shopId,
        date: draft.date,
        refundManual: draft.refundManual,
        transferManual: draft.transferManual,
        note: draft.note,
        reason: requireReason(draft.reason),
        version: draft.version,
      };
      if (draft.historical && !confirmed) {
        setHistoricalConfirm(true);
        return;
      }
      const target = draft.id;
      void mutation.run(
        (requestId) => m5Api.saveLedger(target, body, requestId),
        target ? "流水修订已保存" : "流水已录入",
        ({ ledger }) => {
          client.setQueryData<M5["DailyLedgersResponse"]>(
            ledgerKey,
            (current) =>
              current && {
                ...current,
                items: [ledger, ...current.items.filter((item) => item.id !== ledger.id)],
                missingDays: current.missingDays.filter(
                  (day) => day.shopId !== ledger.shopId || day.date !== ledger.date,
                ),
              },
          );
          setDraft(null);
          setHistoricalConfirm(false);
          onSaved?.();
        },
      );
    } catch (error) {
      mutation.setError((error as Error).message);
    }
  }
  function performAction(reason = "") {
    if (!action || mutation.locked) return;
    try {
      const target = action,
        body = { version: target.item.version, reason: requireReason(reason) };
      void mutation.run(
        (requestId) => m5Api.ledgerAction(target.item.id, target.kind, body, requestId),
        target.kind === "void" ? "流水已作废" : "流水已恢复",
        () => setAction(null),
      );
    } catch (error) {
      mutation.setError((error as Error).message);
    }
  }
  return {
    today,
    shopsLoading: shops.isPending,
    shopError: shops.error,
    retryShops: shops.refetch,
    range,
    month,
    view,
    setView,
    months,
    selectedDate,
    setSelectedDate,
    shops: shops.data?.items ?? [],
    query,
    schedules,
    draft,
    open,
    close,
    patch: (patch: Partial<Draft>) => {
      if (!mutation.locked && !mutation.conflict)
        setDraft((current) => (current ? { ...current, ...patch } : current));
    },
    save,
    mutation,
    action,
    setAction,
    performAction,
    historicalConfirm,
    setHistoricalConfirm,
    refresh: async () => {
      setDraft(null);
      setAction(null);
      setHistoricalConfirm(false);
      mutation.clear();
      await query.refetch();
    },
  };
}

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m5Api, type M5 } from "@/api/m5";
import { useManagerToday } from "@/components/employer/useManagerToday";
import { centsToYuanInput } from "@/lib/format";
import { cents, monthRange } from "@/features/finance/shared";
import { requireReason } from "@/features/pay/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";

export function useEmployerProfitReportsData() {
  const today = useManagerToday();
  const qc = useQueryClient();
  const [period, setMonth] = React.useState<string | null>(null);
  const month = period ?? today.slice(0, 7);
  const year = month.slice(0, 4);
  const [mode, setMode] = React.useState("month"),
    [shopId, setShopId] = React.useState("all");
  const range = mode === "month" ? monthRange(month) : { dateFrom: year + "-01-01", dateTo: year + "-12-31" };
  const ledgers = useQuery({
    queryKey: ["m5", "ledgers", range.dateFrom, range.dateTo, shopId, false],
    queryFn: () =>
      m5Api.ledgers({ ...range, shopId: shopId === "all" ? undefined : shopId, includeVoided: false }),
  });
  const [fee, setFee] = React.useState<{ item: M5["MonthFeeItem"]; amount: string; reason: string } | null>(
      null,
    ),
    [historicalConfirm, setHistoricalConfirm] = React.useState(false);
  const mutation = useM5Mutation(`profit:${month}:${mode}:${shopId}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const query = useQuery({
    queryKey: ["m5", "profit", mode === "month" ? month : year, mode, shopId],
    queryFn: () =>
      m5Api.profit({
        year: Number(month.slice(0, 4)),
        month: mode === "month" ? month : undefined,
        shopId: shopId === "all" ? undefined : shopId,
      }),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });
  const fees = useQuery({
    queryKey: ["m5", "fees", month, shopId],
    queryFn: () => m5Api.fees(month, shopId === "all" ? undefined : shopId),
    enabled: Boolean(month),
  });
  function openFee(item: M5["MonthFeeItem"]) {
    if (!mutation.locked && item.month <= today.slice(0, 7)) {
      mutation.clear();
      setFee({ item, amount: centsToYuanInput(item.amountCents), reason: "" });
    }
  }
  function saveFee(confirmed = false) {
    if (!fee || mutation.locked || mutation.conflict) return;
    try {
      const target = fee.item,
        body = { amountCents: cents(fee.amount), version: target.version, reason: requireReason(fee.reason) };
      if (target.isHistorical && !confirmed) {
        setHistoricalConfirm(true);
        return;
      }
      void mutation.run(
        (requestId) => m5Api.saveFee(target.shopId, target.month, body, requestId),
        "月度抽成已保存",
        () => {
          setFee(null);
          setHistoricalConfirm(false);
          void qc.invalidateQueries({ queryKey: ["audit-logs"] });
        },
      );
    } catch (error) {
      mutation.setError((error as Error).message);
    }
  }
  function closeFee() {
    if (mutation.locked) return;
    setFee(null);
    setHistoricalConfirm(false);
    mutation.clear();
  }
  async function reloadFee() {
    closeFee();
    await Promise.all([fees.refetch(), qc.invalidateQueries({ queryKey: ["m5", "profit"] })]);
  }
  return {
    month,
    setMonth,
    mode,
    setMode,
    shopId,
    setShopId,
    today,
    year,
    ledgers,
    shopsQuery: shops,
    shops: shops.data?.items ?? [],
    query,
    fees,
    fee,
    openFee,
    patchFee: (patch: { amount?: string; reason?: string }) => {
      if (!mutation.locked) setFee((current) => (current ? { ...current, ...patch } : current));
    },
    closeFee,
    reloadFee,
    saveFee,
    mutation,
    historicalConfirm,
    setHistoricalConfirm,
  };
}

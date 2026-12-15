import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { m5Api } from "@/api/m5";
import { listDateRangeYmd } from "@/lib/format";
import { buildLedgerReport, type Grain } from "./ledgerReport";
import type { useEmployerDailyLedgersData } from "./useEmployerDailyLedgersData";

type Data = ReturnType<typeof useEmployerDailyLedgersData>;

export function useLedgerReport(data: Data, ids: string[], grain: Grain) {
  const { range, today, query } = data;
  const dates = useMemo(
    () => listDateRangeYmd(range.dateFrom, range.dateTo, 366),
    [range.dateFrom, range.dateTo],
  );
  const annual = grain === "month";
  const spans = annual ? [data.month.slice(0, 4)] : [...new Set(dates.map((s) => s.slice(0, 7)))];
  // A calendar week can include two reporting months (even two years).
  const requests = ids.flatMap((shopId) => spans.map((span) => ({ shopId, span })));
  const pay = useQueries({
    queries: requests.map(({ shopId, span }) => ({
      queryKey: ["m5", "ledger-pay", span, shopId],
      queryFn: () =>
        m5Api.profit({ shopId, year: Number(span.slice(0, 4)), month: annual ? undefined : span }),
      enabled: !!query.data,
    })),
  });
  const wages = new Map<string, number>();
  pay.forEach((result, i) => {
    if (!result.data || result.isError) return;
    const { periods, warnings } = result.data;
    if (warnings.some((w) => w.code === "HISTORICAL_INPUT_INCOMPLETE")) return;
    const invalid = new Set(
      warnings.flatMap((w) =>
        w.date && ["WAGE_NOT_READY", "HISTORICAL_LIVE_CONFLICT"].includes(w.code)
          ? [w.date.slice(0, annual ? 7 : 10)]
          : [],
      ),
    );
    for (const p of periods)
      if (!invalid.has(p.period)) wages.set(p.period + requests[i].shopId, p.wagesCents);
  });
  const input = {
    inactive: new Set(data.shops.filter((s) => s.status === "inactive").map((s) => s.id)),
    dates,
    grain,
    items: query.data?.items ?? [],
    missingDays: query.data?.missingDays ?? [],
    today,
  };
  const report = buildLedgerReport({ ...input, ids, wages: (id, key) => wages.get(key + id) ?? null });
  const allStores = () =>
    buildLedgerReport({ ...input, ids: data.shops.map((s) => s.id), wages: () => null }).total;
  const failed = pay.filter((q) => q.isError);
  return {
    ...report,
    allStores,
    payError: failed[0]?.error,
    retryPay: () => failed.forEach((q) => void q.refetch()),
  };
}

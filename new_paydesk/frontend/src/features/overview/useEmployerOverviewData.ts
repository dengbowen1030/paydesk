import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import { m5Api } from "@/api/m5";
import { addDaysYmd, getWeekMondayYmd } from "@/lib/format";
import { useManagerToday } from "@/components/employer/useManagerToday";

export function useEmployerOverviewData() {
  const today = useManagerToday();
  const [chosen, setMonth] = useState("");
  const month = chosen || today.slice(0, 7);
  const [selection, setSelection] = useState<string[]>([]);
  const start = getWeekMondayYmd(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDaysYmd(start, i));
  const report = useQuery({
    queryKey: ["m5", "profit", month, "month", "all"],
    queryFn: () => m5Api.profit({ month, year: Number(month.slice(0, 4)) }),
    enabled: /^\d{4}-\d{2}$/.test(month),
  });
  const week = useQuery({
    queryKey: ["schedules", "manager-overview", start],
    queryFn: () => m2Api.getWeekSchedules({ date: start }),
    refetchInterval: 30_000,
  });
  const directory = useQuery({ queryKey: ["shops"], queryFn: m1Api.listManagerShops });
  const shifts = week.data?.role === "manager" ? week.data.items : [];
  const shops = (directory.data?.items ?? []).filter(
    (s) => s.status === "active" || shifts.some((v) => v.shopIds.includes(s.id)),
  );
  const ids = selection.filter((id) => shops.some((s) => s.id === id));
  const visible = ids.length ? shops.filter((s) => ids.includes(s.id)) : shops;
  const byCell = new Map<string, string[]>();
  for (const row of shifts) {
    for (const shop of row.shopIds) {
      const key = JSON.stringify([shop, row.date, row.slot]);
      const names = byCell.get(key) ?? [];
      names.push(row.employeeName);
      byCell.set(key, names);
    }
  }
  return { today, dates, month, setMonth, report, week, directory, shops, visible, ids, setSelection, byCell };
}

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { getBeijingTodayYmd } from "@/lib/format";

// Use the receipt time of the cached sample rather than resetting the clock on remount.
export function useManagerToday() {
  const { data, dataUpdatedAt } = useQuery({
    queryKey: ["server-time"],
    queryFn: () => m1Api.getServerTime(),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
  });
  const [day, setDay] = useState(() => getBeijingTodayYmd());
  useEffect(() => {
    const offset = data?.epochMs ? data.epochMs - dataUpdatedAt : 0;
    const update = () => setDay(getBeijingTodayYmd(Date.now() + offset));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [data, dataUpdatedAt]);
  return day;
}

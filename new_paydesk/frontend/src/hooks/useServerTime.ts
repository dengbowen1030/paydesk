import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { formatBeijingDateTime } from "@/lib/format";

/**
 * 读取服务端北京时间 (/api/v1/time)，在本地以 1 秒步进平滑走字，并定期向服务端重新校准偏移量
 */
export function useServerTime(enabled = true) {
  const { data, isError } = useQuery({
    queryKey: ["server-time"],
    queryFn: () => m1Api.getServerTime(),
    enabled,
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 1,
  });

  const offsetRef = React.useRef<number>(0);
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());

  React.useEffect(() => {
    if (data?.epochMs) {
      offsetRef.current = data.epochMs - Date.now();
      setNowMs(Date.now() + offsetRef.current);
    }
  }, [data]);

  React.useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + offsetRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  return {
    calibrated: Boolean(data) && !isError,
    formattedTime: formatBeijingDateTime(nowMs),
    tz: data?.tz ?? "Asia/Shanghai",
  };
}

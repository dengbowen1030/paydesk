import * as React from "react";
import type { EChartsType, EChartsOption } from "echarts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/format";

type Series = { name: string; data: (number | null)[] };
export function FinanceChart({
  title,
  labels,
  series,
  type = "bar",
  stacked = false,
}: {
  title: string;
  labels: string[];
  series: Series[];
  type?: "bar" | "line";
  stacked?: boolean;
}) {
  const element = React.useRef<HTMLDivElement>(null),
    instance = React.useRef<EChartsType | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const option: EChartsOption = React.useMemo(
    () => ({
      color: ["#7c2ee6", "#087c73", "#b30825", "#d97706", "#0284c7"],
      animation: false,
      aria: { enabled: true },
      legend: { top: 0, left: 0, type: "scroll" },
      grid: { left: 4, right: 12, bottom: 8, top: 34, containLabel: true },
      tooltip: {
        trigger: "axis",
        renderMode: "richText",
        valueFormatter: (value) => (typeof value === "number" ? formatCents(value) : "未具备完整数据"),
      },
      xAxis: { type: "category", data: labels, axisLabel: { hideOverlap: true } },
      yAxis: {
        type: "value",
        axisLabel: {
          formatter: (value: number) =>
            Number.isSafeInteger(value) ? formatCents(value, { showSymbol: false }).replace(/\.00$/, "") : "",
        },
      },
      series: series.map((item) => ({
        name: item.name,
        type,
        data: item.data,
        ...(stacked ? { stack: "amounts" } : {}),
        connectNulls: false,
      })),
    }),
    [labels, series, type, stacked],
  );
  const latestOption = React.useRef(option);
  latestOption.current = option;
  React.useEffect(() => {
    let active = true,
      observer: ResizeObserver | null = null;
    const resize = () => instance.current?.resize();
    void import("./chartRuntime")
      .then((echarts) => {
        if (!active || !element.current) return;
        instance.current = echarts.init(element.current, undefined, { renderer: "svg" });
        instance.current.setOption(latestOption.current);
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(resize);
          observer.observe(element.current);
        }
        window.addEventListener("resize", resize);
      })
      .catch(() => {
        if (active) setError("图表暂时无法加载，可查看上方金额明细");
      });
    return () => {
      active = false;
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      instance.current?.dispose();
      instance.current = null;
    };
  }, []);
  React.useEffect(() => {
    instance.current?.setOption(option, true);
  }, [option]);
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-amber-700">{error}</p>
        ) : (
          <div
            ref={element}
            className="pd-fin-chart h-72 w-full min-w-0"
            role="img"
            aria-label={`${title}，缺失值不按零展示`}
          />
        )}
        <p className="text-xs text-slate-500">金额单位：元；缺失或未就绪的数据留空。</p>
      </CardContent>
    </Card>
  );
}

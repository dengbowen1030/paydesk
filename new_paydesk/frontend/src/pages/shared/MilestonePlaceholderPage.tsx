import { CheckCircle2, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { NavItemConfig } from "@/config/navigation";

export interface MilestonePlaceholderPageProps {
  moduleConfig: NavItemConfig;
}

export function MilestonePlaceholderPage({
  moduleConfig,
}: MilestonePlaceholderPageProps) {
  const Icon = moduleConfig.icon;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader className="border-b border-slate-100 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">
                    {moduleConfig.label}
                  </CardTitle>
                  <Badge variant="amber" className="tabular-nums">
                    规划里程碑 · {moduleConfig.milestone}
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  所属导航分组：{moduleConfig.groupTitle}
                </CardDescription>
              </div>
            </div>
            <Badge variant="slate">三段式隔离路由已就绪</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
              <div className="space-y-1">
                <div className="text-sm font-medium text-slate-900">
                  模块核心定位
                </div>
                <p className="text-sm leading-relaxed text-slate-600">
                  {moduleConfig.summary}
                </p>
              </div>
            </div>
          </div>

          {moduleConfig.highlights && moduleConfig.highlights.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {moduleConfig.milestone} 阶段已锁定业务边界
              </div>
              <ul className="space-y-2">
                {moduleConfig.highlights.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2 text-sm text-slate-700"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4 text-xs text-slate-500">
            当前为 Milestone 2（三段式角色硬隔离路由、基础排班与周表、三轮自动抢班、自助退转/换班）交付版本；该模块将在{" "}
            <span className="font-semibold text-slate-700 tabular-nums">
              {moduleConfig.milestone}
            </span>{" "}
            阶段接入真实后端接口与完整交互界面。
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

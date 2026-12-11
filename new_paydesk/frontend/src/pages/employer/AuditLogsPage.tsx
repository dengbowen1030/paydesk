import * as React from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Eye,
  FileCode2,
  Loader2,
  RotateCcw,
  ScrollText,
  Search,
} from "lucide-react";
import { m1Api } from "@/api/m1";
import type { AuditLog } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/EmptyState";
import { ForbiddenCard } from "@/components/shared/ForbiddenCard";
import { TableSkeleton } from "@/components/shared/TableSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { formatBeijingDateTime } from "@/lib/format";

export const TARGET_TYPE_OPTIONS = [
  { value: "all", label: "全部目标类型" },
  { value: "user", label: "人员账号与认证事件 (user)" },
  { value: "shop", label: "门店档案 (shop)" },
  { value: "payroll_defaults", label: "全局薪酬默认 (payroll_defaults)" },
  { value: "shop_settings", label: "分店参数覆盖 (shop_settings)" },
] as const;

export const QUICK_ACTION_OPTIONS = [
  { value: "setup.manager", label: "初始化店长" },
  { value: "auth.login", label: "账号登录" },
  { value: "user.approve", label: "审批通过" },
  { value: "user.disable", label: "停用账号" },
  { value: "user.role", label: "角色变更" },
  { value: "shop.create", label: "新建门店" },
  { value: "settings.payroll-defaults", label: "全局薪酬默认" },
  { value: "settings.shop", label: "分店参数覆盖" },
] as const;

export function AuditLogsPage() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [actorIdFilter, setActorIdFilter] = React.useState<string>("all");
  const [targetTypeFilter, setTargetTypeFilter] =
    React.useState<string>("all");
  const [actionDraft, setActionDraft] = React.useState<string>("");
  const [appliedAction, setAppliedAction] = React.useState<string>("");
  const [selectedLog, setSelectedLog] = React.useState<AuditLog | null>(null);

  const usersQuery = useQuery({
    queryKey: ["users", "audit-lookup"],
    queryFn: () => m1Api.listUsers(),
    enabled: isManager,
  });

  const userNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const u of usersQuery.data?.items ?? []) {
      map.set(u.id, u.name);
    }
    return map;
  }, [usersQuery.data]);

  const auditInfiniteQuery = useInfiniteQuery({
    queryKey: [
      "audit-logs",
      {
        actorId: actorIdFilter === "all" ? null : actorIdFilter,
        targetType: targetTypeFilter === "all" ? null : targetTypeFilter,
        action: appliedAction || null,
      },
    ],
    queryFn: ({ pageParam }) =>
      m1Api.listAuditLogs({
        actorId: actorIdFilter === "all" ? undefined : actorIdFilter,
        targetType: targetTypeFilter === "all" ? undefined : targetTypeFilter,
        action: appliedAction ? appliedAction : undefined,
        cursor: pageParam ?? undefined,
        limit: 50,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isManager,
  });

  if (!user) return null;
  if (!isManager) {
    return <ForbiddenCard />;
  }

  const logs =
    auditInfiniteQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const handleApplyActionSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedAction(actionDraft.trim());
  };

  const handleSelectQuickAction = (actionValue: string) => {
    if (appliedAction === actionValue && actionDraft.trim() === actionValue) {
      setActionDraft("");
      setAppliedAction("");
      return;
    }
    setActionDraft(actionValue);
    setAppliedAction(actionValue);
  };

  const handleResetFilters = () => {
    setActorIdFilter("all");
    setTargetTypeFilter("all");
    setActionDraft("");
    setAppliedAction("");
  };

  const resolveActorDisplay = (actorId: string | null) => {
    if (!actorId) return "系统";
    return userNameMap.get(actorId) ?? actorId;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">操作审计日志</h1>
        <p className="text-sm text-slate-500">
          全站关键治理操作留痕，支持按操作人、目标类型与动作标识精确检索并对比变更前后快照
        </p>
      </div>

      {/* 筛选栏 */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <form
            onSubmit={handleApplyActionSearch}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end"
          >
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">操作人</Label>
              <Select value={actorIdFilter} onValueChange={setActorIdFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="全部操作人" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部操作人</SelectItem>
                  {(usersQuery.data?.items ?? []).map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}（{u.role === "manager" ? "店长" : "员工"}）
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">目标类型</Label>
              <Select
                value={targetTypeFilter}
                onValueChange={setTargetTypeFilter}
              >
                <SelectTrigger>
                  <SelectValue placeholder="全部目标类型" />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-action-input" className="text-xs text-slate-600">
                动作标识（精确匹配，回车筛选）
              </Label>
              <Input
                id="audit-action-input"
                value={actionDraft}
                onChange={(e) => setActionDraft(e.target.value)}
                placeholder="如 user.approve / shop.create"
                maxLength={80}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" variant="default" className="flex-1">
                <Search className="h-4 w-4" />
                筛选
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleResetFilters}
              >
                <RotateCcw className="h-4 w-4" />
                重置
              </Button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <span className="mr-1 text-xs font-medium text-slate-500">
              常用动作快捷筛选：
            </span>
            {QUICK_ACTION_OPTIONS.map((opt) => {
              const isSelected = appliedAction === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectQuickAction(opt.value)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? "inline-flex items-center gap-1 rounded-md border border-slate-900 bg-slate-900 px-2 py-0.5 text-xs font-medium text-white transition-colors"
                      : "inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
                  }
                >
                  <span>{opt.label}</span>
                  <span
                    className={
                      isSelected
                        ? "font-mono text-[11px] text-slate-200"
                        : "font-mono text-[11px] text-slate-500"
                    }
                  >
                    {opt.value}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 审计日志表格 */}
      {auditInfiniteQuery.isLoading ? (
        <TableSkeleton columns={7} rows={6} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-5 w-5" />}
          title="未检索到匹配的操作审计记录"
          description="尝试调整或重置上方筛选条件，所有人员审批、角色调整、店铺与默认参数变更均会自动记入审计表。"
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[72px] text-right">记录号</TableHead>
                  <TableHead className="w-[172px]">事件时间</TableHead>
                  <TableHead>操作人</TableHead>
                  <TableHead>动作标识</TableHead>
                  <TableHead>目标对象</TableHead>
                  <TableHead>操作原因</TableHead>
                  <TableHead>客户端 IP</TableHead>
                  <TableHead className="text-right">业务快照</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-right font-mono text-xs text-slate-500 tabular-nums">
                      #{log.id}
                    </TableCell>
                    <TableCell className="text-xs text-slate-700 tabular-nums">
                      {formatBeijingDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {resolveActorDisplay(log.actorId)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-xs">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      <span className="font-medium text-slate-900">
                        {log.targetType}
                      </span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="font-mono text-slate-500">
                        {log.targetId === log.actorId
                          ? userNameMap.get(log.targetId) ?? log.targetId
                          : userNameMap.get(log.targetId)
                          ? `${userNameMap.get(log.targetId)} (${log.targetId})`
                          : log.targetId}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[180px] truncate text-xs text-slate-600">
                      {log.reason || "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-600 tabular-nums">
                      {log.ip || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedLog(log)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        查看快照
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {auditInfiniteQuery.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={auditInfiniteQuery.isFetchingNextPage}
                onClick={() => void auditInfiniteQuery.fetchNextPage()}
              >
                {auditInfiniteQuery.isFetchingNextPage && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                加载更多审计记录
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 右侧快照详情抽屉 Sheet */}
      <Sheet
        open={Boolean(selectedLog)}
        onOpenChange={(open) => !open && setSelectedLog(null)}
      >
        <SheetContent side="right" className="sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-slate-700" />
              审计事件快照对比{" "}
              {selectedLog && (
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  #{selectedLog.id}
                </span>
              )}
            </SheetTitle>
            <SheetDescription>
              所有密码哈希与会话令牌已由服务端脱敏剔除，仅展示公开业务字段快照。
            </SheetDescription>
          </SheetHeader>

          {selectedLog && (
            <div className="space-y-5 pt-2">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div>
                  <span className="text-slate-500">事件时间：</span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {formatBeijingDateTime(selectedLog.createdAt)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">操作人：</span>
                  <span className="font-medium text-slate-900">
                    {resolveActorDisplay(selectedLog.actorId)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">动作标识：</span>
                  <span className="font-mono font-medium text-slate-900">
                    {selectedLog.action}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">客户端 IP：</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {selectedLog.ip || "—"}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">目标对象：</span>
                  <span className="font-mono text-slate-900">
                    {selectedLog.targetType} / {selectedLog.targetId}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">操作原因：</span>
                  <span className="text-slate-900">
                    {selectedLog.reason || "未填写"}
                  </span>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      变更前快照 (before)
                    </span>
                    <Badge variant="slate">Before</Badge>
                  </div>
                  <pre className="max-h-[420px] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 tabular-nums">
                    {selectedLog.before
                      ? JSON.stringify(selectedLog.before, null, 2)
                      : "null（新建操作无前序快照）"}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      变更后快照 (after)
                    </span>
                    <Badge variant="emerald">After</Badge>
                  </div>
                  <pre className="max-h-[420px] overflow-auto rounded-lg border border-emerald-200/80 bg-emerald-50/30 p-3 font-mono text-xs leading-relaxed text-slate-900 tabular-nums">
                    {selectedLog.after
                      ? JSON.stringify(selectedLog.after, null, 2)
                      : "null（无变更后快照）"}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

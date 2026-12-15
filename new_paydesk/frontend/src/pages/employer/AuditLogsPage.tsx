import * as React from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { AdminAvatar, AdminDialog, AdminIcon, adminDate } from "@/features/admin/AdminUI";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { m1Api } from "@/api/m1";
import type { AuditLog } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/EmptyState";
import { ForbiddenCard } from "@/components/shared/ForbiddenCard";
import { TableSkeleton } from "@/components/shared/TableSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { formatBeijingDateTime, formatRateBp, formatCents, SHIFT_META, SHIFT_ORDER } from "@/lib/format";

export const TARGET_TYPE_OPTIONS = [
  { value: "all", label: "全部对象类型" },
  { value: "user", label: "人员账号" },
  { value: "shop", label: "门店档案" },
  { value: "payroll_defaults", label: "全局薪酬默认" },
  { value: "shop_settings", label: "门店参数" },
] as const;

export const QUICK_ACTION_OPTIONS = [
  { value: "setup.manager", label: "初始化店长" },
  { value: "auth.login", label: "账号登录" },
  { value: "user.approve", label: "通过注册审核" },
  { value: "user.disable", label: "停用账号" },
  { value: "user.role", label: "角色变更" },
  { value: "shop.create", label: "新建门店" },
  { value: "settings.payroll-defaults", label: "全局薪酬默认" },
  { value: "settings.shop", label: "修改门店参数" },
  { value: "shop.disable", label: "停用门店" },
  { value: "shop.update", label: "修改门店资料" },
  { value: "backup.create", label: "创建备份" },
  { value: "user.rate", label: "设置专属提成" },
] as const;

const actionLabels: Record<string, string> = {
  ...Object.fromEntries(QUICK_ACTION_OPTIONS.map(({ value, label }) => [value, label])),
  "user.create": "创建账号",
  "user.reject": "拒绝注册",
  "user.enable": "重新启用账号",
  "user.reset_password": "重置登录密码",
  "shop.enable": "启用门店",
  "auth.password": "修改登录密码",
  "auth.logout": "退出登录",
  "auth.password_failed": "修改密码失败",
  "legacy.preview": "上传旧账",
  "legacy.commit": "导入旧账",
  "restore.preview": "预检恢复包",
  "restore.apply": "恢复数据",
  "legacy.manual_create": "手工补录班次",
  "legacy.manual_revise": "修订历史班次",
  "finance.daily.create": "新增经营流水",
  "finance.daily.update": "修改经营流水",
  "finance.daily.restore": "恢复经营流水",
  "finance.daily.void": "作废经营流水",
  "finance.expense.create": "新增其他收支",
  "finance.expense.update": "修改其他收支",
  "finance.expense.void": "作废其他收支",
  "finance.month_fee.update": "修改月度费用",
  "auth.register": "注册账号",
  "auth.login_failed": "登录失败",
  "handoff.check-in": "当班签到",
  "schedule.week.publish": "发布周排班",
  "schedule.create": "新增排班",
  "schedule.cancel": "取消排班",
  "schedule.update": "修改排班",
  "shift_change.create": "申请调班",
  "chat.send": "发送群消息",
  "chat.upload": "上传群聊文件",
  "business.save": "保存业务记录",
  "business.image.upload": "上传业务图片",
  "proof.save": "保存凭证",
  "proof.upload": "上传凭证",
  "review.shop": "核对门店",
  "review.business": "核对业务",
  "adjustment.create": "新增奖惩",
  "adjustment.update": "修改奖惩",
  "adjustment.void": "作废奖惩",
  "formula.create": "新增公式",
  "formula.default": "设置默认公式",
  "formula.archive": "归档公式",
  "payroll.inputs": "调整核算参数",
  "payroll.snapshot": "保存核算结果",
  "wage.cancel": "撤销工资单",
  "wage.payment": "登记工资付款",
  "wage.payment_void": "作废工资付款",
  "wage.confirm": "确认工资单",
  "wage.publish": "公布工资单",
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function snapshotSummary(log: AuditLog) {
  const { before, after, targetType } = log;
  if (!after) return [];
  const changes: [string, string, string][] = [];
  const labels: Record<string, string> = {
    pending: "待审核",
    approved: "已通过",
    rejected: "已拒绝",
    disabled: "已停用",
    active: "在营",
    inactive: "已停用",
    manager: "店长",
    employee: "员工",
    full: "完整备份",
    snapshot: "数据库快照",
  };
  const display = (v: unknown) => (typeof v === "string" ? (labels[v] ?? v) : "—");
  if (targetType === "backup" && after.kind) {
    changes.push(["备份类型", before ? display(before.kind) : "无前序记录", display(after.kind)]);
  }
  if (!before) return changes;
  if ((targetType === "shop" || targetType === "user") && before.status !== after.status)
    changes.push([
      targetType === "shop" ? "门店状态" : "账号状态",
      display(before.status),
      display(after.status),
    ]);
  if (targetType === "user" && before.role !== after.role)
    changes.push(["账号角色", display(before.role), display(after.role)]);
  if (targetType === "shop" && before.note !== after.note)
    changes.push(["管理备注", String(before.note || "未填写"), String(after.note || "未填写")]);
  if (targetType === "shop" && before.name !== after.name)
    changes.push(["门店名称", String(before.name || "—"), String(after.name || "—")]);
  if (targetType === "user" || targetType === "shop_settings" || targetType === "payroll_defaults") {
    const amount = (v: unknown) => (typeof v === "number" ? formatCents(v) : "未设置");
    const rate = (v: unknown) =>
      typeof v === "number" ? formatRateBp(v) : targetType === "payroll_defaults" ? "未设置" : "继承默认";
    if (before.rateBp !== after.rateBp)
      changes.push([targetType === "user" ? "专属提成" : "提成比例", rate(before.rateBp), rate(after.rateBp)]);
    const oldAds = record(record(before.effective).adCents ?? before.adCents);
    const newAds = record(record(after.effective).adCents ?? after.adCents);
    for (const slot of SHIFT_ORDER) {
      if (oldAds[slot] !== newAds[slot])
        changes.push([SHIFT_META[slot].label + "投流费", amount(oldAds[slot]), amount(newAds[slot])]);
    }
  }
  return changes;
}

const columns = ["时间 / 记录号", "操作人", "操作 / 动作标识", "目标对象", "操作原因", "业务快照"];

export function AuditLogsPage() {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [actorIdFilter, setActorIdFilter] = React.useState<string>("all");
  const [targetTypeFilter, setTargetTypeFilter] = React.useState<string>("all");
  const [actionDraft, setActionDraft] = React.useState<string>("");
  const [appliedAction, setAppliedAction] = React.useState<string>("");
  const [selectedLog, setSelectedLog] = React.useState<AuditLog | null>(null);

  const [searchOpen, setSearchOpen] = React.useState(false);
  const shopsQuery = useQuery({ queryKey: ["shops"], queryFn: m1Api.listManagerShops, enabled: isManager });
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
        limit: 8,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isManager,
  });

  if (!user) return null;
  if (!isManager) {
    return <ForbiddenCard />;
  }

  const logs = auditInfiniteQuery.data?.pages.flatMap((page) => page.items) ?? [];

  const handleApplyActionSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedAction(actionDraft.trim());
    setSearchOpen(false);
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
    setSearchOpen(false);
    setActorIdFilter("all");
    setTargetTypeFilter("all");
    setActionDraft("");
    setAppliedAction("");
  };

  const resolveActorDisplay = (actorId: string | null) => {
    if (!actorId) return "系统";
    return userNameMap.get(actorId) ?? actorId;
  };

  const resolveTarget = (log: AuditLog) => {
    if (log.targetType === "user") return userNameMap.get(log.targetId) ?? log.targetId;
    if (log.targetType === "shop" || log.targetType === "shop_settings")
      return shopsQuery.data?.items?.find((shop) => shop.id === log.targetId)?.name ?? log.targetId;
    if (log.targetType === "payroll_defaults") return "全局薪酬默认";
    if (log.targetType === "backup" && log.after?.kind === "snapshot") return "数据库快照";
    if (log.targetType === "backup" && log.after?.kind === "full") return "完整备份";
    const details = record(log.after?.expense ?? log.after?.shift ?? log.after?.batch ?? log.after?.ledger);
    if (typeof details.shopName === "string") return details.shopName;
    if (typeof details.name === "string") return details.name;
    return log.targetId;
  };
  const filtered = Boolean(actorIdFilter !== "all" || targetTypeFilter !== "all" || appliedAction);
  return (
    <div className="pda">
      <section className="pd-card pda-box">
        <form className="pda-bar" onSubmit={handleApplyActionSearch}>
          <Select value={actorIdFilter} onValueChange={setActorIdFilter}>
            <SelectTrigger aria-label="按操作人筛选" className="w-[166px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部操作人</SelectItem>
              {usersQuery.data?.items?.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={targetTypeFilter} onValueChange={setTargetTypeFilter}>
            <SelectTrigger aria-label="按对象类型筛选" className="w-[184px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TARGET_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Popover open={searchOpen} onOpenChange={setSearchOpen}>
            <PopoverAnchor asChild>
              <div className="pda-search w-72">
                <AdminIcon name="search" />
                <Input
                  value={actionDraft}
                  aria-label="按动作标识精确筛选"
                  maxLength={80}
                  placeholder="搜索动作标识，如 user.approve"
                  type="search"
                  onFocus={() => setSearchOpen(true)}
                  onClick={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setActionDraft(e.target.value);
                    if (!e.target.value) setAppliedAction("");
                  }}
                />
              </div>
            </PopoverAnchor>
            <PopoverContent
              className="max-h-[min(430px,60vh)] overflow-auto p-2"
              align="start"
              onOpenAutoFocus={(e) => e.preventDefault()}
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              {QUICK_ACTION_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  variant="ghost"
                  type="button"
                  aria-pressed={appliedAction === opt.value}
                  className="flex w-full justify-between gap-1"
                  onClick={() => handleSelectQuickAction(opt.value)}
                >
                  <span>{opt.label}</span>
                  <span className="text-xs">{opt.value}</span>
                </Button>
              ))}
            </PopoverContent>
          </Popover>
          <button type="button" className="pda-link" onClick={handleResetFilters}>
            重置
          </button>
          <span className="pd-muted ml-auto flex items-center gap-1.5">
            <AdminIcon name="read-only" />
            只读 · 按时间倒序
          </span>
        </form>
        <ErrorNotice error={usersQuery.error} retry={() => void usersQuery.refetch()} />
        <ErrorNotice error={shopsQuery.error} retry={() => void shopsQuery.refetch()} />
        <ErrorNotice error={auditInfiniteQuery.error} retry={() => void auditInfiniteQuery.refetch()} />
        {auditInfiniteQuery.isLoading ? (
          <TableSkeleton columns={6} rows={8} />
        ) : !logs.length ? (
          !auditInfiniteQuery.error && (
            <EmptyState
              icon={<ScrollText />}
              title={filtered ? "没有匹配的操作" : "暂无审计记录"}
              description={filtered ? "请更换条件或重置筛选。" : "有新的操作事件后，会按时间倒序显示。"}
            />
          )
        ) : (
          <Table className="pda-table pda-audit" aria-label="审计日志">
            <colgroup>
              {["15.1%", "14%", "20.7%", "14.2%", "22%", "14%"].map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>
            <TableHeader>
              <TableRow>
                {columns.map((h) => (
                  <TableHead key={h}>{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell data-label={columns[0]}>
                    <strong>{adminDate(log.createdAt, true)}</strong>
                    <small>#{log.id}</small>
                  </TableCell>
                  <TableCell data-label={columns[1]}>
                    <div className="pda-person">
                      <AdminAvatar name={resolveActorDisplay(log.actorId)} system={!log.actorId} />
                      <strong>{resolveActorDisplay(log.actorId)}</strong>
                    </div>
                  </TableCell>
                  <TableCell data-label={columns[2]}>
                    <strong>{actionLabels[log.action] ?? log.targetType}</strong>
                    <p className="pd-muted mt-0.5">{log.action}</p>
                  </TableCell>
                  <TableCell data-label={columns[3]}>
                    <p className="line-clamp-2">{resolveTarget(log)}</p>
                  </TableCell>
                  <TableCell data-label={columns[4]}>
                    <p className="line-clamp-2">{log.reason || "—"}</p>
                  </TableCell>
                  <TableCell data-label={columns[5]}>
                    <button type="button" className="pda-soft" onClick={() => setSelectedLog(log)}>
                      查看快照
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {auditInfiniteQuery.hasNextPage && (
          <div className="mt-4 text-center">
            <button
              type="button"
              className="pda-link"
              disabled={auditInfiniteQuery.isFetchingNextPage}
              onClick={() => void auditInfiniteQuery.fetchNextPage()}
            >
              {auditInfiniteQuery.isFetchingNextPage ? "加载中…" : "加载更多"}
              <AdminIcon name="chevron" />
            </button>
          </div>
        )}
      </section>
      <AdminDialog
        variant="audit"
        open={Boolean(selectedLog)}
        close={() => setSelectedLog(null)}
        title={`审计快照  #${selectedLog?.id ?? ""}`}
      >
        {selectedLog && (
          <>
            <div className="pda-summary">
              <p className="flex flex-wrap items-center gap-3">
                <strong>{actionLabels[selectedLog.action] ?? selectedLog.targetType}</strong>
                <span>{selectedLog.action}</span>
                <span className="ml-auto">{formatBeijingDateTime(selectedLog.createdAt)}</span>
              </p>
              <dl className="pda-facts grid gap-x-6 sm:grid-cols-2">
                <div>
                  <dt>操作人</dt>
                  <dd>{resolveActorDisplay(selectedLog.actorId)}</dd>
                </div>
                <div>
                  <dt>目标对象</dt>
                  <dd>
                    {resolveTarget(selectedLog)} · {selectedLog.targetType} / {selectedLog.targetId}
                  </dd>
                </div>
                <div>
                  <dt>客户端 IP</dt>
                  <dd>{selectedLog.ip || "—"}</dd>
                </div>
                <div>
                  <dt>操作原因</dt>
                  <dd>{selectedLog.reason || "未填写"}</dd>
                </div>
              </dl>
            </div>
            {snapshotSummary(selectedLog).map(([label, before, after]) => (
              <div key={label} className="pda-bar pda-diff">
                <span className="pd-muted">{label}</span>
                <span>{before}</span>
                <AdminIcon name="arrow" />
                <strong>{after}</strong>
              </div>
            ))}
            <div className="grid gap-4 sm:grid-cols-2">
              {(["before", "after"] as const).map((side) => (
                <section key={side} className="min-w-0">
                  <h3 className="mb-2 font-medium">{side === "before" ? "变更前" : "变更后"} JSON 快照</h3>
                  <pre className="pda-summary max-h-80 overflow-auto whitespace-pre-wrap break-all text-xs">
                    {selectedLog[side] == null
                      ? side === "before"
                        ? "无变更前快照"
                        : "无变更后快照"
                      : JSON.stringify(selectedLog[side], null, 2)}
                  </pre>
                </section>
              ))}
            </div>
            <div className="pda-bar justify-between">
              <span className="pd-muted flex items-center gap-1.5">
                <AdminIcon name="read-only" />
                仅展示公开业务字段
              </span>
              <Button type="button" variant="outline" onClick={() => setSelectedLog(null)}>
                关闭
              </Button>
            </div>
          </>
        )}
      </AdminDialog>
    </div>
  );
}

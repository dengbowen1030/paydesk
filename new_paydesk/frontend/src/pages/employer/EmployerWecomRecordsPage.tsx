import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, History, RotateCw } from "lucide-react";
import { wecomApi, type WecomRecord, type WecomFilters } from "@/api/wecom";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { AdminBadge } from "@/features/admin/AdminUI";
import { FailureAlert, SendDialog, WecomActions } from "@/features/wecom/WecomActions";
import { kindLabel, kinds, publicText, useWecomConfig } from "@/features/wecom/shared";
import { formatBeijingDateTime } from "@/lib/format";

const statuses = {
  pending: ["待发送", "brand"],
  sent: ["已发送", "success"],
  partial: ["部分送达", "warning"],
  failed: ["发送失败", "error"],
  cancelled: ["已取消", "muted"],
} as const;
const pageSize = 20;

function RecordRow({ item, retry }: { item: WecomRecord; retry: () => void }) {
  const [label, tone] = statuses[item.status];
  return (
    <tr>
      <td data-label="入队时间">{formatBeijingDateTime(item.createdAt)}</td>
      <td data-label="通知类型">
        <strong>{kindLabel(item.kind)}</strong>
        <small>{publicText(item.botName)}</small>
      </td>
      <td data-label="摘要">
        {publicText(item.summary)}
        {item.lastError && <p className="wc-error text-xs mt-1">{publicText(item.lastError)}</p>}
      </td>
      <td data-label="状态">
        <AdminBadge tone={tone}>{label}</AdminBadge>
        {item.sentAt && <small>发送于 {formatBeijingDateTime(item.sentAt)}</small>}
        {item.nextAttemptAt && <small>下次尝试 {formatBeijingDateTime(item.nextAttemptAt)}</small>}
      </td>
      <td data-label="重试情况">
        {item.retryCount ? `手动重试 ${item.retryCount} 次` : "未手动重试"}
        {item.attempts > 0 && item.status !== "cancelled" && <small>连续失败 {item.attempts} 次</small>}
      </td>
      <td data-label="操作">
        {item.canRetry ? <Button className="pda-link" onClick={retry}><RotateCw />手动重试</Button> : "—"}
      </td>
    </tr>
  );
}

export function EmployerWecomRecordsPage() {
  const config = useWecomConfig();
  const [filters, setFilters] = useState<WecomFilters>({ limit: pageSize, offset: 0 });
  const [retry, setRetry] = useState<WecomRecord>();
  const records = useQuery({
    queryKey: ["wecom", "records", filters],
    queryFn: () => wecomApi.records(filters),
    refetchInterval: retry ? false : 15_000,
    staleTime: 0,
  });
  const { data } = records;
  const page = Math.floor(filters.offset / pageSize) + 1;
  const pages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  useEffect(() => {
    if (data && page > pages) setFilters((current) => ({ ...current, offset: (pages - 1) * pageSize }));
  }, [page, pages, data]);

  function filter(key: "kind" | "status" | "botId", value: string) {
    setFilters({ ...filters, [key]: value || undefined, offset: 0 });
  }
  const filtered = !!(filters.kind || filters.status || filters.botId);
  const bots = config.data?.bots ?? [];
  return (
    <div className="pda">
      <WecomActions records loading={records.isFetching || config.isFetching}
        refresh={() => { void config.refetch(); void records.refetch(); }} />
      <FailureAlert count={data?.failureCount ?? config.data?.failureCount ?? 0} records />
      <section className="pd-panel">
        <div className="pda-bar justify-between">
          <h2><History size={20} />企业微信通知</h2>
          <div className="wc-filters">
            <select aria-label="通知类型" value={filters.kind ?? ""} onChange={(e) => filter("kind", e.target.value)}>
              <option value="">全部类型</option>
              {kinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select aria-label="发送状态" value={filters.status ?? ""} onChange={(e) => filter("status", e.target.value)}>
              <option value="">全部状态</option>
              {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select aria-label="机器人" value={filters.botId ?? ""} onChange={(e) => filter("botId", e.target.value)}>
              <option value="">全部机器人</option>
              {filters.botId && !bots.some((bot) => bot.id === filters.botId) && (
                <option value={filters.botId}>原机器人</option>
              )}
              {bots.map((bot) => <option key={bot.id} value={bot.id}>{publicText(bot.name)}</option>)}
            </select>
            <Button variant="outline" disabled={!filtered} onClick={() => setFilters({ limit: pageSize, offset: 0 })}>
              重置
            </Button>
          </div>
        </div>
        {config.isError && <p role="alert" className="wc-error my-3">无法加载机器人列表，请刷新重试。</p>}
        {records.isError && <p role="alert" className="wc-error my-3">无法获取最新发送记录，请刷新重试。</p>}
        {records.isPending && <p role="status" className="pd-muted my-5">正在加载发送记录…</p>}
        {data && (
          <>
            {data.items.length ? (
              <table className="wc-records" aria-label="企业微信发送记录">
                <thead><tr>
                  <th>入队时间</th><th>类型 / 机器人</th><th>摘要 / 失败原因</th>
                  <th>状态</th><th>重试情况</th><th>操作</th>
                </tr></thead>
                <tbody>
                  {data.items.map((item) => <RecordRow key={item.id} item={item} retry={() => setRetry(item)} />)}
                </tbody>
              </table>
            ) : (
              <EmptyState className="mt-4" title={filtered ? "没有符合筛选条件的记录" : "暂无发送记录"}
                description={filtered ? "请调整筛选条件，或重置查看全部记录。" : "测试消息和业务通知入队后会显示在这里。"} />
            )}
            <div className="pda-bar justify-between pd-muted mt-4">
              <span>共 {data.total} 条 · 北京时间</span>
              <div className="wc-line">
                <Button variant="outline" size="icon" aria-label="上一页" disabled={page <= 1}
                  onClick={() => setFilters({ ...filters, offset: filters.offset - pageSize })}><ChevronLeft /></Button>
                <span>{page} / {pages}</span>
                <Button variant="outline" size="icon" aria-label="下一页" disabled={page >= pages}
                  onClick={() => setFilters({ ...filters, offset: filters.offset + pageSize })}><ChevronRight /></Button>
              </div>
            </div>
          </>
        )}
      </section>
      {retry && <SendDialog record={retry} close={() => setRetry(undefined)} />}
    </div>
  );
}

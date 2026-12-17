import { Link } from "react-router-dom";
import { AlertTriangle, History, RefreshCw, Settings } from "lucide-react";
import { wecomApi, type WecomBot, type WecomRecord } from "@/api/wecom";
import { PageActions } from "@/components/employer/PageActions";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { Button } from "@/components/ui/button";
import { kindLabel, publicText, useWecomWrite } from "./shared";
import "@/styles/employer-wecom.css";

export function WecomActions({ records, loading, refresh }: {
  records?: boolean;
  loading: boolean;
  refresh: () => void;
}) {
  return (
    <PageActions>
      <Button variant="outline" onClick={refresh} disabled={loading}>
        <RefreshCw className={loading ? "animate-spin" : ""} />刷新
      </Button>
      <Button variant="outline" asChild>
        {records
          ? <Link to="/employer/wecom"><Settings />机器人配置</Link>
          : <Link to="/employer/wecom-records"><History />发送记录</Link>}
      </Button>
    </PageActions>
  );
}

export function FailureAlert({ count, records }: { count: number; records?: boolean }) {
  if (!count) return null;
  return (
    <div role="alert" className="wc-alert">
      <AlertTriangle size={20} aria-hidden />
      <div>
        <strong>有 {count} 条通知发送失败或仅部分送达</strong>
        <p>请先核实接收群和失败原因，避免重复发送。</p>
      </div>
      {!records && <Link to="/employer/wecom-records">查看发送记录</Link>}
    </div>
  );
}

type SendTarget = { bot: WecomBot; record?: never } | { record: WecomRecord; bot?: never };
export function SendDialog({ bot, record, close }: SendTarget & { close: () => void }) {
  const write = useWecomWrite();
  return (
    <ConfirmActionDialog
      open
      onOpenChange={(open) => { if (!open) close(); }}
      title={record ? "确认重新发送通知？" : "确认发送测试消息？"}
      description={
        <>
          <p className="break-all">
            将通过机器人「{publicText(record ? record.botName : bot.name)}」
            向企业微信群实际发送{record ? "「" + kindLabel(record.kind) + "」。" : "一条测试消息。"}
          </p>
          {record && (
            <>
              <p className="break-all">{publicText(record.summary)}</p>
              <p>仅重试未成功的部分。请先确认群内收件情况，避免重复消息。</p>
            </>
          )}
          {bot && !bot.enabled && <p>该机器人已停用，本次测试仍会发送。</p>}
          {write.error && <p role="alert" className="wc-error">{write.error}</p>}
        </>
      }
      confirmLabel={record ? "确认重试" : "确认发送"}
      isSubmitting={write.isSubmitting}
      onConfirm={() => write.submit(
        (requestId) => record ? wecomApi.retry(record.id, requestId) : wecomApi.test(bot.id, requestId),
        record ? "重试已加入发送队列，请在发送记录中查看结果" : "测试消息已加入发送队列，请在发送记录中查看结果",
        close,
      )}
    />
  );
}

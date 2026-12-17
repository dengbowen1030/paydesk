import { useState } from "react";
import { BellRing, Bot, Clock, Plus, Send } from "lucide-react";
import { wecomApi, type WecomBot, type WecomConfig, type WecomRoutes } from "@/api/wecom";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { AdminBadge } from "@/features/admin/AdminUI";
import { BotEditor } from "@/features/wecom/BotEditor";
import { FailureAlert, SendDialog, WecomActions } from "@/features/wecom/WecomActions";
import { publicText, topics, useWecomConfig, useWecomWrite } from "@/features/wecom/shared";

function Settings({ config }: { config: WecomConfig }) {
  const [editing, setEditing] = useState<WecomBot | null | undefined>();
  const [testing, setTesting] = useState<WecomBot>();
  const [routes, setRoutes] = useState<WecomRoutes>(config.routes);
  const [summaryTime, setSummaryTime] = useState(config.summaryTime);
  const write = useWecomWrite();
  const available = config.bots.filter((bot) => bot.enabled && bot.configured);
  const dirty = summaryTime !== config.summaryTime || topics.some(({ key }) => routes[key] !== config.routes[key]);
  const rerouted = topics.filter(({ key }) => config.routes[key] && routes[key] !== config.routes[key]);
  const invalid = topics.filter(({ key }) => routes[key] && !available.some((bot) => bot.id === routes[key]));
  const timeValid = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(summaryTime);
  const lockBots = dirty || write.isSubmitting;

  return (
    <div className="wc-config">
      <section className="pd-panel">
        <div className="pda-bar justify-between">
          <h2><Bot size={20} />群机器人</h2>
          <Button disabled={lockBots} onClick={() => setEditing(null)}><Plus />添加机器人</Button>
        </div>
        <p className="wc-hint">
          {dirty ? "请先保存或重置通知设置，再增改机器人。" : "一个机器人对应一个企业微信群。地址保存后不可查看。"}
        </p>
        {!config.bots.length && (
          <EmptyState icon={<Bot />} title="还没有群机器人"
            description="在企业微信群中添加机器人，复制 Webhook 地址后在这里添加。" />
        )}
        {config.bots.map((bot) => (
          <article key={bot.id} className="wc-bot" aria-label={publicText(bot.name)}>
            <div>
              <div className="wc-line">
                <strong>{publicText(bot.name)}</strong>
                <AdminBadge tone={!bot.configured ? "warning" : bot.enabled ? "success" : "muted"}>
                  {!bot.configured ? "地址不可用" : bot.enabled ? "已启用" : "已停用"}
                </AdminBadge>
              </div>
              <p className="pd-muted text-xs mt-1">
                {bot.source === "environment" ? "环境配置 · 只读" : "后台配置"}
                {" · 已绑定 "}{topics.filter(({ key }) => config.routes[key] === bot.id).length} 类通知
              </p>
            </div>
            <div className="wc-line">
              {bot.source === "managed" && (
                <Button className="pda-link" disabled={lockBots} onClick={() => setEditing(bot)}>编辑</Button>
              )}
              <Button variant="outline" disabled={!bot.configured || write.isSubmitting} onClick={() => setTesting(bot)}>
                <Send />发送测试
              </Button>
            </div>
          </article>
        ))}
      </section>
      <section className="pd-panel">
        <div className="pda-bar justify-between">
          <h2><BellRing size={20} />分类通知</h2>
          <AdminBadge tone="brand">已选 {topics.filter(({ key }) => !!routes[key]).length} / {topics.length}</AdminBadge>
        </div>
        <p className="wc-hint">为每类通知选择接收机器人。敏感通知默认关闭，请仅发往已获授权的内部群。</p>
        <fieldset disabled={write.isSubmitting}>
          {topics.map(({ key, label, detail, sensitive }) => {
            const missing = invalid.some((item) => item.key === key);
            return (
              <div key={key} className="wc-topic">
                <div>
                  <div className="wc-line">
                    <label htmlFor={"wc-" + key}>{label}</label>
                    {sensitive && <AdminBadge tone="warning">敏感</AdminBadge>}
                  </div>
                  <p className="pd-muted text-xs mt-1">{detail}</p>
                </div>
                <select id={"wc-" + key} value={routes[key] ?? ""} aria-invalid={missing}
                  onChange={(e) => { setRoutes({ ...routes, [key]: e.target.value || null }); write.changed(); }}>
                  <option value="">关闭</option>
                  {missing && <option value={routes[key] ?? ""} disabled>绑定已失效</option>}
                  {available.map((bot) => <option key={bot.id} value={bot.id}>{publicText(bot.name)}</option>)}
                </select>
              </div>
            );
          })}
          <div className="wc-topic">
            <label className="wc-line" htmlFor="wc-time"><Clock size={16} />汇总时间（北京时间）</label>
            <input id="wc-time" type="time" value={summaryTime} aria-invalid={!timeValid}
              onChange={(e) => { setSummaryTime(e.target.value); write.changed(); }} />
          </div>
        </fieldset>
        {rerouted.length > 0 && (
          <p className="wc-warning">
            {rerouted.map((item) => item.label).join("、")}更改后，原接收群尚未发出的相关通知将取消。
          </p>
        )}
        {invalid.length > 0 && (
          <p className="wc-error" role="alert">{invalid.map((item) => item.label).join("、")}的绑定已失效，请重新选择或关闭。</p>
        )}
        {!timeValid && <p className="wc-error" role="alert">请填写有效的汇总时间</p>}
        {write.error && <p className="wc-error" role="alert">{write.error}</p>}
        <div className="pda-bar justify-end mt-4">
          <Button variant="outline" disabled={!dirty || write.isSubmitting} onClick={() => {
            setSummaryTime(config.summaryTime);
            setRoutes(config.routes);
            write.changed();
          }}>重置</Button>
          <Button disabled={!dirty || write.isSubmitting || !timeValid || !!invalid.length}
            onClick={() => write.submit(
              (id) => wecomApi.saveConfig({ version: config.version, summaryTime, routes }, id),
              "通知设置已保存",
            )}>{write.isSubmitting ? "保存中…" : "保存通知设置"}</Button>
        </div>
      </section>
      {editing !== undefined && <BotEditor config={config} bot={editing} close={() => setEditing(undefined)} />}
      {testing && <SendDialog bot={testing} close={() => setTesting(undefined)} />}
    </div>
  );
}

export function EmployerWecomPage() {
  const config = useWecomConfig();
  return (
    <div className="pda">
      <WecomActions loading={config.isFetching} refresh={() => void config.refetch()} />
      {config.isPending && <p role="status" className="pd-muted">正在加载机器人配置…</p>}
      {config.isError && <p role="alert" className="wc-error">无法获取最新配置，请刷新重试。</p>}
      {config.data && (
        <>
          <FailureAlert count={config.data.failureCount} />
          <Settings key={config.data.version} config={config.data} />
        </>
      )}
    </div>
  );
}

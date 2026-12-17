import { useRef, useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { wecomApi, type WecomBot, type WecomConfig } from "@/api/wecom";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AdminDialog } from "@/features/admin/AdminUI";
import { publicText, topics, useWecomWrite } from "./shared";

const webhookFormat = /^https:\/\/qyapi\.weixin\.qq\.com\/cgi-bin\/webhook\/send\?key=[a-zA-Z0-9._~-]{1,256}$/;

export function BotEditor({ config, bot, close }: {
  config: WecomConfig;
  bot: WecomBot | null;
  close: () => void;
}) {
  const [name, setName] = useState(bot ? publicText(bot.name) : "");
  const [enabled, setEnabled] = useState(bot?.enabled ?? true);
  const [replace, setReplace] = useState(!bot?.configured);
  // Keep the write-only value out of query keys, drafts, and React state.
  const secret = useRef<HTMLInputElement>(null);
  const write = useWecomWrite();
  const bound = topics.filter(({ key }) => config.routes[key] === bot?.id).map(({ label }) => label);

  function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || Array.from(trimmed).length > 50 || publicText(trimmed) !== trimmed || /\p{C}/u.test(trimmed)) {
      write.setError("请输入 1 至 50 个字符的机器人名称，请勿填写地址或密钥");
      return;
    }
    const webhookUrl = secret.current?.value.trim();
    if (replace && (!webhookUrl || !webhookFormat.test(webhookUrl))) {
      write.setError("请从企业微信群机器人设置中复制完整有效的 Webhook 地址");
      return;
    }
    void write.submit((id) => wecomApi.saveBot({
      version: config.version,
      ...(bot ? { id: bot.id } : {}),
      name: trimmed,
      enabled,
      ...(replace ? { webhookUrl } : {}),
    }, id), bot ? "机器人设置已保存" : "已添加机器人，请为它选择通知类型", close);
  }

  return (
    <AdminDialog open title={bot ? "编辑机器人" : "添加机器人"} locked={write.isSubmitting} close={close}>
      <form autoComplete="off" onSubmit={save} className="grid gap-5">
        <fieldset disabled={write.isSubmitting} className="grid min-w-0 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="wc-name">机器人名称</Label>
            <Input id="wc-name" value={name} placeholder="例如，门店运营群" autoComplete="off"
              onChange={(e) => { setName(e.target.value); write.changed(); }} />
          </div>
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              {replace
                ? <Label htmlFor="wc-url">{bot?.configured ? "新 Webhook 地址" : "Webhook 地址"}</Label>
                : <span className="flex items-center gap-2"><LockKeyhole size={16} />Webhook 已配置</span>}
              {bot?.configured && (
                <Button type="button" className="pda-link" onClick={() => { setReplace(!replace); write.changed(); }}>
                  {replace ? "保留原地址" : "替换地址"}
                </Button>
              )}
            </div>
            {replace && (
              <Input id="wc-url" ref={secret} type="password" autoComplete="new-password" spellCheck={false}
                autoCapitalize="none" placeholder="粘贴企业微信群机器人地址" onChange={write.changed} />
            )}
            <p className="pd-muted text-xs">地址保存后不可查看。请确认机器人所在群及成员权限。</p>
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="wc-enabled">启用机器人</Label>
            <Switch id="wc-enabled" checked={enabled} className="data-[state=checked]:bg-[#7c2ee6]"
              onCheckedChange={(checked) => { setEnabled(checked); write.changed(); }} />
          </div>
          {bound.length > 0 && (!enabled || replace) && (
            <p className="wc-warning">
              {enabled ? "更换后，以下通知将发往新地址对应的群" : "停用后会自动解除以下通知的绑定"}
              <br />{bound.join("、")}
              <br />原接收群尚未发出的相关通知将取消。
            </p>
          )}
        </fieldset>
        {write.error && <p role="alert" className="wc-error">{write.error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={write.isSubmitting} onClick={close}>取消</Button>
          <Button type="submit" disabled={write.isSubmitting}>
            {write.isSubmitting ? "保存中…" : bound.length && !enabled ? "停用并解除绑定" : "保存机器人"}
          </Button>
        </DialogFooter>
      </form>
    </AdminDialog>
  );
}

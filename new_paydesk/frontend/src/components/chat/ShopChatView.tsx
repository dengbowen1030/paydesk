import { Link } from "react-router-dom";
import { Filter, ImagePlus, MessageSquare, RefreshCw, Send, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/EmptyState";
import type { ShopChatData } from "@/features/chat/useShopChatData";
import { formatBeijingDateTime } from "@/lib/format";

function ChatFilters({ data, prefix }: { data: ShopChatData; prefix: string }) {
  return <div className="grid min-w-0 gap-4 md:grid-cols-3">
    <div className="min-w-0 space-y-2">
      <Label htmlFor={`${prefix}-shop`}>群聊门店</Label>
      <Select value={data.shopId} onValueChange={data.changeShop} disabled={data.draftLocked}>
        <SelectTrigger id={`${prefix}-shop`} aria-label="群聊门店" className="min-h-[44px] min-w-0"><SelectValue placeholder="选择门店" /></SelectTrigger>
        <SelectContent><SelectItem className="min-h-[44px]" value="all">全部可看门店</SelectItem>{data.shops.map((shop) => <SelectItem className="min-h-[44px]" key={shop.shopId} value={shop.shopId}>{shop.shopName}{shop.status !== "active" ? "（已停用）" : ""}</SelectItem>)}</SelectContent>
      </Select>
    </div>
    <div className="min-w-0 space-y-2">
      <Label htmlFor={`${prefix}-date`}>群聊日期（北京时间）</Label>
      <Input id={`${prefix}-date`} aria-label="群聊日期" type="date" value={data.date} max={data.todayBeijing || undefined} disabled={data.draftLocked} onChange={(event) => data.changeDate(event.target.value)} className="min-h-[44px] min-w-0 max-w-full tabular-nums" />
      <div className="flex gap-2">
        <Button className="min-h-[44px] flex-1" variant="outline" onClick={() => data.changeDay(-1)} disabled={!data.date || data.draftLocked}>上一天</Button>
        <Button className="min-h-[44px] flex-1" variant="outline" onClick={() => data.changeDate(data.todayBeijing)} disabled={!data.todayBeijing || data.draftLocked}>今天</Button>
        <Button className="min-h-[44px] flex-1" variant="outline" onClick={() => data.changeDay(1)} disabled={!data.date || data.date >= data.todayBeijing || data.draftLocked}>下一天</Button>
      </div>
    </div>
    <div className="min-w-0 space-y-2">
      <Label htmlFor={`${prefix}-search`}>搜索消息</Label>
      <Input id={`${prefix}-search`} type="search" value={data.search} onChange={(event) => data.changeSearch(event.target.value)} placeholder="消息文字或发送人姓名" maxLength={200} className="min-h-[44px]" />
    </div>
  </div>;
}

export function ShopChatView({ data, manager = false }: { data: ShopChatData; manager?: boolean }) {
  return <div className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><h1 className="text-xl font-semibold text-slate-900">分店业务群聊</h1><p className="mt-1 text-sm text-slate-500">{manager ? "查阅全店沟通记录，按门店同步当班业务。" : "与各在营门店伙伴同步业务。"}</p></div>
      <Button variant="outline" className="min-h-[44px]" onClick={() => void data.refresh()} disabled={data.loading}><RefreshCw className="mr-2 h-4 w-4" />刷新群聊</Button>
    </div>

    <Card><CardContent className="pt-5">
      <div className="hidden md:block"><ChatFilters data={data} prefix="desktop-chat" /></div>
      <div className="flex min-w-0 items-center justify-between gap-3 md:hidden">
        <div className="min-w-0 text-sm"><p className="truncate font-medium">{data.shopId === "all" ? "全部可看门店" : data.shops.find((shop) => shop.shopId === data.shopId)?.shopName ?? "门店权限已收回"}</p><p className="mt-1 tabular-nums text-slate-500">{data.date || "正在校准日期"}</p></div>
        <Sheet open={data.filterOpen} onOpenChange={data.setFilterOpen}>
          <SheetTrigger asChild><Button variant="outline" className="min-h-[44px] shrink-0"><Filter className="mr-2 h-4 w-4" />筛选</Button></SheetTrigger>
          <SheetContent side="bottom"><SheetHeader><SheetTitle>群聊筛选</SheetTitle><SheetDescription>按门店、北京时间日期和关键词查阅消息。</SheetDescription></SheetHeader><ChatFilters data={data} prefix="mobile-chat" /><Button className="min-h-[44px]" onClick={() => data.setFilterOpen(false)}>完成筛选</Button></SheetContent>
        </Sheet>
      </div>
      {data.shops.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{data.shops.map((shop) => <Badge key={shop.shopId} variant={shop.canSend ? "emerald" : "slate"} className="max-w-full gap-1 whitespace-normal break-words">{shop.shopName}<span className="tabular-nums"></span>· {shop.canSend ? "可沟通" : "只读"}</Badge>)}</div>}
    </CardContent></Card>

    {data.permissionNotice && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{data.permissionNotice}</p>}
    {data.isReadOnlyDate && data.date && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">历史日期归档 · 只读 <span className="tabular-nums">{data.date}</span></p>}
    {data.error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{data.error}</p>}
    {data.target?.status === "inactive" && <p className="rounded-lg border border-slate-200 bg-slate-100 p-3 text-sm text-slate-600">该门店已停用，群聊仅供历史查阅</p>}
    {data.retrySend && !data.canSend && <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4"><p className="text-sm text-amber-800">上次发送结果尚未确认，可重试原提交以核实结果。原提交日期：<span className="tabular-nums">{data.retryDate}</span></p><Button className="min-h-[44px]" onClick={() => void data.send()} disabled={data.isSubmitting || data.uploading}>{data.isSubmitting ? "正在核实…" : "重试发送"}</Button></div>}

    {!data.shopsLoaded && !data.error ? <div aria-label="正在加载群聊" className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
      : data.shopsLoaded && data.shops.length === 0 ? <EmptyState icon={<MessageSquare className="h-5 w-5" />} title={manager ? "暂无可查看门店" : "暂无可访问门店"} description={manager ? "请先配置门店后再进入群聊。" : "在营门店会话将在权限更新后显示。"} action={<Button asChild className="min-h-[44px]"><Link to={manager ? "/employer/shops" : "/employee/work"}>{manager ? "前往门店管理" : "前往当班工作台"}</Link></Button>} />
      : <Card><CardHeader className="pb-3"><CardTitle className="text-base">消息记录</CardTitle></CardHeader><CardContent className="space-y-4">
        {data.hasMore && <Button variant="outline" className="min-h-[44px] w-full" disabled={data.loadingEarlier} onClick={() => void data.loadEarlier()}>{data.loadingEarlier ? "正在加载…" : "加载更早消息"}</Button>}
        {data.loading && data.messages.length === 0 ? <Skeleton className="h-32 w-full" /> : data.messages.length === 0 ? <EmptyState title="暂无消息" description={data.search ? "未找到匹配的文字或发送人，请调整关键词。" : "当前门店和日期还没有消息。"} /> : <div role="log" aria-label="群聊消息" aria-live="polite" className="min-w-0 space-y-3">{data.messages.map((message) => <article key={message.id} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="break-all font-medium text-slate-900">{message.senderName}</span>{message.senderRole === "manager" && <Badge variant="slate">店长</Badge>}<Badge variant="outline" className="max-w-full whitespace-normal break-all">{message.shopName}</Badge><time className="tabular-nums text-xs text-slate-500" dateTime={message.createdAt}>{formatBeijingDateTime(message.createdAt)}</time></div>
          {message.text && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{message.text}</p>}
          {message.fileIds.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.fileIds.map((fileId, index) => <Button key={fileId} type="button" variant="outline" className="h-24 min-h-[44px] w-24 shrink-0 overflow-hidden p-1" aria-label={`查看 ${message.senderName} 的图片 ${index + 1}`} onClick={() => data.setPreview({ fileId, shopId: message.shopId })}><img loading="lazy" className="h-full w-full rounded object-cover" src={data.getFileUrl(fileId)} alt={`聊天图片 ${index + 1}`} /></Button>)}</div>}
        </article>)}</div>}
      </CardContent></Card>}

    {data.shops.length > 0 && !data.isReadOnlyDate && <Card><CardHeader className="pb-3"><CardTitle className="text-base">发送消息</CardTitle></CardHeader><CardContent>
      <form className="min-w-0 space-y-4" onSubmit={(event) => { event.preventDefault(); void data.send(); }}>
        {data.shopId === "all" ? <div className="space-y-2"><Label htmlFor="chat-send-shop">发送到门店</Label><Select value={data.targetShopId} onValueChange={data.changeSendShop} disabled={data.draftLocked}><SelectTrigger id="chat-send-shop" className="min-h-[44px]"><SelectValue placeholder="选择发送门店" /></SelectTrigger><SelectContent>{data.shops.map((shop) => <SelectItem key={shop.shopId} value={shop.shopId} disabled={!shop.canSend} className="min-h-[44px]">{shop.shopName}{!shop.canSend ? "（只读）" : ""}</SelectItem>)}</SelectContent></Select></div> : <p className="text-sm text-slate-600">发送到：{data.target?.shopName ?? "门店权限已收回"}</p>}
        <div className="space-y-2"><Label htmlFor="chat-message-text">消息正文</Label><Textarea id="chat-message-text" value={data.text} onChange={(event) => data.changeText(event.target.value)} disabled={!data.canSend || data.draftLocked} maxLength={2000} rows={3} placeholder="输入业务消息，可附 1～3 张图片" className="resize-y" /><p className="text-right text-xs tabular-nums text-slate-400">{data.text.length} / 2000</p></div>
        {data.fileIds.length > 0 && <div className="flex flex-wrap gap-3">{data.fileIds.map((fileId, index) => <div key={fileId} className="w-24 space-y-1"><Button type="button" variant="outline" className="h-24 min-h-[44px] w-24 p-1" aria-label={`预览待发送图片 ${index + 1}`} onClick={() => data.setPreview({ fileId, shopId: data.targetShopId })}><img className="h-full w-full rounded object-cover" src={data.getFileUrl(fileId)} alt={`待发送图片 ${index + 1}`} /></Button><Button type="button" variant="outline" className="min-h-[44px] w-full" disabled={data.draftLocked} onClick={() => data.removeImage(fileId)} aria-label={`移除聊天图片 ${index + 1}`}><X className="mr-1 h-4 w-4" />移除</Button></div>)}</div>}
        <div className="flex flex-wrap items-end justify-between gap-3"><div className="min-w-0 flex-1 space-y-2"><Label htmlFor="chat-images" className="flex items-center gap-1"><ImagePlus className="h-4 w-4" />上传聊天图片</Label><Input id="chat-images" type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={!data.canSend || data.draftLocked || data.fileIds.length >= 3} className="min-h-[44px] max-w-full cursor-pointer text-xs file:mr-2 file:min-h-8" onChange={(event) => { void data.upload(event.target.files); event.target.value = ""; }} /></div><Button type="submit" className="min-h-[44px] w-full sm:w-auto" disabled={!data.canSend || data.isSubmitting || data.uploading || (!data.text.trim() && data.fileIds.length === 0)}><Send className="mr-2 h-4 w-4" />{data.isSubmitting ? "正在发送…" : data.retrySend ? "重试发送" : "发送消息"}</Button></div>
        {data.uploading && <p role="status" className="text-sm text-slate-500">图片上传中…</p>}
        {data.retrySend && <p className="text-sm text-amber-700">上次发送结果尚未确认。草稿已保留，请点击重试发送。</p>}
        {!data.canSend && <p className="text-sm text-slate-500">请选择可发送的在营门店。</p>}
      </form>
    </CardContent></Card>}

    <Dialog open={Boolean(data.preview)} onOpenChange={(open) => { if (!open) data.setPreview(null); }}><DialogContent className="max-w-4xl"><DialogTitle>聊天图片</DialogTitle><DialogDescription>图片仅在当前门店访问权限内可查看。</DialogDescription>{data.preview && <img className="max-h-[70vh] w-full object-contain" src={data.getFileUrl(data.preview.fileId)} alt="聊天图片原图" />}</DialogContent></Dialog>
  </div>;
}

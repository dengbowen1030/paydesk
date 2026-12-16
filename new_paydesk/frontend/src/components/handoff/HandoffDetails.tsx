import { useRef, type ReactNode } from "react";
import { ImagePlus, X } from "lucide-react";
import { m3Api } from "@/api/m3";
import type {
  BusinessEntryItem,
  EmployeeScheduleItem,
  EmployeeShopWindowItem,
  ProofItem,
  ReviewCheckStatus,
} from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  SheetTrigger,
} from "@/components/ui/sheet";
import { MoneyText } from "@/components/shared/MoneyText";
import { ShopCheckinList } from "@/components/shared/ShopCheckinBadges";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  BUSINESS_TYPE_META,
  PROOF_PHASE_META,
  REVIEW_CHECK_STATUS_META,
  salaryPeerOf,
  type ArtifactEditWindowState,
} from "@/features/handoff/handoffMeta";
import { formatBeijingDateTime, SHIFT_META } from "@/lib/format";
import { OrderHandoff, SalaryImpact } from "./SalaryTransfer";

export type ImagePreview = {
  url: string;
  title: string;
};

export type PreviewHandler = (image: ImagePreview | null) => void;

export function ErrorNotice({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
    >
      <p className="break-words">
        {error instanceof Error ? error.message : String(error)}
      </p>
      {retry && (
        <Button size="touch" variant="outline" className="mt-2" onClick={retry}>
          重新加载
        </Button>
      )}
    </div>
  );
}

export function ReviewBadge({ status }: { status: ReviewCheckStatus }) {
  const meta = REVIEW_CHECK_STATUS_META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function ShiftHeading({ shift }: { shift: EmployeeScheduleItem }) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-slate-900">
          {shift.employeeName} · {SHIFT_META[shift.slot].label}
        </h3>
        {shift.workStarted && <Badge variant="amber">排班已锁定</Badge>}
        {(shift.isHistorical || shift.status === "historical") && (
          <Badge variant="slate">历史排班 · 只读</Badge>
        )}
        {shift.status === "cancelled" && <Badge variant="rose">已取消</Badge>}
      </div>
      <p className="text-xs text-slate-500 tabular-nums">
        {shift.date} · {SHIFT_META[shift.slot].timeRange}
        {shift.slot === "overnight" ? "（跨至次日）" : ""}
      </p>
      <ShopCheckinList
        shopCheckins={shift.shopCheckins}
        shopIds={shift.shopIds}
        shopNames={shift.shopNames}
        isHistorical={shift.isHistorical}
      />
    </div>
  );
}

export function WindowCards({
  shops,
}: {
  shops: EmployeeShopWindowItem[];
  manager?: boolean;
}) {
  return (
    <section aria-label="门店打卡记录" className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-900">各店上班打卡员工</h2>
      <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {shops.map((shop) => (
          <article
            key={shop.shopId}
            className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="break-words text-sm font-semibold">
                {shop.shopName}
              </h3>
              <StatusBadge kind="shopStatus" value={shop.shopStatus} />
            </div>
            <ol className="mt-3 space-y-1 text-sm text-slate-600">
              {shop.recentEmployees.map((member) => (
                <li key={member.employeeId} className="flex gap-2">
                  <span className="tabular-nums text-slate-400">
                    {member.position}.
                  </span>
                  <span className="break-words">{member.employeeName}</span>
                </li>
              ))}
            </ol>
            {!shop.recentEmployees.length && (
              <p className="mt-2 text-xs text-slate-500">暂无打卡记录</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export function ImageThumbnail({
  fileId,
  kind,
  title,
  onPreview,
  onRemove,
  disabled,
  removeAppearance = "text",
}: {
  fileId: string;
  kind: "proof" | "business";
  title: string;
  onPreview: PreviewHandler;
  onRemove?: () => void;
  disabled?: boolean;
  removeAppearance?: "text" | "corner";
}) {
  const url =
    kind === "proof"
      ? m3Api.getProofFileUrl(fileId)
      : m3Api.getBusinessFileUrl(fileId);
  return (
    <div className="relative w-24 max-w-full space-y-1">
      <Button
        type="button"
        variant="outline"
        className="h-24 w-full overflow-hidden p-0"
        aria-label={`放大${title}`}
        onClick={() =>
          onPreview({
            url,
            title,
          })
        }
      >
        <img
          src={url}
          alt={title}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </Button>
      {onRemove && (
        <Button
          type="button"
          size="touch"
          variant="ghost"
          className={removeAppearance === "corner" ? "pd-image-remove-corner" : "w-full text-rose-600"}
          disabled={disabled}
          onClick={(event) => { event.stopPropagation(); onRemove(); }}
          aria-label={`移除${title}`}
          title={`移除${title}`}
        >
          {removeAppearance === "corner" ? <X className="size-4" aria-hidden="true" /> : "移除"}
        </Button>
      )}
    </div>
  );
}

export function ImageUpload({
  label,
  disabled,
  onFile,
  dropzone = false,
  buttonText,
}: {
  label: string;
  disabled?: boolean;
  onFile: (file: File) => void;
  dropzone?: boolean;
  buttonText?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Label
      tabIndex={disabled ? -1 : 0}
      aria-label={`${label}拖放或粘贴区域`}
      aria-disabled={disabled}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || disabled || !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        inputRef.current?.click();
      }}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (disabled) return;
        const file = Array.from(event.dataTransfer.files).find((item) =>
          item.type.startsWith("image/"),
        );
        if (file) onFile(file);
      }}
      onPaste={(event) => {
        if (disabled) return;
        const file = Array.from(event.clipboardData.files).find((item) =>
          item.type.startsWith("image/"),
        );
        if (file) {
          event.preventDefault();
          event.stopPropagation();
          onFile(file);
        }
      }}
      className={`relative inline-flex min-h-[40px] max-w-full items-center justify-between gap-2 overflow-hidden rounded-lg border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C2EE6] ${dropzone ? "h-[60px] w-full border-dashed border-[#E0D1F3] bg-[#F7F6F8] text-[#6423C6]" : "border-[#E7DFED] bg-white"} ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[#F7F6F8]"}`}
    >
      {dropzone ? (
        <>
          <span className="space-y-0.5">
            <span className="block text-sm">拖入截图，或复制后粘贴</span>
            <span className="block text-xs font-normal text-[#83718E]">
              点击此区域后可粘贴截图
            </span>
          </span>
          <span className="rounded-md border border-[#E0D1F3] bg-white px-2 py-1 text-[11px]">
            Ctrl+V / ⌘V
          </span>
        </>
      ) : (
        <>
          <ImagePlus className="h-4 w-4 shrink-0" />
          {buttonText ?? label}
        </>
      )}
      <Input
        ref={inputRef}
        aria-label={label}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) onFile(file);
          event.currentTarget.value = "";
        }}
      />
    </Label>
  );
}

export function ImagePreviewDialog({
  image,
  onChange,
}: {
  image: ImagePreview | null;
  onChange: PreviewHandler;
}) {
  return (
    <Dialog
      open={Boolean(image)}
      onOpenChange={(open) => {
        if (!open) onChange(null);
      }}
    >
      <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{image?.title ?? "凭证原图"}</DialogTitle>
          <DialogDescription>
            受保护的原始图片，仅限有权限的账号查看。
          </DialogDescription>
        </DialogHeader>
        {image && (
          <img
            src={image.url}
            alt={image.title}
            className="max-h-[75dvh] w-full object-contain"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Snapshot({
  value,
  kind,
  onPreview,
}: {
  value: Record<string, unknown> | null;
  kind: "proof" | "business";
  onPreview: PreviewHandler;
}) {
  if (!value) return <p className="text-xs text-slate-500">首次提交前无记录</p>;
  const transfer = value.type === "salaryTransfer" || !!value.salaryDirection;
  const peer = value.salaryPeer ?? value.targetShift;
  const fileIds =
    kind === "proof"
      ? [
          value.mainFileId,
          ...(Array.isArray(value.extraFileIds) ? value.extraFileIds : []),
        ]
      : Array.isArray(value.fileIds)
        ? value.fileIds
        : [];
  return (
    <div className="space-y-2 text-xs">
      {typeof value.version === "number" && (
        <p className="tabular-nums">版本 v{value.version}</p>
      )}
      {typeof value.typeLabel === "string" && <p>{value.typeLabel}</p>}
      {transfer && !!peer && typeof peer === "object" && "employeeName" in peer &&
        typeof peer.employeeName === "string" && <p>对方员工　{peer.employeeName}</p>}
      {value.salaryDirection === "senderPlus" && <p>提交人加，对方减</p>}
      {value.salaryDirection === "senderMinus" && <p>提交人减，对方加</p>}
      {typeof value.withdrawnAt === "string" && <p>已撤回 · 不参与计薪</p>}
      {typeof value.amountCents === "number" && (
        <MoneyText cents={value.amountCents} />
      )}
      {typeof value.occurredAt === "string" && (
        <p className="tabular-nums">
          发生于 {formatBeijingDateTime(value.occurredAt)}
        </p>
      )}
      {(["sourceShift", "targetShift"] as const).map((key) => {
        if (transfer && key === "targetShift") return null;
        const shift = value[key];
        if (!shift || typeof shift !== "object" || Array.isArray(shift))
          return null;
        const brief = shift as Record<string, unknown>;
        return (
          <p key={key} className="break-words tabular-nums">
            {key === "sourceShift" ? "原提交班次" : "计薪归属班次"}：
            {String(brief.employeeName ?? "")} · {String(brief.date ?? "")} ·{" "}
            {String(
              typeof brief.slot === "string" && brief.slot in SHIFT_META
                ? SHIFT_META[brief.slot as keyof typeof SHIFT_META].label
                : "",
            )}
          </p>
        );
      })}
      {typeof value.note === "string" && (
        <p className="whitespace-pre-wrap break-words">
          备注：{value.note || "无"}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {fileIds
          .filter((id): id is string => typeof id === "string" && Boolean(id))
          .map((id, index) => (
            <ImageThumbnail
              key={`${id}-${index}`}
              fileId={id}
              kind={kind}
              title={`历史图片${index + 1}`}
              onPreview={onPreview}
            />
          ))}
      </div>
    </div>
  );
}

export function ArtifactHistory({
  history,
  kind,
  onPreview,
}: {
  history: ProofItem["history"] | BusinessEntryItem["history"];
  kind: "proof" | "business";
  onPreview: PreviewHandler;
}) {
  return (
    <details className="rounded-md border border-slate-200 bg-white px-3">
      <summary className="min-h-[44px] cursor-pointer py-3 text-xs font-medium text-slate-600">
        版本历史 <span className="tabular-nums">({history.length})</span>
      </summary>
      <div className="space-y-3 pb-3">
        {history.length ? (
          history.map((item, index) => (
            <div
              key={`${item.createdAt}-${index}`}
              className="space-y-2 border-t border-slate-100 pt-3"
            >
              <p className="text-xs text-slate-600">
                {item.actorName} ·{" "}
                <span className="tabular-nums">
                  {formatBeijingDateTime(item.createdAt)}
                </span>
              </p>
              <p className="whitespace-pre-wrap break-words text-sm">
                {item.reason}
              </p>
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <p className="text-xs text-slate-500">修改前</p>
                  <Snapshot
                    value={item.before}
                    kind={kind}
                    onPreview={onPreview}
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="text-xs text-slate-500">修改后</p>
                  <Snapshot
                    value={item.after}
                    kind={kind}
                    onPreview={onPreview}
                  />
                </div>
              </div>
            </div>
          ))
        ) : (
          <p className="text-xs text-slate-500">暂无修订历史</p>
        )}
      </div>
    </details>
  );
}

export function ProofReadCard({
  proof,
  onPreview,
  action,
  compact = false,
}: {
  proof: ProofItem;
  onPreview: PreviewHandler;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <article className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          {PROOF_PHASE_META[proof.phase].shortLabel}
        </h4>
        <ReviewBadge status={proof.checkedStatus} />
      </div>
      <div className="flex flex-wrap gap-2">
        <ImageThumbnail
          fileId={proof.mainFileId}
          kind="proof"
          title={`${proof.shopName}${PROOF_PHASE_META[proof.phase].shortLabel}主图`}
          onPreview={onPreview}
        />
        {proof.extraFileIds.map((id, index) => (
          <ImageThumbnail
            key={id}
            fileId={id}
            kind="proof"
            title={`${proof.shopName}补充图${index + 1}`}
            onPreview={onPreview}
          />
        ))}
      </div>
      {(!compact || proof.note?.trim()) && (
        <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
          {proof.note || "无备注"}
        </p>
      )}
      {!compact && (
        <>
          <p className="text-xs text-slate-500 tabular-nums">
            v{proof.version} · 首次提交{" "}
            {formatBeijingDateTime(proof.firstSubmittedAt)}
          </p>
          <ArtifactHistory
            history={proof.history}
            kind="proof"
            onPreview={onPreview}
          />
        </>
      )}
      {action}
    </article>
  );
}

export function BusinessRelationBadge({
  entry,
  contextShiftId,
  viewerUserId,
}: {
  entry: BusinessEntryItem;
  contextShiftId: string;
  viewerUserId?: string;
}) {
  const fromThisShift = entry.sourceShiftId === contextShiftId;
  if (entry.type === "salaryTransfer") {
    return <Badge variant="slate">{fromThisShift ? "本班发起调薪" : "他班发起调薪"}</Badge>;
  }
  const label = fromThisShift
    ? entry.targetShiftId === contextShiftId ? "本班提交" : "本班代录至他班"
    : viewerUserId && entry.targetShift.employeeId === viewerUserId
      ? "他班代录归属给我"
      : "他班代录归属本班";
  return <Badge variant="slate">{label}</Badge>;
}

export function BusinessEntryCard({
  entry,
  contextShiftId,
  viewerUserId,
  onPreview,
  onEdit,
  manager = false,
  editWindow,
}: {
  entry: BusinessEntryItem;
  contextShiftId: string;
  viewerUserId?: string;
  onPreview: PreviewHandler;
  onEdit?: () => void;
  manager?: boolean;
  editWindow?: ArtifactEditWindowState;
}) {
  return (
    <article
      aria-label={`${entry.typeLabel} ${entry.shopName} ${entry.id}`}
      className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={BUSINESS_TYPE_META[entry.type].badgeVariant}>
            {BUSINESS_TYPE_META[entry.type].label}
          </Badge>
          <span className="break-words text-sm font-medium">
            {entry.shopName}
          </span>
          {entry.withdrawnAt ? <Badge variant="slate">已撤回</Badge> :
            entry.rejectionReason ? <Badge variant="rose">未通过</Badge> : <ReviewBadge status={entry.checkedStatus} />}
        </div>
        <MoneyText
          cents={entry.amountCents}
          className="text-right font-semibold"
        />
      </div>
      {entry.withdrawnAt && (
        <p className="break-words text-sm text-slate-600">
          {formatBeijingDateTime(entry.withdrawnAt)} 已撤回，不参与核对和计薪。撤回原因　{entry.withdrawalReason}
        </p>
      )}
      {entry.type === "salaryTransfer" && (
        <div className="space-y-1 text-sm">
          <SalaryImpact entry={entry} />
          <p><OrderHandoff sender={entry.submitterName} other={salaryPeerOf(entry).employeeName} /></p>
          <p>{entry.withdrawnAt ? "撤回前的调薪提议" : entry.checkedStatus === "confirmed" ? "已核对，双方工资已同步调整" : "店长核对后生效"}</p>
        </div>
      )}
      {!entry.withdrawnAt && entry.rejectionReason && (
        <p className="break-words rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
          未通过原因：{entry.rejectionReason}
          {!manager && <span className="block">{onEdit ? "请编辑后重新提交审核。" : "当前不可编辑，请联系店长更正。"}</span>}
        </p>
      )}
      <BusinessRelationBadge
        entry={entry}
        contextShiftId={contextShiftId}
        viewerUserId={manager ? undefined : viewerUserId}
      />
      <dl className="grid min-w-0 gap-2 text-xs text-slate-600 sm:grid-cols-2">
        <div>
          <dt className="text-slate-400">原提交班次</dt>
          <dd className="break-words tabular-nums">
            {entry.sourceShift.employeeName} · {entry.sourceShift.date} ·{" "}
            {SHIFT_META[entry.sourceShift.slot].label}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">{entry.type === "salaryTransfer" ? "对方员工" : "→ 计薪归属班次"}</dt>
          <dd className="break-words tabular-nums">
            {entry.type === "salaryTransfer" ? salaryPeerOf(entry).employeeName :
              `${entry.targetShift.employeeName} · ${entry.targetShift.date} · ${SHIFT_META[entry.targetShift.slot].label}`}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-slate-500 tabular-nums">
        发生于 {formatBeijingDateTime(entry.occurredAt)} · v{entry.version}
      </p>
      {editWindow && !entry.withdrawnAt && !(entry.type === "salaryTransfer" && entry.checkedStatus === "confirmed") && (
        <p
          className={`text-xs tabular-nums ${editWindow.isExpired ? "text-rose-700" : editWindow.isExpiringSoon ? "text-amber-700" : "text-slate-500"}`}
        >
          {editWindow.isExpired
            ? "首次提交已满 24 小时，如需更正请联系店长"
            : `提交人可修改剩余 ${editWindow.countdownText}`}
        </p>
      )}
      <p className="text-xs text-slate-500">
        {entry.type === "salaryTransfer" ? "换号调薪" : entry.attributionMode === "window" ? "按打卡窗口归属" : "手动指定归属"}{" "}
        · 提交人：{entry.submitterName}
      </p>
      <div className="flex flex-wrap gap-2">
        {entry.fileIds.map((id, index) => (
          <ImageThumbnail
            key={id}
            fileId={id}
            kind="business"
            title={`${entry.shopName}业务截图${index + 1}`}
            onPreview={onPreview}
          />
        ))}
      </div>
      <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
        {entry.note || "无备注"}
      </p>
      <ArtifactHistory
        history={entry.history}
        kind="business"
        onPreview={onPreview}
      />
      {onEdit && !entry.withdrawnAt && !(entry.type === "salaryTransfer" && entry.checkedStatus === "confirmed") ? (
        <Button size="touch" variant="outline" onClick={onEdit}>
          {manager ? "修改已有业务" : "编辑"}
        </Button>
      ) : (
        <p className="text-xs text-slate-500">只读记录</p>
      )}
    </article>
  );
}

export function RecordFilters({
  date,
  onDate,
  onPrevious,
  onToday,
  onNext,
  shopId,
  onShop,
  shops,
  mobileOpen,
  onMobileOpen,
}: {
  date: string;
  onDate: (date: string) => void;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
  shopId: string;
  onShop: (shop: string) => void;
  shops: Array<{
    id: string;
    name: string;
  }>;
  mobileOpen: boolean;
  onMobileOpen: (open: boolean) => void;
}) {
  const fields = (
    <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-end">
      <div className="min-w-0 space-y-2">
        <Label>记录日期</Label>
        <Input
          aria-label="记录日期"
          type="date"
          value={date}
          onChange={(e) => onDate(e.target.value)}
          className="min-h-[44px] min-w-0 tabular-nums"
        />
      </div>
      <div className="flex gap-2">
        <Button size="touch" variant="outline" onClick={onPrevious}>
          上一天
        </Button>
        <Button size="touch" variant="outline" onClick={onToday}>
          今天
        </Button>
        <Button size="touch" variant="outline" onClick={onNext}>
          下一天
        </Button>
      </div>
      <div className="min-w-0 space-y-2 md:w-48">
        <Label>门店筛选</Label>
        <Select value={shopId} onValueChange={onShop}>
          <SelectTrigger aria-label="门店筛选" className="min-h-[44px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="min-h-[44px]">
              全部门店
            </SelectItem>
            {shops.map((shop) => (
              <SelectItem
                className="min-h-[44px]"
                key={shop.id}
                value={shop.id}
              >
                {shop.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
  return (
    <>
      <div className="hidden md:block">{fields}</div>
      <div className="flex min-w-0 items-center justify-between gap-2 md:hidden">
        <p className="text-sm text-slate-600 tabular-nums">{date}</p>
        <Sheet open={mobileOpen} onOpenChange={onMobileOpen}>
          <SheetTrigger asChild>
            <Button size="touch" variant="outline">
              筛选记录
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>筛选交接记录</SheetTitle>
              <SheetDescription>按北京时间日期和门店查阅。</SheetDescription>
            </SheetHeader>
            {fields}
            <Button size="touch" onClick={() => onMobileOpen(false)}>
              完成筛选
            </Button>
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}

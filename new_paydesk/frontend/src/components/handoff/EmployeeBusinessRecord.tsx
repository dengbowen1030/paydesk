import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { BusinessEntryItem } from "@/api/types";
import { MoneyText } from "@/components/shared/MoneyText";
import { OrderHandoff, SalaryImpact } from "./SalaryTransfer";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BUSINESS_TYPE_META,
  REVIEW_CHECK_STATUS_META,
  salaryPeerOf,
  type ArtifactEditWindowState,
} from "@/features/handoff/handoffMeta";
import { formatBeijingDateTime, formatBeijingHHmm, SHIFT_META } from "@/lib/format";
import {
  ArtifactHistory,
  BusinessRelationBadge,
  ImageThumbnail,
  type PreviewHandler,
} from "./HandoffDetails";

export function EmployeeBusinessRecord({
  entry,
  contextShiftId,
  viewerUserId,
  editWindow,
  onPreview,
  onEdit,
}: {
  entry: BusinessEntryItem;
  contextShiftId: string;
  viewerUserId?: string;
  editWindow: ArtifactEditWindowState;
  onPreview: PreviewHandler;
  onEdit?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const type = BUSINESS_TYPE_META[entry.type];
  const transfer = entry.type === "salaryTransfer";
  const status = entry.withdrawnAt
    ? { label: "已撤回", variant: "slate" as const }
    : entry.rejectionReason
    ? { label: "未通过", variant: "rose" as const }
    : REVIEW_CHECK_STATUS_META[entry.checkedStatus];

  return (
    <article aria-label={`${entry.typeLabel} ${entry.shopName} ${entry.id}`}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((open) => !open)}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAF8FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C2EE6] aria-expanded:bg-[#F7F2FE]"
      >
        <time dateTime={entry.occurredAt} className="text-sm tabular-nums text-[#6F5E7B]">
          {formatBeijingHHmm(entry.occurredAt)}
        </time>
        <span className={badgeVariants({ variant: type.badgeVariant, className: "shrink-0" })}>
          {type.label}
        </span>
        {entry.isAfterShiftSupplement && <span className="pd-work-supplement-label">下班补充</span>}
        <span
          className={`min-w-0 flex-1 text-sm font-medium ${expanded ? "break-all" : "truncate"}`}
          title={entry.shopName}
        >
          {entry.shopName}
        </span>
        <span className={badgeVariants({ variant: status.variant, className: "shrink-0" })}>
          {status.label}
        </span>
        <MoneyText cents={entry.amountCents} className="min-w-24 text-right text-base font-semibold" />
        <span className="ml-2 flex shrink-0 items-center gap-1 text-sm font-medium text-[#7225CD]">
          {expanded ? "收起" : "展开"}
          <ChevronDown
            aria-hidden="true"
            className={`size-4 motion-safe:transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </span>
      </button>
      <div id={detailsId} hidden={!expanded}>
        {expanded && (
          <div className="space-y-4 border-t border-[#E7DFED] p-4 text-sm text-[#493953]">
            {entry.withdrawnAt && <p className="break-words">撤回原因　{entry.withdrawalReason} · 不参与核对和计薪</p>}
            {transfer && (
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <SalaryImpact entry={entry} />
                <OrderHandoff sender={entry.submitterName} other={salaryPeerOf(entry).employeeName} />
              </div>
            )}
            {!entry.withdrawnAt && entry.rejectionReason && (
              <p className="break-words rounded-lg bg-rose-50 p-3 text-rose-800">
                未通过原因：{entry.rejectionReason}
                <span className="block">{onEdit ? "请编辑后重新提交审核。" : "当前不可编辑，请联系店长更正。"}</span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#6F5E7B]">
              <BusinessRelationBadge
                entry={entry}
                contextShiftId={contextShiftId}
                viewerUserId={viewerUserId}
              />
              <span className="break-all">提交人：{entry.submitterName}</span>
              {!transfer && <span>{entry.attributionMode === "window" ? "按打卡窗口归属" : "手动指定归属"}</span>}
              <span className="ml-auto tabular-nums">发生于 {formatBeijingDateTime(entry.occurredAt)} · v{entry.version}</span>
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="mb-1 text-[13px] text-[#6F5E7B]">原提交班次</dt>
                <dd className="break-words font-medium">
                  {entry.sourceShift.employeeName} · {entry.sourceShift.date} · {SHIFT_META[entry.sourceShift.slot].label}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-[13px] text-[#6F5E7B]">{transfer ? "对方员工" : "计薪归属班次"}</dt>
                <dd className="break-words font-medium">
                  {transfer ? salaryPeerOf(entry).employeeName :
                    `${entry.targetShift.employeeName} · ${entry.targetShift.date} · ${SHIFT_META[entry.targetShift.slot].label}`}
                </dd>
              </div>
            </dl>
            {entry.note.trim() && <p className="whitespace-pre-wrap break-words">{entry.note}</p>}
            {entry.fileIds.length > 0 && (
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
            )}
            <ArtifactHistory history={entry.history} kind="business" onPreview={onPreview} />
            <div className="flex items-center justify-between gap-3 text-[13px] text-[#6F5E7B]">
              {onEdit ? (
                <>
                  <span className={editWindow.isExpiringSoon ? "text-amber-700" : undefined}>
                    还可编辑 {editWindow.countdownText}
                  </span>
                  <Button variant="outline" onClick={onEdit}>编辑</Button>
                </>
              ) : (
                <span>只读记录{editWindow.isExpired && " · 首次提交已满 24 小时，如需更正请联系店长"}</span>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

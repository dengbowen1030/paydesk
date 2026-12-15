import { useState } from "react";
import type { ShiftChangeItem, ShiftChangeKind, ShiftChangeStatus } from "@/api/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogClose } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { useEmployerShiftChangesData } from "@/features/exchanges/useEmployerShiftChangesData";
import { SHIFT_META, formatBeijingDateTime, formatYmdWithWeekday } from "@/lib/format";
import "@/styles/employer-ops.css";

const kinds: Record<ShiftChangeKind, string> = { withdraw: "退班", transfer: "转班", swap: "换班" };
const statuses: Record<ShiftChangeStatus, string> = {
  pending: "待确认",
  completed: "已完成",
  rejected: "已拒绝",
  cancelled: "已撤回",
  invalid: "已失效",
};
const eventNames = {
  create: "发起申请",
  cancel: "撤回申请",
  accept: "确认申请",
  reject: "拒绝申请",
  invalid: "复核失效",
  applied: "更新排班",
};

function stamp(value: string) {
  return formatBeijingDateTime(value).slice(5, 16).replace("-", "/");
}

function shiftInfo(item: ShiftChangeItem, target = false) {
  const shift = target && item.target ? item.target : item.source;
  const ids = target ? item.targetShopIds : item.shopIds;
  const shops = ids.map((id) => shift.shopNames[shift.shopIds.indexOf(id)] ?? id).join("、");
  const { label, timeRange, crossesMidnight } = SHIFT_META[shift.slot];
  return {
    shops,
    label,
    time: crossesMidnight ? timeRange.replace("–", "–次日 ") : timeRange,
    day: formatYmdWithWeekday(shift.date, true).replace("-", "/"),
    short: shift.date.slice(5).replace("-", "/"),
  };
}

function ChangeStatus({ status }: { status: ShiftChangeStatus }) {
  return (
    <span className="pd-ops-status" data-status={status}>
      {statuses[status]}
    </span>
  );
}

function ChangeDetail({ item }: { item: ShiftChangeItem }) {
  const result = {
    pending: "等待接收人确认",
    rejected: "接收人已拒绝，排班未变更。",
    cancelled: "申请人已撤回，排班未变更。",
    invalid: "申请已失效，排班未变更。",
    completed: {
      swap: "双方已确认，两个班次已互换。",
      transfer: "接收人已确认，班次已转交。",
      withdraw: "已退班，排班已更新。",
    }[item.kind],
  };
  return (
    <DialogContent className="pd-ops-dialog pd-change-detail">
      <DialogTitle>{kinds[item.kind]}详情</DialogTitle>
      <DialogDescription className="sr-only">退转/换班只读记录</DialogDescription>
      <div className="pd-ops-between">
        <h3>
          {item.applicantName}
          {item.recipientName && " 与 " + item.recipientName}
        </h3>
        <ChangeStatus status={item.status} />
      </div>
      <div className="pd-change-pair">
        {[false, true].map((target) => {
          const shift = shiftInfo(item, target && !!item.target);
          return (
            <div key={String(target)}>
              <small>{target ? (item.target ? "目标班次" : "接收人") : "原班次"}</small>
              {target && !item.target ? (
                <strong>{item.recipientName ?? "自主退班，无接收人"}</strong>
              ) : (
                <>
                  <strong>
                    {shift.shops} · {shift.day}
                  </strong>
                  <span>
                    {shift.label} · {shift.time}
                  </span>
                  <span>原员工 · {target ? item.recipientName : item.applicantName}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
      <section>
        <small>发起原因</small>
        <p>{item.reason}</p>
      </section>
      <section>
        <small>处理结果</small>
        <p>
          {result[item.status]} {item.responseReason}
        </p>
        {item.staleReason && (
          <p role="alert" className="text-amber-800">
            {item.staleReason}
          </p>
        )}
      </section>
      <section className="pd-change-events">
        <strong>流转记录</strong>
        {item.events.map((event) => (
          <div key={event.id} className="pd-ops-between">
            <span>
              {event.actorName}
              {eventNames[event.action]}
              {event.reason &&
                event.reason !== item.reason &&
                event.reason !== item.responseReason &&
                " · " + event.reason}
            </span>
            <small title={formatBeijingDateTime(event.createdAt)}>{stamp(event.createdAt)}</small>
          </div>
        ))}
      </section>
      <div className="pd-ops-between">
        <small>提交于 {formatBeijingDateTime(item.createdAt)}</small>
        <DialogClose className="pd-ops-mini">关闭</DialogClose>
      </div>
    </DialogContent>
  );
}

export function EmployerShiftChangesPage() {
  const d = useEmployerShiftChangesData();
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = d.items.find((item) => item.id === detailId);
  const groups = [
    { title: "待员工确认", records: d.items.filter((item) => item.status === "pending") },
    { title: "已处理", records: d.items.filter((item) => item.status !== "pending") },
  ];
  return (
    <section className="pd-card pd-changes" aria-label="退转/换班只读记录">
      <div className="pd-toolbar">
        <Select
          value={d.statusFilter}
          onValueChange={(value) => d.setStatusFilter(value as ShiftChangeStatus | "all")}
        >
          <SelectTrigger aria-label="按申请状态筛选">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">全部状态</SelectItem>
              {Object.entries(statuses).map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select
          value={d.kindFilter}
          onValueChange={(value) => d.setKindFilter(value as ShiftChangeKind | "all")}
        >
          <SelectTrigger aria-label="按调班类型筛选">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">全部类型</SelectItem>
              {Object.entries(kinds).map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <button className="pd-ops-link" onClick={d.resetFilters}>
          重置筛选
        </button>
        {!d.isLoading && !d.error && <small className="ml-auto">全部门店 · 共 {d.items.length} 条</small>}
      </div>
      {d.error ? (
        <ErrorNotice error={d.error} retry={() => void d.refetch()} />
      ) : d.isLoading ? (
        <Skeleton className="h-60" />
      ) : d.items.length === 0 ? (
        <EmptyState title="暂无符合条件的调班记录" description="请尝试切换状态或类型。" />
      ) : (
        <div className="pd-change-board">
          <div className="pd-change-row pd-change-heading" aria-hidden="true">
            {["申请人 / 接收人", "类型", "班次", "门店", "状态", "提交时间", "操作"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          {groups
            .filter((g) => g.records.length)
            .map((group) => (
              <section key={group.title}>
                <h3>
                  {group.title}
                  <small>{group.records.length}</small>
                </h3>
                {group.records.map((item) => {
                  const source = shiftInfo(item);
                  const target = item.target && shiftInfo(item, true);
                  return (
                    <div key={item.id} className="pd-change-row" data-pending={item.status === "pending"}>
                      <div className="pd-change-names">
                        <span>{Array.from(item.applicantName)[0]}</span>
                        <strong>
                          {item.applicantName}
                          {item.recipientName && (item.kind === "swap" ? " ⇄ " : " → ") + item.recipientName}
                        </strong>
                      </div>
                      <span>{kinds[item.kind]}</span>
                      <div>
                        {target
                          ? source.short + " " + source.label + " ⇄ " + target.short + " " + target.label
                          : source.day + " · " + source.label}
                        <small>
                          {source.time}
                          {target && source.time !== target.time && " ⇄ " + target.time}
                        </small>
                      </div>
                      <span>
                        {source.shops}
                        {target && target.shops !== source.shops && " ⇄ " + target.shops}
                      </span>
                      <div>
                        <ChangeStatus status={item.status} />
                      </div>
                      <time dateTime={item.createdAt} title={formatBeijingDateTime(item.createdAt)}>
                        {stamp(item.createdAt)}
                      </time>
                      <button className="pd-ops-mini" onClick={() => setDetailId(item.id)}>
                        查看
                      </button>
                    </div>
                  );
                })}
              </section>
            ))}
        </div>
      )}
      <Dialog
        open={Boolean(detail) && !d.error}
        onOpenChange={(open) => {
          if (!open) setDetailId(null);
        }}
      >
        {detail && <ChangeDetail item={detail} />}
      </Dialog>
    </section>
  );
}

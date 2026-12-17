import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { EmployeeScheduleItem, ProofPhase } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  CalendarDays,
  ClipboardList,
  Clock3,
  History,
  MessagesSquare,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { WorkShiftCard } from "@/components/handoff/WorkShiftCard";
import { shiftTabs, WorkShiftRail, type WorkTab } from "@/components/handoff/WorkShiftRail";
import { useShopAttendance } from "@/features/handoff/useShopAttendance";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EmptyState } from "@/components/shared/EmptyState";
import { BusinessEntryEditor } from "@/components/handoff/BusinessEntryEditor";
import {
  BusinessEntryCard,
  ErrorNotice,
  ImagePreviewDialog,
} from "@/components/handoff/HandoffDetails";
import { EmployeeBusinessComposer } from "@/components/handoff/EmployeeBusinessComposer";
import { ConversationPanel } from "@/components/chat/ConversationPanel";
import {
  BusinessRecordBubble,
  EmployeeProofDialog,
  EmployeeRecordsDrawer,
} from "@/components/handoff/EmployeeWorkDetails";
import { useEmployeeWorkData } from "@/features/handoff/useEmployeeWorkData";
import { formatYmdWithWeekday, SHIFT_META } from "@/lib/format";
import "@/styles/work-chat-design.css";

export function EmployeeWorkPage() {
  const [params] = useSearchParams();
  const requestedShift = params.get("shiftId");
  const requestedShop = params.get("shopId");
  const data = useEmployeeWorkData(requestedShift);
  const [selectedKey, setSelectedKey] = React.useState("");
  const [closed, setClosed] = React.useState<string[]>([]);
  const [visited, setVisited] = React.useState<string[]>([]);
  const [refreshing, setRefreshing] = React.useState(false);
  const [view, setView] = React.useState<"business" | "chat">("business");
  const [proofKey, setProofKey] = React.useState<string | null>(null);
  const [confirmCheckout, setConfirmCheckout] = React.useState<string | null>(null);
  const drafts = React.useRef(new Set<string>());
  const onDraftChange = React.useCallback((key: string, dirty: boolean) => {
    if (dirty) drafts.current.add(key);
    else drafts.current.delete(key);
  }, []);
  const [recordsOpen, setRecordsOpen] = React.useState(false);
  const [detailEntryId, setDetailEntryId] = React.useState<string | null>(null);
  const [composerLocks, setComposerLocks] = React.useState<Record<string, boolean>>({});
  const onComposerLock = React.useCallback(
    (id: string, locked: boolean) =>
      setComposerLocks((previous) =>
        previous[id] === locked ? previous : { ...previous, [id]: locked },
      ),
    [],
  );
  const shift = data.activeShift;
  const shifts: EmployeeScheduleItem[] = [...data.workspaceShifts].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  );
  if (shift && !shifts.some((item) => item.id === shift.id)) shifts.push(shift);
  const allTabs = shifts.flatMap(shiftTabs);
  const tabs = allTabs.filter((tab) => tab.shift.date === shift?.date);
  const current =
    tabs.find((tab) => tab.shift.id === shift?.id && tab.key === selectedKey) ??
    tabs.find((tab) =>
      !selectedKey && tab.shift.id === shift?.id && tab.shift.id === requestedShift && tab.shopId === requestedShop
    ) ??
    tabs.find((tab) => tab.shift.id === shift?.id && !closed.includes(tab.key)) ??
    tabs.find((tab) => tab.shift.id === shift?.id);
  const shopId = current?.shopId ?? "";
  const attendance = useShopAttendance(data, shopId);
  const workLocked =
    attendance.submitting ||
    Boolean(attendance.retry) ||
    data.isProofLocked ||
    Object.values(composerLocks).some(Boolean) ||
    data.businessEditor.isSaving ||
    data.businessEditor.isUploadingImage ||
    Boolean(data.businessEditor.retryableError);

  React.useEffect(() => {
    if (current) setVisited((prev) => (prev.includes(current.key) ? prev : [...prev, current.key]));
  }, [current?.key]);
  const select = (tab: WorkTab) => {
    if (workLocked) return;
    setSelectedKey(tab.key);
    data.setSelectedShiftId(tab.shift.id);
    setClosed((prev) => prev.filter((key) => key !== tab.key));
  };
  const openProof = (phase: ProofPhase) => {
    if (workLocked || !current) return;
    data.setActivePhase(phase);
    setProofKey(current.key);
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      await data.refreshWork();
      toast.success("班次信息已刷新");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "刷新失败，请重试");
    } finally {
      setRefreshing(false);
    }
  };
  // 接口按最新优先返回，消息流从上到下按时间正序展示。
  const entries = data.shiftBusinessItems.filter((item) => item.shopId === shopId).reverse();
  // 抽屉始终使用当前门店刷新后的数据。恢复可编辑时关闭详情，由员工重新打开编辑。
  const detailEntry = detailEntryId
    ? entries.find(entry => entry.id === detailEntryId && !data.canEditBusiness(entry))
    : undefined;
  const { setPreviewImage } = data;
  const detailVersion = detailEntry?.version;
  React.useLayoutEffect(() => {
    if (!detailEntryId) return;
    if (detailVersion === undefined) setDetailEntryId(null);
    // 记录失权、离开当前门店或版本变化时，同时关闭上一版的图片预览。
    return () => setPreviewImage(null);
  }, [detailEntryId, detailVersion, setPreviewImage]);
  const feed = React.useRef<HTMLDivElement>(null);
  const newestEntryId = entries.at(-1)?.id;
  React.useLayoutEffect(() => {
    if (feed.current && view === "business") feed.current.scrollTop = feed.current.scrollHeight;
  }, [current?.key, view, newestEntryId]);
  // 展开补充或添加截图时保持最新一条可见，向上翻看旧记录时则保留当前位置。
  React.useLayoutEffect(() => {
    const list = feed.current;
    if (!list || !attendance.checkedOut || view !== "business" || typeof ResizeObserver === "undefined") return;
    let height = list.clientHeight;
    const observer = new ResizeObserver(() => {
      if (list.scrollHeight - list.scrollTop - height <= 2) list.scrollTop = list.scrollHeight;
      height = list.clientHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [current?.key, view, attendance.checkedOut]);

  return (
    <div className="pd-work-page">
      <header className="w-row work-header">
        <h1 className="pd-page-title">当班工作台</h1>
        <div className="w-flex">
          {shift && (
            <Select
              value={shift.date}
              disabled={workLocked}
              onValueChange={(date) => {
                const next = allTabs.find((tab) => tab.shift.date === date);
                if (next) select(next);
              }}
            >
              <SelectTrigger aria-label="当前工作日期" className="work-control w-auto">
                <CalendarDays size={18} />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from(new Set(shifts.map((item) => item.date))).map((date) => (
                  <SelectItem key={date} value={date}>
                    {formatYmdWithWeekday(date).replace(" ", " · ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            variant="outline"
            className="work-control"
            disabled={workLocked}
            onClick={() => setRecordsOpen(true)}
          >
            <History />
            本人记录
          </Button>
          <Button
            variant="outline"
            className="work-control"
            disabled={refreshing || workLocked}
            onClick={refresh}
            aria-busy={refreshing}
          >
            <RefreshCw className={refreshing ? "animate-spin text-[#7c2ee6]" : "text-[#7c2ee6]"} />
            刷新班次
          </Button>
        </div>
      </header>
      <ErrorNotice error={data.workspaceError} retry={() => void data.refetchWorkspace()} />
      {data.isLoadingWorkspace ? (
        <Skeleton className="h-[240px] w-full" />
      ) : shift && current ? (
        <div className="work-layout">
          <WorkShiftCard
            current={current}
            attendance={attendance}
            onPunch={() => {
              if (attendance.checkedIn && !attendance.retry && drafts.current.has(current.key)) {
                setConfirmCheckout(current.key);
                return;
              }
              void attendance.submit();
            }}
            data={data}
            locked={workLocked}
            openProof={openProof}
          />
          <section className="w-card work-panel" id="shift-workbench" aria-label="门店工作区">
            <WorkShiftRail
              tabs={tabs}
              current={current}
              closed={closed}
              locked={workLocked}
              select={select}
              close={(tab, next) => {
                select(next);
                setClosed((prev) => [...prev, tab.key]);
              }}
            />
            <div className="w-row panel-head">
              <div className="w-flex work-views" role="tablist" aria-label="本店工作视图">
                {(["business", "chat"] as const).map((item) => (
                  <button
                    key={item}
                    role="tab"
                    aria-selected={view === item}
                    disabled={workLocked && view !== item}
                    onClick={() => setView(item)}
                    className="work-view"
                  >
                    {item === "business" ? (
                      <>
                        <ClipboardList size={19} />
                        业务记录
                      </>
                    ) : (
                      <>
                        <MessagesSquare size={19} />
                        群聊
                      </>
                    )}
                  </button>
                ))}
              </div>
              <span className="w-flex work-context">
                <Clock3 size={16} />
                {SHIFT_META[shift.slot].timeRange}
              </span>
            </div>
            <div className="pd-work-business-view" hidden={view !== "business"}>
              <div className="pd-work-business-feed" ref={feed}>
                <ErrorNotice error={data.shiftBusinessError} />
                {data.isLoadingShiftBusiness ? (
                  <Skeleton className="h-32" />
                ) : entries.length ? (
                  entries.map((entry) => (
                    <BusinessRecordBubble
                      key={entry.id}
                      entry={entry}
                      mine={entry.submitterId === data.user?.id}
                      onOpen={() => {
                        if (data.canEditBusiness(entry)) data.businessEditor.openEdit(entry, shift);
                        else setDetailEntryId(entry.id);
                      }}
                    />
                  ))
                ) : (
                  !data.shiftBusinessError && (
                    <p className="pd-work-business-empty">
                      <ClipboardList />
                      本班暂无业务记录
                    </p>
                  )
                )}
              </div>
              {/* 每个访问过的班次和门店保留独立草稿，切换或刷新时不重建输入框。 */}
              {allTabs
                .filter((tab) => tab.key === current.key || visited.includes(tab.key))
                .map((tab) => (
                  <div key={tab.key} hidden={tab.key !== current.key} className="pd-work-draft">
                    {tab.shift.status === "active" &&
                    !tab.shift.isHistorical &&
                    tab.shift.employeeId === data.user?.id ? (
                      <EmployeeBusinessComposer
                        shift={tab.shift}
                        shopId={tab.shopId}
                        nowMs={data.nowMs}
                        checkedIn={!!tab.state?.checkedIn}
                        checkedOut={!!tab.state?.checkedOut}
                        onPreview={data.setPreviewImage}
                        onLockChange={onComposerLock}
                        onDraftChange={onDraftChange}
                      />
                    ) : (
                      <p className="p-4 text-sm text-[#6f5e7b]">该班次仅可查看已有记录。</p>
                    )}
                  </div>
                ))}
            </div>
            <div hidden={view !== "chat"} className="pd-work-chat-view">
              <ConversationPanel conversationId={`shop:${shopId}`} embedded />
            </div>
          </section>
        </div>
      ) : (
        !data.workspaceError && (
          <div className="pd-card p-6">
            <EmptyState
              title="今日暂无可用排班"
              description="可在我的排班中查看后续安排，或从本人记录打开已有班次。"
              action={
                <Button variant="outline" asChild>
                  <Link to="/employee/schedules">查看我的排班</Link>
                </Button>
              }
            />
          </div>
        )
      )}
      <ConfirmActionDialog
        open={!!current && confirmCheckout === current.key && !attendance.checkedOut}
        title="还有业务没提交"
        description={`${current?.name}的${current?.period}还有一笔业务草稿。下班后这份草稿将丢失，如有遗漏，可通过「下班补充」重新录入支持的业务。`}
        cancelLabel="返回填写"
        confirmLabel="放弃草稿并下班"
        destructive
        onOpenChange={(open) => {
          if (!open) {
            setConfirmCheckout(null);
            setView("business");
          }
        }}
        onConfirm={() => {
          setConfirmCheckout(null);
          void attendance.submit();
        }}
      />
      <EmployeeProofDialog
        data={data}
        shopId={shopId}
        open={!!current && proofKey === current.key}
        onOpenChange={(open) => {
          if (!open) setProofKey(null);
        }}
      />
      <EmployeeRecordsDrawer
        data={data}
        open={recordsOpen}
        onOpenChange={setRecordsOpen}
        onProof={(recordShift, proof) => {
          data.openShiftInWorkbench(recordShift, proof.phase);
          setSelectedKey(recordShift.id + ":" + proof.shopId);
          setRecordsOpen(false);
          setProofKey(recordShift.id + ":" + proof.shopId);
        }}
      />
      <Sheet
        open={Boolean(detailEntry)}
        onOpenChange={(open) => {
          if (!open) setDetailEntryId(null);
        }}
      >
        <SheetContent side="right" className="pd-work-dialog w-full sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>业务记录详情</SheetTitle>
            <SheetDescription>查看凭证、计薪归属与修订历史。</SheetDescription>
          </SheetHeader>
          {detailEntry && (
            <BusinessEntryCard
              entry={detailEntry}
              contextShiftId={shift?.id ?? detailEntry.sourceShiftId}
              viewerUserId={data.user?.id}
              editWindow={data.artifactEditWindow(detailEntry.editExpiresAt)}
              onPreview={data.setPreviewImage}
            />
          )}
        </SheetContent>
      </Sheet>
      <BusinessEntryEditor editor={data.businessEditor} onPreview={data.setPreviewImage} />
      <ImagePreviewDialog image={data.previewImage} onChange={data.setPreviewImage} />
    </div>
  );
}

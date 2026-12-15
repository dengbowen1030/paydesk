import { useEffect, useState } from "react";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { addDaysYmd, getWeekMondayYmd } from "@/lib/format";
import {
  useEmployerDailyLedgersData,
  type LedgerView,
} from "@/features/daily-ledgers/useEmployerDailyLedgersData";
import { useLedgerReport } from "@/features/daily-ledgers/useLedgerReport";
import {
  LedgerBook,
  LedgerOverview,
  matches,
  scopeLabel,
  type BookView,
  type Filter,
} from "@/features/daily-ledgers/LedgerBook";
import { LedgerDialogs, type LedgerPopup } from "@/features/daily-ledgers/LedgerDialogs";
import { LedgerDetails } from "@/features/daily-ledgers/LedgerDetails";
import type { Grain } from "@/features/daily-ledgers/ledgerReport";
import "@/styles/employer-daily-ledgers.css";

type Location = {
  date: string;
  period: LedgerView;
  ids: string[] | null;
  mode: BookView;
  weekly: boolean;
  filter: Filter;
};
const firstDate = "1900-01-01";
const narrow = () => window.matchMedia?.("(max-width: 1060px)").matches ?? false;
const normalizeDate = (date: string) => (date.length === 7 ? date + "-01" : date);

export function EmployerDailyLedgersPage() {
  const data = useEmployerDailyLedgersData();
  const { selectedDate: date, view: period, today, shops } = data;
  const [ids, setIds] = useState<string[] | null>(null);
  const [mode, setMode] = useState<BookView>("list");
  const [filter, setFilter] = useState<Filter>("all");
  const [weekly, setWeekly] = useState(false);
  const [back, setBack] = useState<Location | null>(null);
  const [popup, setPopup] = useState<LedgerPopup | null>(null);
  const [small, setSmall] = useState(narrow);
  const [sheet, setSheet] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const selected = ids === null ? shops : shops.filter((s) => ids.includes(s.id));
  const grain: Grain = period === "year" ? "month" : weekly ? "week" : "day";
  const current = { date, period, ids, mode, weekly, filter };
  const report = useLedgerReport(
    data,
    selected.map((s) => s.id),
    grain,
  );
  const { rows, total, pending } = report;
  const activeIndex = rows.findIndex((r) => r.key <= date && r.end >= date);
  const row = rows[activeIndex];

  useEffect(() => {
    const resize = () => setSmall(narrow());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function leave(action: () => void) {
    if (data.mutation.locked) return;
    setPopup(null);
    const run = () => {
      data.close();
      data.setAction(null);
      data.setHistoricalConfirm(false);
      setDirty(false);
      action();
    };
    if (dirty) setPendingAction(() => run);
    else run();
  }
  function navigate(change: Partial<Location>, inspect = false, returnTo = back) {
    const next = { ...current, filter: "all" as Filter, ...change };
    if (next.date > today || next.date < firstDate) return;
    leave(() => {
      data.setSelectedDate(next.date);
      data.setView(next.period);
      setIds(next.ids);
      setMode(next.mode);
      setFilter(next.filter);
      setWeekly(next.weekly && next.period === "month" && next.mode === "trend");
      setBack(returnTo);
      setSheet(inspect);
    });
  }
  function move(step: number) {
    if (period === "week") {
      const start = addDaysYmd(getWeekMondayYmd(date), step * 7);
      navigate({ date: start < firstDate ? firstDate : start });
      return;
    }
    const start = new Date(date.slice(0, 7) + "-01T00:00:00Z");
    start.setUTCMonth(start.getUTCMonth() + (period === "year" ? 12 : 1) * step);
    navigate({ date: start.toISOString().slice(0, 10) });
  }
  function selectRow(key: string) {
    if (key === row?.key) {
      setSheet(true);
      return;
    }
    navigate({ date: normalizeDate(key), filter }, true);
  }
  function openStore(id: string, day?: string) {
    navigate(
      {
        ids: [id],
        date: day ?? date,
        period: day && period === "year" ? "month" : period,
        weekly: day ? false : weekly,
      },
      true,
      selected.length > 1 ? current : back,
    );
  }
  function applyStores(next: string[]) {
    if (next.length === selected.length && selected.every((s) => next.includes(s.id))) {
      setPopup(null);
      return;
    }
    navigate({ ids: next.length === shops.length ? null : next }, false, null);
  }
  function changeMode(next: BookView) {
    if (next === mode) return;
    if (weekly) {
      navigate({ mode: next, weekly: false });
      return;
    }
    if (next === "trend") setFilter("all");
    setMode(next);
  }
  function changeFilter(key: Filter) {
    const next = key === filter ? "all" : key;
    const target = rows.filter((r) => matches(next, r)).at(-1);
    if (target && row && !matches(next, row)) navigate({ filter: next, date: normalizeDate(target.key) });
    else setFilter(next);
  }
  function changeGrain(next: Grain) {
    if (next === grain) return;
    navigate({
      period: next === "month" ? "year" : next === "day" && period === "week" ? "week" : "month",
      weekly: next === "week",
    });
  }
  const error = data.shopError ?? data.query.error;
  const retry = () => {
    if (data.shopError) void data.retryShops();
    if (data.query.error) void data.query.refetch();
  };
  if (!data.query.data || data.shopsLoading || !shops.length)
    return (
      <div className="pd-ledger">
        {error ? (
          <ErrorNotice error={error} retry={retry} />
        ) : (
          <div className="empty panel" role="status">
            {data.query.isPending || data.shopsLoading ? "正在读取经营流水…" : "暂无可查看的门店"}
          </div>
        )}
      </div>
    );
  if (!selected.length || !row)
    return (
      <div className="pd-ledger">
        <div className="empty panel">
          当前范围暂无可用流水
          <button
            className="link"
            onClick={() => navigate({ ids: null, date: today, period: "month" }, false, null)}
          >
            查看全部门店
          </button>
        </div>
      </div>
    );
  const another = pending.filter((d) => d.date !== date).reverse();
  const next = another.find((d) => !d.voided) ?? another[0];
  const previous = back ? (back.ids === null ? shops : shops.filter((s) => back.ids?.includes(s.id))) : [];
  const closeSheet = () => leave(() => setSheet(false));
  const details = (
    <LedgerDetails
      data={data}
      shops={selected}
      grain={grain}
      row={row}
      backLabel={previous.length ? scopeLabel(previous, shops.length) : ""}
      previous={rows[activeIndex - 1]?.profit ?? null}
      onBack={() => {
        if (back) navigate(back, true, null);
      }}
      onDrill={() => navigate({ date: normalizeDate(row.key), period: "month", weekly: false })}
      onStore={(id) => openStore(id)}
      close={closeSheet}
      hasNext={!!next}
      onDirty={setDirty}
      onSaved={(more) => {
        setDirty(false);
        setFilter("all");
        if (more && next) data.setSelectedDate(next.date);
      }}
    />
  );
  return (
    <div className={"pd-ledger ledgerPage" + (period === "year" ? " annualLedger" : "")}>
      {error && <ErrorNotice error={error} retry={retry} />}
      {report.payError && <ErrorNotice error={report.payError} retry={report.retryPay} />}
      <LedgerOverview
        shops={selected}
        shopCount={shops.length}
        total={total}
        period={period}
        date={date}
        today={today}
        move={move}
        open={setPopup}
        change={(v) => {
          if (v !== period) navigate({ period: v, weekly: false });
        }}
        goToday={() => navigate({ date: today, period: period === "year" ? "month" : period })}
      />
      <div className="desk">
        <LedgerBook
          rows={rows}
          selected={row.key}
          period={period}
          today={today}
          filter={filter}
          multi={selected.length > 1}
          mode={mode}
          grain={grain}
          onSelect={selectRow}
          onMode={changeMode}
          onFilter={changeFilter}
          onGrain={changeGrain}
          onMissing={() => setPopup("queue")}
        />
        {!small ? (
          details
        ) : (
          <Dialog
            open={sheet || dirty || !!data.action || data.mutation.locked}
            onOpenChange={(open) => {
              if (!open) closeSheet();
            }}
          >
            <DialogContent
              className="pd-ledger ledgerSheet"
              aria-describedby={undefined}
              hideCloseButton
              onOpenAutoFocus={(event) => event.preventDefault()}
            >
              <DialogTitle className="sr-only">流水详情</DialogTitle>
              {details}
            </DialogContent>
          </Dialog>
        )}
      </div>
      {popup && (
        <LedgerDialogs
          kind={popup}
          close={() => setPopup(null)}
          shops={shops}
          selected={selected}
          total={popup === "shops" && shops.length !== selected.length ? report.allStores() : total}
          pending={pending}
          date={date}
          today={today}
          apply={applyStores}
          jump={(s, month) => navigate({ date: s, period: "month", weekly: month && weekly }, !month)}
          inspect={openStore}
        />
      )}
      <ConfirmActionDialog
        open={!!pendingAction}
        title="放弃未保存的流水？"
        description="当前表单有未保存的输入，离开后需要重新填写。"
        destructive
        cancelLabel="继续填写"
        confirmLabel="放弃修改"
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        onConfirm={() => {
          setPendingAction(null);
          pendingAction?.();
        }}
      />
    </div>
  );
}

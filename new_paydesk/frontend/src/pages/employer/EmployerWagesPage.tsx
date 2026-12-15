import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { HistoricalWageSummary } from "@/components/finance/HistoricalWageSummary";
import { useEmployerWagesData } from "@/features/wages/useEmployerWagesData";
import { WageToolbar, WageSummary, AnnualSummary, type WageView } from "@/features/wages/WageToolbar";
import { WageLedger } from "@/features/wages/WageLedger";
import { WageDialogs } from "@/features/wages/WageDialogs";
import { WageDetailSheet } from "@/features/wages/WageDetailSheet";
import { PaymentRecordDialog, useWagePayments, type PaymentRecord } from "@/features/wages/WagePayments";
import { useWageMonths, yearMonths } from "@/features/wages/WageComparison";
import { annualEmployees, wageStage, type WageRow } from "@/features/wages/wageView";
import "@/styles/employer-wages.css";

export function EmployerWagesPage() {
  const d = useEmployerWagesData();
  const [view, setView] = useState<WageView>("list");
  const [quick, setQuick] = useState<WageRow | null>(null);
  const [recordId, setRecordId] = useState<number | null>(null);
  const rows = d.overview.data?.items ?? [];
  const payments = useWagePayments(d.month, view === "pay" ? rows : []);
  const history = useWageMonths(view === "annual" ? yearMonths(d.month, d.today) : []);
  const employees = annualEmployees(history.data);
  const activeRecord = payments.records.find((r) => r.payment.id === recordId);
  const annual = view === "annual";
  const showDialog = Boolean(d.action || d.paymentStatement);
  const loading = annual ? history.loading : d.overview.isLoading || payments.loading;
  const error = annual ? history.error : d.overview.error || payments.error;

  function clear() {
    setQuick(null);
    setRecordId(null);
    d.setMobileOpen(false);
    d.setEmployeeId("");
  }
  function open(id: string, month = d.month) {
    setQuick(null);
    setRecordId(null);
    if (month !== d.month) d.setMonth(month);
    d.setEmployeeId(id);
    d.setMobileOpen(true);
  }
  function viewPayment(r: PaymentRecord) {
    setQuick(null);
    d.setEmployeeId(r.employeeId);
    setRecordId(r.payment.id);
  }
  // Fetch fresh employee detail before opening any action from an overview row.
  // If the expected operation changed, return to inspection instead of switching actions.
  useEffect(() => {
    if (!quick || quick.employeeId !== d.employeeId || d.detail.isFetching || d.detail.isLoading) return;
    const detail = d.detail.data;
    setQuick(null);
    if (!detail || d.detail.error) {
      d.setMobileOpen(true);
      return;
    }
    const stage = wageStage(detail);
    const pending = detail.statements.find((s) => s.id === detail.pendingStatementId);
    if (
      stage !== wageStage(quick) ||
      detail.employeeId !== quick.employeeId ||
      detail.sourceHash !== quick.sourceHash ||
      detail.latestTotalCents !== quick.latestTotalCents ||
      detail.positiveRemainingCents !== quick.positiveRemainingCents ||
      detail.latestRevision !== quick.latestRevision ||
      quick.pendingStatement?.version !== pending?.version ||
      quick.pendingStatement?.id !== pending?.id
    ) {
      toast.info("工资信息已变化，请重新核对");
      void d.overview.refetch();
      d.setMobileOpen(true);
    } else if (stage === "confirm" || stage === "diff" || stage === "refresh") {
      d.setAction({ kind: "confirm" });
    } else if (stage === "publish" && pending) {
      d.setAction({ kind: "publish", statement: pending });
    } else {
      const due = detail.statements.find(
        (s) => s.status === "published" && s.amountCents > 0 && s.remainingCents > 0,
      );
      if (due) d.openPayment(due);
      else d.setMobileOpen(true);
    }
  }, [quick, d]);

  useEffect(() => {
    if (showDialog && recordId !== null) setRecordId(null);
    if (d.employeeId && !d.mobileOpen && !quick && !showDialog && !activeRecord && !d.mutation.locked)
      d.setEmployeeId("");
  }, [d, quick, showDialog, activeRecord, recordId]);

  return (
    <div className="wg">
      <WageToolbar
        month={d.month}
        today={d.today}
        view={view}
        pick={(m) => {
          clear();
          d.setMonth(m);
        }}
        switchView={(v) => {
          clear();
          setView(v);
        }}
      />
      {annual ? (
        history.loading ? (
          <Skeleton className="my-4 h-28" />
        ) : (
          !history.error && <AnnualSummary rows={employees} />
        )
      ) : d.overview.data ? (
        <WageSummary data={d.overview.data} />
      ) : (
        <Skeleton className="my-4 h-28" />
      )}
      <WageLedger
        key={view + d.month}
        view={view}
        rows={rows}
        records={payments.records}
        employees={employees}
        open={open}
        quick={(row) => {
          d.setEmployeeId(row.employeeId);
          setQuick(row);
        }}
        viewRecord={viewPayment}
        inspect={(month, id) => {
          setView("list");
          open(id, month);
        }}
        busyId={quick?.employeeId}
        loading={loading}
        error={error}
        retry={() => {
          if (annual) history.retry();
          else if (d.overview.error) void d.overview.refetch();
          else payments.retry();
        }}
      />
      {!annual && !!d.overview.data?.summary.historicalRecordCount && (
        <div className="history-note">
          <HistoricalWageSummary data={d.overview.data.summary} />
        </div>
      )}
      {activeRecord && !showDialog && (
        <PaymentRecordDialog
          record={activeRecord}
          data={d}
          close={clear}
          viewEmployee={() => open(activeRecord.employeeId)}
        />
      )}
      {d.mobileOpen && <WageDetailSheet data={d} close={clear} />}
      <WageDialogs data={d} />
    </div>
  );
}

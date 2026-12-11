import { apiRequest, ApiClientError } from "@/api/client";
import type { components } from "@/api/schema";

export type M5 = components["schemas"];
export type Ledger = M5["DailyLedgerItem"];
export type Expense = M5["ExpenseItem"];
export type LegacyShift = M5["LegacyShiftItem"];
type Query = Record<string, string | number | boolean | undefined>;
const id = encodeURIComponent;
function createBody(body: object): object {
  const { version: _version, ...fields } = body as Record<string, unknown>;
  return fields;
}

/** Raw legacy source can contain decimal yuan; only cents/bp/version fields cross the exact boundary. */
export function assertM5Money(value: unknown, key = ""): void {
  if (typeof value === "number" && /(?:Cents|Bp|version)$/i.test(key) && !Number.isSafeInteger(value)) {
    throw new ApiClientError({ status: 422, code: "VALIDATION_ERROR", message: "金额或版本超出安全整数范围，已停止处理" });
  }
  if (Array.isArray(value)) value.forEach(item => assertM5Money(item, key));
  else if (value && typeof value === "object" && !(value instanceof Blob) && !(value instanceof FormData)) {
    Object.entries(value).forEach(([name, item]) => assertM5Money(item, name));
  }
}
async function read<T>(path: string, query?: Query): Promise<T> {
  const result = await apiRequest<T>(path, { query }); assertM5Money(result); return result;
}
async function write<T>(path: string, body?: unknown, requestId?: string, method: "POST" | "PATCH" | "PUT" = "POST"): Promise<T> {
  assertM5Money(body);
  const result = await apiRequest<T>(path, { method, body, requestId }); assertM5Money(result); return result;
}
export const m5Api = {
  ledgers: (query: Query) => read<M5["DailyLedgersResponse"]>("/api/v1/daily-ledgers", query),
  saveLedger: (recordId: string | null, body: M5["CreateDailyLedgerRequest"] | M5["UpdateDailyLedgerRequest"], requestId: string) => write<M5["DailyLedgerResponse"]>(`/api/v1/daily-ledgers${recordId ? `/${id(recordId)}` : ""}`, recordId ? body : createBody(body), requestId, recordId ? "PATCH" : "POST"),
  ledgerAction: (recordId: string, action: "void" | "restore", body: M5["FinanceVersionRequest"], requestId: string) => write<M5["DailyLedgerResponse"]>(`/api/v1/daily-ledgers/${id(recordId)}/${action}`, body, requestId),
  expenses: (query: Query) => read<M5["ExpensesResponse"]>("/api/v1/expenses", query),
  saveExpense: (recordId: string | null, body: M5["CreateExpenseRequest"] | M5["UpdateExpenseRequest"], requestId: string) => write<M5["ExpenseResponse"]>(`/api/v1/expenses${recordId ? `/${id(recordId)}` : ""}`, recordId ? body : createBody(body), requestId, recordId ? "PATCH" : "POST"),
  voidExpense: (recordId: string, body: M5["FinanceVersionRequest"], requestId: string) => write<M5["ExpenseResponse"]>(`/api/v1/expenses/${id(recordId)}/void`, body, requestId),
  fees: (month: string, shopId?: string) => read<M5["MonthFeesResponse"]>("/api/v1/month-fees", { month, shopId }),
  saveFee: (shopId: string, month: string, body: M5["SaveMonthFeeRequest"], requestId: string) => write<M5["MonthFeeResponse"]>(`/api/v1/month-fees/${id(shopId)}/${id(month)}`, body, requestId, "PUT"),
  profit: (query: Query) => read<M5["ProfitReportResponse"]>("/api/v1/profit-reports", query),
  imports: () => read<M5["ImportBatchesResponse"]>("/api/v1/imports"),
  import: (batchId: string) => read<M5["ImportPreviewResponse"]>(`/api/v1/imports/${id(batchId)}`),
  previewImport: (file: File, requestId: string) => { const body = new FormData(); body.append("file", file); return write<M5["ImportPreviewResponse"]>("/api/v1/imports/preview", body, requestId); },
  commitImport: (batchId: string, body: M5["CommitImportRequest"], requestId: string) => write<M5["CommitImportResponse"]>(`/api/v1/imports/${id(batchId)}/commit`, body, requestId),
  original: (batchId: string) => apiRequest<Blob>(`/api/v1/imports/${id(batchId)}/original`, { method: "POST", responseType: "blob" }),
  reconciliation: (batchId: string) => read<M5["ReconciliationResponse"]>(`/api/v1/imports/${id(batchId)}/reconciliation`),
  shifts: (query: Query) => read<M5["LegacyShiftsResponse"]>("/api/v1/manual-shifts", query),
  shift: (shiftId: string) => read<M5["LegacyShiftResponse"]>(`/api/v1/manual-shifts/${id(shiftId)}`),
  saveShift: (shiftId: string | null, body: M5["CreateLegacyShiftRequest"] | M5["UpdateLegacyShiftRequest"], requestId: string) => write<M5["LegacyShiftResponse"]>(`/api/v1/manual-shifts${shiftId ? `/${id(shiftId)}` : ""}`, shiftId ? body : createBody(body), requestId, shiftId ? "PATCH" : "POST"),
  backups: () => read<M5["BackupsResponse"]>("/api/v1/backups"),
  createBackup: (body: M5["CreateBackupRequest"], requestId: string) => write<M5["BackupJobResponse"]>("/api/v1/backups", body, requestId),
  downloadBackup: (jobId: string) => apiRequest<Blob>(`/api/v1/backups/${id(jobId)}/download`, { method: "POST", responseType: "blob" }),
  previewRestore: (file: File, requestId: string) => apiRequest<M5["RestorePreviewResponse"]>("/api/v1/backups/restore/preview", { method: "POST", body: file, contentType: "application/zip", requestId }),
  restore: (previewId: string, body: M5["ApplyRestoreRequest"], requestId: string) => write<M5["ApplyRestoreResponse"]>(`/api/v1/backups/restore/${id(previewId)}/apply`, body, requestId),
  diagnostics: () => write<M5["DiagnosticsResponse"]>("/api/v1/diagnostics"),
};

export function saveDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob), anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { apiRequest, ApiClientError } from "@/api/client";
import type { components, paths } from "@/api/schema";

export type M4Schemas = components["schemas"];
export type ReviewDetail = M4Schemas["ShiftReviewDetailResponse"];
export type Formula = M4Schemas["FormulaItem"];
export type PayrollDetail = M4Schemas["ShiftPayrollDetailResponse"];
export type PayrollWeek = M4Schemas["PayrollWeekResponse"];
export type PayrollWeekItem = PayrollWeek["items"][number];
export type WeekConfirmation = PayrollWeek["history"][number];
export type Adjustment = M4Schemas["AdjustmentItem"];
export type WageDetail = M4Schemas["ManagerEmployeeWageDetailResponse"];
export type WageStatement = M4Schemas["WageStatementItem"];
export type EmployeeWages = M4Schemas["EmployeeWagesResponse"];
export type ManagerWages = M4Schemas["ManagerWagesOverviewResponse"];
type Query<P extends keyof paths> = paths[P] extends { get: { parameters: { query?: infer Q } } } ? Q : never;

/** Reject unsafe JSON numbers before they can be displayed, submitted, or summed. */
export function assertSafeM4Numbers(value: unknown): void {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new ApiClientError({ status: 422, code: "VALIDATION_ERROR", message: "金额或版本超出安全整数范围，已停止处理，请检查数据后重试" });
  }
  if (Array.isArray(value)) value.forEach(assertSafeM4Numbers);
  else if (value && typeof value === "object") Object.values(value).forEach(assertSafeM4Numbers);
}

async function read<T>(path: string, query?: Record<string, string | boolean | undefined>): Promise<T> {
  const result = await apiRequest<T>(path, { query });
  assertSafeM4Numbers(result);
  return result;
}
async function write<T>(path: string, body: unknown, requestId?: string, method: "POST" | "PUT" | "PATCH" = "POST"): Promise<T> {
  assertSafeM4Numbers(body);
  const result = await apiRequest<T>(path, { method, body, requestId });
  assertSafeM4Numbers(result);
  return result;
}
const id = encodeURIComponent;
export const m4Api = {
  reviews: (query: Query<"/api/v1/reviews/overview"> = {}) => read<M4Schemas["ReviewOverviewResponse"]>("/api/v1/reviews/overview", query as Record<string, string | undefined>),
  review: (shiftId: string) => read<ReviewDetail>(`/api/v1/shifts/${id(shiftId)}/review`),
  saveReview: (shiftId: string, shopId: string, body: M4Schemas["SaveShopReviewRequest"], requestId: string) => write<ReviewDetail>(`/api/v1/shifts/${id(shiftId)}/reviews/shops/${id(shopId)}`, body, requestId, "PUT"),
  reviewBusiness: (entryId: string, body: M4Schemas["ReviewBusinessEntryRequest"], requestId: string) => write<M4Schemas["ReviewBusinessEntryResponse"]>(`/api/v1/business-entries/${id(entryId)}/review`, body, requestId),
  formulas: () => read<M4Schemas["FormulasListResponse"]>("/api/v1/formulas", { includeArchived: true }),
  createFormula: (body: M4Schemas["CreateFormulaRequest"], requestId: string) => write<M4Schemas["FormulaMutationResponse"]>("/api/v1/formulas", body, requestId),
  formulaAction: (formulaId: string, action: "set-default" | "archive", body: M4Schemas["FormulaActionRequest"], requestId: string) => write<M4Schemas["FormulaMutationResponse"]>(`/api/v1/formulas/${id(formulaId)}/${action}`, body, requestId),
  evaluate: (body: M4Schemas["EvaluateFormulaRequest"]) => write<M4Schemas["EvaluateFormulaResponse"]>("/api/v1/formulas/evaluate", body),
  payrolls: (query: Query<"/api/v1/payroll/overview"> = {}) => read<M4Schemas["PayrollOverviewResponse"]>("/api/v1/payroll/overview", query as Record<string, string | undefined>),
  payrollWeek: (weekStart: string) => read<PayrollWeek>("/api/v1/payroll/week", { weekStart }),
  confirmPayrollWeek: (body: M4Schemas["ConfirmPayrollWeekRequest"], requestId: string) =>
    write<WeekConfirmation>("/api/v1/payroll/week/confirm", body, requestId),
  payroll: (shiftId: string) => read<PayrollDetail>(`/api/v1/shifts/${id(shiftId)}/payroll`),
  saveInputs: (shiftId: string, body: M4Schemas["SavePayrollShopInputsRequest"], requestId: string) => write<PayrollDetail>(`/api/v1/shifts/${id(shiftId)}/payroll/inputs`, body, requestId, "PUT"),
  snapshot: (shiftId: string, body: M4Schemas["GeneratePayrollSnapshotRequest"], requestId: string) => write<PayrollDetail>(`/api/v1/shifts/${id(shiftId)}/payroll/snapshots`, body, requestId),
  adjustments: (query: Query<"/api/v1/adjustments"> = {}) => read<M4Schemas["AdjustmentsListResponse"]>("/api/v1/adjustments", query as Record<string, string | boolean | undefined>),
  createAdjustment: (body: M4Schemas["CreateAdjustmentRequest"], requestId: string) => write<M4Schemas["AdjustmentMutationResponse"]>("/api/v1/adjustments", body, requestId),
  updateAdjustment: (adjustmentId: string, body: M4Schemas["UpdateAdjustmentRequest"], requestId: string) => write<M4Schemas["AdjustmentMutationResponse"]>(`/api/v1/adjustments/${id(adjustmentId)}`, body, requestId, "PATCH"),
  voidAdjustment: (adjustmentId: string, body: M4Schemas["VoidAdjustmentRequest"], requestId: string) => write<M4Schemas["AdjustmentMutationResponse"]>(`/api/v1/adjustments/${id(adjustmentId)}/void`, body, requestId),
  wages: (month?: string) => read<EmployeeWages | ManagerWages>("/api/v1/wages", { month }),
  wage: (month: string, employeeId: string) => read<WageDetail>(`/api/v1/wages/${id(month)}/employees/${id(employeeId)}`),
  confirmWage: (body: M4Schemas["ConfirmWageStatementRequest"], requestId: string) => write<M4Schemas["ConfirmWageStatementResponse"]>("/api/v1/wages/confirm", body, requestId),
  statementAction: (statementId: number, action: "publish" | "cancel", body: M4Schemas["WageStatementActionRequest"], requestId: string) => write<M4Schemas["WageStatementMutationResponse"]>(`/api/v1/wages/statements/${statementId}/${action}`, body, requestId),
  pay: (statementId: number, body: M4Schemas["CreateWagePaymentRequest"], requestId: string) => write<M4Schemas["WageStatementMutationResponse"]>(`/api/v1/wages/statements/${statementId}/payments`, body, requestId),
  voidPayment: (statementId: number, paymentId: number, body: M4Schemas["VoidWagePaymentRequest"], requestId: string) => write<M4Schemas["WageStatementMutationResponse"]>(`/api/v1/wages/statements/${statementId}/payments/${paymentId}/void`, body, requestId),
};

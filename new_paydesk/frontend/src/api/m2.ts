import { apiRequest } from "@/api/client";
import type {
  CancelScheduleRequest,
  ClaimGrabShiftRequest,
  ClaimGrabShiftResponse,
  CloseGrabPlanRequest,
  ColleagueEligibleShiftsResponse,
  CreateScheduleRequest,
  CreateShiftChangeRequest,
  EmployeeGrabPlansResponse,
  EmployeeSchedulesResponse,
  EmployeeShiftChangesResponse,
  EmployeeWeekScheduleResponse,
  ManagerGrabPlanResponse,
  ManagerGrabPlansResponse,
  ManagerScheduleResponse,
  ManagerSchedulesResponse,
  ManagerShiftChangesResponse,
  ManagerWeekScheduleResponse,
  RespondShiftChangeRequest,
  SaveGrabPlanRequest,
  ScheduleHistoryQuery,
  ScheduleHistoryResponse,
  SchedulesListQuery,
  ShiftChangeMutationResponse,
  ShiftChangesListQuery,
  UpdateGrabPlanRequest,
  UpdateScheduleRequest,
  WeekSchedulesQuery,
} from "@/api/types";

export const m2Api = {
  // 1. 排班与周表
  getSchedules: (query?: SchedulesListQuery) =>
    apiRequest<EmployeeSchedulesResponse | ManagerSchedulesResponse>(
      "/api/v1/schedules",
      {
        method: "GET",
        query: query as Record<
          string,
          string | number | boolean | null | undefined
        >,
      }
    ),

  getWeekSchedules: (query?: WeekSchedulesQuery) =>
    apiRequest<EmployeeWeekScheduleResponse | ManagerWeekScheduleResponse>(
      "/api/v1/schedules/week",
      {
        method: "GET",
        query: query as Record<string, string | null | undefined>,
      }
    ),

  getScheduleHistory: (query: ScheduleHistoryQuery) =>
    apiRequest<ScheduleHistoryResponse>("/api/v1/schedules/history", {
      method: "GET",
      query: { date: query.date },
    }),

  createSchedule: (body: CreateScheduleRequest, requestId: string) =>
    apiRequest<ManagerScheduleResponse>("/api/v1/schedules", {
      method: "POST",
      body,
      requestId,
    }),

  updateSchedule: (
    id: string,
    body: UpdateScheduleRequest,
    requestId?: string
  ) =>
    apiRequest<ManagerScheduleResponse>(
      `/api/v1/schedules/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body,
        requestId,
      }
    ),

  cancelSchedule: (
    id: string,
    body: CancelScheduleRequest,
    requestId?: string
  ) =>
    apiRequest<ManagerScheduleResponse>(
      `/api/v1/schedules/${encodeURIComponent(id)}/cancel`,
      {
        method: "POST",
        body,
        requestId,
      }
    ),

  // 2. 三轮自动抢班
  getGrabPlans: () =>
    apiRequest<EmployeeGrabPlansResponse | ManagerGrabPlansResponse>(
      "/api/v1/grab-plans"
    ),

  createGrabPlan: (body: SaveGrabPlanRequest, requestId: string) =>
    apiRequest<ManagerGrabPlanResponse>("/api/v1/grab-plans", {
      method: "POST",
      body,
      requestId,
    }),

  updateGrabPlan: (
    id: string,
    body: UpdateGrabPlanRequest,
    requestId?: string
  ) =>
    apiRequest<ManagerGrabPlanResponse>(
      `/api/v1/grab-plans/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body,
        requestId,
      }
    ),

  closeGrabPlan: (
    id: string,
    body: CloseGrabPlanRequest,
    requestId?: string
  ) =>
    apiRequest<ManagerGrabPlanResponse>(
      `/api/v1/grab-plans/${encodeURIComponent(id)}/close`,
      {
        method: "POST",
        body,
        requestId,
      }
    ),

  claimGrabShift: (
    id: string,
    body: ClaimGrabShiftRequest,
    requestId: string
  ) =>
    apiRequest<ClaimGrabShiftResponse>(
      `/api/v1/grab-plans/${encodeURIComponent(id)}/claims`,
      {
        method: "POST",
        body,
        requestId,
      }
    ),

  // 3. 员工自助退班 / 转班 / 换班
  getShiftChanges: (query?: ShiftChangesListQuery) =>
    apiRequest<EmployeeShiftChangesResponse | ManagerShiftChangesResponse>(
      "/api/v1/shift-changes",
      {
        method: "GET",
        query: query as Record<string, string | null | undefined>,
      }
    ),

  getColleagueEligibleShifts: (colleagueId: string) =>
    apiRequest<ColleagueEligibleShiftsResponse>(
      `/api/v1/shift-changes/colleagues/${encodeURIComponent(colleagueId)}/shifts`
    ),

  createShiftChange: (body: CreateShiftChangeRequest, requestId: string) =>
    apiRequest<ShiftChangeMutationResponse>("/api/v1/shift-changes", {
      method: "POST",
      body,
      requestId,
    }),

  cancelShiftChange: (
    id: string,
    body: RespondShiftChangeRequest,
    requestId: string
  ) =>
    apiRequest<ShiftChangeMutationResponse>(
      `/api/v1/shift-changes/${encodeURIComponent(id)}/cancel`,
      {
        method: "POST",
        body,
        requestId,
      }
    ),

  acceptShiftChange: (
    id: string,
    body: RespondShiftChangeRequest,
    requestId: string
  ) =>
    apiRequest<ShiftChangeMutationResponse>(
      `/api/v1/shift-changes/${encodeURIComponent(id)}/accept`,
      {
        method: "POST",
        body,
        requestId,
      }
    ),

  rejectShiftChange: (
    id: string,
    body: RespondShiftChangeRequest,
    requestId: string
  ) =>
    apiRequest<ShiftChangeMutationResponse>(
      `/api/v1/shift-changes/${encodeURIComponent(id)}/reject`,
      {
        method: "POST",
        body,
        requestId,
      }
    ),
};

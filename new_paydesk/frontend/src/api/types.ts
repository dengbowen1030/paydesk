import type { components, paths } from "@/api/schema";

export type Schemas = components["schemas"];

export type ErrorCode = Schemas["ErrorCode"];
export type ErrorBody = Schemas["ErrorBody"];
export type ErrorResponse = Schemas["ErrorResponse"];

export type Role = Schemas["Role"];
export type UserStatus = Schemas["UserStatus"];
export type ShopStatus = Schemas["ShopStatus"];
export type ShiftKey = Schemas["ShiftKey"];

export type HealthResponse = Schemas["HealthResponse"];
export type TimeResponse = Schemas["TimeResponse"];
export type ShiftSlot = Schemas["ShiftSlot"];
export type ShiftSlotsResponse = Schemas["ShiftSlotsResponse"];

export type SetupStatusResponse = Schemas["SetupStatusResponse"];
export type SetupManagerRequest = Schemas["SetupManagerRequest"];
export type RegisterRequest = Schemas["RegisterRequest"];
export type RegisterResponse = Schemas["RegisterResponse"];
export type LoginRequest = Schemas["LoginRequest"];
export type AuthResponse = Schemas["AuthResponse"];
export type ChangePasswordRequest = Schemas["ChangePasswordRequest"];
export type SuccessResponse = Schemas["SuccessResponse"];

export type SessionUserPublic = Schemas["SessionUserPublic"];
export type UserPublic = Schemas["UserPublic"];
export type UserResponse = Schemas["UserResponse"];
export type UsersResponse = Schemas["UsersResponse"];
export type CreateUserRequest = Schemas["CreateUserRequest"];
export type CreateUserResponse = Schemas["CreateUserResponse"];
export type UserActionRequest = Schemas["UserActionRequest"];
export type ChangeRoleRequest = Schemas["ChangeRoleRequest"];
export type ChangeRateRequest = Schemas["ChangeRateRequest"];
export type ResetPasswordResponse = Schemas["ResetPasswordResponse"];

export type EmployeeShop = Schemas["EmployeeShop"];
export type ManagerShop = Schemas["ManagerShop"];
export type EmployeeShopsResponse = Schemas["EmployeeShopsResponse"];
export type ManagerShopsResponse = Schemas["ManagerShopsResponse"];
export type ShopResponse = Schemas["ShopResponse"];
export type CreateShopRequest = Schemas["CreateShopRequest"];
export type UpdateShopRequest = Schemas["UpdateShopRequest"];
export type ShopActionRequest = Schemas["ShopActionRequest"];

export type ShiftAdCents = Schemas["ShiftAdCents"];
export type NullableShiftAdCents = Schemas["NullableShiftAdCents"];
export type PayrollValues = Schemas["PayrollValues"];
export type PayrollDefaultsResponse = Schemas["PayrollDefaultsResponse"];
export type PayrollDefaultsUpdate = Schemas["PayrollDefaultsUpdate"];
export type ShopSettingsUpdate = Schemas["ShopSettingsUpdate"];
export type ShopSettingsResponse = Schemas["ShopSettingsResponse"];

export type AuditLog = Schemas["AuditLog"];
export type AuditLogsResponse = Schemas["AuditLogsResponse"];

// M2: 基础排班、实时查班、周表与变更历史
export type ShopCheckinItem = Schemas["ShopCheckinItem"];
export type ShiftWageDisplay = Schemas["ShiftWageDisplay"];
export type EmployeeScheduleItem = Schemas["EmployeeScheduleItem"];
export type ManagerScheduleItem = Schemas["ManagerScheduleItem"];
export type EmployeeSchedulesResponse = Schemas["EmployeeSchedulesResponse"];
export type ManagerSchedulesResponse = Schemas["ManagerSchedulesResponse"];
export type ManagerScheduleResponse = Schemas["ManagerScheduleResponse"];
export type EmployeeWeekScheduleResponse = Schemas["EmployeeWeekScheduleResponse"];
export type ManagerWeekScheduleResponse = Schemas["ManagerWeekScheduleResponse"];
export type CreateScheduleRequest = Schemas["CreateScheduleRequest"];
export type UpdateScheduleRequest = Schemas["UpdateScheduleRequest"];
export type CancelScheduleRequest = Schemas["CancelScheduleRequest"];
export type ScheduleHistoryItem = Schemas["ScheduleHistoryItem"];
export type ScheduleHistoryResponse = Schemas["ScheduleHistoryResponse"];

// M2: 三轮自动抢班
export type GrabRound = Schemas["GrabRound"];
export type GrabCellInput = Schemas["GrabCellInput"];
export type GrabCellAssignee = Schemas["GrabCellAssignee"];
export type GrabEventItem = Schemas["GrabEventItem"];
export type EmployeeGrabCell = Schemas["EmployeeGrabCell"];
export type ManagerGrabCell = Schemas["ManagerGrabCell"];
export type EmployeeGrabPlanItem = Schemas["EmployeeGrabPlanItem"];
export type ManagerGrabPlanItem = Schemas["ManagerGrabPlanItem"];
export type EmployeeGrabPlansResponse = Schemas["EmployeeGrabPlansResponse"];
export type ManagerGrabPlansResponse = Schemas["ManagerGrabPlansResponse"];
export type ManagerGrabPlanResponse = Schemas["ManagerGrabPlanResponse"];
export type SaveGrabPlanRequest = Schemas["SaveGrabPlanRequest"];
export type UpdateGrabPlanRequest = Schemas["UpdateGrabPlanRequest"];
export type CloseGrabPlanRequest = Schemas["CloseGrabPlanRequest"];
export type ClaimGrabShiftRequest = Schemas["ClaimGrabShiftRequest"];
export type ClaimGrabShiftResponse = Schemas["ClaimGrabShiftResponse"];

// M2: 员工自助退班 / 转班 / 换班
export type ShiftChangeKind = Schemas["ShiftChangeKind"];
export type ShiftChangeStatus = Schemas["ShiftChangeStatus"];
export type ColleagueSummary = Schemas["ColleagueSummary"];
export type ShiftChangeEventItem = Schemas["ShiftChangeEventItem"];
export type ShiftChangeItem = Schemas["ShiftChangeItem"];
export type EmployeeShiftChangesResponse = Schemas["EmployeeShiftChangesResponse"];
export type ManagerShiftChangesResponse = Schemas["ManagerShiftChangesResponse"];
export type ShiftChangeMutationResponse = Schemas["ShiftChangeMutationResponse"];
export type ColleagueEligibleShiftsResponse =
  Schemas["ColleagueEligibleShiftsResponse"];
export type CreateShiftChangeRequest = Schemas["CreateShiftChangeRequest"];
export type RespondShiftChangeRequest = Schemas["RespondShiftChangeRequest"];

// M3: 点击上班、两层窗口、当班记录、上下班凭证、6 类业务双归属与分店群聊
export type RecentWindowMember = Schemas["RecentWindowMember"];
export type EmployeeShopWindowItem = Schemas["EmployeeShopWindowItem"];
export type ManagerShopWindowItem = Schemas["ManagerShopWindowItem"];
export type EmployeeHandoffShiftItem = Schemas["EmployeeHandoffShiftItem"];
export type ManagerHandoffShiftItem = Schemas["ManagerHandoffShiftItem"];
export type EmployeeHandoffWorkspaceResponse =
  Schemas["EmployeeHandoffWorkspaceResponse"];
export type ManagerHandoffWorkspaceResponse =
  Schemas["ManagerHandoffWorkspaceResponse"];
export type HandoffWorkspaceResponse =
  | EmployeeHandoffWorkspaceResponse
  | ManagerHandoffWorkspaceResponse;
export type WorkCheckInRequest = Schemas["WorkCheckInRequest"];
export type WorkCheckInResponse = Schemas["WorkCheckInResponse"];
export type WorkCheckOutRequest = Schemas["WorkCheckOutRequest"];
export type WorkCheckOutResponse = Schemas["WorkCheckOutResponse"];
export type HandoffShiftBundle = Schemas["HandoffShiftBundle"];
export type EmployeeHandoffRecordsResponse =
  Schemas["EmployeeHandoffRecordsResponse"];
export type ManagerHandoffRecordsResponse =
  Schemas["ManagerHandoffRecordsResponse"];
export type HandoffRecordsResponse =
  | EmployeeHandoffRecordsResponse
  | ManagerHandoffRecordsResponse;

export type ShiftBrief = Schemas["ShiftBrief"];
export type ProofPhase = Schemas["ProofPhase"];
export type ReviewCheckStatus = Schemas["ReviewCheckStatus"];
export type UploadedFileResponse = Schemas["UploadedFileResponse"];
export type ProofVersionItem = Schemas["ProofVersionItem"];
export type ProofItem = Schemas["ProofItem"];
export type ShiftProofsResponse = Schemas["ShiftProofsResponse"];
export type SaveProofShopItem = Schemas["SaveProofShopItem"];
export type SaveProofBatchRequest = Schemas["SaveProofBatchRequest"];
export type SaveProofBatchResponse = Schemas["SaveProofBatchResponse"];

export type BusinessType = Schemas["BusinessType"];
export type AttributionMode = Schemas["AttributionMode"];
export type BusinessVersionItem = Schemas["BusinessVersionItem"];
export type BusinessEntryItem = Schemas["BusinessEntryItem"];
export type ShiftBusinessEntriesResponse = Schemas["ShiftBusinessEntriesResponse"];
export type BusinessTargetsResponse = Schemas["BusinessTargetsResponse"];
export type BusinessEmployeeTarget = Schemas["BusinessEmployeeTarget"];
export type SaveBusinessEntryRequest = Schemas["SaveBusinessEntryRequest"];
export type SaveBusinessEntryResponse = Schemas["SaveBusinessEntryResponse"];

export type ChatShopItem = Schemas["ChatShopItem"];
export type ChatMessageItem = Schemas["ChatMessageItem"];
export type ChatShopsResponse = Schemas["ChatShopsResponse"];
export type ChatMessagesResponse = Schemas["ChatMessagesResponse"];
export type SendChatMessageRequest = Schemas["SendChatMessageRequest"];
export type SendChatMessageResponse = Schemas["SendChatMessageResponse"];

export type UsersListQuery = NonNullable<
  paths["/api/v1/users"]["get"]["parameters"]["query"]
>;
export type AuditLogsListQuery = NonNullable<
  paths["/api/v1/audit-logs"]["get"]["parameters"]["query"]
>;
export type SchedulesListQuery = NonNullable<
  paths["/api/v1/schedules"]["get"]["parameters"]["query"]
>;
export type WeekSchedulesQuery = NonNullable<
  paths["/api/v1/schedules/week"]["get"]["parameters"]["query"]
>;
export type ScheduleHistoryQuery =
  paths["/api/v1/schedules/history"]["get"]["parameters"]["query"];
export type ShiftChangesListQuery = NonNullable<
  paths["/api/v1/shift-changes"]["get"]["parameters"]["query"]
>;
export type HandoffRecordsQuery = NonNullable<
  paths["/api/v1/handoff/records"]["get"]["parameters"]["query"]
>;
export type BusinessTargetsQuery =
  paths["/api/v1/shifts/{shiftId}/business-targets"]["get"]["parameters"]["query"];
export type ChatMessagesQuery = NonNullable<
  paths["/api/v1/chat/messages"]["get"]["parameters"]["query"]
>;

export function isManagerShop(
  shop: EmployeeShop | ManagerShop
): shop is ManagerShop {
  return "version" in shop && "createdAt" in shop;
}

export function isManagerSchedulesResponse(
  res: EmployeeSchedulesResponse | ManagerSchedulesResponse
): res is ManagerSchedulesResponse {
  return res.role === "manager";
}

export function isManagerWeekScheduleResponse(
  res: EmployeeWeekScheduleResponse | ManagerWeekScheduleResponse
): res is ManagerWeekScheduleResponse {
  return res.role === "manager";
}

export function isManagerGrabPlansResponse(
  res: EmployeeGrabPlansResponse | ManagerGrabPlansResponse
): res is ManagerGrabPlansResponse {
  return res.role === "manager";
}

export function isManagerShiftChangesResponse(
  res: EmployeeShiftChangesResponse | ManagerShiftChangesResponse
): res is ManagerShiftChangesResponse {
  return res.role === "manager";
}

export function isManagerHandoffWorkspaceResponse(
  res: HandoffWorkspaceResponse
): res is ManagerHandoffWorkspaceResponse {
  return res.role === "manager";
}

export function isEmployeeHandoffWorkspaceResponse(
  res: HandoffWorkspaceResponse
): res is EmployeeHandoffWorkspaceResponse {
  return res.role === "employee";
}

export function isManagerHandoffRecordsResponse(
  res: HandoffRecordsResponse
): res is ManagerHandoffRecordsResponse {
  return res.role === "manager";
}

export function isEmployeeHandoffRecordsResponse(
  res: HandoffRecordsResponse
): res is EmployeeHandoffRecordsResponse {
  return res.role === "employee";
}

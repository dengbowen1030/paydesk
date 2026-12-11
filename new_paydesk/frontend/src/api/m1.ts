import {
  ApiClientError,
  apiRequest,
  fetchSetupStatusRaw,
  setSessionCsrfToken,
  setSessionUser,
} from "@/api/client";
import type {
  AuditLogsListQuery,
  AuditLogsResponse,
  AuthResponse,
  ChangePasswordRequest,
  ChangeRateRequest,
  ChangeRoleRequest,
  CreateShopRequest,
  CreateUserRequest,
  CreateUserResponse,
  EmployeeShopsResponse,
  HealthResponse,
  LoginRequest,
  ManagerShopsResponse,
  PayrollDefaultsResponse,
  PayrollDefaultsUpdate,
  RegisterRequest,
  RegisterResponse,
  ResetPasswordResponse,
  SetupManagerRequest,
  SetupStatusResponse,
  ShiftSlotsResponse,
  ShopActionRequest,
  ShopResponse,
  ShopSettingsResponse,
  ShopSettingsUpdate,
  SuccessResponse,
  TimeResponse,
  UpdateShopRequest,
  UserActionRequest,
  UserResponse,
  UsersListQuery,
  UsersResponse,
} from "@/api/types";

export const m1Api = {
  // 系统与校准时间
  getHealth: () => apiRequest<HealthResponse>("/api/v1/health"),
  getServerTime: () => apiRequest<TimeResponse>("/api/v1/time"),
  getShiftSlots: () => apiRequest<ShiftSlotsResponse>("/api/v1/shift-slots"),

  // 初始化与认证
  getSetupStatus: (): Promise<SetupStatusResponse> => fetchSetupStatusRaw(),

  setupFirstManager: (body: SetupManagerRequest, requestId?: string) =>
    apiRequest<AuthResponse>("/api/v1/setup/manager", {
      method: "POST",
      body,
      requestId,
    }),

  registerEmployee: (body: RegisterRequest, requestId?: string) =>
    apiRequest<RegisterResponse>("/api/v1/auth/register", {
      method: "POST",
      body,
      requestId,
    }),

  login: (body: LoginRequest, requestId?: string) =>
    apiRequest<AuthResponse>("/api/v1/auth/login", {
      method: "POST",
      body,
      requestId,
    }),

  logout: async (requestId?: string): Promise<SuccessResponse> => {
    try {
      const res = await apiRequest<SuccessResponse>("/api/v1/auth/logout", {
        method: "POST",
        requestId,
        suppressUnauthorizedHook: true,
      });
      setSessionCsrfToken(null);
      setSessionUser(null);
      return res;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setSessionCsrfToken(null);
        setSessionUser(null);
        return { success: true };
      }
      throw err;
    }
  },

  getMe: () =>
    apiRequest<AuthResponse>("/api/v1/auth/me", {
      method: "GET",
      suppressUnauthorizedHook: true,
    }),

  changePassword: (body: ChangePasswordRequest, requestId?: string) =>
    apiRequest<AuthResponse>("/api/v1/auth/password", {
      method: "POST",
      body,
      requestId,
    }),

  // 人员与店长管理
  listUsers: (query?: UsersListQuery) =>
    apiRequest<UsersResponse>("/api/v1/users", {
      method: "GET",
      query: query as Record<string, string | null | undefined>,
    }),

  createUser: (body: CreateUserRequest, requestId?: string) =>
    apiRequest<CreateUserResponse>("/api/v1/users", {
      method: "POST",
      body,
      requestId,
    }),

  approveUser: (id: string, body: UserActionRequest, requestId?: string) =>
    apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/approve`, {
      method: "POST",
      body,
      requestId,
    }),

  rejectUser: (id: string, body: UserActionRequest, requestId?: string) =>
    apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      body,
      requestId,
    }),

  disableUser: (id: string, body: UserActionRequest, requestId?: string) =>
    apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/disable`, {
      method: "POST",
      body,
      requestId,
    }),

  enableUser: (id: string, body: UserActionRequest, requestId?: string) =>
    apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/enable`, {
      method: "POST",
      body,
      requestId,
    }),

  changeUserRole: (id: string, body: ChangeRoleRequest, requestId?: string) =>
    apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/role`, {
      method: "PATCH",
      body,
      requestId,
    }),

  changeUserRate: (id: string, body: ChangeRateRequest, requestId?: string) =>
    apiRequest<UserResponse>(`/api/v1/users/${encodeURIComponent(id)}/rate`, {
      method: "PATCH",
      body,
      requestId,
    }),

  resetUserPassword: (id: string, requestId?: string) =>
    apiRequest<ResetPasswordResponse>(
      `/api/v1/users/${encodeURIComponent(id)}/reset-password`,
      {
        method: "POST",
        requestId,
      }
    ),

  // 店铺管理与配置
  listShops: () =>
    apiRequest<EmployeeShopsResponse | ManagerShopsResponse>("/api/v1/shops"),

  listManagerShops: () => apiRequest<ManagerShopsResponse>("/api/v1/shops"),

  createShop: (body: CreateShopRequest, requestId?: string) =>
    apiRequest<ShopResponse>("/api/v1/shops", {
      method: "POST",
      body,
      requestId,
    }),

  updateShop: (id: string, body: UpdateShopRequest, requestId?: string) =>
    apiRequest<ShopResponse>(`/api/v1/shops/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
      requestId,
    }),

  disableShop: (id: string, body: ShopActionRequest, requestId?: string) =>
    apiRequest<ShopResponse>(`/api/v1/shops/${encodeURIComponent(id)}/disable`, {
      method: "POST",
      body,
      requestId,
    }),

  enableShop: (id: string, body: ShopActionRequest, requestId?: string) =>
    apiRequest<ShopResponse>(`/api/v1/shops/${encodeURIComponent(id)}/enable`, {
      method: "POST",
      body,
      requestId,
    }),

  // 全局薪酬默认与分店覆盖配置
  getPayrollDefaults: () =>
    apiRequest<PayrollDefaultsResponse>("/api/v1/settings/payroll-defaults"),

  updatePayrollDefaults: (body: PayrollDefaultsUpdate, requestId?: string) =>
    apiRequest<PayrollDefaultsResponse>("/api/v1/settings/payroll-defaults", {
      method: "PUT",
      body,
      requestId,
    }),

  getShopSettings: (shopId: string) =>
    apiRequest<ShopSettingsResponse>(
      `/api/v1/shops/${encodeURIComponent(shopId)}/settings`
    ),

  updateShopSettings: (
    shopId: string,
    body: ShopSettingsUpdate,
    requestId?: string
  ) =>
    apiRequest<ShopSettingsResponse>(
      `/api/v1/shops/${encodeURIComponent(shopId)}/settings`,
      {
        method: "PUT",
        body,
        requestId,
      }
    ),

  // 操作审计日志
  listAuditLogs: (query?: AuditLogsListQuery) =>
    apiRequest<AuditLogsResponse>("/api/v1/audit-logs", {
      method: "GET",
      query: query as Record<string, string | number | null | undefined>,
    }),
};

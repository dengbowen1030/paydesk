import type {
  AuthResponse,
  ErrorCode,
  ErrorResponse,
  Role,
  SessionUserPublic,
  SetupStatusResponse,
} from "@/api/types";

const PUBLIC_WRITE_PATHS = new Set<string>([
  "/api/v1/setup/manager",
  "/api/v1/auth/register",
  "/api/v1/auth/login",
]);

const ERROR_FALLBACK_MESSAGES: Record<ErrorCode, string> = {
  WEEK_ALREADY_PUBLISHED: "该周排班已公开，不能重新开启抢班计划",
  WEEK_GRAB_NOT_FINISHED: "该周仍有未结束的抢班计划，结束后才能公开排班",
  AUTH_REQUIRED: "登录状态已失效，请重新登录",
  FINANCE_CONFLICT: "经营记录已变化或存在同日记录，请刷新后检查",
  LEGACY_LOCKED: "历史记录需要通过带原因的修订流程处理",
  IMPORT_INVALID: "导入文件无效，请查看体检说明",
  IMPORT_CONFLICT: "导入映射或重叠记录已变化，请重新预览后确认",
  BACKUP_BUSY: "备份或恢复任务正在进行，请稍后重试",
  BACKUP_INVALID: "恢复包校验未通过，请检查完整备份文件",
  SERVICE_MAINTENANCE: "系统正在维护，暂时停止写入，请稍后重新登录",
  INVALID_CREDENTIALS: "姓名或密码错误",
  CSRF_INVALID: "安全令牌已过期，系统已自动刷新，请重新提交",
  FORBIDDEN: "当前角色无权执行该操作",
  ACCOUNT_NOT_APPROVED: "当前账号尚未通过审核或已被停用",
  SETUP_TOKEN_INVALID: "服务器初始化令牌（Setup Token）校验失败",
  NOT_FOUND: "目标记录不存在或已被移除",
  METHOD_NOT_ALLOWED: "请求方式不受支持",
  USERNAME_TAKEN: "该姓名已被注册，重名可在末尾添加数字后缀（如 张三2）",
  VERSION_CONFLICT: "数据已被其他人更新，已为您刷新最新数据",
  SCHEDULE_CONFLICT: "该员工在同一日同一班次已有排班或负责门店冲突",
  SCHEDULE_LOCKED: "该排班已被使用锁定，不可改派、退改或取消",
  GRAB_PLAN_OVERLAP: "抢班计划的排班日期范围与现有计划重叠",
  GRAB_PLAN_LOCKED: "抢班计划已开抢或已关闭，当前不可编辑",
  GRAB_NOT_OPEN: "当前不在抢班开放时段内或计划已关闭",
  GRAB_QUOTA_EXCEEDED: "您在本轮的可抢班次额度已用完",
  GRAB_CAPACITY_FULL: "所选门店名额已满、未开放或已停用，本次抢班未生效",
  SHIFT_CHANGE_CONFLICT: "该班次已存在待处理申请或申请状态已变更",
  SHIFT_CHANGE_NOT_ELIGIBLE: "当前班次已过开班时间或不满足退转/换班条件",
  SHOP_WINDOW_FORBIDDEN: "当前账号无权访问该门店记录",
  ARTIFACT_EDIT_EXPIRED: "首次提交已满 24 小时，如需更正请联系店长",
  WORK_ENTRY_OUT_OF_WINDOW: "当前不在该班次有效上班打卡时段内，或门店不可打卡",
  PROOF_CONFLICT: "上下班凭证状态已变更或存在冲突，请刷新后重试",
  BUSINESS_CONFLICT: "分类业务归属班次或窗口状态已变更，请刷新后重试",
  CHAT_READ_ONLY: "当前群聊处于历史只读归档或门店已停用状态，无法发送消息",
  REVIEW_CONFLICT: "核对内容已变更，请刷新后重新核对",
  REVIEW_PROOF_STALE: "凭证图片已更新，请刷新并重新查看图片后核对",
  REVIEW_INCOMPLETE: "上下班凭证或金额不完整，暂不能确认核对",
  FORMULA_INVALID: "公式无效，请检查后端返回的错误说明",
  FORMULA_CONFLICT: "公式状态已变更，请刷新后重试",
  FORMULA_DEFAULT_PROTECTED: "默认公式不能归档，请先切换默认公式",
  PAYROLL_NOT_READY: "核对或薪酬参数尚未就绪，请查看缺项",
  PAYROLL_CONFLICT: "算薪来源已更新，请刷新后重新检查",
  ADJUSTMENT_LOCKED: "已作废或历史锁定的奖惩记录不能修改",
  WAGE_NOT_READY: "本月仍有缺失或过期的班次工资，请先处理",
  WAGE_CONFLICT: "月度工资已变更，请刷新后重新确认",
  WAGE_STATEMENT_STALE: "待公布单已过期，请刷新待公布单后再公布",
  WAGE_NO_DIFFERENCE: "当前没有需要确认的工资差额",
  WAGE_ALREADY_PUBLISHED: "已公布工资单不可修改或撤销",
  WAGE_PAYMENT_INVALID: "仅可为已公布正数工资单登记有效日期的发放",
  WAGE_PAYMENT_EXCEEDED: "发放金额不能超过本单剩余应发金额",
  INVALID_IMAGE:
    "图片未通过真图校验，仅支持真实 PNG/JPEG/WebP 且单张不超过 8MB",
  LAST_MANAGER_PROTECTED: "禁止停用或降级最后一名在职店长",
  LAST_ACTIVE_SHOP: "至少需保留一家在营店铺",
  SETUP_ALREADY_DONE: "系统已完成首位店长初始化，请直接登录",
  VALIDATION_ERROR: "提交的数据未通过格式校验，请检查输入项",
  RATE_LIMITED: "尝试次数过多，请稍后再试",
  INTERNAL_ERROR: "服务器处理繁忙，请稍后重试",
  NOT_IMPLEMENTED: "后端接口尚未就绪（501 Not Implemented）",
};

let preauthCsrfToken: string | null = null;
let sessionCsrfToken: string | null = null;
let sessionUserId: string | null = null;
let sessionUserRole: Role | null = null;
let sessionUserStatus: SessionUserPublic["status"] | null = null;
let sessionEpoch = 0;
let identityEpoch = 0;
let sessionUnverified = false;
let sessionVerification: Promise<SessionUserPublic | null> | null = null;

export const IDENTITY_SWITCHED_ERROR_MESSAGE =
  "检测到当前浏览器登录账号已切换，原操作已安全拦截，界面已同步为最新账号";

export type ApiLifecycleHooks = {
  onVersionConflict?: () => void;
  onUnauthorized?: () => void;
  onIdentityChanged?: (nextUser: SessionUserPublic) => void;
  onSessionVerificationStart?: () => void;
  onSessionVerified?: (nextUser: SessionUserPublic, identityChanged: boolean) => void;
  onSessionVerificationEnd?: (error: string | null) => void;
};

let lifecycleHooks: ApiLifecycleHooks = {};

export function registerApiLifecycleHooks(hooks: ApiLifecycleHooks) {
  lifecycleHooks = hooks;
}

export function getCsrfSnapshot() {
  return {
    preauthCsrfToken,
    sessionCsrfToken,
    sessionUserId,
    sessionUserRole,
  };
}

export function setSessionCsrfToken(token: string | null) {
  sessionCsrfToken = token;
}

export function setSessionUserId(
  userId: string | null,
  role: Role | null = null
) {
  if (sessionUserId !== userId || sessionUserRole !== role) { sessionEpoch++; identityEpoch++; }
  sessionUserId = userId;
  sessionUserRole = role;
  sessionUserStatus = null;
}

export function setSessionUser(
  user: (Pick<SessionUserPublic, "id" | "role"> & Partial<Pick<SessionUserPublic, "status">>) | null
) {
  if (sessionUserId !== (user?.id ?? null) || sessionUserRole !== (user?.role ?? null) || (sessionUserStatus !== null && sessionUserStatus !== (user?.status ?? null))) { sessionEpoch++; identityEpoch++; }
  sessionUserId = user ? user.id : null;
  sessionUserRole = user ? user.role : null;
  sessionUserStatus = user?.status ?? null;
}

export function setPreauthCsrfToken(token: string | null) {
  preauthCsrfToken = token;
}

export function resetAllCsrfTokens() {
  preauthCsrfToken = null;
  sessionCsrfToken = null;
  sessionUserId = null;
  sessionUserRole = null;
  sessionUserStatus = null;
  sessionEpoch++;
  identityEpoch++;
  sessionUnverified = false;
  sessionVerification = null;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode | "NETWORK_ERROR";
  public readonly rawMessage: string;
  public readonly details?: unknown;
  public readonly retryAfterSeconds?: number;

  constructor(params: {
    status: number;
    code: ErrorCode | "NETWORK_ERROR";
    message: string;
    rawMessage?: string;
    details?: unknown;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.rawMessage = params.rawMessage ?? params.message;
    this.details = params.details;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

function extractRetryAfterSeconds(
  res: Response,
  details: unknown
): number | undefined {
  const headerVal = res.headers.get("Retry-After");
  if (headerVal) {
    const parsed = Number.parseInt(headerVal, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  if (typeof details === "object" && details !== null && "retryAfter" in details) {
    const dVal = (details as { retryAfter?: unknown }).retryAfter;
    if (typeof dVal === "number" && Number.isFinite(dVal) && dVal > 0) {
      return Math.ceil(dVal);
    }
  }
  return undefined;
}

export function resolveFriendlyErrorMessage(
  code: ErrorCode,
  backendMessage: string | undefined,
  retryAfterSeconds?: number
): string {
  if (code === "VERSION_CONFLICT") {
    return "数据已被其他人更新，已为您刷新最新数据";
  }
  if (code === "LAST_MANAGER_PROTECTED") {
    return "禁止停用或降级最后一名在职店长";
  }
  if (code === "LAST_ACTIVE_SHOP") {
    return "至少需保留一家在营店铺";
  }
  if (code === "RATE_LIMITED") {
    if (retryAfterSeconds && retryAfterSeconds > 0) {
      return `操作过于频繁，请等待 ${retryAfterSeconds} 秒后再试`;
    }
    if (backendMessage && backendMessage !== "请求无法完成") {
      return backendMessage;
    }
    return ERROR_FALLBACK_MESSAGES.RATE_LIMITED;
  }

  if (
    backendMessage &&
    backendMessage.trim().length > 0 &&
    backendMessage.trim() !== "请求无法完成"
  ) {
    return backendMessage.trim();
  }

  return ERROR_FALLBACK_MESSAGES[code] ?? "请求处理失败，请稍后重试";
}

function capturePreauthHeader(res: Response) {
  const headerToken = res.headers.get("X-CSRF-Token");
  if (headerToken && headerToken.trim().length > 0) {
    preauthCsrfToken = headerToken.trim();
  }
}

function captureAuthSessionCsrf(data: unknown) {
  if (
    typeof data === "object" &&
    data !== null &&
    "csrfToken" in data &&
    typeof (data as { csrfToken?: unknown }).csrfToken === "string"
  ) {
    const authData = data as AuthResponse;
    if (authData.csrfToken.length > 0) {
      sessionCsrfToken = authData.csrfToken;
      sessionUnverified = false;
    }
    if (
      "user" in authData &&
      typeof authData.user === "object" &&
      authData.user !== null &&
      typeof authData.user.id === "string" &&
      authData.user.id.length > 0
    ) {
      setSessionUser(authData.user);
    }
  }
}

function hasSessionIdentityChanged(
  expectedUserId: string | null,
  expectedUserRole: Role | null,
  nextUser: SessionUserPublic
): boolean {
  if (expectedUserId === null) {
    return false;
  }
  if (nextUser.id !== expectedUserId) {
    return true;
  }
  if (expectedUserRole !== null && nextUser.role !== expectedUserRole) {
    return true;
  }
  return false;
}

function createIdentitySwitchedError(): ApiClientError {
  return new ApiClientError({
    status: 409,
    code: "VERSION_CONFLICT",
    message: IDENTITY_SWITCHED_ERROR_MESSAGE,
  });
}

/** Revalidate the cookie session without trusting cross-tab event payloads. */
export function verifySessionIdentity(): Promise<SessionUserPublic | null> {
  if (sessionVerification) return sessionVerification;
  const expectedId = sessionUserId, expectedRole = sessionUserRole, expectedStatus = sessionUserStatus;
  const verificationEpoch = ++sessionEpoch;
  sessionUnverified = true;
  lifecycleHooks.onSessionVerificationStart?.();
  let verificationError: string | null = null;
  let task!: Promise<SessionUserPublic | null>;
  task = (async () => {
    try {
      const res = await fetch("/api/v1/auth/me", { method: "GET", credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
      if (verificationEpoch !== sessionEpoch) throw createIdentitySwitchedError();
      if (!res.ok) {
        const error = await parseErrorResponse(res);
        if (verificationEpoch !== sessionEpoch) throw createIdentitySwitchedError();
        if (error.status === 401 || error.code === "ACCOUNT_NOT_APPROVED") {
          sessionCsrfToken = null;
          setSessionUser(null);
          sessionUnverified = false;
          lifecycleHooks.onUnauthorized?.();
          return null;
        }
        throw error;
      }
      const me = await res.json() as AuthResponse;
      if (verificationEpoch !== sessionEpoch) throw createIdentitySwitchedError();
      const changed = expectedId !== me.user.id || expectedRole !== me.user.role || expectedStatus !== me.user.status;
      captureAuthSessionCsrf(me);
      sessionUnverified = false;
      lifecycleHooks.onSessionVerified?.(me.user, changed);
      return me.user;
    } catch (error) {
      // A newer login/logout owns the session; an old verifier must not replace it.
      if (verificationEpoch === sessionEpoch) {
        verificationError = error instanceof Error ? error.message : "无法核实登录账号，请重试";
      }
      throw error;
    } finally {
      if (sessionVerification === task) {
        sessionVerification = null;
        lifecycleHooks.onSessionVerificationEnd?.(verificationError);
      }
    }
  })();
  sessionVerification = task;
  return task;
}

/**
 * 显式请求 GET /api/v1/setup/status，同步缓存响应头中的匿名 X-CSRF-Token
 */
export async function fetchSetupStatusRaw(): Promise<SetupStatusResponse> {
  let res: Response;
  try {
    res = await fetch("/api/v1/setup/status", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "网络连接异常，请检查网络或后端服务是否已启动",
    });
  }

  capturePreauthHeader(res);

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  return (await res.json()) as SetupStatusResponse;
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  let payload: ErrorResponse | null = null;
  try {
    payload = (await res.json()) as ErrorResponse;
  } catch {
    payload = null;
  }

  const code: ErrorCode = payload?.error?.code ?? "INTERNAL_ERROR";
  const rawMessage = payload?.error?.message ?? `HTTP ${res.status}`;
  const details = payload?.error?.details;
  const retryAfterSeconds = extractRetryAfterSeconds(res, details);
  const friendlyMessage = resolveFriendlyErrorMessage(
    code,
    payload?.error?.message,
    retryAfterSeconds
  );

  return new ApiClientError({
    status: res.status,
    code,
    message: friendlyMessage,
    rawMessage,
    details,
    retryAfterSeconds,
  });
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
  requestId?: string;
  suppressUnauthorizedHook?: boolean;
  responseType?: "json" | "blob";
  contentType?: "application/zip";
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>
): string {
  if (!query) return path;
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (val !== undefined && val !== null && val !== "") {
      search.set(key, String(val));
    }
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
  _hasRetriedCsrf = false
): Promise<T> {
  const method = options.method ?? "GET";
  const isWriteMethod = method !== "GET";
  const isPublicWrite = isWriteMethod && PUBLIC_WRITE_PATHS.has(path);
  const expectedUserId = sessionUserId;
  const expectedUserRole = sessionUserRole;
  const protectedRequest = !isPublicWrite && path !== "/api/v1/auth/me" && path !== "/api/v1/setup/status";
  if (protectedRequest && (sessionVerification || sessionUnverified)) {
    await (sessionVerification ?? verifySessionIdentity());
    if (expectedUserId !== sessionUserId || expectedUserRole !== sessionUserRole) throw createIdentitySwitchedError();
  }
  const requestEpoch = sessionEpoch;
  const requestIdentityEpoch = identityEpoch;
  const ensureCurrentSession = async () => {
    if (path === "/api/v1/auth/me" && requestEpoch !== sessionEpoch) throw createIdentitySwitchedError();
    if (!protectedRequest) return;
    if (isWriteMethod) {
      // A focus check alone does not cancel a write that may already be saved.
      // Wait for its identity verdict, retaining the original idempotency key.
      if (sessionVerification || sessionUnverified) await (sessionVerification ?? verifySessionIdentity());
      if (requestIdentityEpoch !== identityEpoch) throw createIdentitySwitchedError();
    } else if (requestEpoch !== sessionEpoch) throw createIdentitySwitchedError();
  };

  // 1. 公开写接口：确保已引导 preauthCsrfToken
  if (isPublicWrite && !preauthCsrfToken) {
    await fetchSetupStatusRaw();
  }

  // 2. 会话写接口：若内存中缺失 sessionCsrfToken，先尝试通过 /api/v1/auth/me 同步
  if (isWriteMethod && !isPublicWrite && !sessionCsrfToken) {
    const recoveryEpoch = sessionEpoch;
    let syncedNextUser: SessionUserPublic | null = null;
    try {
      const meRes = await fetch("/api/v1/auth/me", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (recoveryEpoch !== sessionEpoch) throw createIdentitySwitchedError();
      if (meRes.ok) {
        const meJson = (await meRes.json()) as AuthResponse;
        if (recoveryEpoch !== sessionEpoch) throw createIdentitySwitchedError();
        captureAuthSessionCsrf(meJson);
        syncedNextUser = meJson.user;
      }
    } catch (error) {
      if (recoveryEpoch !== sessionEpoch) throw createIdentitySwitchedError();
      if (error instanceof ApiClientError) throw error;
      // 由下方主请求统一抛出网络错误
    }
    if (
      syncedNextUser &&
      hasSessionIdentityChanged(
        expectedUserId,
        expectedUserRole,
        syncedNextUser
      )
    ) {
      lifecycleHooks.onIdentityChanged?.(syncedNextUser);
      throw createIdentitySwitchedError();
    }
    await ensureCurrentSession();
  }

  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const isBlob = typeof Blob !== "undefined" && options.body instanceof Blob;

  const headers: Record<string, string> = {
    Accept: options.responseType === "blob" ? "application/octet-stream" : "application/json",
  };

  if (options.body !== undefined && !isFormData) {
    headers["Content-Type"] = isBlob ? (options.contentType ?? "application/zip") : "application/json";
  }

  if (options.requestId) {
    headers["X-Request-Id"] = options.requestId;
  }

  if (isWriteMethod) {
    const tokenToSend = isPublicWrite ? preauthCsrfToken : sessionCsrfToken;
    if (tokenToSend) {
      headers["X-CSRF-Token"] = tokenToSend;
    }
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, options.query), {
      method,
      credentials: "include",
      cache: path === "/api/v1/setup/status" ? "no-store" : "default",
      headers,
      body:
        options.body !== undefined
          ? isFormData || isBlob
            ? (options.body as FormData | Blob)
            : JSON.stringify(options.body)
          : undefined,
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "网络连接异常，请检查网络后重试",
    });
  }

  if (path === "/api/v1/setup/status") {
    capturePreauthHeader(res);
  }

  // Discard reads/writes begun before a session check or identity change, before
  // parsing errors (which can otherwise invalidate the newer account's cache).
  await ensureCurrentSession();

  if (!res.ok) {
    const apiErr = await parseErrorResponse(res);
    await ensureCurrentSession();
    if (apiErr.code === "VERSION_CONFLICT") lifecycleHooks.onVersionConflict?.();

    // 若公开写接口返回 403 CSRF_INVALID，自动重拉一次 /api/v1/setup/status 更新 preauth token 并透明重试一次
    if (isPublicWrite && apiErr.status === 403 && apiErr.code === "CSRF_INVALID") {
      preauthCsrfToken = null;
      await fetchSetupStatusRaw();
      if (!_hasRetriedCsrf && preauthCsrfToken) {
        return apiRequest<T>(path, options, true);
      }
    }

    // 若认证后写接口返回 403 CSRF_INVALID 且尚未重试，主动请求 /api/v1/auth/me 同步最新 sessionCsrfToken 并透明重试一次
    if (
      isWriteMethod &&
      !isPublicWrite &&
      apiErr.status === 403 &&
      apiErr.code === "CSRF_INVALID" &&
      !_hasRetriedCsrf
    ) {
      const recoveryEpoch = sessionEpoch;
      sessionCsrfToken = null;
      let meRes: Response;
      try {
        meRes = await fetch("/api/v1/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
      } catch {
        throw new ApiClientError({
          status: 0,
          code: "NETWORK_ERROR",
          message: "网络连接异常，请检查网络后重试",
        });
      }
      if (recoveryEpoch !== sessionEpoch) throw createIdentitySwitchedError();
      if (meRes.ok) {
        const meJson = (await meRes.json()) as AuthResponse;
        if (recoveryEpoch !== sessionEpoch) throw createIdentitySwitchedError();
        captureAuthSessionCsrf(meJson);
        if (
          hasSessionIdentityChanged(
            expectedUserId,
            expectedUserRole,
            meJson.user
          )
        ) {
          lifecycleHooks.onIdentityChanged?.(meJson.user);
          throw createIdentitySwitchedError();
        }
        if (sessionCsrfToken) {
          return apiRequest<T>(path, options, true);
        }
      } else {
        const meErr = await parseErrorResponse(meRes);
        if (recoveryEpoch !== sessionEpoch) throw createIdentitySwitchedError();
        if (meErr.status === 401 && meErr.code === "AUTH_REQUIRED") {
          sessionCsrfToken = null;
          setSessionUser(null);
          if (path === "/api/v1/auth/logout") {
            return { success: true } as T;
          }
          if (!options.suppressUnauthorizedHook) {
            lifecycleHooks.onUnauthorized?.();
          }
          throw meErr;
        }
      }
    }

    if (apiErr.status === 401 && apiErr.code === "AUTH_REQUIRED") {
      if (path === "/api/v1/auth/logout") {
        sessionCsrfToken = null;
        setSessionUser(null);
      } else if (
        !options.suppressUnauthorizedHook &&
        path !== "/api/v1/auth/me" &&
        path !== "/api/v1/auth/login"
      ) {
        sessionCsrfToken = null;
        setSessionUser(null);
        lifecycleHooks.onUnauthorized?.();
      }
    }

    throw apiErr;
  }

  if (options.responseType === "blob") {
    const data = await res.blob();
    await ensureCurrentSession();
    return data as T;
  }
  const data = (await res.json()) as T;
  await ensureCurrentSession();

  // 登录、初始化店长、会话查询、修改密码均会返回最新 { user, csrfToken }
  captureAuthSessionCsrf(data);

  // 退出登录成功后立即清空 sessionCsrfToken 与内存会话身份，便于登录页重新走 preauthCsrfToken
  if (path === "/api/v1/auth/logout") {
    sessionCsrfToken = null;
    setSessionUser(null);
  }

  return data;
}

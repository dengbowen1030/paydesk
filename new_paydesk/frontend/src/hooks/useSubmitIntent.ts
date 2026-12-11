import { useCallback, useMemo, useRef, useState } from "react";

export interface SubmitIntentErrorClassifier {
  /**
   * 判断失败错误是否属于明确业务拒绝（如 4xx），还是网络超时/5xx 可同号重试异常。
   * 默认：若错误带有 status 属性且 400 <= status < 500，则视为 4xx 业务拒绝；否则视为可重试异常。
   */
  isClientBusinessError?: (error: unknown) => boolean;
}

function defaultIsClientBusinessError(error: unknown): boolean {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return true;
    }
  }
  return false;
}

function generateRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

/**
 * 逻辑提交级幂等 Hook（红线 4 基础设施）
 * - 发起一次逻辑提交意图时生成唯一 requestId 并锁定 isSubmitting = true；
 * - 网络异常或 5xx 失败时，保留原 requestId 供用户点击重试安全重放；
 * - 服务端返回 2xx 成功时自动销毁旧 requestId；
 * - 服务端返回 4xx 业务拒绝且用户修改表单调用 resetIntent() 时销毁旧 requestId。
 */
export function useSubmitIntent(options?: SubmitIntentErrorClassifier) {
  const isClientBusinessError =
    options?.isClientBusinessError ?? defaultIsClientBusinessError;

  const requestIdRef = useRef<string | null>(null);
  const submittingLockRef = useRef<boolean>(false);
  const rejected4xxRef = useRef<boolean>(false);

  const [requestId, setRequestId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const ensureIntentId = useCallback((): string => {
    if (!requestIdRef.current) {
      const nextId = generateRequestId();
      requestIdRef.current = nextId;
      rejected4xxRef.current = false;
      setRequestId(nextId);
    }
    return requestIdRef.current;
  }, []);

  const clearIntent = useCallback(() => {
    const hadIntent = requestIdRef.current !== null;
    requestIdRef.current = null;
    rejected4xxRef.current = false;
    if (hadIntent) {
      setRequestId(null);
    }
  }, []);

  /**
   * 供表单字段变更时调用：
   * 若未处于提交中，且上一次遭遇了 4xx 业务拒绝（或用户主动重置提交意图），销毁旧 requestId。
   */
  const resetIntent = useCallback(() => {
    if (submittingLockRef.current) return;
    clearIntent();
  }, [clearIntent]);

  const execute = useCallback(
    async <T>(action: (currentRequestId: string) => Promise<T>): Promise<T> => {
      if (submittingLockRef.current) {
        throw new Error("SUBMIT_ALREADY_IN_FLIGHT");
      }

      const activeRequestId = ensureIntentId();
      submittingLockRef.current = true;
      setIsSubmitting(true);

      try {
        const result = await action(activeRequestId);
        // 2xx 成功后销毁旧 requestId，下次提交生成全新编号
        clearIntent();
        return result;
      } catch (error) {
        if (isClientBusinessError(error)) {
          rejected4xxRef.current = true;
        }
        // 网络错误 / 5xx 保持 requestIdRef.current 不变，重试严格复用同一 requestId
        throw error;
      } finally {
        submittingLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [clearIntent, ensureIntentId, isClientBusinessError]
  );

  return useMemo(
    () => ({
      requestId,
      isSubmitting,
      ensureIntentId,
      resetIntent,
      execute,
    }),
    [requestId, isSubmitting, ensureIntentId, resetIntent, execute]
  );
}

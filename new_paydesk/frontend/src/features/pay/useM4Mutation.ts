import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { invalidatePayViews } from "./invalidatePayViews";

/** A retry stores the exact request closure, including object identity and versions. */
export function useScopeEpoch(scope: string) {
  const current = React.useRef({ scope, epoch: 0 });
  if (current.current.scope !== scope) current.current = { scope, epoch: current.current.epoch + 1 };
  return current;
}
export function useM4Mutation(scope: string) {
  const { execute, resetIntent, isSubmitting } = useSubmitIntent();
  const queryClient = useQueryClient();
  const [error, setError] = React.useState<string | null>(null);
  const [retryable, setRetryable] = React.useState(false);
  const [conflict, setConflict] = React.useState(false);
  const scopeRef = React.useRef(scope);
  const epoch = useScopeEpoch(scope);
  const mounted = React.useRef(true);
  const retryRef = React.useRef<null | { action: (requestId: string) => Promise<unknown>; success: (result: unknown) => void; label: string; scope: string; epoch: number }>(null);
  scopeRef.current = scope;
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => {
    retryRef.current = null;
    setError(null); setRetryable(false); setConflict(false); resetIntent();
  }, [scope, resetIntent]);
  const clear = React.useCallback(() => {
    retryRef.current = null; setError(null); setRetryable(false); setConflict(false); resetIntent();
  }, [resetIntent]);
  const run = React.useCallback(async <T,>(action: (requestId: string) => Promise<T>, label: string, success: (result: T) => void = () => {}) => {
    if (isSubmitting) return;
    const task = retryRef.current ?? { action, success: (result: unknown) => success(result as T), label, scope: scopeRef.current, epoch: epoch.current.epoch };
    if (task.scope !== scopeRef.current || task.epoch !== epoch.current.epoch) return;
    retryRef.current = task;
    setError(null);
    try {
      const result = await execute(task.action);
      if (mounted.current && epoch.current.epoch === task.epoch && scopeRef.current === task.scope) {
        retryRef.current = null; setRetryable(false); setConflict(false);
        task.success(result);
        toast.success(task.label);
      }
      // The server can commit after navigation. Refresh dependent views without filling another form.
      await invalidatePayViews(queryClient);
    } catch (err) {
      if (!mounted.current || epoch.current.epoch !== task.epoch || scopeRef.current !== task.scope) { resetIntent(); return; }
      const message = err instanceof Error ? err.message : "提交失败，请重试";
      const business = err instanceof ApiClientError && err.status >= 400 && err.status < 500;
      setError(message); setRetryable(!business); setConflict(err instanceof ApiClientError && err.status === 409);
      if (business) { retryRef.current = null; resetIntent(); }
      toast.error(message);
    }
  }, [execute, isSubmitting, queryClient, resetIntent]);
  return { run, clear, error, setError, retryable, conflict, isSubmitting, locked: isSubmitting || retryable,
    retry: () => { const task = retryRef.current; if (task) void run(task.action, task.label, task.success); } };
}

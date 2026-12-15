import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { useScopeEpoch } from "@/features/pay/useM4Mutation";

export function useM5Mutation(scope: string) {
  const { execute, resetIntent, isSubmitting } = useSubmitIntent();
  const qc = useQueryClient(), epoch = useScopeEpoch(scope);
  const mounted = React.useRef(true), busy = React.useRef(false);
  const [error, setError] = React.useState<string | null>(null);
  const [retryable, setRetryable] = React.useState(false), [conflict, setConflict] = React.useState(false);
  type Task = { action: (requestId: string) => Promise<unknown>; success: (result: unknown) => void; label: string; epoch: number };
  const retry = React.useRef<Task | null>(null);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const clear = React.useCallback(() => { retry.current = null; setError(null); setRetryable(false); setConflict(false); resetIntent(); }, [resetIntent]);
  React.useEffect(clear, [scope, clear]);
  async function run<T>(action: (requestId: string) => Promise<T>, label: string, success: (result: T) => void = () => {}) {
    if (busy.current) return;
    busy.current = true;
    const task: Task = retry.current ?? { action, label, success: value => success(value as T), epoch: epoch.current.epoch };
    retry.current = task; setError(null);
    try {
      const result = await execute(task.action);
      if (mounted.current && task.epoch === epoch.current.epoch) {
        retry.current = null; setRetryable(false); setConflict(false); task.success(result); toast.success(task.label);
      }
      // A submitted ledger can finish saving after the manager has switched to a report.
      await Promise.all(["m5", "m4", "schedules", "shops", "users", "audit-logs"].map(key => qc.invalidateQueries({ queryKey: [key] })));
    } catch (err) {
      if (!mounted.current || task.epoch !== epoch.current.epoch) return;
      const message = err instanceof Error ? err.message : "操作失败，请重试";
      const business = err instanceof ApiClientError && err.status >= 400 && err.status < 500;
      setError(message); setRetryable(!business); setConflict(err instanceof ApiClientError && err.status === 409);
      if (business) { retry.current = null; resetIntent(); }
      toast.error(message);
    } finally { busy.current = false; }
  }
  return { run, clear, error, setError, retryable, conflict, isSubmitting, locked: isSubmitting || retryable,
    retry: () => { const task = retry.current; if (task) void run(task.action, task.label, task.success); } };
}

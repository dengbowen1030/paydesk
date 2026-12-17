import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { wecomApi, type WecomConfig, type WecomRoutes } from "@/api/wecom";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";

export const topics: { key: keyof WecomRoutes; label: string; detail: string; sensitive?: boolean }[] = [
  { key: "refund", label: "退款通知", detail: "退款提交、修改与撤回更正" },
  { key: "salary_transfer", label: "换号调薪", detail: "调薪提交及状态变化", sensitive: true },
  { key: "review_extras", label: "凭证额外金额", detail: "额外金额、明细及核对状态变化", sensitive: true },
  { key: "daily_summary", label: "每日汇总", detail: "已核对的转账、售后和成本" },
  { key: "alert", label: "失败告警", detail: "建议选择独立的告警机器人" },
];

export const kinds = [
  ["refund", "退款提交"], ["refund_update", "退款更正"], ["salary_transfer", "换号调薪"],
  ["review_extras", "凭证额外金额"], ["daily_summary", "每日汇总"], ["alert", "失败告警"], ["test", "测试消息"],
] as const;
export const kindLabel = (value: string) => kinds.find(([key]) => key === value)?.[1] ?? "其他通知";

// Do not render raw webhook addresses, including in upstream error messages.
export function publicText(value: string) {
  return /:\/\/|qyapi\.weixin\.qq\.com|webhook\/send|\bkey\s*=/i.test(value) ? "内容已隐藏" : value;
}

const configKey = ["wecom", "config"] as const;
export function useWecomConfig() {
  return useQuery({ queryKey: configKey, queryFn: wecomApi.config, staleTime: 0 });
}

export function useWecomWrite() {
  const client = useQueryClient();
  const { isSubmitting, execute, resetIntent } = useSubmitIntent();
  const [error, setError] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function changed() {
    setError("");
    resetIntent();
  }

  async function submit(
    action: (requestId: string) => Promise<WecomConfig | { id: string }>,
    successMessage: string,
    done?: () => void,
  ) {
    setError("");
    try {
      const response = await execute(action);
      if (!mounted.current) {
        void client.invalidateQueries({ queryKey: ["wecom"] });
        return;
      }
      if ("version" in response) {
        void client.cancelQueries({ queryKey: configKey });
        client.setQueryData(configKey, response);
      } else {
        void client.invalidateQueries({ queryKey: configKey });
      }
      void client.invalidateQueries({ queryKey: ["wecom", "records"] });
      void client.invalidateQueries({ queryKey: ["audit-logs"] });
      toast.success(successMessage);
      done?.();
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof ApiClientError && cause.status >= 400 && cause.status < 500) {
        resetIntent();
        if (cause.status === 409 || cause.status === 404) {
          const message = cause.code === "VERSION_CONFLICT"
            ? "配置已更新，请核对最新设置后重新操作"
            : publicText(cause.message);
          setError(message);
          toast.error(message);
          void client.invalidateQueries({ queryKey: ["wecom"] });
        } else {
          setError(publicText(cause.message));
        }
      } else {
        // With the form unchanged, execute() reuses the original request ID.
        setError("尚未确认操作结果。请保持内容不变再试，或刷新后核实。");
      }
    }
  }

  return { submit, isSubmitting, error, setError, changed };
}

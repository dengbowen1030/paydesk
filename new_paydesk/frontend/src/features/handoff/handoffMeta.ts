import type {
  AttributionMode,
  BusinessEntryItem,
  BusinessType,
  ProofPhase,
  ReviewCheckStatus,
} from "@/api/types";
import { formatCountdownMs } from "@/lib/format";

// 只有这六类进入业绩公式。换号调薪只在员工工作台发起，单独计入双方工资。
export const BUSINESS_TYPE_ORDER: readonly BusinessType[] = [
  "refund",
  "transfer",
  "usedDeposit",
  "deposit",
  "cost",
  "afterSales",
] as const;

export const EMPLOYEE_BUSINESS_TYPES: readonly BusinessType[] = [
  ...BUSINESS_TYPE_ORDER, "salaryTransfer",
];

// 新调薪记录的 targetShift 是发起班次。只有旧记录需要从对方班次还原员工。
export function salaryPeerOf(entry: Pick<BusinessEntryItem, "salaryPeer" | "targetShift">) {
  return entry.salaryPeer ?? entry.targetShift;
}

export const BUSINESS_TYPE_META: Record<
  BusinessType,
  {
    key: BusinessType;
    label: string;
    formulaHint: string;
    badgeVariant: "amber" | "emerald" | "rose" | "slate" | "indigo";
  }
> = {
  refund: {
    key: "refund",
    label: "退款",
    formulaHint: "业绩减项 (-)",
    badgeVariant: "rose",
  },
  transfer: {
    key: "transfer",
    label: "转账",
    formulaHint: "业绩加项 (+)",
    badgeVariant: "emerald",
  },
  usedDeposit: {
    key: "usedDeposit",
    label: "顾客用存款/佣金",
    formulaHint: "业绩加项 (+)",
    badgeVariant: "emerald",
  },
  deposit: {
    key: "deposit",
    label: "顾客存款",
    formulaHint: "业绩减项 (-)",
    badgeVariant: "amber",
  },
  cost: {
    key: "cost",
    label: "成本",
    formulaHint: "业绩减项 (-)",
    badgeVariant: "rose",
  },
  afterSales: {
    key: "afterSales",
    label: "售后",
    formulaHint: "业绩减项 (-)",
    badgeVariant: "rose",
  },
  salaryTransfer: {
    key: "salaryTransfer",
    label: "换号调薪",
    formulaHint: "双方工资等额增减",
    badgeVariant: "indigo",
  },
};

export const PROOF_PHASE_META: Record<
  ProofPhase,
  { key: ProofPhase; label: string; shortLabel: string }
> = {
  start: {
    key: "start",
    label: "上班防伪凭证",
    shortLabel: "上班凭证",
  },
  end: {
    key: "end",
    label: "下班防伪凭证",
    shortLabel: "下班凭证",
  },
};

export const REVIEW_CHECK_STATUS_META: Record<
  ReviewCheckStatus,
  { label: string; variant: "amber" | "emerald" }
> = {
  pending: {
    label: "待核对",
    variant: "amber",
  },
  confirmed: {
    label: "已确认",
    variant: "emerald",
  },
};

export const ATTRIBUTION_MODE_META: Record<
  AttributionMode,
  { label: string; description: string }
> = {
  window: {
    label: "按打卡窗口自动归属",
    description: "按该店实际上班打卡记录列出最近值班员工与班次并冻结窗口",
  },
  recent: {
    label: "选择计薪员工",
    description: "默认本人，可选择本店前3班的员工",
  },
  employee: {
    label: "选择调薪员工",
    description: "按员工选择对方，不限排班",
  },
  manual: {
    label: "手动选择指定日期排班",
    description: "按日期筛选该店历史有效排班，跨日补录或明确指定归属班次",
  },
};

export const MAX_IMAGE_SIZE_BYTES = 8 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export function validateImageFileClientSide(file: File): string | null {
  if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return "仅支持上传 PNG、JPEG 或 WebP 格式的真实图片";
  }
  if (file.size <= 0) {
    return "所选图片文件为空，请重新选择";
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return "单张图片大小不能超过 8MB";
  }
  return null;
}

export interface ArtifactEditWindowState {
  isExpired: boolean;
  isExpiringSoon: boolean;
  remainingMs: number;
  countdownText: string;
}

/**
 * 基于服务端校准时钟计算首次提交后 24 小时修改窗口剩余状态
 */
export function computeArtifactEditWindow(
  editExpiresAt: string | null | undefined,
  nowMs: number
): ArtifactEditWindowState {
  if (!editExpiresAt) {
    return {
      isExpired: false,
      isExpiringSoon: false,
      remainingMs: 24 * 3600 * 1000,
      countdownText: "24:00:00",
    };
  }
  const expiresMs = Date.parse(editExpiresAt);
  if (!Number.isFinite(expiresMs)) {
    return {
      isExpired: false,
      isExpiringSoon: false,
      remainingMs: 0,
      countdownText: "—",
    };
  }
  const remainingMs = expiresMs - nowMs;
  const isExpired = remainingMs <= 0;
  const isExpiringSoon = !isExpired && remainingMs <= 2 * 3600 * 1000;
  return {
    isExpired,
    isExpiringSoon,
    remainingMs: Math.max(0, remainingMs),
    countdownText: isExpired ? "已满 24h" : formatCountdownMs(remainingMs),
  };
}

function getBeijingDateParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  if (map.hour === "24") {
    map.hour = "00";
  }
  return map;
}

/**
 * 生成供 datetime-local 输入框使用的当前北京时间分钟字符串 YYYY-MM-DDTHH:mm
 */
export function formatNowBeijingDatetimeInput(nowMs?: number): string {
  const map = getBeijingDateParts(new Date(nowMs ?? Date.now()));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

/**
 * 将后端返回的 ISO8601 时间转为北京时间 YYYY-MM-DDTHH:mm 输入框值
 */
export function isoToBeijingDatetimeInput(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso.trim())) {
      return iso.trim().slice(0, 16);
    }
    return formatNowBeijingDatetimeInput();
  }
  const map = getBeijingDateParts(parsed);
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

/**
 * 将表单中的北京时间输入（如 "2026-12-02T10:30"）安全转换为带 +08:00 时区的 ISO8601 字符串
 */
export function beijingDatetimeInputToIso8601(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    const candidate = `${trimmed}:00+08:00`;
    return Number.isNaN(Date.parse(candidate)) ? null : candidate;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const candidate = `${trimmed}+08:00`;
    return Number.isNaN(Date.parse(candidate)) ? null : candidate;
  }
  if (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      trimmed
    )
  ) {
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) return null;
    const map = getBeijingDateParts(d);
    return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+08:00`;
  }
  return null;
}

/**
 * 生成满足 ^[A-Za-z0-9_-]{16,80}$ 约束的分类业务稳定草稿 entryId
 */
export function generateDraftBusinessEntryId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `biz-${crypto.randomUUID()}`;
  }
  const randA = Math.random().toString(36).slice(2, 12);
  const randB = Math.random().toString(36).slice(2, 12);
  return `biz-${Date.now()}-${randA}${randB}`.slice(0, 64);
}

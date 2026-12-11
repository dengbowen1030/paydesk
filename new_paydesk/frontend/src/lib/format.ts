import type { ShiftKey } from "@/api/types";

/**
 * 财务级整数金额（分）、提成比例（基点 bp）、姓名归一化与北京时间格式化工具
 * 全部基于纯字符串正则拆分与 BigInt / 安全整数运算，杜绝 IEEE-754 浮点数乘法精度误差。
 */

export const SHIFT_ORDER: readonly ShiftKey[] = [
  "morning",
  "afternoon",
  "evening",
  "overnight",
] as const;

export const SHIFT_META: Record<
  ShiftKey,
  {
    key: ShiftKey;
    label: string;
    timeRange: string;
    crossesMidnight: boolean;
    order: number;
  }
> = {
  morning: {
    key: "morning",
    label: "早班",
    timeRange: "06:00–13:00",
    crossesMidnight: false,
    order: 0,
  },
  afternoon: {
    key: "afternoon",
    label: "下午班",
    timeRange: "13:00–18:00",
    crossesMidnight: false,
    order: 1,
  },
  evening: {
    key: "evening",
    label: "晚班",
    timeRange: "18:00–23:00",
    crossesMidnight: false,
    order: 2,
  },
  overnight: {
    key: "overnight",
    label: "凌晨班",
    timeRange: "23:00–06:00",
    crossesMidnight: true,
    order: 3,
  },
};

const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

export function normalizeName(raw: string): string {
  return raw.normalize("NFKC").trim();
}

export function validateNormalizedName(
  raw: string
): { valid: true; normalized: string } | { valid: false; error: string } {
  const normalized = normalizeName(raw);
  if (normalized.length < 2 || normalized.length > 20) {
    return { valid: false, error: "姓名长度须为 2 ~ 20 个字符" };
  }
  if (/\s/u.test(normalized)) {
    return { valid: false, error: "姓名中间不得包含任何空格或空白字符" };
  }
  return { valid: true, normalized };
}

/**
 * 将用户输入的“元”字符串安全解析为非负整数“分”
 * 支持如 "0"、"20"、"20.5"、"20.05"、"¥19.99"；超过两位小数、负数或非法字符返回 null
 */
export function parseYuanToCents(input: string): number | null {
  const trimmed = input.trim().replace(/^[¥￥]\s*/, "");
  if (!trimmed) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;

  const wholePart = match[1];
  const fracPart = (match[2] ?? "").padEnd(2, "0");

  try {
    const centsBig = BigInt(wholePart) * 100n + BigInt(fracPart);
    if (centsBig < 0n || centsBig > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }
    return Number(centsBig);
  } catch {
    return null;
  }
}

/**
 * 将整数“分”格式化为带千分位与两位小数的“¥0.00”文本（纯整数运算）
 */
export function formatCents(
  cents: number,
  options?: { showPlusSign?: boolean; showSymbol?: boolean }
): string {
  const showPlusSign = options?.showPlusSign ?? false;
  const showSymbol = options?.showSymbol ?? true;

  const truncated = Math.trunc(cents);
  const isNegative = truncated < 0;
  const absBig = BigInt(Math.abs(truncated));
  const yuanBig = absBig / 100n;
  const remCents = String(absBig % 100n).padStart(2, "0");

  const yuanGrouped = yuanBig
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const sign = isNegative ? "-" : showPlusSign && truncated > 0 ? "+" : "";
  const symbol = showSymbol ? "¥" : "";
  return `${sign}${symbol}${yuanGrouped}.${remCents}`;
}

/**
 * 将整数“分”转为表单输入框可用的“元”字符串（不含千分位与货币符号）
 */
export function centsToYuanInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const truncated = Math.trunc(cents);
  const sign = truncated < 0 ? "-" : "";
  const absBig = BigInt(Math.abs(truncated));
  const yuanBig = absBig / 100n;
  const rem = absBig % 100n;
  if (rem === 0n) {
    return `${sign}${yuanBig.toString()}`;
  }
  if (rem % 10n === 0n) {
    return `${sign}${yuanBig.toString()}.${(rem / 10n).toString()}`;
  }
  return `${sign}${yuanBig.toString()}.${rem.toString().padStart(2, "0")}`;
}

/**
 * 将百分比输入（0 ~ 100，最多两位小数，如 "70"、"72.5"、"72.55%"）安全解析为整数基点 rateBp (0 ~ 10000)
 */
export function parsePercentToRateBp(input: string): number | null {
  const trimmed = input.trim().replace(/%\s*$/, "").trim();
  if (!trimmed) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;

  const whole = Number(match[1]);
  const frac = Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }
  const bp = whole * 100 + frac;
  if (bp < 0 || bp > 10000) {
    return null;
  }
  return bp;
}

/**
 * 将整数基点 rateBp 格式化为百分比字符串（如 7000 -> "70%"，7250 -> "72.5%"，7255 -> "72.55%"）
 */
export function formatRateBp(rateBp: number): string {
  const truncated = Math.trunc(rateBp);
  const sign = truncated < 0 ? "-" : "";
  const abs = Math.abs(truncated);
  const whole = Math.trunc(abs / 100);
  const rem = abs % 100;
  if (rem === 0) {
    return `${sign}${whole}%`;
  }
  if (rem % 10 === 0) {
    return `${sign}${whole}.${rem / 10}%`;
  }
  return `${sign}${whole}.${String(rem).padStart(2, "0")}%`;
}

/**
 * 将整数基点 rateBp 转为表单输入框文本（不含 % 号）
 */
export function rateBpToPercentInput(rateBp: number | null | undefined): string {
  if (rateBp === null || rateBp === undefined) return "";
  return formatRateBp(rateBp).replace(/%$/, "");
}

function getBeijingParts(date: Date): Record<string, string> {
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
 * 将 ISO8601 时间字符串统一格式化为北京时间 YYYY-MM-DD HH:mm:ss
 */
export function formatBeijingDateTime(
  iso: string | number | Date | null | undefined
): string {
  if (iso === null || iso === undefined || iso === "") return "—";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);

  const map = getBeijingParts(date);
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

/**
 * 将 ISO8601 时间戳格式化为北京时间 HH:mm（用于展示真实打卡时间）
 */
export function formatBeijingHHmm(
  iso: string | number | Date | null | undefined
): string {
  if (iso === null || iso === undefined || iso === "") return "—";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);

  const map = getBeijingParts(date);
  return `${map.hour}:${map.minute}`;
}

/**
 * 获取当前北京时间日期 YYYY-MM-DD
 */
export function getBeijingTodayYmd(epochMs?: number): string {
  const date = new Date(epochMs ?? Date.now());
  const map = getBeijingParts(date);
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * 在公历 YYYY-MM-DD 上安全加减天数（不受本地时区偏移影响）
 */
export function addDaysYmd(ymd: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const utcMs = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + deltaDays
  );
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 计算任意 YYYY-MM-DD 所在周的周一日期（周一至周日）
 */
export function getWeekMondayYmd(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const dayOfWeek = d.getUTCDay(); // 0=Sun, 1=Mon...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return addDaysYmd(ymd, diffToMonday);
}

/**
 * 生成从 startDate 到 endDate（含首尾，最多 maxDays 天）的连续 YYYY-MM-DD 数组
 */
export function listDateRangeYmd(
  startDate: string,
  endDate: string,
  maxDays = 62
): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const result: string[] = [];
  let cursor = startDate;
  for (let i = 0; i < maxDays; i += 1) {
    result.push(cursor);
    if (cursor >= endDate) break;
    cursor = addDaysYmd(cursor, 1);
  }
  return result;
}

/**
 * 格式化 YYYY-MM-DD 为带中文星期的展示文案
 */
export function formatYmdWithWeekday(ymd: string, short = false): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const weekday = WEEKDAY_LABELS[d.getUTCDay()] ?? "";
  return short ? `${match[2]}-${match[3]} ${weekday}` : `${ymd} ${weekday}`;
}

/**
 * 将北京时间分钟字符串（如 "2026-12-01T10:00" 或含时区 ISO）解析为精确 Unix 毫秒
 */
export function parseBeijingDateTimeMs(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}:00+08:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}+08:00`);
  }
  return Date.parse(trimmed);
}

/**
 * 将北京时间分钟字符串展示为紧凑可读格式 YYYY-MM-DD HH:mm
 */
export function formatGrabRoundTime(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 16).replace("T", " ");
  }
  return trimmed;
}

/**
 * 格式化毫秒差值为倒计时文本（tabular-nums 友好）
 */
export function formatCountdownMs(diffMs: number): string {
  const clampedSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(clampedSec / 86400);
  const hours = Math.floor((clampedSec % 86400) / 3600);
  const minutes = Math.floor((clampedSec % 3600) / 60);
  const seconds = clampedSec % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (days > 0) {
    return `${days}天 ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

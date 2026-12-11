import * as React from "react";
import type { GrabRound } from "@/api/types";
import { formatCountdownMs, parseBeijingDateTimeMs } from "@/lib/format";

/**
 * 基于接口返回的 serverNowEpochMs 计算客户端与服务端时钟偏移，并以 1 秒步进驱动校准时钟
 */
export function useCalibratedNowMs(serverNowEpochMs?: number): number {
  const offsetRef = React.useRef<number>(0);
  const [nowMs, setNowMs] = React.useState<number>(
    () => serverNowEpochMs ?? Date.now()
  );

  React.useEffect(() => {
    if (
      typeof serverNowEpochMs === "number" &&
      Number.isFinite(serverNowEpochMs)
    ) {
      offsetRef.current = serverNowEpochMs - Date.now();
      setNowMs(serverNowEpochMs);
    }
  }, [serverNowEpochMs]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + offsetRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return nowMs;
}

export interface GrabPlanRuntimeStatus {
  phase: "open" | "upcoming" | "waiting_next" | "ended" | "closed";
  isOpen: boolean;
  activeRound: (1 | 2 | 3) | null;
  employeeBadgeLabel: string;
  managerBadgeLabel: string;
  badgeVariant: "emerald" | "amber" | "slate" | "rose";
  countdownLabel: string | null;
  countdownText: string | null;
  boundaryCrossed: boolean;
}

export function computeGrabPlanRuntimeStatus(
  plan: {
    closed: boolean;
    currentRound: (1 | 2 | 3) | null;
    rounds: GrabRound[];
  },
  nowMs: number
): GrabPlanRuntimeStatus {
  if (plan.closed) {
    return {
      phase: "closed",
      isOpen: false,
      activeRound: null,
      employeeBadgeLabel: "已关闭",
      managerBadgeLabel: "已提前关闭",
      badgeVariant: "rose",
      countdownLabel: null,
      countdownText: null,
      boundaryCrossed: false,
    };
  }

  if (plan.currentRound !== null) {
    const roundCfg = plan.rounds[plan.currentRound - 1];
    const closesMs = roundCfg ? parseBeijingDateTimeMs(roundCfg.closes) : NaN;
    const hasValidClose = Number.isFinite(closesMs);
    const diffMs = hasValidClose ? Math.max(0, closesMs - nowMs) : 0;

    return {
      phase: "open",
      isOpen: true,
      activeRound: plan.currentRound,
      employeeBadgeLabel: `第 ${plan.currentRound} 轮开放中`,
      managerBadgeLabel: `第 ${plan.currentRound} 轮开放中`,
      badgeVariant: "emerald",
      countdownLabel: `距第 ${plan.currentRound} 轮截止`,
      countdownText: hasValidClose ? formatCountdownMs(diffMs) : null,
      boundaryCrossed: hasValidClose && nowMs >= closesMs,
    };
  }

  // currentRound === null 且未提前关闭：检查是否等待下一轮或已全部结束
  for (let i = 0; i < plan.rounds.length; i += 1) {
    const r = plan.rounds[i];
    const opensMs = parseBeijingDateTimeMs(r.opens);
    const closesMs = parseBeijingDateTimeMs(r.closes);
    const roundNum = i + 1;

    if (Number.isFinite(opensMs) && nowMs < opensMs) {
      const diffMs = Math.max(0, opensMs - nowMs);
      return {
        phase: i === 0 ? "upcoming" : "waiting_next",
        isOpen: false,
        activeRound: null,
        employeeBadgeLabel: "等待下一轮",
        managerBadgeLabel: i === 0 ? "未开抢" : `等待第 ${roundNum} 轮`,
        badgeVariant: "amber",
        countdownLabel: `距第 ${roundNum} 轮开抢`,
        countdownText: formatCountdownMs(diffMs),
        boundaryCrossed: false,
      };
    }

    if (
      Number.isFinite(opensMs) &&
      Number.isFinite(closesMs) &&
      nowMs >= opensMs &&
      nowMs < closesMs
    ) {
      // 本地校准时钟刚跨入开放窗口，触发服务端重新拉取
      return {
        phase: "waiting_next",
        isOpen: false,
        activeRound: null,
        employeeBadgeLabel: "等待下一轮",
        managerBadgeLabel: `第 ${roundNum} 轮同步中`,
        badgeVariant: "amber",
        countdownLabel: `第 ${roundNum} 轮已到点`,
        countdownText: "00:00:00",
        boundaryCrossed: true,
      };
    }
  }

  return {
    phase: "ended",
    isOpen: false,
    activeRound: null,
    employeeBadgeLabel: "已关闭",
    managerBadgeLabel: "已结束",
    badgeVariant: "slate",
    countdownLabel: null,
    countdownText: null,
    boundaryCrossed: false,
  };
}

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import type { WageDetail } from "@/api/m4";
import { EmployerWagesPage } from "@/pages/employer/EmployerWagesPage";
import {
  commonRead,
  deferred,
  json,
  MANAGER,
  managerOverview,
  NOW,
  queryWrapper,
  statement,
  TODAY,
  wage,
} from "@/test/m4Fixtures";

const month = TODAY.slice(0, 7);
const endpoint = "/api/v1/wages";
const ready = (id: string) => ({ ...wage(id, []), positiveRemainingCents: 0 });
const employeeButton = (name: string) =>
  screen.findByRole("button", { name: new RegExp(name + " 最新应发") });

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(NOW));
  setSessionUser(MANAGER);
  setSessionCsrfToken("test-wages");
});

afterEach(() => {
  cleanup();
  resetAllCsrfTokens();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function overview(period: string, details: WageDetail[]) {
  const { items, summary } = managerOverview(details);
  // The list endpoint only provides a brief for the pending statement, never the payment history.
  const rows = items.map(
    ({
      statements,
      pendingStatement: pending,
      pendingStatementId: _id,
      pendingIsStale: _stale,
      month: _month,
      baseStatementId: _base,
      shifts: _shifts,
      adjustments: _adjustments,
      ...row
    }) => {
      const hasPublished = statements.some((item) => item.status === "published");
      return {
        ...row,
        hasPublished,
        positiveRemainingCents: hasPublished ? row.positiveRemainingCents : 0,
        pendingStatement: pending && {
          id: pending.id,
          status: pending.status,
          kind: pending.kind,
          revision: pending.revision,
          version: pending.version,
          amountCents: pending.amountCents,
          targetTotalCents: pending.targetTotalCents,
          isStale: pending.isStale,
          createdAt: pending.createdAt,
        },
      };
    },
  );
  const sum = (field: "latestTotalCents" | "positiveRemainingCents" | "paidCents" | "publishedTotalCents") =>
    rows.reduce((total, row) => total + row[field], 0);
  return {
    role: "manager",
    month: period,
    items: rows,
    summary: {
      ...summary,
      latestTotalCents: sum("latestTotalCents"),
      positiveRemainingCents: sum("positiveRemainingCents"),
      paidTotalCents: sum("paidCents"),
      publishedTotalCents: sum("publishedTotalCents"),
      pendingCount: rows.filter((row) => row.pendingStatement).length,
      stalePendingCount: rows.filter((row) => row.pendingStatement?.isStale).length,
    },
  };
}

function setup(
  current: WageDetail[],
  options: {
    history?: Record<string, WageDetail[]>;
    detail?: Promise<Response>;
  } = {},
) {
  const reads: string[] = [],
    months: string[] = [],
    writes: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const { pathname, searchParams } = new URL(String(input), "http://localhost");
      if (init.method && init.method !== "GET") {
        writes.push(pathname);
        throw Error("不应在确认前写入工资数据");
      }
      if (pathname === endpoint) {
        const period = searchParams.get("month")!;
        months.push(period);
        return json(overview(period, period === month ? current : (options.history?.[period] ?? [])));
      }
      if (pathname.startsWith(endpoint + "/" + month + "/employees/")) {
        const id = pathname.split("/").pop()!;
        reads.push(id);
        return options.detail ?? json(current.find((item) => item.employeeId === id));
      }
      const common = commonRead(pathname);
      if (common) return common;
      throw Error("缺少 mock " + pathname);
    }),
  );
  render(<EmployerWagesPage />, { wrapper: queryWrapper().wrapper });
  return { reads, months, writes };
}

describe("月度工资工作台", () => {
  it("搜索只筛员工，直接确认先取所选员工详情，在提交前不写入", async () => {
    const pending = deferred<Response>();
    const a = ready("employee-a"),
      b = wage("employee-b", [statement({ employeeId: "employee-b" })]);
    const { reads, writes } = setup([a, b], { detail: pending.promise });
    const other = await employeeButton("员工乙");
    expect(screen.getByRole("button", { name: "公布工资单" })).toBeEnabled();
    fireEvent.change(screen.getByLabelText("搜索员工姓名"), { target: { value: "甲" } });
    expect(other).not.toBeInTheDocument();
    expect(reads).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "确认工资单" }));
    await waitFor(() => expect(reads).toEqual([a.employeeId]));
    expect(writes).toEqual([]);
    pending.resolve(json(a));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("员工甲");
    expect(dialog).toHaveTextContent("1,000.00");
    expect(writes).toEqual([]);
  });

  it("来源不齐只可查原因，过期待公布单应更新，不给直接公布入口", async () => {
    const blocked = { ...ready("employee-a"), canConfirmOrRefresh: false, issues: ["班次尚未确认"] };
    const stale = wage("employee-b", [
      statement({ employeeId: "employee-b", status: "stale", isStale: true }),
    ]);
    const { writes } = setup([blocked, stale]);
    await employeeButton("员工乙");
    expect(screen.getByRole("button", { name: "查看原因" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "更新工资单" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /^(公布|确认)工资单$/ })).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("列表显示的待公布单已过期时，重新读详情只允许更新，不打开公布确认框", async () => {
    const old = wage("employee-a");
    const latest = wage("employee-a", [statement({ isStale: true, status: "stale" })]);
    const { writes } = setup([old], { detail: Promise.resolve(json(latest)) });
    fireEvent.click(await screen.findByRole("button", { name: "公布工资单" }));
    expect(await screen.findByRole("button", { name: "刷新待公布单" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "公布本单" })).toBeDisabled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("分次登记预填的是当前工资单的剩余金额，输入新金额只更新预览", async () => {
    const published = statement({
      status: "published",
      publishedAt: NOW,
      paidCents: 99000,
      remainingCents: 1000,
    });
    const a = {
      ...wage("employee-a", [published]),
      baseStatementId: published.id,
      lastPublishedTargetCents: 100000,
      publishedTotalCents: 100000,
      proposedDiffCents: 0,
      paidCents: 99000,
      positiveRemainingCents: 1000,
    };
    const { writes } = setup([a]);
    fireEvent.click(await screen.findByRole("button", { name: "继续登记" }));
    const amount = await screen.findByLabelText("本次发放金额（元）");
    expect(amount).toHaveValue("10");
    fireEvent.change(amount, { target: { value: "0.29" } });
    expect(await screen.findByText(/登记后本单剩余待发 ¥9.71/)).toBeVisible();
    expect(writes).toEqual([]);
  });

  it("切换发放记录才读取已公布员工的付款，保留作废流水，即使有效已发为零", async () => {
    const published = statement({
      status: "published",
      publishedAt: NOW,
      payments: [
        {
          id: 10,
          statementId: 1,
          method: "bank",
          amountCents: 12345,
          paidOn: TODAY,
          actorName: MANAGER.name,
          createdAt: NOW,
          note: "更正日期",
          voided: true,
          voidedAt: NOW,
        },
      ],
    });
    const a = {
      ...wage("employee-a", [published]),
      baseStatementId: published.id,
      lastPublishedTargetCents: 100000,
      publishedTotalCents: 100000,
      proposedDiffCents: 0,
      canConfirmOrRefresh: false,
    };
    const { reads, writes } = setup([a, ready("employee-b")]);
    await employeeButton("员工乙");
    expect(reads).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "发放记录" }));
    expect(await screen.findByText(/123\.45/)).toBeVisible();
    expect(screen.getAllByText(/已作废/).some((el) => el.tagName !== "OPTION")).toBe(true);
    expect(reads).toEqual([a.employeeId]);
    fireEvent.click(screen.getByRole("button", { name: "月度明细" }));
    expect(await employeeButton("员工乙")).toBeVisible();
    expect(writes).toEqual([]);
  });

  it("年度汇总按员工跨月累计应发，不提供确认、公布或登记操作", async () => {
    const a = ready("employee-a");
    const jan = { ...a, month: "2026-01", latestTotalCents: 2550, shiftCommissionCents: 2550 };
    const { reads, months, writes } = setup([a, ready("employee-b")], { history: { [jan.month]: [jan] } });
    await employeeButton("员工甲");
    fireEvent.click(screen.getByRole("button", { name: "年度汇总" }));
    expect(await employeeButton("员工甲")).toHaveAccessibleName(/1,025\.50/);
    expect(new Set(months).size).toBe(12);
    expect(screen.queryByRole("button", { name: /确认工资单|公布工资单|登记发放/ })).not.toBeInTheDocument();
    expect(reads).toEqual([]);
    expect(writes).toEqual([]);
  });
});

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertSafeM4Numbers, m4Api } from "@/api/m4";
import { ApiClientError, resetAllCsrfTokens, setSessionCsrfToken, setSessionUser } from "@/api/client";
import { moneyInput } from "@/features/pay/shared";
import { useM4Mutation } from "@/features/pay/useM4Mutation";
import { deferred, json, MANAGER, queryWrapper } from "@/test/m4Fixtures";

beforeEach(() => { setSessionUser(MANAGER); setSessionCsrfToken("test-csrf"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); resetAllCsrfTokens(); });
describe("M4 金额与提交安全", () => {
  it("十进制精确换分，支持负试算和安全整数边界", () => {
    expect(moneyInput("0.29")).toBe(29); expect(moneyInput("-1.13", true)).toBe(-113);
    expect(moneyInput("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);
    expect(moneyInput("90071992547409.92")).toBeNull(); expect(moneyInput("-1.00")).toBeNull();
    expect(() => assertSafeM4Numbers({ snapshot: { amountCents: Number.MAX_SAFE_INTEGER } })).not.toThrow();
    expect(() => assertSafeM4Numbers({ history: [{ amountCents: Number.MAX_SAFE_INTEGER + 1 }] })).toThrow(/安全整数/);
  });
  it("请求边界拒绝越界金额不发送，响应边界拒绝失真金额不展示", async () => {
    const fetch = vi.fn(async () => json({ role: "employee", items: [{ month: "2026-12", totalAmountCents: Number.MAX_SAFE_INTEGER + 1, lastPublishedAt: null }] }));
    vi.stubGlobal("fetch", fetch);
    await expect(m4Api.pay(1, { version: 1, amountCents: Number.MAX_SAFE_INTEGER + 1, paidOn: "2026-12-01", method: "bank", note: "", reason: "测试" }, "request-id-safe-123")).rejects.toThrow(/安全整数/);
    expect(fetch).not.toHaveBeenCalled(); await expect(m4Api.wages()).rejects.toThrow(/安全整数/);
  });
  it("500 重试保留同一 requestId、body 和版本，切对象后使用全新意图", async () => {
    const harness = queryWrapper(), seen: { id: string; body: unknown }[] = [];
    let attempts = 0;
    const { result, rerender } = renderHook(({ scope }) => useM4Mutation(scope), { initialProps: { scope: "a" }, wrapper: harness.wrapper });
    const original = { version: 7, amountCents: 29 };
    const first = async (id: string) => { seen.push({ id, body: original }); if (++attempts === 1) throw new ApiClientError({ status: 500, code: "INTERNAL_ERROR", message: "暂不可用" }); return true; };
    await act(async () => { await result.current.run(first, "成功"); });
    expect(result.current.retryable).toBe(true);
    await act(async () => { await result.current.run(async id => { seen.push({ id, body: { version: 8 } }); return true; }, "不应替换"); });
    expect(seen[1]).toEqual(seen[0]);
    rerender({ scope: "b" });
    await act(async () => { await result.current.run(async id => { seen.push({ id, body: { version: 1 } }); return true; }, "另一对象"); });
    expect(seen[2].id).not.toBe(seen[0].id); expect(seen[2].body).toEqual({ version: 1 });
  });
  it("A→B→A 后晚到提交成功不得更新新表单", async () => {
    const harness = queryWrapper(), pending = deferred<boolean>(), success = vi.fn();
    const { result, rerender } = renderHook(({ scope }) => useM4Mutation(scope), { initialProps: { scope: "a" }, wrapper: harness.wrapper });
    let task!: Promise<void>;
    act(() => { task = result.current.run(() => pending.promise, "成功", success); });
    rerender({ scope: "b" }); rerender({ scope: "a" });
    await act(async () => { pending.resolve(true); await task; });
    expect(success).not.toHaveBeenCalled(); await waitFor(() => expect(result.current.isSubmitting).toBe(false));
  });
});

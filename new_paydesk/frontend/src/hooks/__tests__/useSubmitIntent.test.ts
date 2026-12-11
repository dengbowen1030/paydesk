import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";

describe("useSubmitIntent 逻辑提交级幂等生命周期", () => {
  it("首次提交生成唯一 requestId 并锁定 isSubmitting，防并发重复点击", async () => {
    const { result } = renderHook(() => useSubmitIntent());

    expect(result.current.requestId).toBeNull();
    expect(result.current.isSubmitting).toBe(false);

    let resolveRequest!: (val: string) => void;
    const pendingPromise = new Promise<string>((resolve) => {
      resolveRequest = resolve;
    });

    let capturedId = "";
    let submitPromise!: Promise<string>;

    act(() => {
      submitPromise = result.current.execute(async (reqId) => {
        capturedId = reqId;
        return pendingPromise;
      });
    });

    expect(capturedId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(result.current.isSubmitting).toBe(true);
    expect(result.current.requestId).toBe(capturedId);

    // 提交进行中重复点击应立即拦截
    await expect(
      result.current.execute(async () => "duplicate")
    ).rejects.toThrow("SUBMIT_ALREADY_IN_FLIGHT");

    // 提交进行中调用 resetIntent 不应破坏当前锁定的意图
    act(() => {
      result.current.resetIntent();
    });
    expect(result.current.requestId).toBe(capturedId);

    await act(async () => {
      resolveRequest("ok");
      await submitPromise;
    });

    // 2xx 成功后自动清空旧 requestId 并解锁
    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.requestId).toBeNull();
  });

  it("网络异常或 5xx 失败后点击重试，严格复用同一个 requestId", async () => {
    const { result } = renderHook(() => useSubmitIntent());

    const seenIds: string[] = [];

    // 第一次：模拟断网失败
    await act(async () => {
      await expect(
        result.current.execute(async (reqId) => {
          seenIds.push(reqId);
          throw new TypeError("Failed to fetch");
        })
      ).rejects.toThrow("Failed to fetch");
    });

    expect(result.current.isSubmitting).toBe(false);
    expect(result.current.requestId).toBe(seenIds[0]);

    // 第二次：模拟 502 网关超时失败，仍复用原 requestId
    await act(async () => {
      await expect(
        result.current.execute(async (reqId) => {
          seenIds.push(reqId);
          const err = Object.assign(new Error("Bad Gateway"), { status: 502 });
          throw err;
        })
      ).rejects.toThrow("Bad Gateway");
    });

    expect(seenIds[1]).toBe(seenIds[0]);
    expect(result.current.requestId).toBe(seenIds[0]);

    // 第三次：重试成功（2xx），复用同一个 requestId，成功后销毁
    await act(async () => {
      const res = await result.current.execute(async (reqId) => {
        seenIds.push(reqId);
        return "success";
      });
      expect(res).toBe("success");
    });

    expect(seenIds[2]).toBe(seenIds[0]);
    expect(result.current.requestId).toBeNull();

    // 第四次：全新逻辑提交应生成新 requestId
    await act(async () => {
      await result.current.execute(async (reqId) => {
        seenIds.push(reqId);
        return "next-submit";
      });
    });

    expect(seenIds[3]).not.toBe(seenIds[0]);
  });

  it("4xx 明确业务拒绝后修改表单调用 resetIntent() 销毁旧编号并生成新编号", async () => {
    const { result } = renderHook(() => useSubmitIntent());

    let firstId = "";
    await act(async () => {
      await expect(
        result.current.execute(async (reqId) => {
          firstId = reqId;
          throw Object.assign(new Error("Conflict"), { status: 409 });
        })
      ).rejects.toThrow("Conflict");
    });

    expect(result.current.requestId).toBe(firstId);

    // 用户重新编辑表单字段，触发 resetIntent()
    act(() => {
      result.current.resetIntent();
    });

    expect(result.current.requestId).toBeNull();

    let secondId = "";
    await act(async () => {
      await result.current.execute(async (reqId) => {
        secondId = reqId;
        return "ok";
      });
    });

    expect(secondId).not.toBe(firstId);
  });

  it("当 requestId 与 isSubmitting 未变化时，跨重渲染及空置 resetIntent 调用保持返回对象引用稳定", () => {
    const { result, rerender } = renderHook(() => useSubmitIntent());
    const initialRef = result.current;

    rerender();
    expect(result.current).toBe(initialRef);

    act(() => {
      result.current.resetIntent();
    });
    expect(result.current).toBe(initialRef);
  });
});

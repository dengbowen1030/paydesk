import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionUser } from "@/api/client";
import { m4Api } from "@/api/m4";
import { MANAGER, queryWrapper, review, TODAY } from "@/test/m4Fixtures";
import { reviewAmounts, useEmployerReviewsData } from "./useEmployerReviewsData";

const basic = {
  start: "", end: "", startShipped: "10", startTraded: "0", startExtra: "",
  endShipped: "15", endTraded: "0", endExtra: "", reason: "", version: 0, proofVersions: { start: 1, end: 1 },
};
const item = { id: "local", name: " 补差 ", amount: "＋.29" };
const mount = () => renderHook(() => useEmployerReviewsData({ date: TODAY, shiftId: "shift-a" }), queryWrapper());

beforeEach(() => setSessionUser(MANAGER));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  resetAllCsrfTokens();
});

it("按录入顺序保存各笔明细，独立额外金额只累计一次，正负和零精确到分", () => {
  const amounts = reviewAmounts({
    ...basic, startExtra: "-.3", startExtraItems: [item, { id: "2", name: "其他", amount: "0" }],
    endExtraItems: [{ id: "3", name: "折扣", amount: "−.01" }],
  });
  expect(amounts).toMatchObject({
    invalid: false, itemError: "", extraTotals: { start: -1, end: -1 }, diff: 500,
    values: { startExtraCents: -30, startCents: 999, endExtraCents: null, endCents: 1499 },
  });
  expect(amounts.values.startExtraItems).toEqual([{ name: "补差", amountCents: 29 }, { name: "其他", amountCents: 0 }]);
  expect(amounts.values.endExtraItems).toEqual([{ name: "折扣", amountCents: -1 }]);
});

it.each([
  ["   ", "1"], ["款".repeat(51), "1"], ["折扣", ""], ["折扣", "-"], ["折扣", ".001"], ["折扣", "90071992547409.92"],
])("下班新增第 2 笔为 %s / %s 时不允许忽略错误行或按零合计", (name, amount) => {
  const result = reviewAmounts({ ...basic, endExtraItems: [item, { id: "2", name, amount }] });
  expect(result).toMatchObject({
    invalid: true, extraTotals: { start: 0, end: null }, diff: null, values: { startCents: 1000, endCents: null },
  });
  expect(result.itemError).toContain("下班第 2 笔额外金额");
});

it("多笔额外金额溢出安全分值时不能继续合计", () => {
  expect(reviewAmounts({ ...basic, startExtra: "90071992547409.91", startExtraItems: [item] })).toMatchObject({
    invalid: true, extraTotals: { start: null, end: 0 }, diff: null, values: { startCents: null },
  });
});

it("明细本身超出安全分值时，即使独立额外金额可以抵消溢出也不允许提交", () => {
  const amounts = reviewAmounts({
    ...basic, startShipped: "0", startExtra: "-.01",
    startExtraItems: [
      { id: "1", name: "补差", amount: "90071992547409.91" },
      { id: "2", name: "零钱", amount: ".01" },
    ],
  });
  expect(amounts).toMatchObject({
    invalid: true, extraTotals: { start: null, end: 0 }, diff: null, values: { startCents: null },
  });
  expect(amounts.itemError).toContain("上班额外金额明细合计超出范围");
});

it("历史合计不与新明细叠加，未改动发货交易时删去新行可恢复历史合计", async () => {
  const data = review();
  Object.assign(data.shops[0], { startCents: 4200, endCents: 6000 });
  vi.spyOn(m4Api, "review").mockResolvedValue(data);
  const save = vi.spyOn(m4Api, "saveReview").mockResolvedValue(data);
  const { result } = mount();
  await waitFor(() => expect(result.current.drafts.a).toBeDefined());
  act(() => result.current.patch("a", { startExtraItems: [item] }));
  expect(reviewAmounts(result.current.drafts.a).diff).toBeNull();
  act(() => result.current.save("a", "confirm"));
  expect(save).not.toHaveBeenCalled();
  act(() => result.current.patch("a", { startExtraItems: [] }));
  expect(reviewAmounts(result.current.drafts.a).diff).toBe(1800);
  act(() => result.current.save("a", "confirm"));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][2]).not.toHaveProperty("startExtraItems");
  expect(save.mock.calls[0][2]).not.toHaveProperty("endExtraItems");
});

it("未完成行按班次和门店独立恢复并保留本地 id，图片更新后丢弃过期明细", async () => {
  const data = review();
  vi.spyOn(m4Api, "review").mockImplementation(async (shiftId) => shiftId === "shift-a" ? data : review(shiftId));
  const save = vi.spyOn(m4Api, "saveReview").mockResolvedValue(data);
  const first = mount();
  await waitFor(() => expect(first.result.current.drafts.a).toBeDefined());
  const incomplete = { id: "temporary", name: "优惠", amount: "" };
  act(() => {
    first.result.current.patch("a", { ...basic, startExtraItems: [incomplete] });
    first.result.current.patch("b", { endExtraItems: [item] });
  });
  act(() => first.result.current.save("a", "confirm"));
  expect(first.result.current.mutation.error).toContain("上班第 1 笔额外金额");
  expect(save).not.toHaveBeenCalled();
  act(() => first.result.current.setShiftId("other"));
  await waitFor(() => expect(first.result.current.detail.data?.shift.id).toBe("other"));
  expect(first.result.current.drafts.a.startExtraItems).toEqual([]);
  first.unmount();
  const second = mount();
  await waitFor(() => expect(second.result.current.drafts.a?.startExtraItems).toEqual([incomplete]));
  expect(second.result.current.drafts.b.endExtraItems).toEqual([item]);
  second.unmount();
  data.shops[0].currentProofVersions.start = 2;
  const third = mount();
  await waitFor(() => expect(third.result.current.drafts.a?.startExtraItems).toEqual([]));
  expect(third.result.current.drafts.b.endExtraItems).toEqual([item]);
});

it("兼容无明细字段的旧草稿，清空已保存的行需显式传空数组，重试仍使用原始金额和请求号", async () => {
  const data = review();
  data.shops[0].startExtraItems = [{ name: "原有补差", amountCents: -76 }];
  sessionStorage.setItem(JSON.stringify(["review-inputs", MANAGER.id, "shift-a", "a"]), JSON.stringify(basic));
  vi.spyOn(m4Api, "review").mockResolvedValue(data);
  const save = vi.spyOn(m4Api, "saveReview").mockRejectedValueOnce(new Error("超时"))
    .mockImplementation(async (_shift, _shop, body) => {
      data.shops[0] = { ...data.shops[0], ...body, status: "checked", version: 1 };
      return { ...data };
    });
  const { result } = mount();
  await waitFor(() => expect(result.current.drafts.a?.startExtraItems).toMatchObject([{ name: "原有补差", amount: "-0.76" }]));
  act(() => result.current.patch("a", { startExtraItems: [], endExtraItems: [item] }));
  act(() => result.current.save("a", "confirm"));
  await waitFor(() => expect(result.current.mutation.retryable).toBe(true));
  const body = save.mock.calls[0][2];
  expect(body).toMatchObject({ startCents: 1000, endCents: 1529, startExtraItems: [] });
  expect(body.endExtraItems).toEqual([{ name: "补差", amountCents: 29 }]);
  act(() => result.current.mutation.retry());
  await waitFor(() => expect(result.current.drafts.a.version).toBe(1));
  expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
  expect(result.current.drafts.a.endExtraItems).toMatchObject([{ name: "补差", amount: "0.29" }]);
  act(() => result.current.patch("a", { endExtraItems: [] }));
  expect(result.current.drafts.a.endExtraItems).toHaveLength(1);
});

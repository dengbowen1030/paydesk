import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetAllCsrfTokens, setSessionUser } from "@/api/client";
import { m4Api } from "@/api/m4";
import { formulas, MANAGER, payroll, queryWrapper, review, TODAY } from "@/test/m4Fixtures";
import { ReviewProofs } from "./ReviewProofs";
import { ReviewPreview } from "./ReviewPreview";
import { reviewAmounts, useEmployerReviewsData } from "./useEmployerReviewsData";

function Harness() {
  const d = useEmployerReviewsData({ date: TODAY, shiftId: "shift-a" });
  const shop = d.detail.data?.shops[0];
  if (!shop || !d.drafts[shop.shopId]) return null;
  return (
    <div className="rv">
      <ReviewProofs d={d} shop={shop} locked={false} />
      <ReviewPreview d={d} shop={shop} disabled={false}>
        <button type="button" data-do="confirm" onClick={() => d.save(shop.shopId, "confirm")}>
          确认通过
        </button>
      </ReviewPreview>
    </div>
  );
}

const field = (name: string) => screen.getByLabelText(name + "金额（元）");
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const mount = () => render(<Harness />, { wrapper: queryWrapper().wrapper });

beforeEach(() => {
  setSessionUser(MANAGER);
  const data = review();
  vi.spyOn(m4Api, "review").mockResolvedValue(data);
  vi.spyOn(m4Api, "saveReview").mockImplementation(async (_shift, _shop, body) => {
    data.shops[0] = { ...data.shops[0], ...body, status: "checked", version: 1 };
    return { ...data };
  });
  vi.spyOn(m4Api, "formulas").mockResolvedValue(formulas);
  vi.spyOn(m4Api, "payroll").mockResolvedValue(payroll());
  vi.spyOn(m4Api, "evaluate").mockResolvedValue({
    valid: true,
    roundingMode: "ROUND_HALF_UP",
    normalizedVariables: {},
    unroundedYuan: "332.10",
    amountCents: 33210,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.removeItem("paydesk.reviews.proofs");
  resetAllCsrfTokens();
});

it("三种布局共用正负额外金额，按六格顺序跳转，工资试算与确认使用同一差额", async () => {
  mount();
  expect(await screen.findByLabelText("上班额外金额（元）")).toHaveAttribute("placeholder", "请输入");
  fill("上班发货", "915.25");
  fill("上班交易", "16");
  fill("上班额外", "+10.00");
  expect(screen.getByText("¥941.25")).toBeVisible();
  click("大图录入");
  fireEvent.keyDown(field("上班交易"), { key: "Enter" });
  await waitFor(() => expect(field("上班额外")).toHaveFocus());
  fireEvent.keyDown(field("上班额外"), { key: "Enter" });
  await waitFor(() => expect(field("下班发货")).toHaveFocus());
  fill("下班发货", "1336.25");
  fill("下班交易", "113");
  fill("下班额外", "−5.00");
  fireEvent.keyDown(field("下班额外"), { key: "Enter" });
  expect(screen.getByRole("button", { name: "确认通过" })).toHaveFocus();
  click("表格速核");
  const table = within(screen.getByRole("table", { name: "上下班金额速核" }));
  expect(table.getByText("¥1,444.25")).toBeVisible();
  expect(table.getByText("-¥15.00")).toBeVisible();
  expect(table.getByText("¥503.00")).toBeVisible();
  await waitFor(() => expect(m4Api.evaluate).toHaveBeenCalledWith(
    expect.objectContaining({ variables: expect.objectContaining({ commuteCents: 50300 }) }),
  ));
  click("确认通过");
  await waitFor(() => expect(field("上班额外")).toHaveAttribute("readonly"));
  expect(field("上班额外")).toHaveValue("10");
  expect(field("下班额外")).toHaveValue("-5");
  expect(m4Api.saveReview).toHaveBeenCalledWith("shift-a", "a", expect.objectContaining({
    startExtraCents: 1000, endExtraCents: -500, startCents: 94125, endCents: 144425,
  }), expect.any(String));
});

it("空额外金额计零，负合计保留括号，格式错误时不按零计入或提交", async () => {
  mount();
  await screen.findByLabelText("上班额外金额（元）");
  fill("上班发货", "0");
  fill("上班交易", "0.01");
  fill("上班额外", "－.31");
  fill("下班发货", "2");
  fill("下班交易", "0");
  expect(screen.getByText("2.00 − (-0.30) =")).toBeVisible();
  click("表格速核");
  const table = within(screen.getByRole("table"));
  expect(table.getByText("¥0.31")).toBeVisible();
  expect(table.getByText("¥2.30")).toBeVisible();
  fill("下班额外", "1.005");
  expect(field("下班额外")).toHaveAttribute("aria-invalid", "true");
  expect(table.queryByText("¥2.30")).toBeNull();
  click("确认通过");
  expect(m4Api.saveReview).not.toHaveBeenCalled();
  fill("下班额外", "");
  fill("下班交易", "-1");
  expect(field("下班交易")).toHaveAttribute("aria-invalid", "true");
  fill("下班交易", "0");
  click("确认通过");
  await waitFor(() => expect(m4Api.saveReview).toHaveBeenCalledWith("shift-a", "a", expect.objectContaining({
    startExtraCents: -31, endExtraCents: null, startCents: -30, endCents: 200,
  }), expect.any(String)));
});

it("分侧追加、改名、删除额外明细，三种布局共享小计，通过后回显并锁定", async () => {
  mount();
  await screen.findByLabelText("上班额外金额（元）");
  fill("上班发货", "100");
  fill("上班交易", "20");
  fill("上班额外", "10");
  fill("下班发货", "250");
  fill("下班交易", "10");
  function add(side: string, index: number, name: string, amount: string) {
    click("添加" + side + "额外金额");
    const key = side + "额外金额第" + index + "项";
    fireEvent.change(screen.getByLabelText(key + "类型"), { target: { value: name } });
    fill(key, amount);
  }
  add("上班", 1, "运费补贴", "+12.30");
  add("上班", 2, "手续费", "-2.30");
  add("下班", 1, "返现", "+6.50");
  add("下班", 2, "重复", "1");
  click("删除下班额外金额第2项");
  expect(screen.getByText("¥140.00")).toBeVisible();
  expect(screen.getByText("¥266.50")).toBeVisible();
  click("大图录入");
  fireEvent.change(screen.getByLabelText("上班额外金额第2项类型"), { target: { value: "平台手续费" } });
  fireEvent.keyDown(field("上班额外"), { key: "Enter" });
  await waitFor(() => expect(screen.getByLabelText("上班额外金额第1项类型")).toHaveFocus());
  fireEvent.keyDown(field("上班额外金额第2项"), { key: "Enter" });
  await waitFor(() => expect(field("下班发货")).toHaveFocus());
  click("表格速核");
  const table = within(screen.getByRole("table"));
  expect(table.getByText("-¥13.50")).toBeVisible();
  expect(table.getByText("¥126.50")).toBeVisible();
  expect(table.getByLabelText("上班额外金额第2项类型")).toHaveValue("平台手续费");
  click("确认通过");
  await waitFor(() => expect(screen.queryByRole("button", {name: "添加上班额外金额"})).toBeNull());
  expect(m4Api.saveReview).toHaveBeenCalledWith("shift-a", "a", expect.objectContaining({
    startExtraCents: 1000, endExtraCents: null, startCents: 14000, endCents: 26650,
    startExtraItems: [{name: "运费补贴", amountCents: 1230}, {name: "平台手续费", amountCents: -230}],
    endExtraItems: [{name: "返现", amountCents: 650}],
  }), expect.any(String));
  expect(screen.getByText("平台手续费")).toBeVisible();
  expect(screen.getByText("返现")).toBeVisible();
  expect(screen.queryByText("重复")).toBeNull();
});

it("新增行信息未填全不能确认，删除后可恢复原合计", async () => {
  mount();
  await screen.findByLabelText("上班额外金额（元）");
  for (const name of ["上班发货", "上班交易", "下班发货", "下班交易"]) fill(name, "5");
  click("添加下班额外金额");
  fill("下班额外金额第1项", "-0.01");
  expect(screen.getByRole("alert")).toHaveTextContent("类型");
  click("确认通过");
  expect(m4Api.saveReview).not.toHaveBeenCalled();
  click("删除下班额外金额第1项");
  expect(screen.queryByRole("alert")).toBeNull();
  click("确认通过");
  await waitFor(() => expect(m4Api.saveReview).toHaveBeenCalledWith("shift-a", "a",
    expect.objectContaining({ startCents: 1000, endCents: 1000 }), expect.any(String)));
});

it("同一版本刷新时恢复额外金额草稿，更换图片后清空", async () => {
  const first = mount();
  await screen.findByLabelText("上班额外金额（元）");
  fill("上班额外", "＋0.01");
  fill("下班额外", "-42.50");
  first.unmount();
  const second = mount();
  expect(await screen.findByLabelText("上班额外金额（元）")).toHaveValue("＋0.01");
  expect(field("下班额外")).toHaveValue("-42.50");
  second.unmount();
  const updated = review();
  updated.shops[0].currentProofVersions.end = 2;
  vi.mocked(m4Api.review).mockResolvedValue(updated);
  mount();
  expect(await screen.findByLabelText("上班额外金额（元）")).toHaveValue("");
  expect(field("下班额外")).toHaveValue("");
});

it("保留历史合计，分项缺失时不叠加历史金额，超出安全整数范围的差额不可确认", () => {
  const draft = {
    start: "42", end: "60", startShipped: "", startTraded: "", startExtra: "",
    endShipped: "", endTraded: "", endExtra: "", reason: "", version: 0, proofVersions: {},
  };
  expect(reviewAmounts(draft).diff).toBe(1800);
  expect(reviewAmounts({ ...draft, startExtra: "12" }).diff).toBeNull();
  const overflow = reviewAmounts({ ...draft, startShipped: "0", startTraded: "0", startExtra: "-90071992547409.91" });
  expect(overflow).toMatchObject({ invalid: true, diff: null });
});

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { resetAllCsrfTokens } from "@/api/client";
import type { M4Schemas } from "@/api/m4";
import { commonRead, json, MANAGER, NOW, payroll, review } from "@/test/m4Fixtures";

type Entry = M4Schemas["ReviewBusinessItem"];
const { shift } = review();
const peer = { employeeId: "employee-b", employeeName: "员工乙" };
const previous = {
  ...shift, ...peer, id: "previous", date: "2026-12-02", slot: "overnight" as const,
  startsAt: "2026-12-02T23:00:00+08:00", endsAt: "2026-12-03T06:00:00+08:00",
};
const cost: Entry = {
  id: "original", version: 4, shopId: "a", shopName: "甲店", sourceShiftId: shift.id, sourceShift: shift,
  targetShiftId: shift.id, targetShift: shift, attributionMode: "recent", isAttributedToShift: true,
  submitterId: shift.employeeId, submitterName: shift.employeeName, type: "cost", typeLabel: "成本",
  formulaModule: "cost", amountCents: 1800, occurredAt: NOW, fileIds: ["original-image"], note: "租号成本",
  firstSubmittedAt: NOW, updatedAt: NOW, editExpiresAt: NOW, checkedStatus: "pending",
  canEdit: true, canWithdraw: false, history: [], reviewHistory: [],
};

function mount(entries: Entry[] = [], options: { loseFirstResponse?: boolean } = {}) {
  const uploads: FormData[] = [];
  const requestIds: (string | null)[] = [];
  const writes: { id: string; body: M4Schemas["SaveBusinessEntryRequest"] }[] = [];
  window.history.replaceState({}, "", "/employer/reviews");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { pathname: path } = new URL(String(input), "http://localhost");
    if (path === "/api/v1/setup/status") return json({ initialized: true, setupTokenRequired: false });
    if (path === "/api/v1/auth/me") return json({ user: MANAGER, csrfToken: "review-csrf" });
    if (path === "/api/v1/shifts/shift-a/review") return json({ ...review(), businessEntries: entries });
    if (path.endsWith("/payroll")) return json(payroll());
    if (path === "/api/v1/shifts/shift-a/business-targets") return json({
      date: shift.date, attributionAt: NOW, windowShifts: [], dateShifts: [],
      reviewShiftTargets: [shift, previous], salaryEmployeeTargets: [peer],
    });
    if (path === "/api/v1/business-entries/upload") {
      uploads.push(init.body as FormData);
      return json({ fileId: "upload-1", contentType: "image/png", sizeBytes: 8, contentHash: "a".repeat(64) });
    }
    if (path.startsWith("/api/v1/business-entries/") && init.method === "PUT") {
      const id = path.split("/").at(-1)!, body = JSON.parse(init.body as string);
      writes.push({ id, body });
      requestIds.push(new Headers(init.headers).get("X-Request-Id"));
      const salary = body.type === "salaryTransfer";
      const targetShift = body.targetShiftId === previous.id ? previous : shift;
      const entry = {
        ...cost, ...entries.find(row => row.id === id), ...body, id, version: body.version + 1,
        typeLabel: salary ? "换号调薪" : body.type === "refund" ? "退款" : "成本",
        formulaModule: body.type, salaryPeer: salary ? peer : null, checkedStatus: "pending",
        targetShift, targetShiftId: targetShift.id, isAttributedToShift: targetShift.id === shift.id,
      };
      entries = [entry, ...entries.filter(row => row.id !== id)];
      if (options.loseFirstResponse && writes.length === 1) throw new TypeError("Failed to fetch");
      return json({ entry });
    }
    const response = commonRead(path);
    if (response) return response;
    throw Error(`缺少 mock ${init.method ?? "GET"} ${path}`);
  });
  render(<App />);
  return { uploads, writes, requestIds };
}

afterEach(() => {
  cleanup();
  resetAllCsrfTokens();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/");
});

const button = (name: string) => screen.getByRole("button", { name });
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function open(name: "新建" | "编辑") {
  fireEvent.click(await screen.findByRole("button", { name }, { timeout: 4000 }));
  await screen.findByRole("dialog", { name: name + "分类业务" });
}
async function select(label: string, option: string | RegExp) {
  const picker = screen.getByRole("combobox", { name: label });
  await waitFor(() => expect(picker).toBeEnabled());
  fireEvent.keyDown(picker, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
async function upload() {
  const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "凭证.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText("选择业务截图"), { target: { files: [file] } });
  await screen.findByRole("button", { name: "放大截图 1" });
}
async function save(name: string) {
  await waitFor(() => expect(button(name)).toBeEnabled());
  fireEvent.click(button(name));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

describe("店长核对 · 分类业务", () => {
  it("待审行在退回和通过之间编辑原单，改归属后保留未保存的凭证金额", async () => {
    const { writes, uploads } = mount([cost]);
    const edit = await screen.findByRole("button", { name: "编辑" }, { timeout: 4000 });
    const actions = within(edit.parentElement!).getAllByRole("button");
    expect(actions.map(item => item.textContent)).toEqual(["退回", "编辑", "通过"]);
    fill("下班额外金额（元）", "10.29");
    await open("编辑");
    expect(Number((screen.getByLabelText("金额") as HTMLInputElement).value)).toBe(18);
    await select("计薪归属", /员工乙/);
    fill("金额", "23.40");
    fireEvent.click(button("保存修改"));
    expect(screen.getByText("请填写修改原因")).toBeVisible();
    fill("修改原因", "按凭证更正金额及归属");
    await save("保存修改");
    expect(uploads).toHaveLength(0);
    expect(writes).toMatchObject([{ id: cost.id, body: {
      version: 4, sourceShiftId: shift.id, shopId: "a", type: "cost", amountCents: 2340,
      attributionMode: "manual", targetShiftId: previous.id, fileIds: cost.fileIds, reason: "按凭证更正金额及归属",
    } }]);
    expect(writes[0].body).not.toHaveProperty("reviewOnBehalfOfEmployeeId");
    expect(await screen.findByText(/不计入本班/)).toBeVisible();
    expect(screen.getByLabelText("下班额外金额（元）")).toHaveValue("10.29");
  });

  it("空状态可补录，金额、截图、原因均必填，新建后等待单独核对", async () => {
    const { uploads, writes } = mount();
    expect(await screen.findByText("本班未提交分类业务", {}, { timeout: 4000 })).toBeVisible();
    await open("新建");
    fill("金额", "17.25");
    fill("代录原因", "核实退款遗漏");
    fireEvent.click(button("新建业务"));
    expect(await screen.findByText("请添加至少一张业务截图")).toBeVisible();
    fill("金额", "0");
    await upload();
    fireEvent.click(button("新建业务"));
    expect(screen.getByText(/请填写大于 0 的金额/)).toBeVisible();
    fill("金额", "17.25");
    fill("代录原因", "  ");
    fireEvent.click(button("新建业务"));
    expect(screen.getByText("请填写代录原因")).toBeVisible();
    expect(writes).toHaveLength(0);
    fill("代录原因", "核实退款遗漏");
    await save("新建业务");
    expect(uploads[0].get("reviewOnBehalfOfEmployeeId")).toBeNull();
    expect(uploads[0].get("isAfterShiftSupplement")).toBeNull();
    expect(uploads[0].get("sourceShiftId")).toBe(shift.id);
    expect(uploads[0].get("shopId")).toBe("a");
    expect(writes).toMatchObject([{ id: uploads[0].get("entryId"), body: {
      reviewOnBehalfOfEmployeeId: shift.employeeId, version: 0, type: "refund", sourceShiftId: shift.id,
      shopId: "a", targetShiftId: shift.id, attributionMode: "manual", amountCents: 1725,
      fileIds: ["upload-1"], reason: "核实退款遗漏",
    } }]);
    expect(await screen.findByText(/店长补录/)).toBeVisible();
    expect(writes[0].body).not.toHaveProperty("isAfterShiftSupplement");
    expect(screen.getByText("1 笔业务待审")).toBeVisible();
    expect(button("通过")).toBeEnabled();
  });

  it("补录调薪必须选对方，按本班员工的增减方向整笔待核", async () => {
    const { writes } = mount();
    await open("新建");
    await select("业务类型", "换号调薪");
    fill("金额", "24.01");
    fill("代录原因", "换号记录漏交");
    await upload();
    fireEvent.click(button("员工甲减，对方加"));
    fireEvent.click(button("新建业务"));
    expect(screen.getByText("请选择对方员工")).toBeVisible();
    expect(writes).toHaveLength(0);
    await select("对方员工", "员工乙");
    await save("新建业务");
    expect(writes).toMatchObject([{ body: {
      type: "salaryTransfer", salaryDirection: "senderMinus", attributionMode: "employee",
      targetEmployeeId: peer.employeeId, reviewOnBehalfOfEmployeeId: shift.employeeId, amountCents: 2401,
    } }]);
    expect(writes[0].body).not.toHaveProperty("targetShiftId");
    const approve = await screen.findByRole("button", { name: "整笔通过" });
    expect(approve.closest("article")).toHaveTextContent(/员工甲.*[-−]¥24.01.*员工乙.*\+¥24.01/);
  });

  it("已核对、退回和无权编辑的记录不开放修改，放弃填写不写入", async () => {
    const { writes } = mount([
      { ...cost, checkedStatus: "confirmed" },
      { ...cost, id: "returned", rejectionReason: "请核实金额" },
      { ...cost, id: "locked", canEdit: false },
    ]);
    expect(await screen.findByRole("button", { name: "编辑" }, { timeout: 4000 })).toBeDisabled();
    await open("新建");
    fill("金额", "13.00");
    fireEvent.click(button("取消"));
    fireEvent.click(await screen.findByRole("button", { name: "放弃填写" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(writes).toHaveLength(0);
  });

  it("首笔补录结果未知时锁定表单，重试复用原请求和截图，只显示一条待审业务", async () => {
    const { writes, uploads, requestIds } = mount([], { loseFirstResponse: true });
    await open("新建");
    fill("金额", "15.26");
    fill("代录原因", "补录退款差额");
    await upload();
    fireEvent.click(button("新建业务"));
    await screen.findByRole("button", { name: "重试保存" });
    expect(screen.getByLabelText("金额")).toBeDisabled();
    expect(button("删除截图 1")).toBeDisabled();
    await save("重试保存");
    expect(uploads).toHaveLength(1);
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual(writes[0]);
    expect(requestIds[0]).toBeTruthy();
    expect(requestIds[1]).toBe(requestIds[0]);
    expect(await screen.findByText("1 笔业务待审")).toBeVisible();
    expect(screen.getAllByRole("button", { name: "通过" })).toHaveLength(1);
  });
});

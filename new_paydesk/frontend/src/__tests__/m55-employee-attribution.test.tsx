import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { m3Api } from "@/api/m3";
import type { BusinessEntryItem, BusinessEmployeeTarget, BusinessTargetsResponse } from "@/api/types";
import { EmployeeBusinessComposer, EmployeeBusinessForm } from "@/components/handoff/EmployeeBusinessComposer";
import { useBusinessEntryEditor, type ShiftContextSummary } from "@/features/handoff/useBusinessEntryEditor";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "self", role: "employee" } }) }));
const NOW = Date.parse("2026-12-06T14:00:00+08:00");
const SOURCE: ShiftContextSummary = { id: "source", employeeId: "self", employeeName: "小禾", date: "2026-12-06", slot: "afternoon", shopIds: ["A"], shopNames: ["云杉"] };
const OTHER: BusinessEmployeeTarget = { employeeId: "other", employeeName: "小青", targetShiftId: "morning" };
let targets: BusinessEmployeeTarget[];
let salaryTargets: NonNullable<BusinessTargetsResponse["salaryEmployeeTargets"]>;
const unscheduled = { employeeId: "without-shift", employeeName: "无排班同事" };

function Harness({ existing }: { existing?: BusinessEntryItem }) {
  const editor = useBusinessEntryEditor({ nowMs: NOW, employeeFlow: true });
  const initialized = React.useRef(false);
  React.useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (existing) editor.openEdit(existing);
    else editor.openCreate(SOURCE, "A");
  }, [editor, existing]);
  return <EmployeeBusinessForm checkedIn={!existing} editor={editor} onPreview={vi.fn()} />;
}

function mount(existing?: BusinessEntryItem) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={queryClient}><Harness existing={existing} /></QueryClientProvider>);
  return queryClient;
}

async function selectEmployee(name: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "计薪员工" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name }));
}

async function fillDraft() {
  fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "23.45" } });
  fireEvent.paste(screen.getByLabelText("业务备注"), { clipboardData: { files: [new File(["image"], "paste.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByRole("button", { name: "提交记录" })).not.toBeDisabled());
}

beforeEach(() => {
  targets = [OTHER];
  salaryTargets = [unscheduled];
  vi.spyOn(m3Api, "getBusinessTargets").mockImplementation(async () => ({
    date: SOURCE.date, attributionAt: new Date(NOW).toISOString(), windowShifts: [], dateShifts: [],
    recentEmployeeTargets: targets, salaryEmployeeTargets: salaryTargets,
  }));
  vi.spyOn(m3Api, "uploadBusinessImage").mockResolvedValue({ fileId: "image" } as Awaited<ReturnType<typeof m3Api.uploadBusinessImage>>);
  vi.spyOn(m3Api, "saveBusinessEntry").mockResolvedValue({ entry: {} as BusinessEntryItem });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("当班业务录入", () => {
  it("未打卡可准备草稿，不能绕过按钮提交，打卡后 Ctrl + Enter 提交，下班只显示补充入口", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const onLockChange = vi.fn();
    const onPreview = vi.fn();
    const composer = (checkedIn: boolean, checkedOut = false) => (
      <QueryClientProvider client={queryClient}>
        <EmployeeBusinessComposer
          shift={SOURCE} shopId="A" nowMs={NOW} checkedIn={checkedIn} checkedOut={checkedOut}
          onLockChange={onLockChange} onPreview={onPreview}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(composer(false));
    const note = await screen.findByLabelText("业务备注");
    expect(screen.queryByRole("button", { name: "下班补充" })).not.toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "提交记录" });
    const add = screen.getByRole("button", { name: "添加截图" });
    expect(submit).not.toHaveTextContent("提交记录");
    expect(add).not.toHaveTextContent("添加截图");
    const file = new File(["image"], "a.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("上传业务截图"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "放大业务截图1" }));
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ title: "业务截图1" }));
    expect(onLockChange).toHaveBeenCalledWith("source:A", true);
    fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "20.01" } });
    fireEvent.change(note, { target: { value: "请核对" } });
    expect(screen.getByText("请先在本店上班打卡")).toBeVisible();
    expect(submit).toBeDisabled();
    fireEvent.submit(note.closest("form")!);
    fireEvent.keyDown(note, { key: "Enter", ctrlKey: true });
    expect(m3Api.saveBusinessEntry).not.toHaveBeenCalled();

    rerender(composer(true));
    expect(submit).toBeEnabled();
    expect(note).toHaveValue("请核对");
    expect(fireEvent.keyDown(note, { key: "Enter" })).toBe(true);
    fireEvent.keyDown(note, { key: "Enter", ctrlKey: true, isComposing: true });
    fireEvent.keyDown(note, { key: "Enter", ctrlKey: true, repeat: true });
    expect(m3Api.saveBusinessEntry).not.toHaveBeenCalled();
    fireEvent.keyDown(note, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledOnce());
    expect(vi.mocked(m3Api.saveBusinessEntry).mock.calls[0][1]).toMatchObject({
      shopId: "A", sourceShiftId: SOURCE.id, targetShiftId: SOURCE.id,
      amountCents: 2001, fileIds: ["image"], note: "请核对",
    });
    await waitFor(() => expect(note).toHaveValue(""));
    rerender(composer(true, true));
    expect(screen.queryByRole("button", { name: "提交记录" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下班补充" })).toBeVisible();
  });

  it("拖入多张截图后可移除，非法金额禁止提交，网络错误重试保持原记录和请求编号", async () => {
    mount();
    vi.mocked(m3Api.uploadBusinessImage).mockResolvedValueOnce({ fileId: "first" } as Awaited<ReturnType<typeof m3Api.uploadBusinessImage>>);
    const note = await screen.findByLabelText("业务备注");
    const files = ["a.png", "b.png"].map((name) => new File(["image"], name, { type: "image/png" }));
    fireEvent.drop(note, { dataTransfer: { files } });
    await screen.findByRole("button", { name: "移除业务截图2" });
    fireEvent.click(screen.getByRole("button", { name: "移除业务截图1" }));
    const amount = screen.getByLabelText("金额（元）");
    const submit = screen.getByRole("button", { name: "提交记录" });
    for (const value of ["0", "-1", "12.345", "1000000000"]) {
      fireEvent.change(amount, { target: { value } });
      expect(submit).toBeDisabled();
      fireEvent.submit(note.closest("form")!);
    }
    expect(m3Api.saveBusinessEntry).not.toHaveBeenCalled();
    vi.mocked(m3Api.saveBusinessEntry).mockRejectedValueOnce(new Error("连接中断"));
    fireEvent.change(amount, { target: { value: "0.01" } });
    fireEvent.click(submit);
    const retry = await screen.findByRole("button", { name: "重试提交记录" });
    expect(amount).toBeDisabled();
    expect(screen.getByRole("button", { name: "添加截图" })).toBeDisabled();
    fireEvent.click(retry);
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(m3Api.saveBusinessEntry).mock.calls;
    expect(first[1]).toMatchObject({ amountCents: 1, fileIds: ["image"] });
    expect(second).toEqual(first);
  });
});

describe("工作台计薪员工下拉", () => {
  it("默认本人，姓名直接选择且保存真实目标班次，移除日期弹窗与更改按钮", async () => {
    mount();
    const picker = await screen.findByRole("combobox", { name: "计薪员工" });
    expect(picker).toHaveTextContent("小禾");
    expect(screen.queryByRole("button", { name: "更改" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("归属日期")).not.toBeInTheDocument();
    await selectEmployee("小青");
    await fillDraft();
    fireEvent.click(screen.getByRole("button", { name: "提交记录" }));
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledOnce());
    expect(vi.mocked(m3Api.saveBusinessEntry).mock.calls[0][1]).toMatchObject({ sourceShiftId: SOURCE.id, targetShiftId: OTHER.targetShiftId, targetEmployeeId: OTHER.employeeId, attributionMode: "recent", amountCents: 2345 });
  });

  it("普通业务同事的班次变化后须主动重选，保留金额和截图", async () => {
    const client = mount();
    await selectEmployee(OTHER.employeeName);
    await fillDraft();
    const send = screen.getByRole("button", { name: "提交记录" });
    targets = [{ ...OTHER, targetShiftId: "replacement" }];
    await act(async () => { await client.invalidateQueries({ queryKey: ["handoff", "business-targets"] }); });
    expect(await screen.findByText("同事的班次已变更，请重新选择员工")).toBeInTheDocument();
    expect(send).toBeDisabled();
    await selectEmployee(OTHER.employeeName);
    fireEvent.click(send);
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledOnce());
    expect(vi.mocked(m3Api.saveBusinessEntry).mock.calls[0][1]).toMatchObject({
      targetEmployeeId: OTHER.employeeId, targetShiftId: "replacement", type: "refund",
      amountCents: 2345, fileIds: ["image"], attributionMode: "recent",
    });
  });

  it("调薪可预选无排班员工，打卡后发送，网络重试不因员工或排班列表刷新而改写", async () => {
    targets = [];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const lock = vi.fn();
    const work = (checkedIn: boolean) => (
      <QueryClientProvider client={client}>
        <EmployeeBusinessComposer shift={SOURCE} shopId="A" nowMs={NOW} checkedIn={checkedIn}
          onLockChange={lock} onPreview={vi.fn()} />
      </QueryClientProvider>
    );
    const { rerender } = render(work(false));
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "业务类型" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "换号调薪" }));
    const picker = screen.getByRole("combobox", { name: "对方员工" });
    await waitFor(() => expect(picker).toBeEnabled());
    fireEvent.keyDown(picker, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: unscheduled.employeeName }));
    fireEvent.change(screen.getByLabelText("金额（元）"), { target: { value: "13" } });
    fireEvent.change(screen.getByLabelText("上传业务截图"), {
      target: { files: [new File(["image"], "transfer.png", { type: "image/png" })] },
    });
    const send = screen.getByRole("button", { name: "发送" });
    expect(await screen.findByText("请先在本店上班打卡")).toBeVisible();
    expect(send).toBeDisabled();
    rerender(work(true));
    targets = [OTHER];
    await act(async () => { await client.invalidateQueries({ queryKey: ["handoff", "business-targets"] }); });
    await waitFor(() => expect(send).toBeEnabled());
    expect(picker).toHaveTextContent(unscheduled.employeeName);
    vi.mocked(m3Api.saveBusinessEntry).mockRejectedValueOnce(new Error("连接中断"));
    fireEvent.click(send);
    const retry = await screen.findByRole("button", { name: "重试提交记录" });
    salaryTargets = [];
    await act(async () => { await client.invalidateQueries({ queryKey: ["handoff", "business-targets"] }); });
    expect(picker).toBeDisabled();
    fireEvent.click(retry);
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(m3Api.saveBusinessEntry).mock.calls;
    expect(first[1]).toMatchObject({
      targetEmployeeId: unscheduled.employeeId, attributionMode: "employee", type: "salaryTransfer",
      amountCents: 1300, fileIds: ["image"],
    });
    expect(first[1]).not.toHaveProperty("targetShiftId");
    expect(second).toEqual(first);
  });

  it("调薪员工列表刷新后不自动替换已失效的对方，普通业务的近期名单不混入", async () => {
    const client = mount();
    fireEvent.keyDown(await screen.findByRole("combobox", { name: "业务类型" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "换号调薪" }));
    const picker = screen.getByRole("combobox", { name: "对方员工" });
    await waitFor(() => expect(picker).toBeEnabled());
    fireEvent.keyDown(picker, { key: "Enter" });
    expect(screen.queryByRole("option", { name: OTHER.employeeName })).toBeNull();
    fireEvent.click(await screen.findByRole("option", { name: unscheduled.employeeName }));
    salaryTargets = [{ employeeId: "another", employeeName: "另一位" }];
    await act(async () => { await client.invalidateQueries({ queryKey: ["handoff", "business-targets"] }); });
    expect(await screen.findByText("对方员工已不可选，请重新选择")).toBeVisible();
    expect(screen.getByRole("button", { name: "发送" })).toBeDisabled();
    expect(picker).not.toHaveTextContent("另一位");
    expect(m3Api.saveBusinessEntry).not.toHaveBeenCalled();
  });

  it("候选刷新不偷偷换人，过窗的新草稿阻止保存，重新选本人后可提交", async () => {
    const queryClient = mount();
    await selectEmployee("小青");
    await fillDraft();
    targets = [{ employeeId: "new", employeeName: "小林", targetShiftId: "new-morning" }];
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["handoff", "business-targets"] }); });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "计薪员工" }), { key: "Enter" });
    expect(await screen.findByRole("option", { name: "小林" })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.getByRole("combobox", { name: "计薪员工" })).toHaveTextContent("小青");
    fireEvent.click(screen.getByRole("button", { name: "提交记录" }));
    expect(await screen.findByText("员工列表已变化或尚未加载，请刷新后重新选择计薪员工")).toBeInTheDocument();
    expect(m3Api.saveBusinessEntry).not.toHaveBeenCalled();
    await selectEmployee("小禾");
    fireEvent.click(screen.getByRole("button", { name: "提交记录" }));
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledOnce());
    expect(vi.mocked(m3Api.saveBusinessEntry).mock.calls[0][1].targetShiftId).toBe(SOURCE.id);
  });

  it("修改旧记录仅补说明仍保留窗口外原员工、原班次与首次发生时间", async () => {
    targets = [];
    const existing = { id: "old-business-entry", canEdit: true, submitterId: "self", sourceShift: SOURCE, sourceShiftId: SOURCE.id,
      targetShift: { ...SOURCE, id: "historical", employeeId: "old", employeeName: "小夏" }, targetShiftId: "historical",
      shopId: "A", shopName: "云杉", amountCents: 2500, occurredAt: "2026-12-06T13:05:00+08:00", editExpiresAt: "2026-12-07T13:05:00+08:00",
      attributionMode: "manual", type: "afterSales", fileIds: ["old-file"], note: "", version: 1 } as BusinessEntryItem;
    const queryClient = mount(existing);
    expect(await screen.findByRole("combobox", { name: "计薪员工" })).toHaveTextContent("小夏");
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ["handoff"] }); });
    fireEvent.change(screen.getByLabelText("业务备注"), { target: { value: "补充售后说明" } });
    fireEvent.change(screen.getByLabelText("修改原因"), { target: { value: "补备注" } });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => expect(m3Api.saveBusinessEntry).toHaveBeenCalledOnce());
    expect(vi.mocked(m3Api.saveBusinessEntry).mock.calls[0][1]).toMatchObject({ targetShiftId: "historical", targetEmployeeId: "old", occurredAt: existing.occurredAt, note: "补充售后说明", version: 1 });
  });
});

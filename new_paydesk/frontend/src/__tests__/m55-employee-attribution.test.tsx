import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { m3Api } from "@/api/m3";
import type { BusinessEntryItem, BusinessEmployeeTarget, BusinessTargetsResponse } from "@/api/types";
import { EmployeeBusinessForm } from "@/components/handoff/EmployeeBusinessComposer";
import { useBusinessEntryEditor, type ShiftContextSummary } from "@/features/handoff/useBusinessEntryEditor";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "self", role: "employee" } }) }));
const NOW = Date.parse("2026-12-06T14:00:00+08:00");
const SOURCE: ShiftContextSummary = { id: "source", employeeId: "self", employeeName: "小禾", date: "2026-12-06", slot: "afternoon", shopIds: ["A"], shopNames: ["云杉"] };
const OTHER: BusinessEmployeeTarget = { employeeId: "other", employeeName: "小青", targetShiftId: "morning" };
let targets: BusinessEmployeeTarget[];

function Harness({ existing }: { existing?: BusinessEntryItem }) {
  const editor = useBusinessEntryEditor({ nowMs: NOW, employeeFlow: true });
  const initialized = React.useRef(false);
  React.useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (existing) editor.openEdit(existing);
    else editor.openCreate(SOURCE, "A");
  }, [editor, existing]);
  return <EmployeeBusinessForm editor={editor} onPreview={vi.fn()} />;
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
  vi.spyOn(m3Api, "getBusinessTargets").mockImplementation(async () => ({ date: SOURCE.date, attributionAt: new Date(NOW).toISOString(), windowShifts: [], dateShifts: [], recentEmployeeTargets: targets }) as BusinessTargetsResponse);
  vi.spyOn(m3Api, "uploadBusinessImage").mockResolvedValue({ fileId: "image" } as Awaited<ReturnType<typeof m3Api.uploadBusinessImage>>);
  vi.spyOn(m3Api, "saveBusinessEntry").mockResolvedValue({ entry: {} as BusinessEntryItem });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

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
    const existing = { id: "old-business-entry", canEdit: true, sourceShift: SOURCE, sourceShiftId: SOURCE.id,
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

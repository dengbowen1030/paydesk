import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImageThumbnail, ImageUpload } from "@/components/handoff/HandoffDetails";
import { EmployeeProofDialog } from "@/components/handoff/EmployeeWorkDetails";

afterEach(cleanup);

describe("工作台截图输入框交互", () => {
  it("整框仅聚焦说明，粘贴/拖放首张为主图、后续为补图，纯文字及锁定状态不误上传", () => {
    const upload = vi.fn();
    const updateNote = vi.fn();
    const file = new File(["image"], "proof.png", { type: "image/png" });
    const data = (mainFileId = "", extraFileIds: string[] = [], locked = false) => ({
      currentPhaseShopCards: [{ shopId: "store", shopName: "门店", isEditable: true,
        draft: { mainFileId, extraFileIds, note: "", selectedForSave: !!mainFileId } }],
      activePhase: "start", activeShift: { date: "2026-12-06", slot: "afternoon" },
      isProofLocked: locked, uploadShopProofImage: upload, updateShopProofNote: updateNote,
    }) as unknown as Parameters<typeof EmployeeProofDialog>[0]["data"];
    const dialog = (value: ReturnType<typeof data>) => <EmployeeProofDialog data={value} shopId="store" open onOpenChange={vi.fn()} />;
    const { rerender } = render(dialog(data()));
    const area = screen.getByLabelText("门店凭证截图拖放区域");
    const note = screen.getByLabelText("门店凭证备注");
    expect(screen.getByRole("dialog").querySelector('input[type="file"]')).not.toBeInTheDocument();
    fireEvent.click(area);
    expect(note).toHaveFocus();
    fireEvent.keyDown(note, { key: "Enter" });
    expect(fireEvent.paste(note, { clipboardData: { files: [] } })).toBe(true);
    expect(upload).not.toHaveBeenCalled();
    fireEvent.change(note, { target: { value: "截图说明" } });
    expect(updateNote).toHaveBeenCalledWith("store", "截图说明");
    fireEvent.paste(note, { clipboardData: { files: [file] } });
    expect(upload).toHaveBeenLastCalledWith("store", "main", file);
    rerender(dialog(data("main")));
    fireEvent.drop(area, { dataTransfer: { files: [file] } });
    expect(upload).toHaveBeenLastCalledWith("store", "extra", file);
    rerender(dialog(data("main", ["a", "b", "c"])));
    fireEvent.paste(note, { clipboardData: { files: [file] } });
    expect(upload).toHaveBeenCalledTimes(2);
    rerender(dialog(data("", ["a", "b", "c"])));
    fireEvent.paste(note, { clipboardData: { files: [file] } });
    expect(upload).toHaveBeenLastCalledWith("store", "main", file);
    rerender(dialog(data("", [], true)));
    fireEvent.paste(area, { clipboardData: { files: [file] } });
    fireEvent.drop(area, { dataTransfer: { files: [file] } });
    expect(upload).toHaveBeenCalledTimes(3);
    expect(note).toBeDisabled();
  });

  it("店长等页面保留的共享上传入口可由键盘打开，原生input不重复触发", () => {
    render(<ImageUpload label="添加截图" onFile={vi.fn()} />);
    const area = screen.getByLabelText("添加截图拖放或粘贴区域");
    const input = screen.getByLabelText("添加截图") as HTMLInputElement;
    const click = vi.spyOn(input, "click").mockImplementation(() => {});
    fireEvent.keyDown(area, { key: "Enter" });
    fireEvent.keyDown(area, { key: " " });
    expect(click).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(click).toHaveBeenCalledTimes(2);
  });

  it("右上角移除只删除该图，不触发预览或外围选择；锁定后不能删除", () => {
    const onPreview = vi.fn();
    const onRemove = vi.fn();
    const onOuterClick = vi.fn();
    const thumbnail = (disabled = false) => <div onClick={onOuterClick}>
      <ImageThumbnail fileId="proof-1" kind="proof" title="补充图1" removeAppearance="corner"
        disabled={disabled} onPreview={onPreview} onRemove={onRemove} />
    </div>;
    const { rerender } = render(thumbnail());
    fireEvent.click(screen.getByRole("button", { name: "移除补充图1" }));
    expect(onRemove).toHaveBeenCalledOnce();
    expect(onPreview).not.toHaveBeenCalled();
    expect(onOuterClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "放大补充图1" }));
    expect(onPreview).toHaveBeenCalledOnce();
    rerender(thumbnail(true));
    fireEvent.click(screen.getByRole("button", { name: "移除补充图1" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });
});

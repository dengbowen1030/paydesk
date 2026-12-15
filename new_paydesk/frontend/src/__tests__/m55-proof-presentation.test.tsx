import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImageThumbnail, ImageUpload } from "@/components/handoff/HandoffDetails";
import { EmployeeProofDialog } from "@/components/handoff/EmployeeWorkDetails";

afterEach(cleanup);

describe("工作台截图输入框交互", () => {
  it("凭证仅收截图，选图、粘贴和拖入共用主图与补充图规则，满额或锁定后不再上传", () => {
    const upload = vi.fn();
    const file = new File(["image"], "proof.png", { type: "image/png" });
    const text = new File(["note"], "note.txt", { type: "text/plain" });
    const data = (mainFileId = "", extraFileIds: string[] = [], locked = false) => ({
      currentPhaseShopCards: [{ shopId: "store", shopName: "门店", isEditable: true,
        draft: { mainFileId, extraFileIds, note: "", selectedForSave: !!mainFileId } }],
      activePhase: "start", activeShift: { date: "2026-12-06", slot: "afternoon" },
      isProofLocked: locked, uploadShopProofImage: upload,
    }) as unknown as Parameters<typeof EmployeeProofDialog>[0]["data"];
    const dialog = (value: ReturnType<typeof data>) => <EmployeeProofDialog data={value} shopId="store" open onOpenChange={vi.fn()} />;
    const { rerender } = render(dialog(data()));
    const area = () => screen.getByLabelText("凭证截图区域");
    const picker = () => screen.getByLabelText("选择凭证截图");
    const paste = (files: File[]) => fireEvent.paste(area(), { clipboardData: { files } });
    const drop = (files: File[]) => fireEvent.drop(area(), { dataTransfer: { files } });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(picker()).toHaveAttribute("type", "file");
    expect(picker()).toHaveAttribute("accept", expect.stringContaining("image/"));
    const choose = vi.spyOn(picker(), "click").mockImplementation(() => {});
    fireEvent.click(area());
    expect(area()).toHaveFocus();
    expect(choose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "添加凭证截图" }));
    expect(choose).toHaveBeenCalledTimes(1);
    choose.mockRestore();
    paste([]);
    drop([text]);
    expect(upload).not.toHaveBeenCalled();

    fireEvent.change(picker(), { target: { files: [file] } });
    expect(upload).toHaveBeenCalledWith("store", "main", file);
    rerender(dialog(data("main")));
    paste([file]);
    expect(upload).toHaveBeenLastCalledWith("store", "extra", file);
    rerender(dialog(data("main", ["a"])));
    drop([file]);
    expect(upload).toHaveBeenLastCalledWith("store", "extra", file);
    expect(upload).toHaveBeenCalledTimes(3);

    rerender(dialog(data("main", ["a", "b", "c"])));
    paste([file]);
    drop([file]);
    expect(upload).toHaveBeenCalledTimes(3);
    rerender(dialog(data("", ["a", "b", "c"])));
    paste([file]);
    expect(upload).toHaveBeenLastCalledWith("store", "main", file);

    rerender(dialog(data("", [], true)));
    expect(picker()).toBeDisabled();
    paste([file]);
    drop([file]);
    expect(upload).toHaveBeenCalledTimes(4);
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

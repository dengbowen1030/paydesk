import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { m1Api } from "@/api/m1";
import type { Role, UserPublic } from "@/api/types";
import { AccountPage } from "@/pages/shared/AccountPage";
import { existingPasswordSchema, passwordSchema } from "@/lib/validators";

const auth = vi.hoisted(() => ({
  user: {
    id: "password-test-user",
    name: "密码测试",
    role: "employee",
    status: "approved",
    version: 1,
    createdAt: "2026-12-06T08:00:00+08:00",
  } as UserPublic,
  setAuthenticatedUser: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  auth.setAuthenticatedUser.mockClear();
});

describe("统一的新密码长度规则", () => {
  it.each([
    [7, false],
    [8, true],
    [128, true],
    [129, false],
  ])("新密码 %i 位允许状态为 %s", (length, valid) => {
    expect(passwordSchema.safeParse("a".repeat(length)).success).toBe(valid);
  });

  it("新密码保留原文，现有密码输入仍允许短于8位", () => {
    expect(passwordSchema.parse(" aB12!? ")).toBe(" aB12!? ");
    expect(existingPasswordSchema.parse("old")).toBe("old");
  });

  it.each<Role>(["employee", "manager"])("%s 改密拒绝7位并提交8位新密码", async (role) => {
    auth.user = { ...auth.user, role };
    const changePassword = vi.spyOn(m1Api, "changePassword").mockResolvedValue({
      user: auth.user,
      csrfToken: "updated-token",
    });
    render(<AccountPage />);
    fireEvent.change(screen.getByLabelText("当前密码"), { target: { value: "old" } });
    fireEvent.change(screen.getByLabelText("新密码", { exact: true }), { target: { value: "Seven12" } });
    fireEvent.change(screen.getByLabelText("确认新密码"), { target: { value: "Seven12" } });
    fireEvent.click(screen.getByRole("button", { name: "保存新密码" }));
    expect((await screen.findAllByText("密码长度至少 8 位")).length).toBeGreaterThan(0);
    expect(changePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("新密码", { exact: true }), { target: { value: "Eight123" } });
    fireEvent.change(screen.getByLabelText("确认新密码"), { target: { value: "Eight123" } });
    fireEvent.click(screen.getByRole("button", { name: "保存新密码" }));
    await waitFor(() => expect(changePassword).toHaveBeenCalledWith({
      oldPassword: "old",
      newPassword: "Eight123",
      newPasswordConfirm: "Eight123",
    }, expect.any(String)));
    expect(auth.setAuthenticatedUser).toHaveBeenCalledWith(auth.user);
  });
});

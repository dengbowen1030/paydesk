import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { usePayDeskTheme } from "@/components/employee/PayDeskUI";
import "@/styles/auth-design.css";
export function AuthLayout({
  children,
  mode = "login",
  onLogout,
  busy,
}: {
  children: ReactNode;
  mode?: "login" | "register" | "status";
  onLogout?: () => void;
  busy?: boolean;
}) {
  usePayDeskTheme("auth");
  return (
    <div className="paydesk-theme pd-auth">
      <header className="pd-auth-header">
        <Link className="pd-brand" to="/">
          PayDesk
        </Link>
        <div className="pd-auth-switch">
          <span>
            {mode === "login"
              ? "还没有账号？"
              : mode === "register"
                ? "已有账号？"
                : "当前已登录"}
          </span>
          {mode === "status" ? (
            <button disabled={busy} onClick={onLogout}>
              退出登录
            </button>
          ) : (
            <Link to={mode === "login" ? "/register" : "/login"}>
              {mode === "login" ? "员工注册" : "登录系统"}
            </Link>
          )}
        </div>
      </header>
      <main className="pd-auth-main">
        <div className="pd-auth-content">{children}</div>
      </main>
      <footer className="pd-auth-footer">PayDesk · 让门店协作更简单</footer>
    </div>
  );
}
export function AuthAvailability() {
  const { setupStatus } = useAuth();
  return setupStatus?.initialized === false ? (
    <p className="pd-error" role="status">
      系统尚未开放使用，请联系管理员完成初始化。
    </p>
  ) : null;
}
export function FieldError({ message, id }: { message?: string; id?: string }) {
  return message ? (
    <p id={id} className="pd-field-error" role="alert">
      {message}
    </p>
  ) : null;
}

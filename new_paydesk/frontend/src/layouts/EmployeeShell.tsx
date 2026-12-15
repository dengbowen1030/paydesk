import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LogOut, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { DesignIcon, usePayDeskTheme } from "@/components/employee/PayDeskUI";
import "@/styles/employee-typography.css";
import "@/styles/employee-design.css";
const navigation = [
  { path: "/employee", label: "首页", icon: "f369a", exact: true },
  { path: "/employee/work", label: "当班工作台", icon: "67dc0" },
  { path: "/employee/schedules", label: "我的排班", icon: "70c75" },
  { path: "/employee/grab", label: "抢班中心", icon: "77b25" },
  { path: "/employee/chat", label: "分店群聊", icon: "6fd71", divider: true },
  { path: "/employee/wages", label: "我的工资", icon: "95e64" },
  { path: "/employee/account", label: "个人账号", icon: "ad881" },
];
export function EmployeeShell() {
  usePayDeskTheme("employee");
  const { user, logoutAndClear } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  if (!user) return null;
  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutAndClear();
      toast.success("已退出登录");
      navigate("/login", { replace: true });
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "退出登录失败，请重试",
        { description: "服务端会话尚未注销，请确认网络恢复后重新退出" },
      );
    } finally {
      setLoggingOut(false);
    }
  };
  return (
    <div
      className={`paydesk-theme pd-employee-shell ${collapsed ? "is-collapsed" : ""}`}
    >
      <aside className="pd-sidebar" aria-label="员工工作台导航">
        <div className="pd-sidebar-brand">
          <NavLink to="/employee" className="pd-brand">
            PayDesk
          </NavLink>
          <Button
            className="pd-sidebar-toggle"
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? "展开侧栏" : "收起侧栏"}
            aria-expanded={!collapsed}
          >
            <DesignIcon name={collapsed ? "0ac1e" : "78799"} />
          </Button>
        </div>
        <nav className="pd-sidebar-nav">
          {navigation.map((item) => (
            <div
              key={item.path}
              className={item.divider ? "pd-nav-separator" : undefined}
            >
              <NavLink
                to={item.path}
                end={item.exact}
                title={item.label}
                aria-label={item.label}
                className={({ isActive }) =>
                  `pd-nav-item ${isActive ? "is-active" : ""}`
                }
              >
                <DesignIcon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="pd-sidebar-bottom">
          <Button
            variant="ghost"
            className="pd-nav-item"
            title="退出登录"
            aria-label="退出登录"
            disabled={loggingOut}
            onClick={() => void logout()}
          >
            {loggingOut ? <Loader2 className="animate-spin" /> : <LogOut />}
            <span>{loggingOut ? "退出中…" : "退出登录"}</span>
          </Button>
        </div>
      </aside>
      <main id="employee-main" className="pd-employee-main">
        <Outlet context={{ logout, loggingOut }} />
      </main>
    </div>
  );
}

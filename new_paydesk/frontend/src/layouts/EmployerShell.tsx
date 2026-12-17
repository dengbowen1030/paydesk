import { Suspense, useLayoutEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { findEmployerNavItemByPath } from "@/config/navigation";
import { BackupAlerts } from "@/components/finance/BackupAlerts";
import { ManagerSidebar } from "@/components/employer/ManagerSidebar";
import { ManagerTools } from "@/components/employer/ManagerTools";
import { PageActionTarget } from "@/components/employer/PageActions";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/styles/employer-layout.css";

const fullGap = new Set([
  "首页",
  "排班管理",
  "调班记录",
  "群聊",
  "其他收支",
  "人员管理",
  "门店与班次",
  "旧账迁移",
  "备份与诊断",
  "企业微信",
  "发送记录",
  "审计日志",
  "个人账号",
]);

export function EmployerShell() {
  const { user, logoutAndClear } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [compact, setCompact] = useState(false);
  const [menu, setMenu] = useState(false);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const label = findEmployerNavItemByPath(location.pathname)?.label ?? "首页";
  useLayoutEffect(() => {
    document.body.dataset.paydeskTheme = "employer";
    return () => {
      if (document.body.dataset.paydeskTheme === "employer") delete document.body.dataset.paydeskTheme;
    };
  }, []);
  useLayoutEffect(() => {
    setMenu(false);
  }, [location.key]);
  const logout = async () => {
    try {
      await logoutAndClear();
      toast.success("已退出登录");
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "退出失败，请重试");
    }
  };
  if (!user) return null;
  const home = label === "首页";
  return (
    <TooltipProvider delayDuration={300}>
      <div className="pd-employer" data-page={label} data-compact={compact}>
        <aside className="pd-desktop-sidebar">
          <ManagerSidebar compact={compact} toggle={() => setCompact((v) => !v)} onLogout={logout} />
        </aside>
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetContent side="left" className="pd-mobile-sidebar">
            <SheetHeader className="sr-only">
              <SheetTitle>店长导航</SheetTitle>
              <SheetDescription>选择业务页面</SheetDescription>
            </SheetHeader>
            <ManagerSidebar onSelect={() => setMenu(false)} onLogout={logout} />
          </SheetContent>
        </Sheet>
        <main
          className="pd-manager-main"
          style={{ "--pd-gap": fullGap.has(label) ? "20px" : "16px" } as React.CSSProperties}
        >
          <header className="pd-manager-header">
            <button
              type="button"
              className="pd-menu-trigger"
              aria-label="打开导航"
              onClick={() => setMenu(true)}
            >
              <Menu size={22} />
            </button>
            {home ? (
              <h1 aria-label="老板总览首页">Welcome back！！！ Boss！</h1>
            ) : (
              <h1>{label}</h1>
            )}
            {!home && <div ref={setTarget} className="pd-page-actions" />}
            {label !== "排班管理" && <ManagerTools key={location.key} name={user.name} onLogout={logout} />}
          </header>
          <BackupAlerts />
          <PageActionTarget.Provider value={target}>
            <Suspense
              fallback={
                <p role="status" className="pd-muted">
                  正在加载{label}…
                </p>
              }
            >
              <Outlet />
            </Suspense>
          </PageActionTarget.Provider>
        </main>
      </div>
    </TooltipProvider>
  );
}

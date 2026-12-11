import * as React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  CalendarSearch,
  ChevronDown,
  Clock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuth } from "@/contexts/AuthContext";
import { useServerTime } from "@/hooks/useServerTime";
import {
  EMPLOYER_NAV_GROUPS,
  findEmployerNavItemByPath,
  type NavItemConfig,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import { BackupAlerts } from "@/components/finance/BackupAlerts";

export function EmployerShell() {
  const { user, logoutAndClear } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { calibrated, formattedTime } = useServerTime(true);

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  if (!user) return null;

  const activeItem = findEmployerNavItemByPath(location.pathname);
  const isOnSchedulesPage = location.pathname.startsWith("/employer/schedules");

  const handleLogout = async () => {
    try {
      await logoutAndClear();
      toast.success("已退出登录");
      navigate("/login", { replace: true });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "退出登录失败，服务端会话尚未注销，请重试",
        {
          description: "服务端会话尚未注销，请确认网络恢复后重新退出",
        }
      );
    }
  };

  const renderNavItem = (item: NavItemConfig, isDrawer = false) => {
    const Icon = item.icon;
    const showCompact = collapsed && !isDrawer;

    const linkNode = (
      <NavLink
        key={item.key}
        to={item.path}
        end={Boolean(item.exact)}
        className={({ isActive }) =>
          cn(
            "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
            isDrawer && "min-h-[44px]",
            showCompact && "justify-center px-0",
            isActive
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              className={cn(
                "h-4 w-4 shrink-0",
                isActive
                  ? "text-white"
                  : "text-slate-500 group-hover:text-slate-900"
              )}
            />
            {!showCompact && (
              <>
                <span className="flex-1 truncate">{item.label}</span>
                {!item.implemented && (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
                      isActive
                        ? "bg-slate-700 text-slate-200"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {item.milestone}
                  </span>
                )}
              </>
            )}
          </>
        )}
      </NavLink>
    );

    if (showCompact) {
      return (
        <Tooltip key={item.key} delayDuration={150}>
          <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
          <TooltipContent side="right" className="flex items-center gap-2">
            <span>{item.label}</span>
            {!item.implemented && (
              <span className="text-[10px] text-slate-300 tabular-nums">
                ({item.milestone})
              </span>
            )}
          </TooltipContent>
        </Tooltip>
      );
    }

    return linkNode;
  };

  return (
    <TooltipProvider>
      <div className="flex min-h-screen w-full max-w-full overflow-x-hidden bg-slate-50">
        {/* 电脑端左侧固定可折叠 5 大业务分组导航栏 (240px / 64px) */}
        <aside
          className={cn(
            "hidden lg:flex lg:flex-col lg:shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200",
            collapsed ? "lg:w-[64px]" : "lg:w-[240px]"
          )}
        >
          <div
            className={cn(
              "flex h-14 items-center border-b border-slate-200 px-3.5",
              collapsed ? "justify-center px-0" : "justify-between"
            )}
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="text-sm font-semibold leading-tight text-slate-900">
                    PayDesk
                  </div>
                  <div className="text-[11px] text-slate-500">
                    店长管理工作台
                  </div>
                </div>
              )}
            </div>
          </div>

          <ScrollArea className="flex-1 py-3">
            <nav className="space-y-4 px-2.5">
              {EMPLOYER_NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1">
                  {!collapsed && (
                    <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {group.title}
                    </div>
                  )}
                  {collapsed && (
                    <div className="mx-auto my-1.5 h-px w-6 bg-slate-200" />
                  )}
                  <div className="space-y-0.5">
                    {group.items.map((item) => renderNavItem(item, false))}
                  </div>
                </div>
              ))}
            </nav>
          </ScrollArea>

          <div className="border-t border-slate-200 p-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn(
                "w-full text-slate-600",
                collapsed ? "justify-center px-0" : "justify-start"
              )}
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4" />
                  <span>收起导航栏</span>
                </>
              )}
            </Button>
          </div>
        </aside>

        {/* 手机端左侧滑出菜单抽屉 (< 1024px) */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="left" className="flex w-[272px] flex-col p-0">
            <SheetHeader className="border-b border-slate-200 px-4 py-3.5 text-left">
              <SheetTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck className="h-4 w-4 text-slate-900" />
                PayDesk 店长管理导航
              </SheetTitle>
              <SheetDescription className="text-xs">
                5 大业务域全店统一管理
              </SheetDescription>
            </SheetHeader>
            <ScrollArea className="flex-1 py-3">
              <nav className="space-y-4 px-3 pb-6">
                {EMPLOYER_NAV_GROUPS.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {group.title}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map((item) => renderNavItem(item, true))}
                    </div>
                  </div>
                ))}
              </nav>
            </ScrollArea>
          </SheetContent>
        </Sheet>

        {/* 主体区域 */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* 顶部面包屑、手机快捷「实时查班」入口与服务端时间/账号栏 */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3.5 lg:px-6 backdrop-blur">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                className="lg:hidden min-h-[44px] min-w-[44px] shrink-0 px-0"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="打开导航菜单"
              >
                <Menu className="h-5 w-5" />
              </Button>

              <Breadcrumb className="truncate">
                <BreadcrumbList className="flex-nowrap">
                  {activeItem && (
                    <>
                      <BreadcrumbItem className="hidden sm:inline-flex">
                        <span className="text-slate-500">
                          {activeItem.groupTitle}
                        </span>
                      </BreadcrumbItem>
                      <BreadcrumbSeparator className="hidden sm:inline-flex" />
                    </>
                  )}
                  <BreadcrumbItem className="truncate">
                    <BreadcrumbPage className="truncate">
                      {activeItem?.label ?? "老板总览"}
                    </BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {/* 手机端一键直达「实时查班」快捷按钮 */}
              <Button
                type="button"
                variant={isOnSchedulesPage ? "secondary" : "default"}
                size="touch"
                className="lg:hidden gap-1.5 px-3 text-xs"
                onClick={() => navigate("/employer/schedules")}
              >
                <CalendarSearch className="h-4 w-4" />
                <span>实时查班</span>
              </Button>

              {/* 电脑端服务端北京时间 */}
              <div
                className="hidden md:flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600"
                title="服务端北京时间（Asia/Shanghai）"
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    calibrated ? "bg-emerald-500" : "bg-amber-400"
                  )}
                />
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span className="tabular-nums font-medium text-slate-700">
                  {formattedTime}
                </span>
                <Badge
                  variant="secondary"
                  className="px-1 py-0 text-[10px] font-normal"
                >
                  北京时间
                </Badge>
              </div>

              {/* 账号下拉菜单 */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[44px] lg:min-h-0 lg:h-9 gap-1.5 px-2.5 sm:px-3"
                  >
                    <StatusBadge
                      kind="role"
                      value={user.role}
                      className="hidden sm:inline-flex"
                    />
                    <span className="max-w-[88px] sm:max-w-[110px] truncate text-sm font-medium text-slate-900">
                      {user.name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900">
                      {user.name}
                    </div>
                    <div className="text-[11px] font-normal text-slate-500">
                      店长（全店共享最高管理权）
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="min-h-[40px]"
                    onSelect={() => navigate("/employer/account")}
                  >
                    <UserCog className="h-4 w-4" />
                    个人账号设置
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    destructive
                    className="min-h-[40px]"
                    onSelect={handleLogout}
                  >
                    <LogOut className="h-4 w-4" />
                    退出登录
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* 业务页面内容容器 */}
          <main className="flex-1 p-3.5 sm:p-6">
            <div className="mx-auto w-full max-w-7xl">
              <BackupAlerts />
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

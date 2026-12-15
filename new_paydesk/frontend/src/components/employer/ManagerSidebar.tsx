import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { EMPLOYER_NAV_GROUPS, type NavItemConfig } from "@/config/navigation";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const groups = EMPLOYER_NAV_GROUPS.map((group) => ({
  ...group,
  items: group.items.filter((item) => !["/employer", "/employer/account"].includes(item.path)),
}));
const icons: Record<string, string> = {
  operations: "CalendarDays",
  payroll: "Wallet",
  finance: "ChartNoAxesCombined",
  "master-data": "Users",
  "ops-history": "Database",
};

function Icon({ name }: { name: string }) {
  return <img src={`${import.meta.env.BASE_URL}figma/employer/${name}.svg`} width={20} height={20} alt="" />;
}

function SubMenu({ items, onSelect }: { items: NavItemConfig[]; onSelect: () => void }) {
  return (
    <div className="pd-subnav">
      {items.map((item) => (
        <NavLink key={item.path} to={item.path} onClick={onSelect}>
          {item.label}
        </NavLink>
      ))}
    </div>
  );
}

interface SidebarProps {
  compact?: boolean;
  toggle?: () => void;
  onLogout: () => void;
  onSelect?: () => void;
}

export function ManagerSidebar({ compact, toggle, onLogout, onSelect }: SidebarProps) {
  const { pathname } = useLocation();
  const current = groups.find((group) => group.items.some((i) => i.path === pathname))?.id;
  const [opened, setOpened] = useState(current);
  const [flyout, setFlyout] = useState<string>();
  useEffect(() => {
    setOpened(current);
    setFlyout(undefined);
  }, [pathname, current, compact]);
  function select() {
    setFlyout(undefined);
    onSelect?.();
  }
  return (
    <nav aria-label="店长导航" className="pd-manager-nav" data-compact={!!compact}>
      <div className="pd-nav-brand">
        {!compact && <span>PayDesk</span>}
        {toggle && (
          <button type="button" onClick={toggle} aria-label={compact ? "展开侧栏" : "收起侧栏"}>
            <Icon name={compact ? "PanelLeftOpen" : "PanelLeftClose"} />
          </button>
        )}
      </div>
      <div className="pd-nav-scroll">
        <NavLink to="/employer" end className="pd-nav-line" aria-label="首页" title="首页" onClick={select}>
          <Icon name="House" />
          {!compact && "首页"}
        </NavLink>
        {!compact && <div className="pd-nav-caption">全店管理</div>}
        {groups.map((g) => {
          const isOpen = opened === g.id;
          const children = <SubMenu items={g.items} onSelect={select} />;
          if (compact)
            return (
              <Popover
                key={g.id}
                open={flyout === g.id}
                onOpenChange={(next) => setFlyout(next ? g.id : undefined)}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="pd-nav-line"
                    aria-label={g.title}
                    data-current={current === g.id}
                    title={g.title}
                  >
                    <Icon name={icons[g.id]} />
                  </button>
                </PopoverTrigger>
                <PopoverContent side="right" align="start" sideOffset={14} className="pd-nav-flyout">
                  <strong>{g.title}</strong>
                  {children}
                </PopoverContent>
              </Popover>
            );
          return (
            <div key={g.id}>
              <button
                type="button"
                className="pd-nav-line"
                aria-expanded={isOpen}
                data-current={current === g.id}
                onClick={() => setOpened(isOpen ? undefined : g.id)}
              >
                <Icon name={icons[g.id]} />
                <span>{g.title}</span>
                <Icon name={isOpen ? "ChevronUp" : "ChevronDown"} />
              </button>
              {isOpen && children}
            </div>
          );
        })}
      </div>
      <div className="pd-nav-footer">
        <NavLink
          to="/employer/account"
          className="pd-nav-line"
          aria-label="个人账号"
          title="个人账号"
          onClick={select}
        >
          <Icon name="UserRound" />
          {!compact && "个人账号"}
        </NavLink>
        <button type="button" className="pd-nav-line" aria-label="退出登录" title="退出登录" onClick={onLogout}>
          <Icon name="LogOut" />
          {!compact && "退出登录"}
        </button>
      </div>
    </nav>
  );
}

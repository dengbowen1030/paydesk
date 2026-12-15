import { useState } from "react";
import { Bell, CalendarDays, ChevronLeft, ChevronRight, LogOut, UserRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import { m4Api } from "@/api/m4";
import { m5Api } from "@/api/m5";
import { addDaysYmd, getWeekMondayYmd } from "@/lib/format";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useManagerToday } from "./useManagerToday";

function CalendarPanel({ today }: { today: string }) {
  const { pathname } = useLocation();
  const destination = pathname === "/employer/handoff" ? pathname : "/employer/schedules";
  const [month, setMonth] = useState(today.slice(0, 7));
  const first = getWeekMondayYmd(month + "-01");
  const dates = Array.from({ length: 42 }, (_, i) => addDaysYmd(first, i));
  function shift(delta: number) {
    const date = new Date(month + "-01T00:00:00Z");
    date.setUTCMonth(date.getUTCMonth() + delta);
    setMonth(date.toISOString().slice(0, 7));
  }
  return (
    <div className="pd-month-panel">
      <div className="flex items-center justify-between mb-4">
        <button aria-label="上个月" onClick={() => shift(-1)}>
          <ChevronLeft size={18} />
        </button>
        <strong>
          {month.slice(0, 4)}年 {Number(month.slice(5))}月
        </strong>
        <button aria-label="下个月" onClick={() => shift(1)}>
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="pd-calendar-days">
        {Array.from("一二三四五六日", (d) => (
          <span key={d}>{d}</span>
        ))}
        {dates.map((date) => (
          <Link
            key={date}
            aria-label={date + (destination === pathname ? " 当班记录" : " 排班")}
            to={destination + "?date=" + date}
            data-active={date === today}
            data-muted={!date.startsWith(month)}
          >
            {Number(date.slice(8))}
          </Link>
        ))}
      </div>
      <Link className="pd-jump" to={"/employer/schedules?date=" + today}>
        查看本周排班 <ChevronRight size={16} />
      </Link>
    </div>
  );
}

function Notifications({ today }: { today: string }) {
  const [tab, setTab] = useState(0);
  const users = useQuery({ queryKey: ["users", "overview-all"], queryFn: () => m1Api.listUsers() });
  const reviews = useQuery({
    queryKey: ["m4", "reviews", today, "all"],
    queryFn: () => m4Api.reviews({ date: today }),
  });
  const shifts = useQuery({
    queryKey: ["shift-changes", "notifications"],
    queryFn: () => m2Api.getShiftChanges(),
  });
  const grab = useQuery({ queryKey: ["grab-plans"], queryFn: () => m2Api.getGrabPlans() });
  const month = today.slice(0, 7);
  const profit = useQuery({
    queryKey: ["m5", "profit", month, "month", "all"],
    queryFn: () => m5Api.profit({ year: Number(month.slice(0, 4)), month }),
  });
  const defaults = useQuery({ queryKey: ["payroll-defaults"], queryFn: m1Api.getPayrollDefaults });
  const needsDefaults =
    defaults.data &&
    (defaults.data.rateBp === null || Object.values(defaults.data.adCents).some((v) => v === null));
  const pending = users.data?.items.filter((u) => u.status === "pending") ?? [];
  const tasks = reviews.data?.items.filter((v) => !v.ready) ?? [];
  const plans = grab.data?.items.filter((p) => !p.closed && p.currentRound !== null) ?? [];
  const changes = shifts.data?.items.filter((v) => v.status === "pending") ?? [];
  const tabs = [
    {
      title: "排班动态",
      sources: [shifts, grab],
      items: [
        ...changes.map((v) => ({
          title:
            v.applicantName + " · " + ({ swap: "换班", transfer: "转班", withdraw: "退班" }[v.kind] ?? "调班"),
          text: "待确认",
          path: "shift-changes",
        })),
        ...plans.map((v) => ({
          title: v.name,
          text: "第 " + v.currentRound + " 轮进行中",
          path: "grab-plans",
        })),
      ],
    },
    {
      title: "业务待办",
      sources: [users, reviews],
      items: [
        ...pending.map((u) => ({
          title: u.name + " 的注册申请",
          text: "待审核",
          path: "staff?status=pending",
        })),
        ...tasks.map((v) => ({
          title: v.shift.employeeName + " · " + v.shift.shopNames.join("、"),
          text: "待核对业务 " + v.pendingBusinessCount + " 笔",
          path: "reviews",
        })),
      ],
    },
    {
      title: "系统提醒",
      sources: [profit, defaults],
      items: [
        ...(needsDefaults
          ? [{ title: "工资默认参数待设置", text: "检查提成比例和各班次投流费", path: "shops?tab=defaults" }]
          : []),
        ...(profit.data?.warnings
          .filter((w) => w.code !== "FUTURE_PERIOD")
          .map((w) => ({
            title: w.code === "MISSING_LEDGER" ? "经营流水待补齐" : "利润报表",
            text: w.message,
            path: w.code === "MISSING_LEDGER" ? "daily-ledgers" : "profit-reports",
          })) ?? []),
      ],
    },
  ];
  const current = tabs[tab];
  return (
    <section className="pd-inbox">
      <h2>消息</h2>
      <div className="pd-tabs">
        {tabs.map((t, i) => (
          <button key={t.title} onClick={() => setTab(i)} aria-pressed={tab === i}>
            {t.title} {t.items.length || ""}
          </button>
        ))}
      </div>
      {current.sources.some((s) => s.isError) && (
        <button className="pd-jump" onClick={() => current.sources.forEach((s) => void s.refetch())}>
          部分消息加载失败，点击重试
        </button>
      )}
      {current.items.map((v, i) => (
        <Link key={i} to={"/employer/" + v.path}>
          <strong>{v.title}</strong>
          <p>{v.text}</p>
        </Link>
      ))}
      {!current.items.length && current.sources.every((s) => s.isSuccess) && <p>暂无{current.title}</p>}
      {current.sources.some((s) => s.isPending) && <p>正在加载…</p>}
    </section>
  );
}

export function ManagerTools({ name, onLogout }: { name: string; onLogout: () => void }) {
  const today = useManagerToday();
  const users = useQuery({
    queryKey: ["users", "overview-all"],
    queryFn: () => m1Api.listUsers(),
    staleTime: 60_000,
  });
  return (
    <div className="pd-manager-tools">
      <Popover>
        <PopoverTrigger aria-label="日历">
          <CalendarDays />
        </PopoverTrigger>
        <PopoverContent className="pd-calendar-popup" align="end">
          <CalendarPanel today={today} />
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger aria-label="消息通知">
          <Bell />
          {users.data?.items.some((u) => u.status === "pending") && <i />}
        </PopoverTrigger>
        <PopoverContent className="pd-notice-popup" align="end">
          <Notifications today={today} />
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger aria-label="个人菜单" title={name} className="pd-manager-avatar">
          {name.slice(0, 1)}
        </PopoverTrigger>
        <PopoverContent className="pd-account-menu" align="end">
          <strong>{name}</strong>
          <Link to="/employer/account">
            <UserRound size={17} />
            个人账号
          </Link>
          <button type="button" onClick={onLogout}>
            <LogOut size={17} />
            退出登录
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

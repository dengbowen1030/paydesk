import { Bell, LogOut, UserRound } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SHIFT_META, formatYmdWithWeekday } from "@/lib/format";
import { computeGrabPlanRuntimeStatus } from "@/features/grab/grabClock";
import type { useEmployeeHomeData } from "@/features/schedules/useEmployeeHomeData";
import { formatHomeDate, HomeDateControl } from "./HomeDateControl";
import type { ScheduleInbox } from "./ScheduleNotices";
import "@/styles/employee-home-tools.css";

type Home = ReturnType<typeof useEmployeeHomeData>;
type Props = { home: Home; inbox: ScheduleInbox };

function EmployeeMessages({ home, inbox }: Props) {
  const { messages, read, openNotice } = inbox;
  const { grabPlansQuery, shiftChangesQuery, wagesQuery, schedulesQuery } = home;
  const changes = [...home.pendingForMe, ...home.myPendingOutgoing];
  const notices = messages.data?.items ?? [];
  const plans =
    grabPlansQuery.data?.role === "employee"
      ? grabPlansQuery.data.items.flatMap((plan) => {
          const status = computeGrabPlanRuntimeStatus(plan, home.nowMs);
          if (status.phase === "closed" || status.phase === "ended") return [];
          return [{ to: "/employee/grab", title: plan.name, text: status.employeeBadgeLabel }];
        })
      : [];
  const shifts = home.currentShift && home.currentShift.date < home.todayYmd
    ? [home.currentShift, ...home.todaySchedules]
    : home.todaySchedules;
  const tasks = shifts.flatMap((shift) => {
    const pending = shift.shopCheckins.filter((c) => !c.checkedIn).length;
    if (!pending || Date.parse(shift.endsAt) <= home.nowMs) return [];
    return [
      {
        to: "/employee/work?shiftId=" + encodeURIComponent(shift.id),
        title: SHIFT_META[shift.slot].label + " · 待打卡",
        text:
          shift.shopCheckins
            .filter((c) => !c.checkedIn)
            .map((c) => c.shopName)
            .join("、") || pending + " 家门店",
      },
    ];
  });
  const sections = [
    {
      title: "排班动态",
      sources: [messages, shiftChangesQuery, grabPlansQuery],
      items: [
        ...changes.map((change) => ({
          to: "/employee/schedules?tab=changes",
          title:
            change.applicantName + " · " + { swap: "换班", transfer: "转班", withdraw: "退班" }[change.kind],
          text: change.recipientId === home.user?.id ? "待你确认" : "待对方确认",
        })),
        ...plans,
      ],
    },
    { title: "业务待办", sources: [schedulesQuery], items: tasks },
    {
      title: "系统提醒",
      sources: [wagesQuery],
      items: wagesQuery.data
        ? [
            {
              to: "/employee/wages",
              title: wagesQuery.data.month.replace("-", "年") + "月工资已公布",
              text: "查看我的工资",
            },
          ]
        : [],
    },
  ];
  return (
    <Tabs defaultValue="排班动态">
      <h2>消息</h2>
      <TabsList className="pd-employee-inbox-tabs" aria-label="消息分类">
        {sections.map((s, index) => {
          const count = s.items.length + (index === 0 ? notices.length : 0);
          return (
            <TabsTrigger key={s.title} value={s.title}>
              {s.title}
              {count ? " " + count : ""}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {sections.map((s, index) => {
        const loading = s.sources.some((q) => q.isPending);
        const failed = s.sources.filter((q) => q.isError);
        return (
          <TabsContent key={s.title} value={s.title} className="pd-employee-inbox-list">
            {index === 0 &&
              notices.map((n) => (
                <button type="button" key={n.id} disabled={read.isPending} onClick={() => openNotice(n.id)}>
                  <strong>
                    {!n.read && <span className="pd-employee-dot" aria-label="未读" />}
                    {n.shopName} · {SHIFT_META[n.slot].label}
                  </strong>
                  <span>
                    {n.date} · {n.kind === "assigned" ? "已安排你负责此班次" : "你已无需负责此班次"}
                  </span>
                </button>
              ))}
            {index === 0 && read.isError && <p role="alert">排班提醒未能标为已读，请重试。</p>}
            {s.items.map((item, i) => (
              <Link key={i} to={item.to}>
                <strong>{item.title}</strong>
                <span>{item.text}</span>
              </Link>
            ))}
            {loading && <p role="status">正在读取消息…</p>}
            {failed.length > 0 && (
              <button type="button" onClick={() => failed.forEach((q) => void q.refetch())}>
                部分消息读取失败，点击重试
              </button>
            )}
            {!loading && !failed.length && !s.items.length && (index !== 0 || !notices.length) && (
              <p>暂无{s.title}</p>
            )}
          </TabsContent>
        );
      })}
    </Tabs>
  );
}

export function EmployeeHomeTools({
  home,
  inbox,
  open,
  onOpenChange,
}: Props & { open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const session = useOutletContext<{ logout: () => Promise<void>; loggingOut: boolean }>();
  const name = home.user?.name ?? "";
  const alert = Boolean(inbox.messages.data?.unread || home.pendingForMe.length);
  return (
    <div className="pd-employee-tools">
      <HomeDateControl
        label="查看排班日期"
        value={home.selectedYmd}
        onChange={home.selectDate}
        displayValue={
          formatHomeDate(home.selectedYmd, true) + " " + formatYmdWithWeekday(home.selectedYmd).slice(-2)
        }
      />
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger aria-label="消息通知" title={alert ? "有未读排班提醒或待确认调班" : "消息通知"}>
          <Bell aria-hidden="true" />
          {alert && <span className="pd-employee-dot" aria-label="有新消息" />}
        </PopoverTrigger>
        <PopoverContent align="end" collisionPadding={12} className="pd-employee-inbox" aria-label="消息">
          <EmployeeMessages home={home} inbox={inbox} />
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger aria-label="个人菜单" title={name} className="pd-employee-avatar">
          {Array.from(name).at(-1)}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          collisionPadding={12}
          className="pd-employee-account-menu"
          aria-label="个人菜单"
        >
          <strong>{name}</strong>
          <Link to="/employee/account">
            <UserRound size={17} />
            个人账号
          </Link>
          <button type="button" disabled={session?.loggingOut} onClick={() => void session.logout()}>
            <LogOut size={17} />
            {session?.loggingOut ? "退出中…" : "退出登录"}
          </button>
        </PopoverContent>
      </Popover>
    </div>
  );
}

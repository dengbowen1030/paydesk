import { CalendarCheck, ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getScheduleInbox, readScheduleNotice } from "@/api/scheduleCells";
import { SHIFT_META } from "@/lib/format";
import { useAuth } from "@/contexts/AuthContext";
import { formatHomeDate } from "./HomeDateControl";
import { SectionState } from "./PayDeskUI";

export function useScheduleNotices() {
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const key = ["schedule-notifications", user?.id];
  const messages = useQuery({
    queryKey: key,
    queryFn: getScheduleInbox,
    enabled: user?.role === "employee",
    refetchInterval: 30_000,
    refetchOnWindowFocus: "always",
    retry: 1,
  });
  const read = useMutation({ mutationFn: readScheduleNotice });
  function openNotice(id: number) {
    const item = messages.data?.items.find((row) => row.id === id);
    if (!item || read.isPending) return;
    const target = "/employee/schedules?date=" + item.date;
    if (item.read) {
      navigate(target);
      return;
    }
    read.mutate(item.id, {
      onSuccess: (data) => {
        client.setQueryData(key, data);
        void client.invalidateQueries({ queryKey: ["schedules"] });
        navigate(target);
      },
    });
  }
  return { messages, read, openNotice };
}

export type ScheduleInbox = ReturnType<typeof useScheduleNotices>;

export function ScheduleNotices({ inbox }: { inbox: ScheduleInbox }) {
  const { messages, read, openNotice } = inbox;
  const items = messages.data?.items ?? [];
  const unread = messages.data?.unread ?? 0;
  const item = items.find((row) => !row.read) ?? items[0];
  let detail = "暂无排班变动";
  if (item) {
    const shift = SHIFT_META[item.slot].label;
    const change = item.kind === "assigned" ? `${item.shopName}新增${shift}` : `无需负责${item.shopName}${shift}`;
    detail = `${formatHomeDate(item.date)} · ${change}`;
  }
  const content = (
    <>
      <span className="tile blue"><CalendarCheck aria-hidden="true" /></span>
      <span className="pd-reminder-copy">
        <strong>
          排班变动
          {unread > 0 && <span className="pd-employee-dot" aria-label={`${unread} 条未读`} />}
        </strong>
        <small>{detail}</small>
      </span>
      {unread > 1 && <span className="badge blue">{unread} 条未读</span>}
      <ChevronRight aria-hidden="true" />
    </>
  );
  return (
    <SectionState loading={messages.isLoading} error={messages.error} retry={() => void messages.refetch()}>
      {item ? (
        <button
          type="button"
          className="pd-reminder-row"
          title={detail}
          disabled={read.isPending}
          onClick={() => openNotice(item.id)}
        >
          {content}
        </button>
      ) : (
        <Link className="pd-reminder-row" to="/employee/schedules">{content}</Link>
      )}
      {read.isError && <p role="alert">消息未能标记已读，请重试。</p>}
    </SectionState>
  );
}

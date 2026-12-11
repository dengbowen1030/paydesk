import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { schedulePublicationApi } from "@/api/m55";
import { PublishWeekButton } from "./PublishWeekButton";
import { WeekTimeline, timelineLanes, type TimelineItem } from "./WeekTimeline";

vi.mock("@/api/m55", () => ({
  schedulePublicationApi: { getWeek: vi.fn(), publishWeek: vi.fn() },
}));
const unpublished = {
  startDate: "2026-12-07",
  endDate: "2026-12-13",
  published: false,
  publishedAt: null,
  items: [],
};
const published = {
  ...unpublished,
  published: true,
  publishedAt: "2026-12-06T22:00:00+08:00",
};

function showPublication() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = (monday: string) => (
    <QueryClientProvider client={client}>
      <PublishWeekButton monday={monday} />
    </QueryClientProvider>
  );
  const rendered = render(view("2026-12-07"));
  return {
    ...rendered,
    client,
    switchWeek: (monday: string) => rendered.rerender(view(monday)),
  };
}

describe("周排班发布与时间轴", () => {
  beforeEach(() => vi.resetAllMocks());

  it("发布未知结果重试复用同一请求，明确全店全周且成功后禁用", async () => {
    vi.mocked(schedulePublicationApi.getWeek).mockResolvedValue(unpublished);
    vi.mocked(schedulePublicationApi.publishWeek)
      .mockRejectedValueOnce(new Error("网络连接中断"))
      .mockImplementationOnce(async () => {
        vi.mocked(schedulePublicationApi.getWeek).mockResolvedValue(published);
        return published;
      });
    showPublication();
    const open = await screen.findByRole("button", { name: "公开本周排班" });
    await waitFor(() => expect(open).toBeEnabled());
    fireEvent.click(open);
    expect(
      screen.getByText(
        /2026-12-07 – 2026-12-13，全部营业门店，不受当前门店或员工筛选影响/,
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "公开全店本周" }));
    fireEvent.click(await screen.findByRole("button", { name: "重试公开" }));
    await waitFor(() =>
      expect(schedulePublicationApi.publishWeek).toHaveBeenCalledTimes(2),
    );
    const calls = vi.mocked(schedulePublicationApi.publishWeek).mock.calls;
    expect(calls[0][0]).toBe("2026-12-07");
    expect(calls[0][1]).toBeTruthy();
    expect(calls[1]).toEqual(calls[0]);
    expect(
      await screen.findByRole("button", { name: "本周排班已公开" }),
    ).toBeDisabled();
  });

  it("已有公开记录不会提供再次发布操作", async () => {
    vi.mocked(schedulePublicationApi.getWeek).mockResolvedValue(published);
    showPublication();
    expect(
      await screen.findByRole("button", { name: "本周排班已公开" }),
    ).toBeDisabled();
    expect(schedulePublicationApi.publishWeek).not.toHaveBeenCalled();
  });

  it("关闭未知结果弹窗并切周后，仍以原周和原请求编号重试，成功只更新原周缓存", async () => {
    const nextWeek = {
      ...unpublished,
      startDate: "2026-12-14",
      endDate: "2026-12-20",
    };
    let originalPublished = false;
    vi.mocked(schedulePublicationApi.getWeek).mockImplementation(
      async (date) =>
        date === nextWeek.startDate
          ? nextWeek
          : originalPublished
            ? published
            : unpublished,
    );
    vi.mocked(schedulePublicationApi.publishWeek)
      .mockRejectedValueOnce(new Error("网络连接中断"))
      .mockImplementationOnce(async () => {
        originalPublished = true;
        return published;
      })
      .mockResolvedValueOnce({
        ...nextWeek,
        published: true,
        publishedAt: published.publishedAt,
      });
    const { switchWeek, client } = showPublication();
    const open = await screen.findByRole("button", { name: "公开本周排班" });
    await waitFor(() => expect(open).toBeEnabled());
    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: "公开全店本周" }));
    await screen.findByRole("button", { name: "重试公开" });
    fireEvent.click(screen.getByRole("button", { name: "返回" }));
    switchWeek(nextWeek.startDate);
    const resume = await screen.findByRole("button", {
      name: "继续确认 2026-12-07 周排班",
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "2026-12-07 起一周的公开结果待确认",
    );
    fireEvent.click(resume);
    expect(
      screen.getByText(/2026-12-07 – 2026-12-13，全部营业门店/),
    ).toBeInTheDocument();
    expect(screen.getByText(/当前正在查看 2026-12-14/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重试公开" }));
    await waitFor(() =>
      expect(schedulePublicationApi.publishWeek).toHaveBeenCalledTimes(2),
    );
    const calls = vi.mocked(schedulePublicationApi.publishWeek).mock.calls;
    expect(calls[1]).toEqual(calls[0]);
    expect(calls[1][0]).toBe("2026-12-07");
    expect(
      client.getQueryData(["schedules", "publication", "2026-12-07"]),
    ).toMatchObject({ published: true });
    expect(
      client.getQueryData(["schedules", "publication", "2026-12-14"]),
    ).toMatchObject({ published: false });
    const nextOpen = await screen.findByRole("button", {
      name: "公开本周排班",
    });
    await waitFor(() => expect(nextOpen).toBeEnabled());
    fireEvent.click(nextOpen);
    fireEvent.click(screen.getByRole("button", { name: "公开全店本周" }));
    await waitFor(() =>
      expect(schedulePublicationApi.publishWeek).toHaveBeenCalledTimes(3),
    );
    expect(calls[2][0]).toBe("2026-12-14");
    expect(calls[2][1]).not.toBe(calls[0][1]);
  });

  it("公开状态查询失败时显示错误和查询重试，不提供未公开的正常操作", async () => {
    vi.mocked(schedulePublicationApi.getWeek)
      .mockRejectedValueOnce(new Error("状态服务不可用"))
      .mockResolvedValueOnce(published);
    showPublication();
    const retry = await screen.findByRole("button", {
      name: "重新加载公开状态",
    });
    expect(screen.getByRole("alert")).toHaveTextContent("无法获取本周公开状态");
    expect(
      screen.queryByRole("button", { name: "公开本周排班" }),
    ).not.toBeInTheDocument();
    fireEvent.click(retry);
    expect(
      await screen.findByRole("button", { name: "本周排班已公开" }),
    ).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(schedulePublicationApi.publishWeek).not.toHaveBeenCalled();
    expect(schedulePublicationApi.getWeek).toHaveBeenCalledTimes(2);
  });

  it("同时间多人各占一行，凌晨班保留开班日期与23至次日06区间", () => {
    const items: TimelineItem[] = [
      {
        id: "a",
        date: "2026-12-07",
        slot: "morning",
        title: "甲 · 早班",
        subtitle: "一店",
      },
      {
        id: "b",
        date: "2026-12-07",
        slot: "morning",
        title: "我的班次 · 早班",
        subtitle: "一店",
        mine: true,
      },
      {
        id: "c",
        date: "2026-12-07",
        slot: "overnight",
        title: "乙 · 凌晨班",
        subtitle: "23:00–次日06:00",
      },
    ];
    const placed = timelineLanes(items);
    expect(placed.find((p) => p.item.id === "a")?.lane).not.toBe(
      placed.find((p) => p.item.id === "b")?.lane,
    );
    expect(placed.find((p) => p.item.id === "c")).toMatchObject({
      start: 17,
      span: 7,
      lane: 0,
    });
    const onSelect = vi.fn();
    render(
      <WeekTimeline dates={["2026-12-07"]} items={items} onSelect={onSelect} />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "2026-12-07 乙 · 凌晨班 23:00–次日06:00",
      }),
    );
    expect(onSelect).toHaveBeenCalledWith(items[2]);
  });
});

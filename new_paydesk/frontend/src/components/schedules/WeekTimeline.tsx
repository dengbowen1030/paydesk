import type { ReactNode } from "react";
import { Check } from "lucide-react";
import type { ShiftKey } from "@/api/types";
import { cn } from "@/lib/utils";

export interface TimelineItem {
  id: string;
  date: string;
  slot: ShiftKey;
  title: string;
  subtitle: string;
  mine?: boolean;
  unavailable?: boolean;
}

export const SHIFT_COLUMNS: Record<ShiftKey, [number, number]> = {
  morning: [0, 7],
  afternoon: [7, 5],
  evening: [12, 5],
  overnight: [17, 7],
};

/** Place coincident shifts in separate lanes, retaining the opening date for overnight shifts. */
export function timelineLanes<T extends TimelineItem>(items: T[]) {
  const ends: number[] = [];
  return [...items]
    .sort(
      (a, b) =>
        SHIFT_COLUMNS[a.slot][0] - SHIFT_COLUMNS[b.slot][0] ||
        Number(b.mine) - Number(a.mine) ||
        a.id.localeCompare(b.id),
    )
    .map((item) => {
      const [start, span] = SHIFT_COLUMNS[item.slot];
      let lane = ends.findIndex((end) => end <= start);
      if (lane < 0) lane = ends.length;
      ends[lane] = start + span;
      return { item, lane, start, span };
    });
}

export function WeekTimeline({
  dates,
  today,
  items,
  selectedId,
  onSelect,
  dateAction,
  compact = false,
}: {
  dates: string[];
  today?: string;
  items: TimelineItem[];
  selectedId?: string;
  onSelect: (item: TimelineItem) => void;
  dateAction?: (date: string) => ReactNode;
  compact?: boolean;
}) {
  const hours = Array.from({ length: 24 }, (_, i) => (i + 6) % 24);
  return (
    <div
      className={cn(
        "pd-week-timeline overflow-x-auto rounded-[7px] border border-[#e7dfed]",
        compact && "is-compact",
      )}
      tabIndex={0}
      aria-label="周排班时间轴，北京时间06点至次日06点"
    >
      <div className="pd-timeline-grid">
        <div className="pd-timeline-hours flex bg-[#f7f6f8]">
          <div className="pd-timeline-date-column px-3 py-2">日期</div>
          <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))]">
            {hours.map((hour) => (
              <div
                key={hour}
                className={cn(
                  "border-l border-[#e7dfed] py-2 text-center",
                  [6, 13, 18, 23].includes(hour) && "font-medium text-[#200936]",
                  hour === 0 && "bg-[#f2eafd] font-medium text-[#200936]",
                )}
              >
                {String(hour).padStart(2, "0")}
              </div>
            ))}
          </div>
        </div>
        {dates.map((date, index) => {
          const placed = timelineLanes(
            items.filter((item) => item.date === date),
          );
          const laneCount = Math.max(1, ...placed.map((p) => p.lane + 1));
          const height = `calc(${laneCount} * var(--pd-timeline-lane))`;
          return (
            <div
              key={date}
              className="flex border-t border-[#e7dfed]"
              style={{ minHeight: height }}
            >
              <div
                className={cn(
                  "pd-timeline-date-column flex items-center justify-between gap-1 bg-[#f7f6f8] px-3",
                  date === today && "bg-[#f2eafd] text-[#6423c6]",
                )}
              >
                <div>
                  <div className="pd-timeline-weekday">
                    {
                      ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][
                        index
                      ]
                    }
                  </div>
                  <div className="pd-timeline-date mt-0.5 text-[color:var(--pd-muted)]">
                    {date.slice(5).replace("-", "/")}
                    {date === today ? " · 今天" : ""}
                  </div>
                </div>
                {dateAction?.(date)}
              </div>
              <div
                className="relative flex-1"
                style={{
                  height,
                  backgroundImage:
                    "linear-gradient(to right, #e7dfed 1px, transparent 1px)",
                  backgroundSize: "calc(100% / 24) 100%",
                }}
              >
                <div className="pointer-events-none absolute bottom-0 left-3/4 top-0 border-l border-[#d4c3e5]" />
                {placed.map(({ item, lane, start, span }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item)}
                    aria-label={`${date} ${item.title} ${item.subtitle}`}
                    title={`${date} ${item.title} ${item.subtitle}`}
                    aria-pressed={selectedId === item.id}
                    className={cn(
                      "pd-timeline-card absolute overflow-hidden rounded-[7px] border px-[9px] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7c2ee6]",
                      item.mine
                        ? "border-[#b6dec7] bg-[#e9f6ee] text-[#206b52]"
                        : "border-[#e0d1f3] bg-[#f2eafd] text-[#6423c6]",
                      item.unavailable &&
                        !item.mine &&
                        "border-[#e7dfed] bg-[#f4f1f6] text-[color:var(--pd-muted)]",
                      selectedId === item.id &&
                        (item.mine
                          ? "border-[#206b52] ring-1 ring-[#206b52]"
                          : "border-[#7c2ee6] ring-1 ring-[#7c2ee6]"),
                    )}
                    style={{
                      left: `calc(${(start / 24) * 100}% + 4px)`,
                      width: `calc(${(span / 24) * 100}% - 8px)`,
                      top: `calc(${lane} * var(--pd-timeline-lane) + 4px)`,
                      height: "var(--pd-timeline-card)",
                    }}
                  >
                    {selectedId === item.id && (
                      <Check
                        className="pd-timeline-selected-icon"
                        aria-hidden="true"
                      />
                    )}
                    <span className="pd-timeline-card-title truncate">
                      {item.title}
                    </span>
                    <span className="pd-timeline-card-subtitle truncate">
                      {item.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

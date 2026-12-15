import { useEffect, useRef } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, Store, X } from "lucide-react";
import type { EmployeeScheduleItem } from "@/api/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SHIFT_META } from "@/lib/format";

export function shiftTabs(shift: EmployeeScheduleItem) {
  return shift.shopIds.map((shopId, index) => ({
    key: shift.id + ":" + shopId,
    shift,
    shopId,
    name: shift.shopNames[index] ?? shopId,
    period: SHIFT_META[shift.slot].label,
    state: shift.shopCheckins.find((item) => item.shopId === shopId),
  }));
}

export type WorkTab = ReturnType<typeof shiftTabs>[number];

export function WorkShiftRail({
  tabs,
  current,
  closed,
  locked,
  select,
  close,
}: {
  tabs: WorkTab[];
  current: WorkTab;
  closed: string[];
  locked: boolean;
  select: (tab: WorkTab) => void;
  close: (tab: WorkTab, next: WorkTab) => void;
}) {
  const visible = tabs.filter((tab) => tab.key === current.key || !closed.includes(tab.key));
  const index = visible.findIndex((tab) => tab.key === current.key);
  const rail = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const swiped = useRef(false);

  const step = (delta: number, focus = false) => {
    const target = visible[index + delta];
    if (!target || locked) return;
    select(target);
    if (focus)
      rail.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index + delta]?.focus();
  };
  useEffect(() => {
    rail.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
    });
  }, [current.key]);
  // 每次滚轮或触控板手势只切换一张标签，避免惯性连跳。
  const wheel = useRef({ amount: 0, time: 0, switched: false });
  useEffect(() => {
    const el = rail.current;
    if (!el || visible.length < 2) return;
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      const state = wheel.current;
      if (event.timeStamp - state.time > 160) {
        state.amount = 0;
        state.switched = false;
      }
      state.time = event.timeStamp;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      state.amount += delta * (event.deltaMode === 0 ? 1 : 16);
      if (!state.switched && Math.abs(state.amount) >= 30) {
        state.switched = true;
        step(Math.sign(state.amount));
      }
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  });

  return (
    <div className="work-rail">
      <div
        ref={rail}
        role="tablist"
        aria-label="工作门店"
        className="work-strip"
        onPointerDown={(event) => {
          swiped.current = false;
          if (event.button === 0) start.current = event.clientX;
        }}
        onPointerMove={(event) => {
          if (start.current === null || !event.buttons) return;
          if (Math.abs(start.current - event.clientX) > 8)
            event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(event) => {
          if (start.current === null) return;
          const delta = start.current - event.clientX;
          start.current = null;
          if (Math.abs(delta) >= 36) {
            swiped.current = true;
            step(Math.sign(delta));
          }
        }}
        onClickCapture={(event) => {
          if (swiped.current && event.detail) event.stopPropagation();
          swiped.current = false;
        }}
      >
        {visible.map((tab, i) => {
          const active = tab.key === current.key;
          return (
            <div key={tab.key} className={"work-tab" + (active ? " active" : "")}>
              <button
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                disabled={locked && !active}
                onClick={() => select(tab)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    step(event.key === "ArrowRight" ? 1 : -1, true);
                  }
                }}
              >
                <span
                  className={
                    "dot" + (tab.state?.checkedOut ? " past" : tab.state?.checkedIn ? " done" : "")
                  }
                />
                {tab.name}
                <span className="period">{tab.period}</span>
              </button>
              {visible.length > 1 && (
                <button
                  type="button"
                  className="w-icon close-tab"
                  disabled={locked}
                  aria-label={`关闭${tab.name}${tab.period}工作标签`}
                  onClick={() => close(tab, active ? (visible[i + 1] ?? visible[i - 1]) : current)}
                >
                  <X />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="w-icon mb-1.5"
            disabled={locked}
            aria-label="打开门店班次"
          >
            <Plus />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-[262px] max-h-[50vh] overflow-auto rounded-xl border-[#e7dfed] p-1.5"
        >
          {tabs.map((tab) => (
            <DropdownMenuItem key={tab.key} onSelect={() => select(tab)} className="gap-2 p-2.5">
              {tab.key === current.key ? (
                <Check className="size-4 text-[#7c2ee6]" />
              ) : (
                <Store className="size-4" />
              )}
              {tab.name}
              <span className="ml-auto text-xs text-[#6f5e7b]">{tab.period}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="rail-nav">
        <button
          className="w-icon"
          aria-label="上一个班次"
          disabled={locked || index <= 0}
          onClick={() => step(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          className="w-icon"
          aria-label="下一个班次"
          disabled={locked || index >= visible.length - 1}
          onClick={() => step(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

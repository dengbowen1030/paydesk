import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addDaysYmd, formatCents } from "@/lib/format";
import { BUSINESS_TYPE_META, BUSINESS_TYPE_ORDER } from "@/features/handoff/handoffMeta";
import { monthAt, weekDates } from "@/features/pay/shared";
import type { M4Schemas } from "@/api/m4";

export function money(value?: number | null, signed = false) {
  return value != null && Number.isSafeInteger(value) ? formatCents(value, { showPlusSign: signed }) : "—";
}

export function sumCents(values: number[]) {
  const total = values.reduce((sum, value) => sum + BigInt(value), 0n);
  return Number.isSafeInteger(Number(total)) ? Number(total) : null;
}

type Entry = { type: M4Schemas["BusinessType"]; amountCents: number; checkedStatus: string };
export function businessTotals(entries: Entry[]) {
  const approved = entries.filter((item) => item.checkedStatus === "confirmed");
  return BUSINESS_TYPE_ORDER.map((type) => ({
    type,
    label: BUSINESS_TYPE_META[type].label,
    cents: sumCents(approved.filter((item) => item.type === type).map((item) => item.amountCents)),
  }));
}

export function BusinessTotals({ entries }: { entries: Entry[] }) {
  const totals = businessTotals(entries).filter((row) => row.cents !== 0);
  return (
    <span className="pay-accent">
      {totals.map((row) => row.label + " " + money(row.cents)).join("   ·   ")}
    </span>
  );
}

export const weekdays = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export function WeekPicker({
  date,
  onChange,
  compact,
  disabled,
}: {
  date: string;
  onChange: (date: string) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const days = weekDates(date);
  const format = (day: string) => day.slice(compact ? 5 : 0).replaceAll("-", ".");
  return (
    <div className="pay-period">
      <button
        type="button"
        aria-label="上一周"
        disabled={disabled}
        onClick={() => onChange(addDaysYmd(date, -7))}
      >
        <ChevronLeft />
      </button>
      <label>
        {format(days[0])}–{format(days[6])}
        <input
          type="date"
          aria-label="跳转到日期"
          disabled={disabled}
          value={date}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
        />
      </label>
      <button
        type="button"
        aria-label="下一周"
        disabled={disabled}
        onClick={() => onChange(addDaysYmd(date, 7))}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

export function MonthPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (month: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const format = (month: string) => month.slice(0, 4) + "年" + month.slice(5) + "月";
  function choose(month: string) {
    if (disabled || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith("0000")) return;
    onChange(month);
    setOpen(false);
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label="归属月份" className="pay-month-input" disabled={disabled}>
        {format(value)}
        <ChevronDown size={16} />
      </PopoverTrigger>
      <PopoverContent className="pay-month-menu w-[240px] space-y-1 p-2" sideOffset={0} aria-label="选择月份">
        {[-1, 0, 1].map((offset) => {
          const month = monthAt(value, offset);
          return (
            <div
              key={month}
              className={`flex h-11 items-center rounded-lg ${offset === 0 ? "bg-[#f2eafd]" : "hover:bg-[#f7f6f8]"}`}
            >
              <button
                type="button"
                className="h-full flex-1 rounded-lg px-3 text-left"
                aria-pressed={offset === 0}
                disabled={disabled || month < "0001-01" || month.length !== 7}
                onClick={() => choose(month)}
              >
                {format(month)}
              </button>
              {offset === 0 && (
                <label className="relative grid size-11 place-items-center rounded-lg focus-within:ring-2">
                  <CalendarDays size={17} />
                  <input
                    type="month"
                    aria-label="跳转到月份"
                    value={value}
                    disabled={disabled}
                    max="9999-12"
                    onChange={(event) => choose(event.target.value)}
                  />
                </label>
              )}
            </div>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

type Employee = { id: string; name: string };
export function EmployeePicker({
  users,
  value,
  onChange,
  disabled,
}: {
  users: Employee[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const matches = users.filter((user) => user.name.toLowerCase().includes(term.trim().toLowerCase()));
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setTerm("");
        setOpen(next);
      }}
    >
      <PopoverTrigger className="pay-picker" aria-label="选择人员" disabled={disabled}>
        <Search size={18} />
        <span className="flex-1 truncate text-left">
          {users.find((user) => user.id === value)?.name ?? "选择员工"}
        </span>
        <ChevronDown size={16} />
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-[90vw] space-y-2 p-2">
        <Input
          type="search"
          aria-label="搜索员工"
          placeholder="搜索员工"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <div className="max-h-64 overflow-y-auto">
          {matches.length ? (
            matches.map((user) => (
              <button
                key={user.id}
                type="button"
                className="block min-h-10 w-full rounded-md px-3 text-left text-sm hover:bg-purple-50 aria-pressed:bg-purple-100"
                aria-pressed={user.id === value}
                onClick={() => {
                  onChange(user.id);
                  setOpen(false);
                }}
              >
                {user.name}
              </button>
            ))
          ) : (
            <p className="p-3 text-sm">没有匹配的员工</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

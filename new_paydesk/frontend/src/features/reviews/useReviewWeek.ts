import { useEffect, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m4Api, type M4Schemas } from "@/api/m4";
import { weekDates } from "@/features/pay/shared";
import { SHIFT_META } from "@/lib/format";
import type { useEmployerReviewsData } from "./useEmployerReviewsData";

export type Reviews = ReturnType<typeof useEmployerReviewsData>;
export type ReviewTask = {
  key: string;
  shift: M4Schemas["ManagerScheduleItem"];
  shopId: string;
  shopName: string;
  done: boolean;
  returned: boolean;
};
export const countShifts = (rows: ReviewTask[]) => new Set(rows.map((r) => r.shift.id)).size;
export const md = (date: string) => date.slice(5).replace("-", "/");
export function taskTitle(r: ReviewTask) {
  return [r.shift.employeeName, SHIFT_META[r.shift.slot].label, md(r.shift.date), r.shopName].join(" · ");
}

export function useReviewWeek(d: Reviews, initialShop = "") {
  const days = weekDates(d.date);
  const week = useQueries({
    queries: days.map((date) => ({
      queryKey: ["m4", "reviews", date, "all"],
      queryFn: () => m4Api.reviews({ date }),
    })),
  });
  const roster = useQuery({ queryKey: ["users"], queryFn: () => m1Api.listUsers() });
  const storeList = useQuery({ queryKey: ["shops"], queryFn: () => m1Api.listShops() });
  const [shop, setShop] = useState("");
  const [slot, setSlot] = useState("");
  const [employee, setEmployee] = useState("");
  const [day, setDay] = useState("");
  const [only, setOnly] = useState(false);
  const [folded, setFolded] = useState(false);
  const [selectedShop, selectShop] = useState(initialShop);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const shops = new Map<string, string>(),
    people = new Map<string, string>();
  const all: ReviewTask[] = [];
  const seen = new Set<string>();
  const loading = week.some((q) => q.isPending),
    failure = week.find((q) => q.isError);
  for (const q of week) {
    for (const item of q.data?.items ?? []) {
      const s = item.shift;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      people.set(s.employeeId, s.employeeName);
      s.shopIds.forEach((shopId, i) => {
        const shopName = s.shopNames[i];
        const status = item.shopStatuses?.find((p) => p.shopId === shopId);
        const detail = d.detail.data?.shift.id === s.id ? d.detail.data : undefined;
        const shopDetail = detail?.shops.find((p) => p.shopId === shopId);
        const entries =
          detail?.businessEntries.filter((e) => e.shopId === shopId && e.targetShiftId === s.id) ?? [];
        const done = shopDetail
          ? shopDetail.status === "checked" && entries.every((e) => e.checkedStatus === "confirmed")
          : (status?.checked ?? item.ready);
        const returned = shopDetail
          ? entries.some((e) => !!e.rejectionReason)
          : (status?.needsResubmit ?? false);
        shops.set(shopId, shopName);
        all.push({ key: JSON.stringify([s.id, shopId]), shift: s, shopId, shopName, done, returned });
      });
    }
  }
  for (const s of storeList.data?.items ?? [])
    if (s.status === "active" && !shops.has(s.id)) shops.set(s.id, s.name);
  for (const u of roster.data?.items ?? [])
    if (u.role === "employee" && u.status === "approved" && !people.has(u.id)) people.set(u.id, u.name);
  all.sort(
    (a, b) =>
      a.shift.date.localeCompare(b.shift.date) ||
      SHIFT_META[a.shift.slot].order - SHIFT_META[b.shift.slot].order,
  );
  const scoped = all.filter(
    (r) => (!shop || r.shopId === shop) && (!slot || r.shift.slot === slot) && (!day || r.shift.date === day),
  );
  const rows = scoped.filter((r) => !employee || r.shift.employeeId === employee);
  const visible = rows.filter((r) => !only || !r.done);
  const pending = visible.filter((r) => !r.done && !r.returned);
  const sameShift = visible.filter((r) => r.shift.id === d.shiftId);
  const current = sameShift.find((r) => r.shopId === selectedShop) ??
    (!selectedShop ? sameShift.find((r) => !r.done) ?? sameShift[0] : undefined) ??
    pending[0] ?? visible[0];
  const index = current ? visible.indexOf(current) : -1;
  const next = visible
    .slice(index + 1)
    .concat(visible.slice(0, Math.max(index, 0)))
    .find((r) => !r.done && !r.returned);
  const { shiftId, setShiftId } = d;
  const id = current?.shift.id ?? "",
    sid = current?.shopId ?? "";
  function select(r: ReviewTask, scroll = false) {
    if (d.mutation.locked) return;
    selectShop(r.shopId);
    setShiftId(r.shift.id);
    if (
      scroll &&
      (window.innerWidth <= 760 ||
        (document.querySelector(".rv .context")?.getBoundingClientRect().top ?? 100) < 85)
    ) {
      document.querySelector(".rv #work")?.scrollIntoView?.({ block: "start" });
    }
  }
  useEffect(() => {
    if (loading || failure || d.mutation.locked) return;
    if (id !== shiftId) setShiftId(id);
    if (sid !== selectedShop) selectShop(sid);
  }, [id, sid, selectedShop, shiftId, loading, failure, d.mutation.locked, setShiftId]);
  useEffect(() => {
    if (sid && !loading) setExpanded((old) => (old.has(sid) ? old : new Set([...old, sid])));
  }, [sid, id, loading]);
  function toggle(shopId: string) {
    setExpanded((old) => {
      const value = new Set(old);
      if (value.has(shopId)) value.delete(shopId);
      else value.add(shopId);
      return value;
    });
  }
  function changeWeek(date: string) {
    if (!date || d.mutation.locked) return;
    if (!days.includes(date)) setExpanded(new Set());
    setDay("");
    setFolded(false);
    selectShop("");
    d.setDate(date);
  }
  function clear() {
    setEmployee("");
    setShop("");
    setDay("");
    setSlot("");
    setOnly(false);
    setFolded(false);
  }
  function reveal() {
    if (!current) return;
    setFolded(false);
    setExpanded((old) => new Set([...old, current.shopId]));
    requestAnimationFrame(() =>
      document
        .querySelector(".rv .weekly [data-task][aria-pressed=true]")
        ?.scrollIntoView?.({ block: "center", inline: "center" }),
    );
  }
  return {
    days,
    loading,
    failure,
    shops,
    people,
    all,
    scoped,
    rows,
    visible,
    current,
    next,
    expanded,
    toggle,
    folded,
    setFolded,
    changeWeek,
    shop,
    setShop,
    day,
    setDay,
    slot,
    setSlot,
    only,
    setOnly,
    employee,
    setEmployee,
    clear,
    select,
    reveal,
    locked: d.mutation.locked,
    today: week.find((r) => r.data)?.data?.todayBeijing,
  };
}
export type ReviewWeekModel = ReturnType<typeof useReviewWeek>;

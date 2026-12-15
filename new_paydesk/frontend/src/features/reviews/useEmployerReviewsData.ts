import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCsrfSnapshot } from "@/api/client";
import { m4Api, type M4Schemas, type ReviewDetail } from "@/api/m4";
import type { ImagePreview } from "@/components/handoff/HandoffDetails";
import { centsToYuanInput, getBeijingTodayYmd } from "@/lib/format";
import { moneyInput } from "@/features/pay/shared";
import { useM4Mutation, useScopeEpoch } from "@/features/pay/useM4Mutation";

export const proofReasons = {
  confirm: "确认通过上下班凭证",
  draft: "撤回凭证确认",
};
export const businessReasons = {
  confirm: "确认通过分类业务",
  reset: "撤回业务核对",
  reject: "请核实金额、凭证和计薪归属后重新提交",
};

type Draft = {
  start: string;
  end: string;
  startShipped: string;
  startTraded: string;
  endShipped: string;
  endTraded: string;
  reason: string;
  edited?: boolean;
  version: number;
  proofVersions: Record<string, number>;
};

export function reviewAmounts(draft: Draft) {
  let invalid = false;
  function read(value: string) {
    if (!value.trim()) return null;
    const cents = moneyInput(value);
    if (cents === null) invalid = true;
    return cents;
  }
  function total(shipped: number | null, traded: number | null, legacy: string) {
    if (shipped === null && traded === null) return read(legacy);
    if (shipped === null || traded === null) return null;
    if (!Number.isSafeInteger(shipped + traded)) {
      invalid = true;
      return null;
    }
    return shipped + traded;
  }
  const startShippedCents = read(draft.startShipped),
    startTradedCents = read(draft.startTraded);
  const endShippedCents = read(draft.endShipped),
    endTradedCents = read(draft.endTraded);
  const startCents = total(startShippedCents, startTradedCents, draft.start);
  const endCents = total(endShippedCents, endTradedCents, draft.end);
  const diff = startCents !== null && endCents !== null ? endCents - startCents : null;
  return {
    invalid,
    diff,
    values: { startCents, endCents, startShippedCents, startTradedCents, endShippedCents, endTradedCents },
  };
}
export function useEmployerReviewsData(initial?: { date: string; shiftId: string }) {
  const qc = useQueryClient();
  const [date, setDateValue] = React.useState(() => initial?.date ?? getBeijingTodayYmd());
  const [formulaChoices, setFormulaChoices] = React.useState<Record<string, string>>({});
  const [shiftId, setShiftId] = React.useState(initial?.shiftId ?? "");

  const [preview, setPreview] = React.useState<ImagePreview | null>(null);
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [view, setView] = React.useState<ReviewDetail | null>(null);
  const mutation = useM4Mutation("review:" + shiftId);
  const scopeEpoch = useScopeEpoch(shiftId);
  const manager = getCsrfSnapshot().sessionUserId;
  const draftKey = (id: string, shop: string) => JSON.stringify(["review-inputs", manager, id, shop]);
  // Retain only unfinished inputs for this tab, never a review status or an image.
  const edits = React.useRef(new Map<string, Draft>());
  function forget(id: string, shop: string) {
    const key = draftKey(id, shop);
    edits.current.delete(key);
    if (manager)
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* private browsing */
      }
  }
  const detail = useQuery({
    queryKey: ["m4", "review", shiftId],
    queryFn: () => m4Api.review(shiftId),
    enabled: Boolean(shiftId),
    refetchOnWindowFocus: false,
  });
  React.useEffect(() => {
    setPreview(null);
    setDrafts({});
    setView(null);
  }, [shiftId]);
  React.useEffect(() => {
    const current = detail.data;
    if (detail.isFetching || detail.isError || !current || current.shift.id !== shiftId) return;
    setView((old) => (old?.shift.id === shiftId ? old : current));
    setDrafts((old) => (Object.keys(old).length ? old : makeDrafts(current, true)));
  }, [detail.data, detail.isFetching, detail.isError, shiftId]);
  function makeDraft(shop: ReviewDetail["shops"][number]): Draft {
    return {
      start: centsToYuanInput(shop.startCents),
      end: centsToYuanInput(shop.endCents),
      reason: "",
      version: shop.version,
      startShipped: centsToYuanInput(shop.startShippedCents),
      startTraded: centsToYuanInput(shop.startTradedCents),
      endShipped: centsToYuanInput(shop.endShippedCents),
      endTraded: centsToYuanInput(shop.endTradedCents),
      proofVersions: { ...shop.currentProofVersions },
    };
  }
  function makeDrafts(value: ReviewDetail, restore = false) {
    return Object.fromEntries(
      value.shops.map((shop) => {
        const base = makeDraft(shop);
        const key = draftKey(value.shift.id, shop.shopId);
        let saved = edits.current.get(key);
        if (restore && !saved && manager) {
          try {
            saved = JSON.parse(sessionStorage.getItem(key) ?? "null") ?? undefined;
          } catch {
            /* unavailable */
          }
        }
        if (
          restore &&
          shop.status !== "checked" &&
          saved &&
          saved.version === base.version &&
          saved.proofVersions?.start === base.proofVersions.start &&
          saved.proofVersions?.end === base.proofVersions.end
        ) {
          for (const field of [
            "start",
            "end",
            "startShipped",
            "startTraded",
            "endShipped",
            "endTraded",
          ] as const)
            if (typeof saved[field] === "string") base[field] = saved[field];
          base.edited = true;
        } else if (!restore || saved) forget(value.shift.id, shop.shopId);
        return [shop.shopId, base] as const;
      }),
    );
  }
  React.useEffect(() => {
    if (!view || view.shift.id !== shiftId) return;
    for (const shop of view.shops) {
      const draft = drafts[shop.shopId];
      if (!draft || shop.status === "checked" || !draft.edited) continue;
      const key = draftKey(shiftId, shop.shopId);
      edits.current.set(key, draft);
      if (manager)
        try {
          sessionStorage.setItem(key, JSON.stringify(draft));
        } catch {
          /* keep in memory */
        }
    }
  }, [drafts, view, shiftId, manager]);
  const changed = Boolean(
    view &&
      detail.data &&
      (view.shift.status !== detail.data.shift.status ||
        view.shops.length !== detail.data.shops.length ||
        view.shops.some((shop) => {
          const latest = detail.data!.shops.find((item) => item.shopId === shop.shopId);
          return (
            !latest ||
            latest.version !== shop.version ||
            JSON.stringify(latest.currentProofVersions) !== JSON.stringify(shop.currentProofVersions)
          );
        }) ||
        view.businessEntries.some((entry) => {
          const latest = detail.data!.businessEntries.find((item) => item.id === entry.id);
          return !latest || latest.version !== entry.version || latest.checkedStatus !== entry.checkedStatus;
        }) ||
        view.businessEntries.length !== detail.data.businessEntries.length),
  );
  function patch(shop: string, values: Partial<Draft>) {
    if (
      mutation.locked ||
      mutation.conflict ||
      changed ||
      view?.shops.find((item) => item.shopId === shop)?.status === "checked"
    )
      return;
    // Once a part is edited, never silently fall back to a previously saved total.
    const resetStart = "startShipped" in values || "startTraded" in values;
    const resetEnd = "endShipped" in values || "endTraded" in values;
    setDrafts((old) => ({
      ...old,
      [shop]: {
        ...old[shop],
        ...values,
        edited: true,
        ...(resetStart && { start: "" }),
        ...(resetEnd && { end: "" }),
      },
    }));
  }
  function save(shop: string, action: "draft" | "confirm") {
    if (mutation.locked || mutation.conflict || changed) return;
    const draft = drafts[shop];
    if (!draft) return;
    try {
      const { invalid, diff, values } = reviewAmounts(draft);
      if (invalid) throw new Error("金额须非负且最多两位小数，合计不得超过安全整数范围");
      if (action === "confirm" && (diff === null || !draft.proofVersions.start || !draft.proofVersions.end))
        throw new Error("确认前须有上下班两套凭证及完整起止金额");
      const body: M4Schemas["SaveShopReviewRequest"] = {
        action,
        version: draft.version,
        ...values,
        proofVersions: { ...draft.proofVersions },
        reason: proofReasons[action],
      };
      void mutation.run(
        (requestId) => m4Api.saveReview(shiftId, shop, body, requestId),
        action === "confirm" ? "凭证已通过" : "凭证确认已撤回",
        (result) => {
          forget(shiftId, shop);
          const saved = result.shops.find((item) => item.shopId === shop)!;
          setView((old) =>
            old
              ? {
                  ...old,
                  ready: result.ready,
                  shops: old.shops.map((item) => (item.shopId === shop ? saved : item)),
                }
              : old,
          );
          setDrafts((old) => ({ ...old, [shop]: makeDraft(saved) }));
          qc.setQueryData(["m4", "review", shiftId], result);
        },
      );
    } catch (err) {
      mutation.setError((err as Error).message);
    }
  }
  function reviewBusiness(entry: M4Schemas["ReviewBusinessItem"], action: M4Schemas["BusinessReviewAction"]) {
    if (
      mutation.locked ||
      mutation.conflict ||
      changed ||
      !view?.businessEntries.some((item) => item.id === entry.id && item.version === entry.version)
    )
      return;
    const reason = businessReasons[action];
    const notice = { confirm: "业务已通过", reset: "业务已恢复待核", reject: "已退回，等待修正重交" };
    void mutation.run(
      (requestId) => m4Api.reviewBusiness(entry.id, { action, version: entry.version, reason }, requestId),
      notice[action],
      (result) => {
        const updated = { ...result.entry, isAttributedToShift: result.entry.targetShiftId === shiftId };
        const update = (old: ReviewDetail) => {
          const businessEntries = old.businessEntries.map((item) => (item.id === entry.id ? updated : item));
          const ready =
            old.shift.status === "active" &&
            old.shops.length > 0 &&
            old.shops.every((item) => item.status === "checked") &&
            businessEntries.every(
              (item) => item.targetShiftId !== old.shift.id || item.checkedStatus === "confirmed",
            );
          return { ...old, businessEntries, ready };
        };
        setView((old) => (old ? update(old) : old));
        qc.setQueryData<ReviewDetail>(["m4", "review", shiftId], (old) => (old ? update(old) : old));
      },
    );
  }
  return {
    date,
    setDate: (value: string) => {
      setDateValue(value);
      setShiftId("");
    },
    shiftId,
    setShiftId,
    formulaChoices,
    setFormulaChoices,
    detail: { ...detail, data: view?.shift.id === shiftId ? view : undefined },
    changed,
    drafts,
    patch,
    save,
    mutation,
    preview,
    setPreview,
    reviewBusiness,
    refresh: async () => {
      const epoch = scopeEpoch.current.epoch;
      setPreview(null);
      const result = await detail.refetch();
      if (result.isSuccess && result.data && scopeEpoch.current.epoch === epoch) {
        setView(result.data);
        setDrafts(makeDrafts(result.data));
        mutation.clear();
      }
    },
  };
}

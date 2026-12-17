import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCsrfSnapshot } from "@/api/client";
import { m4Api, type M4Schemas, type ReviewDetail } from "@/api/m4";
import type { BusinessEntryItem } from "@/api/types";
import type { ImagePreview } from "@/components/handoff/HandoffDetails";
import { sumCents } from "@/components/pay/ManagerPay";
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

export type ReviewExtraItemDraft = { id: string; name: string; amount: string };
type ExtraItemFields = { startExtraItems: ReviewExtraItemDraft[]; endExtraItems: ReviewExtraItemDraft[] };
type Draft = ExtraItemFields & {
  start: string;
  end: string;
  startShipped: string;
  startTraded: string;
  startExtra: string;
  endShipped: string;
  endTraded: string;
  endExtra: string;
  reason: string;
  edited?: boolean;
  version: number;
  proofVersions: Record<string, number>;
};

export const amountError = "发货和交易金额不能为负，额外金额可正可负。请保留至多两位小数，合计和差额不能超出范围。";

export function reviewMoney(input: string, signed = false) {
  const text = input.trim().replace(/^[＋+](?=[\d.])/, "").replace(/^[−－]/, "-");
  return moneyInput(text.replace(/^(-?)\./, (_, sign) => sign + "0."), signed);
}

function savedItems(side: "start" | "end", items: M4Schemas["ReviewExtraItem"][] = []) {
  return items.map(({ name, amountCents }, index) => ({
    id: `saved-${side}-${index}`,
    name,
    amount: centsToYuanInput(amountCents),
  }));
}

function isItemDraftList(value: unknown): value is ReviewExtraItemDraft[] {
  return Array.isArray(value) &&
    value.every((row) => row && typeof row.id === "string" && row.id &&
      typeof row.name === "string" && typeof row.amount === "string") &&
    new Set(value.map((row) => row.id)).size === value.length;
}

export function reviewAmounts(draft: Omit<Draft, keyof ExtraItemFields> & Partial<ExtraItemFields>) {
  let invalid = false;
  let itemError = "";
  function read(value: string, signed = false) {
    if (!value.trim()) return null;
    const cents = reviewMoney(value, signed);
    if (cents === null) invalid = true;
    return cents;
  }
  function sum(...parts: number[]) {
    const cents = sumCents(parts);
    if (cents === null) invalid = true;
    return cents;
  }
  function row(side: "start" | "end") {
    const shipped = read(draft[`${side}Shipped`]);
    const traded = read(draft[`${side}Traded`]);
    const rawExtra = draft[`${side}Extra`].trim();
    const extra = read(rawExtra, true);
    const rows = draft[`${side}ExtraItems`] ?? [];
    const items: M4Schemas["ReviewExtraItem"][] = [];
    for (const [index, row] of rows.entries()) {
      const name = row.name.trim();
      const amountCents = read(row.amount, true);
      const label = `${side === "start" ? "上班" : "下班"}第 ${index + 1} 笔额外金额`;
      if (!name || Array.from(name).length > 50) {
        itemError ||= `${label}的类型须填写 1–50 个字`;
      } else if (amountCents === null) {
        itemError ||= row.amount.trim() ? `${label}格式有误，请输入范围内的金额，最多两位小数` : `请填写${label}`;
      } else {
        items.push({ name, amountCents: amountCents || 0 });
      }
    }
    // The server validates the named subtotal before it can be offset by the standalone amount.
    const itemTotal = sumCents(items.map((item) => item.amountCents));
    if (itemTotal === null) itemError ||= `${side === "start" ? "上班" : "下班"}额外金额明细合计超出范围`;
    const extraTotal = (rawExtra && extra === null) || items.length !== rows.length || itemTotal === null
      ? null
      : sumCents([extra ?? 0, itemTotal]);
    if (extraTotal === null) invalid = true;
    let total = null;
    if (shipped !== null && traded !== null && extraTotal !== null) {
      total = sum(shipped, traded, extraTotal);
    } else if (!draft[`${side}Shipped`].trim() && !draft[`${side}Traded`].trim() && !rawExtra && !rows.length) {
      total = read(draft[side], true); // Historical totals may have no breakdown.
    }
    return { shipped, traded, extra, items, extraTotal, total };
  }
  const start = row("start");
  const end = row("end");
  const diff = start.total !== null && end.total !== null ? sum(end.total, -start.total) : null;
  return {
    invalid,
    diff,
    itemError,
    extraTotals: { start: start.extraTotal, end: end.extraTotal },
    values: {
      startCents: start.total,
      endCents: end.total,
      startShippedCents: start.shipped,
      startTradedCents: start.traded,
      startExtraCents: start.extra,
      startExtraItems: start.items,
      endShippedCents: end.shipped,
      endTradedCents: end.traded,
      endExtraCents: end.extra,
      endExtraItems: end.items,
    },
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
      startExtra: centsToYuanInput(shop.startExtraCents),
      startExtraItems: savedItems("start", shop.startExtraItems),
      endShipped: centsToYuanInput(shop.endShippedCents),
      endTraded: centsToYuanInput(shop.endTradedCents),
      endExtra: centsToYuanInput(shop.endExtraCents),
      endExtraItems: savedItems("end", shop.endExtraItems),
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
            "startExtra",
            "endShipped",
            "endTraded",
            "endExtra",
          ] as const)
            if (typeof saved[field] === "string") base[field] = saved[field];
          for (const field of ["startExtraItems", "endExtraItems"] as const)
            if (isItemDraftList(saved[field])) base[field] = saved[field];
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
    // A new row suppresses a historical total until removed. Keep the total for an add/undo pair.
    const resetStart = "startShipped" in values || "startTraded" in values || "startExtra" in values;
    const resetEnd = "endShipped" in values || "endTraded" in values || "endExtra" in values;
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
      const { invalid, diff, itemError, values } = reviewAmounts(draft);
      if (invalid) throw new Error(itemError || amountError);
      if (action === "confirm" && (diff === null || !draft.proofVersions.start || !draft.proofVersions.end))
        throw new Error("确认前须有上下班两套凭证及完整起止金额");
      const previous = view?.shops.find((item) => item.shopId === shop);
      const { startExtraItems, endExtraItems, ...amounts } = values;
      const body: M4Schemas["SaveShopReviewRequest"] = {
        action,
        version: draft.version,
        ...amounts,
        // An absent list preserves server entries. Explicitly send [] when the last row was removed.
        ...((startExtraItems.length || previous?.startExtraItems?.length) && { startExtraItems }),
        ...((endExtraItems.length || previous?.endExtraItems?.length) && { endExtraItems }),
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
  // 只合并服务端已保存的业务，凭证金额草稿保留在当前门店。
  function applyBusiness(saved: BusinessEntryItem, history?: M4Schemas["ReviewBusinessItem"]["reviewHistory"]) {
    const reviewShift = saved.type === "salaryTransfer" ? saved.sourceShiftId : saved.targetShiftId;
    const attributed = reviewShift === shiftId;
    function update(old: ReviewDetail): ReviewDetail {
      if (old.shift.id !== shiftId) return old;
      const rows = old.businessEntries;
      const previous = rows.find((entry) => entry.id === saved.id);
      if (previous && previous.version > saved.version) return old;
      const updated = {
        ...saved,
        isAttributedToShift: attributed,
        reviewHistory: history ?? previous?.reviewHistory ?? [],
      };
      // 改归属后，该笔业务只在原提交班次与新的计薪班次可见。
      const businessEntries = !attributed && saved.sourceShiftId !== shiftId
        ? rows.filter((row) => row.id !== saved.id)
        : previous
          ? rows.map((row) => row.id === saved.id ? updated : row)
          : [updated, ...rows];
      const ready =
        old.shift.status === "active" &&
        old.shops.length > 0 &&
        old.shops.every((item) => item.status === "checked") &&
        businessEntries.every((item) => !item.isAttributedToShift || item.checkedStatus === "confirmed");
      return { ...old, businessEntries, ready };
    }
    setView((old) => old && update(old));
    qc.setQueryData<ReviewDetail>(["m4", "review", shiftId], (old) => old && update(old));
  }
  function reviewBusiness(
    entry: M4Schemas["ReviewBusinessItem"],
    action: M4Schemas["BusinessReviewAction"],
    reviewReason?: string,
  ) {
    if (
      mutation.locked ||
      mutation.conflict ||
      changed ||
      !view?.businessEntries.some((item) => item.id === entry.id && item.version === entry.version)
    )
      return;
    const reason = reviewReason?.trim() || businessReasons[action];
    const notice = { confirm: "业务已通过", reset: "业务已恢复待核", reject: "已退回，等待修正重交" };
    void mutation.run(
      (requestId) => m4Api.reviewBusiness(entry.id, { action, version: entry.version, reason }, requestId),
      notice[action],
      ({ entry }) => applyBusiness(entry, entry.reviewHistory),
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
    applyBusiness,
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

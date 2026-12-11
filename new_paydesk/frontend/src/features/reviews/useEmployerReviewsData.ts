import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m4Api, type M4Schemas, type ReviewDetail } from "@/api/m4";
import type { ImagePreview } from "@/components/handoff/HandoffDetails";
import { centsToYuanInput, getBeijingTodayYmd } from "@/lib/format";
import { moneyInput, requireReason } from "@/features/pay/shared";
import { useM4Mutation, useScopeEpoch } from "@/features/pay/useM4Mutation";

type Draft = { start: string; end: string; reason: string; version: number; proofVersions: Record<string, number> };
export function useEmployerReviewsData() {
  const qc = useQueryClient();
  const [date, setDateValue] = React.useState(getBeijingTodayYmd);
  const [shopId, setShopValue] = React.useState("all");
  const [shiftId, setShiftId] = React.useState("");
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<ImagePreview | null>(null);
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [view, setView] = React.useState<ReviewDetail | null>(null);
  const [businessAction, setBusinessAction] = React.useState<{ entry: M4Schemas["ReviewBusinessItem"]; action: "confirm" | "reset" } | null>(null);
  const mutation = useM4Mutation(`review:${date}:${shopId}:${shiftId}`);
  const scopeEpoch = useScopeEpoch(`${date}:${shopId}:${shiftId}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const overview = useQuery({ queryKey: ["m4", "reviews", date, shopId], queryFn: () => m4Api.reviews({ date, shopId: shopId === "all" ? undefined : shopId }) });
  const detail = useQuery({ queryKey: ["m4", "review", shiftId], queryFn: () => m4Api.review(shiftId), enabled: Boolean(shiftId), refetchOnWindowFocus: false });
  React.useEffect(() => {
    setPreview(null); setBusinessAction(null); setDrafts({}); setView(null);
  }, [date, shopId, shiftId]);
  React.useEffect(() => {
    if (!detail.data || detail.data.shift.id !== shiftId) return;
    setView(old => old?.shift.id === shiftId ? old : detail.data!);
    setDrafts(old => Object.keys(old).length ? old : makeDrafts(detail.data!));
  }, [detail.data, shiftId]);
  function makeDraft(shop: ReviewDetail["shops"][number]): Draft { return {
      start: centsToYuanInput(shop.startCents), end: centsToYuanInput(shop.endCents), reason: "", version: shop.version,
      proofVersions: { ...shop.currentProofVersions },
    }; }
  function makeDrafts(value: ReviewDetail) { return Object.fromEntries(value.shops.map(shop => [shop.shopId, makeDraft(shop)])); }
  const changed = Boolean(view && detail.data && (view.shops.some(shop => {
    const latest = detail.data!.shops.find(item => item.shopId === shop.shopId);
    return !latest || latest.version !== shop.version || JSON.stringify(latest.currentProofVersions) !== JSON.stringify(shop.currentProofVersions);
  }) || view.businessEntries.some(entry => { const latest = detail.data!.businessEntries.find(item => item.id === entry.id); return !latest || latest.version !== entry.version || latest.checkedStatus !== entry.checkedStatus; }) || view.businessEntries.length !== detail.data.businessEntries.length));
  function patch(shop: string, values: Partial<Draft>) {
    if (mutation.locked || mutation.conflict || changed) return;
    setDrafts(old => ({ ...old, [shop]: { ...old[shop], ...values } }));
  }
  function save(shop: string, action: "draft" | "confirm") {
    if (mutation.locked || mutation.conflict || changed) return;
    const draft = drafts[shop];
    if (!draft) return;
    try {
      const startCents = draft.start.trim() ? moneyInput(draft.start) : null;
      const endCents = draft.end.trim() ? moneyInput(draft.end) : null;
      if ((draft.start.trim() && startCents === null) || (draft.end.trim() && endCents === null)) throw new Error("起止金额须为非负金额，最多两位小数且不超过安全整数范围");
      if (action === "confirm" && (startCents === null || endCents === null || !draft.proofVersions.start || !draft.proofVersions.end)) throw new Error("确认前须有上下班两套凭证及完整起止金额");
      const body: M4Schemas["SaveShopReviewRequest"] = { action, version: draft.version, startCents, endCents, proofVersions: { ...draft.proofVersions }, reason: requireReason(draft.reason) };
      void mutation.run(requestId => m4Api.saveReview(shiftId, shop, body, requestId), action === "confirm" ? "该店核对已确认" : "核对草稿已保存", result => {
        const saved = result.shops.find(item => item.shopId === shop)!;
        setView(old => old ? { ...old, shops: old.shops.map(item => item.shopId === shop ? saved : item) } : old);
        setDrafts(old => ({ ...old, [shop]: makeDraft(saved) }));
        qc.setQueryData(["m4", "review", shiftId], result);
      });
    } catch (err) { mutation.setError((err as Error).message); }
  }
  function reviewBusiness(reason = "") {
    if (!businessAction || mutation.locked || mutation.conflict || changed) return;
    const { entry, action } = businessAction;
    try {
      const body = { action, version: entry.version, reason: requireReason(reason) };
      void mutation.run(requestId => m4Api.reviewBusiness(entry.id, body, requestId), action === "confirm" ? "业务已确认" : "业务已退回待核", result => {
        setBusinessAction(null);
        setView(old => old ? { ...old, businessEntries: old.businessEntries.map(item => item.id === entry.id ? result.entry : item) } : old);
      });
    } catch (err) { mutation.setError((err as Error).message); }
  }
  return { date, setDate: (value: string) => { setDateValue(value); setShiftId(""); }, shopId, setShopId: (value: string) => { setShopValue(value); setShiftId(""); }, shiftId, setShiftId,
    shops: shops.data?.items ?? [], overview, detail: { ...detail, data: view?.shift.id === shiftId ? view : undefined }, changed, drafts, patch, save, mutation, mobileOpen, setMobileOpen, preview, setPreview, businessAction, setBusinessAction, reviewBusiness,
    refresh: async () => { const epoch = scopeEpoch.current.epoch; setPreview(null); const result = await detail.refetch(); if (result.data && scopeEpoch.current.epoch === epoch) { setView(result.data); setDrafts(makeDrafts(result.data)); mutation.clear(); } },
  };
}

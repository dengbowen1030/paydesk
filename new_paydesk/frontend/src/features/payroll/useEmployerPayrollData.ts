import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m4Api, type M4Schemas, type PayrollDetail } from "@/api/m4";
import { centsToYuanInput, getBeijingTodayYmd, parsePercentToRateBp, rateBpToPercentInput } from "@/lib/format";
import { useM4Mutation, useScopeEpoch } from "@/features/pay/useM4Mutation";
import { moneyInput, requireReason } from "@/features/pay/shared";

type Input = { shopId: string; version: number; rate: string; ad: string; formulaId: string };
export function useEmployerPayrollData() {
  const qc = useQueryClient();
  const [date, setDateValue] = React.useState(getBeijingTodayYmd);
  const [shopId, setShopValue] = React.useState("all");
  const [shiftId, setShiftId] = React.useState("");
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [inputs, setInputs] = React.useState<Record<string, Input>>({});
  const [view, setView] = React.useState<PayrollDetail | null>(null);
  const [reason, setReason] = React.useState("");
  const [freezeOpen, setFreezeOpen] = React.useState(false);
  const mutation = useM4Mutation(`payroll:${date}:${shopId}:${shiftId}`);
  const scopeEpoch = useScopeEpoch(`${date}:${shopId}:${shiftId}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const formulas = useQuery({ queryKey: ["m4", "formulas"], queryFn: m4Api.formulas });
  const overview = useQuery({ queryKey: ["m4", "payrolls", date, shopId], queryFn: () => m4Api.payrolls({ date, shopId: shopId === "all" ? undefined : shopId }) });
  const detail = useQuery({ queryKey: ["m4", "payroll", shiftId], queryFn: () => m4Api.payroll(shiftId), enabled: Boolean(shiftId), refetchOnWindowFocus: false });
  React.useEffect(() => { setReason(""); setFreezeOpen(false); setInputs({}); setView(null); }, [shiftId, date, shopId]);
  function makeInputs(value: PayrollDetail) { return Object.fromEntries(value.shops.map(shop => [shop.shopId, { shopId: shop.shopId, version: shop.inputVersion, rate: rateBpToPercentInput(shop.rateBp), ad: centsToYuanInput(shop.adCents), formulaId: shop.formulaId }])); }
  React.useEffect(() => {
    if (detail.data?.shift.id === shiftId) { setView(old => old?.shift.id === shiftId ? old : detail.data!); setInputs(old => Object.keys(old).length ? old : makeInputs(detail.data!)); }
  }, [detail.data, shiftId]);
  const changed = Boolean(view && detail.data && (view.sourceHash !== detail.data.sourceHash || view.latestRevision !== detail.data.latestRevision || view.shops.some(shop => detail.data!.shops.find(item => item.shopId === shop.shopId)?.inputVersion !== shop.inputVersion)));
  function accept(value: PayrollDetail) { setView(value); setInputs(makeInputs(value)); qc.setQueryData(["m4", "payroll", shiftId], value); }
  const dirty = Boolean(view?.shops.some(shop => { const input = inputs[shop.shopId]; return input && (input.rate !== rateBpToPercentInput(shop.rateBp) || input.ad !== centsToYuanInput(shop.adCents) || input.formulaId !== shop.formulaId); }));
  function saveInputs() {
    if (mutation.locked || mutation.conflict || changed || !view) return;
    try {
      const items = Object.values(inputs).map(input => {
        const rateBp = parsePercentToRateBp(input.rate), adCents = moneyInput(input.ad);
        if (rateBp === null || adCents === null || !input.formulaId) throw new Error("请为每店填写有效提成（0–100%）、非负投流费和公式");
        return { shopId: input.shopId, version: input.version, rateBp, adCents, formulaId: input.formulaId };
      });
      const body: M4Schemas["SavePayrollShopInputsRequest"] = { items, reason: requireReason(reason) };
      void mutation.run(id => m4Api.saveInputs(shiftId, body, id), "各店参数已保存，后端预览已更新", accept);
    } catch (err) { mutation.setError((err as Error).message); }
  }
  function freeze(reason = "") {
    const current = view;
    if (!current || mutation.locked || mutation.conflict || changed || dirty || !current.readyForSnapshot) return;
    try {
      const body = { sourceHash: current.sourceHash, latestRevision: current.latestRevision, shopInputVersions: Object.fromEntries(current.shops.map(shop => [shop.shopId, shop.inputVersion])), reason: requireReason(reason) };
      void mutation.run(id => m4Api.snapshot(shiftId, body, id), "逐店工资快照已冻结", result => { setFreezeOpen(false); accept(result); });
    } catch (err) { mutation.setError((err as Error).message); }
  }
  return { date, setDate: (value: string) => { setDateValue(value); setShiftId(""); }, shopId, setShopId: (value: string) => { setShopValue(value); setShiftId(""); }, shiftId, setShiftId, shops: shops.data?.items ?? [], formulas: formulas.data?.items ?? [], overview, detail: { ...detail, data: view?.shift.id === shiftId ? view : undefined }, inputs, reason, setReason, dirty, changed, freezeOpen, setFreezeOpen,
    patch: (shop: string, patch: Partial<Input>) => { if (!mutation.locked && !mutation.conflict) setInputs(old => ({ ...old, [shop]: { ...old[shop], ...patch } })); }, saveInputs, freeze, mutation, mobileOpen, setMobileOpen,
    refresh: async () => { const epoch = scopeEpoch.current.epoch; const result = await detail.refetch(); if (result.data && scopeEpoch.current.epoch === epoch) { accept(result.data); mutation.clear(); } },
  };
}

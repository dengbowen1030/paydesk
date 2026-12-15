import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m4Api, type Adjustment, type M4Schemas } from "@/api/m4";
import { getBeijingTodayYmd, centsToYuanInput } from "@/lib/format";
import { MAX_POSITIVE_CENTS, moneyInput, requireReason } from "@/features/pay/shared";
import { useM4Mutation } from "@/features/pay/useM4Mutation";

type Draft = {
  id: string | null;
  version: number;
  historical: boolean;
  shopId: string;
  employeeId: string;
  date: string;
  type: M4Schemas["AdjustmentType"];
  nature: M4Schemas["AdjustmentNature"];
  amount: string;
  note: string;
  reason: string;
};
export function useEmployerAdjustmentsData(onSaved?: (item: Adjustment) => void) {
  const [month, setMonthValue] = React.useState(() => getBeijingTodayYmd().slice(0, 7));
  const [shopId, setShopValue] = React.useState("all");
  const [employeeId, setEmployeeValue] = React.useState("all");
  const [includeVoided, setIncludeVoided] = React.useState(true);
  const [original, setOriginal] = React.useState<Adjustment | null>(null);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [voidTarget, setVoidTarget] = React.useState<Adjustment | null>(null);
  const [historicalConfirm, setHistoricalConfirm] = React.useState(false);
  const intent = voidTarget ? "void:" + voidTarget.id : (draft?.id ?? "new");
  const mutation = useM4Mutation(`adjustments:${month}:${shopId}:${employeeId}:${intent}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const users = useQuery({ queryKey: ["users"], queryFn: () => m1Api.listUsers() });
  const query = useQuery({
    queryKey: ["m4", "adjustments", month, shopId, employeeId, includeVoided],
    queryFn: () =>
      m4Api.adjustments({
        month: month || undefined,
        shopId: shopId === "all" ? undefined : shopId,
        employeeId: employeeId === "all" ? undefined : employeeId,
        includeVoided,
      }),
  });
  function clearEditor() {
    setOriginal(null);
    setDraft(null);
    setVoidTarget(null);
    setHistoricalConfirm(false);
  }
  function open(item?: Adjustment, nature: Draft["nature"] = "bonus") {
    if (mutation.locked || item?.voided || item?.canModify === false) return;
    mutation.clear();
    setOriginal(item ?? null);
    const today = getBeijingTodayYmd();
    setDraft(
      item
        ? {
            id: item.id,
            version: item.version,
            historical: item.isHistorical || item.legacyLocked,
            shopId: item.shopId,
            employeeId: item.employeeId,
            date: item.date,
            type: item.type,
            nature: item.nature,
            amount: centsToYuanInput(item.amountCents),
            note: item.note,
            reason: "",
          }
        : {
            id: null,
            version: 0,
            historical: false,
            shopId: shopId === "all" ? "" : shopId,
            employeeId: employeeId === "all" ? "" : employeeId,
            date: today.startsWith(month) ? today : month + "-01",
            type: "临时奖惩",
            nature,
            amount: "",
            note: "",
            reason: "",
          },
    );
  }
  function save(confirmed = false) {
    if (!draft || mutation.locked || mutation.conflict || original?.canModify === false) return;
    try {
      const amountCents = moneyInput(draft.amount);
      if (amountCents === null || amountCents <= 0 || amountCents > MAX_POSITIVE_CENTS)
        throw new Error("金额须大于 0，最多两位小数且不超过 999999999.99 元");
      if (!draft.shopId || !draft.employeeId || !draft.date) throw new Error("请选择门店、员工及归属日期");
      const targetEmployee = users.data?.items.find((user) => user.id === draft.employeeId);
      const targetShop = shops.data?.items.find((shop) => shop.id === draft.shopId);
      if (!draft.historical && (targetEmployee?.role !== "employee" || targetEmployee.status !== "approved"))
        throw new Error("归属员工须为已通过审核的在职员工");
      if (!draft.historical && targetShop?.status !== "active") throw new Error("归属门店须为在营门店");
      const body: M4Schemas["CreateAdjustmentRequest"] = {
        shopId: draft.shopId,
        employeeId: draft.employeeId,
        date: draft.date,
        type: draft.type,
        nature: draft.nature,
        amountCents,
        note: draft.note,
        reason: requireReason(draft.reason),
      };
      const recordId = draft.id,
        version = draft.version;
      if (draft.historical && !confirmed) {
        setHistoricalConfirm(true);
        return;
      }
      void mutation.run(
        (id) =>
          recordId
            ? m4Api.updateAdjustment(recordId, { ...body, version }, id)
            : m4Api.createAdjustment(body, id),
        recordId ? "奖惩已更新" : "奖惩已新增",
        ({ adjustment }) => {
          setMonthValue(body.date.slice(0, 7));
          if (employeeId !== "all") setEmployeeValue(body.employeeId);
          if (shopId !== "all") setShopValue(body.shopId);
          clearEditor();
          onSaved?.(adjustment);
        },
      );
    } catch (err) {
      mutation.setError((err as Error).message);
    }
  }
  function voidRecord(reason = "") {
    if (
      !voidTarget ||
      voidTarget.voided ||
      voidTarget.canModify === false ||
      mutation.locked ||
      mutation.conflict
    )
      return;
    try {
      const target = voidTarget,
        body = { version: target.version, reason: requireReason(reason) };
      void mutation.run(
        (id) => m4Api.voidAdjustment(target.id, body, id),
        "奖惩已作废并保留历史",
        clearEditor,
      );
    } catch (err) {
      mutation.setError((err as Error).message);
    }
  }
  return {
    month,
    setMonth: (value: string) => {
      setMonthValue(value);
      clearEditor();
    },
    shopId,
    setShopId: (value: string) => {
      setShopValue(value);
      clearEditor();
    },
    employeeId,
    setEmployeeId: (value: string) => {
      setEmployeeValue(value);
      clearEditor();
    },
    includeVoided,
    setIncludeVoided,
    original,
    shopsQuery: shops,
    usersQuery: users,
    shops: shops.data?.items ?? [],
    users: users.data?.items ?? [],
    query,
    draft,
    patch: (patch: Partial<Draft>) => {
      if (!mutation.locked && !mutation.conflict && !historicalConfirm)
        setDraft((old) => (old ? { ...old, ...patch } : null));
    },
    open,
    close: () => {
      if (!mutation.locked) {
        clearEditor();
        mutation.clear();
      }
    },
    save,
    mutation,
    voidTarget,
    setVoidTarget,
    voidRecord,
    historicalConfirm,
    setHistoricalConfirm,
    refresh: async () => {
      clearEditor();
      mutation.clear();
      await query.refetch();
    },
  };
}

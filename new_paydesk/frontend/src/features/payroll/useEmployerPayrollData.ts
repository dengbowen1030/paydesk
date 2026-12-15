import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m4Api, type M4Schemas, type PayrollDetail } from "@/api/m4";
import { addDaysYmd, formatCents, getBeijingTodayYmd, parsePercentToRateBp } from "@/lib/format";
import { useM4Mutation, useScopeEpoch } from "@/features/pay/useM4Mutation";
import { moneyInput, requireReason, weekDates } from "@/features/pay/shared";

import { groupByEmployee } from "./weeklyPayroll";

function fixedInput(value: number | null) {
  return value == null ? "" : formatCents(value, { showSymbol: false }).replaceAll(",", "");
}

type Input = { shopId: string; version: number; rate: string; ad: string; formulaId: string };
export function useEmployerPayrollData(initialDate?: string, initialShiftId = "") {
  const qc = useQueryClient();
  const [date, setDateValue] = React.useState(() => initialDate ?? addDaysYmd(getBeijingTodayYmd(), -7));
  const [shopId, setShopValue] = React.useState("all");
  const [shiftId, setShiftId] = React.useState(initialShiftId);
  const [inputs, setInputs] = React.useState<Record<string, Input>>({});
  const [view, setView] = React.useState<PayrollDetail | null>(null);
  const [reason, setReason] = React.useState("");
  const mutation = useM4Mutation(`payroll:${date}:${shopId}:${shiftId}`);
  const scopeEpoch = useScopeEpoch(`${date}:${shopId}:${shiftId}`);
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const formulas = useQuery({ queryKey: ["m4", "formulas"], queryFn: m4Api.formulas });
  const days = weekDates(date);
  const weekStart = days[0];
  const week = useQuery({
    queryKey: ["m4", "payroll-week", weekStart],
    queryFn: () => m4Api.payrollWeek(weekStart),
    refetchOnMount: "always",
  });
  const employees = React.useMemo(() => groupByEmployee(week.data), [week.data]);
  const weekMutation = useM4Mutation("payroll-week:" + weekStart);
  const detail = useQuery({
    queryKey: ["m4", "payroll", shiftId],
    queryFn: () => m4Api.payroll(shiftId),
    enabled: Boolean(shiftId),
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
  const row = week.data?.items.find((item) => item.shift.id === shiftId);
  const currentDetail = detail.data;
  // Opening a shift can reveal a change made since the weekly list was read.
  const outOfSync = Boolean(
    row &&
      currentDetail &&
      (row.sourceHash !== currentDetail.sourceHash ||
        row.latestRevision !== currentDetail.latestRevision ||
        currentDetail.shops.some((shop) => row.shopInputVersions[shop.shopId] !== shop.inputVersion)),
  );
  React.useEffect(() => {
    setReason("");
    setInputs({});
    setView(null);
  }, [shiftId, date, shopId]);
  function makeInputs(value: PayrollDetail) {
    return Object.fromEntries(
      value.shops.map((shop) => [
        shop.shopId,
        {
          shopId: shop.shopId,
          version: shop.inputVersion,
          rate: fixedInput(shop.rateBp),
          ad: fixedInput(shop.adCents),
          formulaId: shop.formulaId,
        },
      ]),
    );
  }
  const dirty = Boolean(
    view?.shops.some((shop) => {
      const input = inputs[shop.shopId];
      return (
        input &&
        (input.rate !== fixedInput(shop.rateBp) ||
          input.ad !== fixedInput(shop.adCents) ||
          input.formulaId !== shop.formulaId)
      );
    }),
  );
  React.useEffect(() => {
    // Do not seed an editable form with stale data while a prior mutation is being reconciled.
    const current = detail.data;
    if (detail.isFetching || detail.isError || !current || current.shift.id !== shiftId) return;
    if (dirty && view?.shift.id === shiftId) return;
    if (view !== current) {
      setView(current);
      setInputs(makeInputs(current));
    }
  }, [detail.data, detail.isFetching, detail.isError, shiftId, dirty, view]);
  const changed = Boolean(
    view &&
      detail.data &&
      (view.sourceHash !== detail.data.sourceHash ||
        view.latestRevision !== detail.data.latestRevision ||
        view.shops.some(
          (shop) =>
            detail.data!.shops.find((item) => item.shopId === shop.shopId)?.inputVersion !==
            shop.inputVersion,
        )),
  );
  function accept(value: PayrollDetail) {
    setView(value);
    setInputs(makeInputs(value));
    qc.setQueryData(["m4", "payroll", shiftId], value);
  }
  function saveInputs() {
    if (mutation.locked || weekMutation.locked || mutation.conflict || changed || !view || !dirty) return;
    try {
      const items = Object.values(inputs).map((input) => {
        const rateBp = parsePercentToRateBp(input.rate),
          adCents = moneyInput(input.ad);
        if (rateBp === null || adCents === null || !input.formulaId)
          throw new Error("请为每店填写有效提成（0–100%）、非负投流费和公式");
        return { shopId: input.shopId, version: input.version, rateBp, adCents, formulaId: input.formulaId };
      });
      const body: M4Schemas["SavePayrollShopInputsRequest"] = { items, reason: requireReason(reason) };
      void mutation.run(
        (id) => m4Api.saveInputs(shiftId, body, id),
        "各店参数已保存，后端预览已更新",
        accept,
      );
    } catch (err) {
      mutation.setError((err as Error).message);
    }
  }
  const canConfirmWeek =
    week.data?.weekStart === weekStart &&
    !(
      week.isFetching ||
      week.isError ||
      outOfSync ||
      weekMutation.locked ||
      weekMutation.conflict ||
      mutation.locked ||
      mutation.conflict ||
      dirty ||
      changed
    );
  // Confirmation always uses the unfiltered weekly response, including already valid shifts.
  function confirmWeek(employeeId: string) {
    const employee = employees.find((item) => item.id === employeeId);
    if (!canConfirmWeek || !employee?.canConfirm || employee.amount == null) return;
    const body: M4Schemas["ConfirmPayrollWeekRequest"] = {
      weekStart,
      employeeId,
      reason: `确认 ${weekStart} 至 ${days[6]} 的整周工资`,
      items: employee.rows.map(({ shift, sourceHash, latestRevision, shopInputVersions }) => ({
        shiftId: shift.id,
        sourceHash,
        latestRevision,
        shopInputVersions,
      })),
    };
    void weekMutation.run(
      (id) => m4Api.confirmPayrollWeek(body, id),
      `${employee.name}周工资已确认 · ${employee.rows.length} 班 · ${formatCents(employee.amount)}`,
    );
  }
  return {
    date,
    setDate: (value: string) => {
      setDateValue(value);
      setShiftId("");
    },
    shopId,
    setShopId: (value: string) => {
      setShopValue(value);
      setShiftId("");
    },
    shiftId,
    setShiftId,
    shops: shops.data?.items ?? [],
    formulas: formulas.data?.items ?? [],
    employees,
    detail: { ...detail, data: view?.shift.id === shiftId ? view : undefined },
    inputs,
    reason,
    setReason,
    dirty,
    changed,
    outOfSync,
    canConfirmWeek,
    weekMutation,
    week,
    days,
    formulaError: formulas.error,
    patch: (shop: string, patch: Partial<Input>) => {
      if (!mutation.locked && !mutation.conflict && !changed)
        setInputs((old) => ({ ...old, [shop]: { ...old[shop], ...patch } }));
    },
    saveInputs,
    confirmWeek,
    mutation,
    discardInputs: () => {
      if (mutation.locked) return;
      if (view) setInputs(makeInputs(view));
      setReason("");
      if (!mutation.conflict) mutation.clear();
    },
    refreshWeek: async () => {
      const results = await Promise.all([week.refetch(), shiftId && detail.refetch()]);
      if (results[0].isSuccess) weekMutation.clear();
    },
    refresh: async () => {
      const epoch = scopeEpoch.current.epoch;
      const [result] = await Promise.all([detail.refetch(), week.refetch()]);
      if (result.isSuccess && result.data && scopeEpoch.current.epoch === epoch) {
        accept(result.data);
        mutation.clear();
      }
    },
  };
}

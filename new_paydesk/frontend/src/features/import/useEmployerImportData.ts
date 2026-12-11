import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m1Api } from "@/api/m1";
import { m5Api, saveDownload, type M5, type LegacyShift } from "@/api/m5";
import { getBeijingTodayYmd, centsToYuanInput, parsePercentToRateBp, rateBpToPercentInput } from "@/lib/format";
import { requireReason } from "@/features/pay/shared";
import { cents, monthRange } from "@/features/finance/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";
import type { ShiftKey } from "@/api/types";

export const legacyModuleFields = [["commuteStart", "上班数据"], ["commuteEnd", "下班数据"], ["refund", "退款"], ["transfer", "转账"], ["commission", "佣金 / 顾客用存款"], ["deposit", "顾客存款"], ["cost", "成本"], ["afterSales", "售后"]] as const;
export type ModuleKey = typeof legacyModuleFields[number][0];
type Cell = { value: string; checked: boolean };
type Draft = { id: string | null; importId: string | null; version: number; shopId: string; employeeId: string; date: string; slot: ShiftKey; rate: string; adSpend: string; formulaExpr: string; note: string; reason: string; modules: Record<ModuleKey, Cell[]>; history: M5["LegacyRevisionItem"][] };
const emptyModules = (): Record<ModuleKey, Cell[]> => ({ commuteStart: [], commuteEnd: [], refund: [], transfer: [], commission: [], deposit: [], cost: [], afterSales: [] });
const defaultFormula = "ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)";
export function parseLegacyModules(modules: Record<ModuleKey, Cell[]>): M5["LegacyModules"] {
  return Object.fromEntries(legacyModuleFields.map(([key, label]) => [key, modules[key].map(cell => cents(cell.value, label, true))])) as M5["LegacyModules"];
}
export function useEmployerImportData() {
  const qc = useQueryClient();
  const [file, setFile] = React.useState<File | null>(null), [batchId, setBatchId] = React.useState("");
  const [preview, setPreview] = React.useState<M5["ImportPreviewResponse"] | null>(null);
  const [shopMappings, setShopMappings] = React.useState<M5["LegacyMappingChoice"][]>([]), [employeeMappings, setEmployeeMappings] = React.useState<M5["LegacyMappingChoice"][]>([]), [conflicts, setConflicts] = React.useState<M5["LegacyConflictChoice"][]>([]);
  const [commitOpen, setCommitOpen] = React.useState(false), [commitReason, setCommitReason] = React.useState("");
  const [result, setResult] = React.useState<M5["CommitImportResponse"] | null>(null), [showPasswords, setShowPasswords] = React.useState(false);
  const accountsWithPasswords = result?.accounts.filter(account => account.initialPassword.trim().length > 0) ?? [];
  const accountsNeedingReset = result?.accounts.filter(account => !account.initialPassword.trim()) ?? [];
  const [month, setMonth] = React.useState(getBeijingTodayYmd().slice(0, 7)), [shopId, setShopId] = React.useState("all"), [employeeId, setEmployeeId] = React.useState("all"), [offset, setOffset] = React.useState(0), [mobileOpen, setMobileOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft | null>(null), [revisionOpen, setRevisionOpen] = React.useState(false), [reading, setReading] = React.useState(false);
  const mutation = useM5Mutation(`import:${batchId}:${draft?.id ?? "new"}`);
  const batches = useQuery({ queryKey: ["m5", "imports"], queryFn: m5Api.imports });
  const batch = useQuery({ queryKey: ["m5", "import", batchId], queryFn: () => m5Api.import(batchId), enabled: Boolean(batchId) });
  const reconciliation = useQuery({ queryKey: ["m5", "reconciliation", batchId], queryFn: () => m5Api.reconciliation(batchId), enabled: Boolean(batchId) });
  const shops = useQuery({ queryKey: ["shops"], queryFn: m1Api.listShops });
  const users = useQuery({ queryKey: ["users"], queryFn: () => m1Api.listUsers() });
  const shifts = useQuery({ queryKey: ["m5", "legacy-shifts", month, shopId, employeeId, offset], queryFn: () => m5Api.shifts({ ...monthRange(month), shopId: shopId === "all" ? undefined : shopId, employeeId: employeeId === "all" ? undefined : employeeId, offset, limit: 50 }), enabled: Boolean(month) });
  function acceptPreview(value: M5["ImportPreviewResponse"]) {
    setPreview(value); setCommitOpen(false); setCommitReason("");
    const choices = (items: M5["LegacyMappingCandidate"][]) => items.map(item => ({ legacyId: item.legacyId, targetId: item.suggestedAction === "link" && item.candidateIds.length === 1 ? item.candidateIds[0] : null, name: item.name }));
    setShopMappings(choices(value.shops)); setEmployeeMappings(choices(value.employees));
    setConflicts(value.conflicts.map(item => ({ key: item.key, action: "skip", version: item.currentVersion ?? undefined })));
  }
  React.useEffect(() => { if (batch.data && (batch.data.batch.id !== preview?.batch.id || batch.data.batch.version !== preview?.batch.version)) acceptPreview(batch.data); }, [batch.data, preview?.batch.id, preview?.batch.version]);
  function chooseBatch(value: string) { if (!mutation.locked) { setBatchId(value); setPreview(null); setResult(null); setShowPasswords(false); mutation.clear(); } }
  function prepare() {
    if (!file || mutation.locked) return;
    if (file.size > 4 * 1024 * 1024) { mutation.setError("JSON 原档不能超过 4 MiB"); return; }
    const selected = file;
    void mutation.run(requestId => m5Api.previewImport(selected, requestId), "原档已留存并完成体检", value => { qc.setQueryData(["m5", "import", value.batch.id], value); setBatchId(value.batch.id); acceptPreview(value); setResult(null); });
  }
  function commit() {
    if (!preview || mutation.locked || mutation.conflict) return;
    try {
      const target = preview.batch.id, body: M5["CommitImportRequest"] = { version: preview.batch.version, shops: shopMappings, employees: employeeMappings, conflicts, reason: requireReason(commitReason) };
      void mutation.run(requestId => m5Api.commitImport(target, body, requestId), "导入结果已保存", value => { setCommitOpen(false); setResult(value); setShowPasswords(false); if (value.batch.shiftRange.firstDate) { setMonth(value.batch.shiftRange.firstDate.slice(0, 7)); setOffset(0); } });
    } catch (error) { mutation.setError((error as Error).message); }
  }
  function updateMapping(kind: "shops" | "employees", index: number, patch: Partial<M5["LegacyMappingChoice"]>) {
    if (mutation.locked || commitOpen) return;
    const set = kind === "shops" ? setShopMappings : setEmployeeMappings; set(items => items.map((item, position) => position === index ? { ...item, ...patch } : item));
  }
  function downloadOriginal() { if (preview?.batch.originalAvailable) { const target = preview.batch; void mutation.run(() => m5Api.original(target.id), "原始备份已下载", blob => saveDownload(blob, target.name.endsWith(".json") ? target.name : `${target.name}.json`)); } }
  function downloadAccounts() {
    if (!accountsWithPasswords.length) return;
    const csv = ["姓名,初始密码", ...accountsWithPasswords.map(item => `"${item.name.replaceAll('"', '""')}","${item.initialPassword.replaceAll('"', '""')}"`)].join("\r\n");
    saveDownload(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), "paydesk-initial-accounts.csv");
  }
  async function openShift(item?: LegacyShift) {
    if (mutation.locked || reading) return; mutation.clear();
    if (!item) { setDraft({ id: null, importId: null, version: 0, shopId: shopId === "all" ? "" : shopId, employeeId: employeeId === "all" ? "" : employeeId, date: getBeijingTodayYmd(), slot: "morning", rate: "70", adSpend: "0", formulaExpr: defaultFormula, note: "", reason: "", modules: emptyModules(), history: [] }); return; }
    setReading(true);
    try { const value = (await m5Api.shift(item.id)).shift; setDraft({ id: value.id, importId: value.importId, version: value.version, shopId: value.shopId, employeeId: value.employeeId, date: value.date, slot: value.slot, rate: rateBpToPercentInput(value.rateBp), adSpend: centsToYuanInput(value.adSpendCents), formulaExpr: value.formulaExpr, note: value.note, reason: "", modules: Object.fromEntries(legacyModuleFields.map(([key]) => [key, value.modules[key].map((amount, index) => ({ value: centsToYuanInput(amount), checked: (value.checkedModules[key] ?? [])[index] ?? false }))])) as Record<ModuleKey, Cell[]>, history: value.history ?? [] }); }
    catch (error) { mutation.setError((error as Error).message); } finally { setReading(false); }
  }
  function saveShift(confirmed = false) {
    if (!draft || mutation.locked || mutation.conflict) return;
    try {
      if (!draft.shopId || !draft.employeeId || !draft.date) throw new Error("请选择门店、员工和日期");
      const rateBp = parsePercentToRateBp(draft.rate); if (rateBp === null) throw new Error("提成比例须为0–100，最多两位小数");
      const body: M5["UpdateLegacyShiftRequest"] = { importId: draft.importId, shopId: draft.shopId, employeeId: draft.employeeId, date: draft.date, slot: draft.slot, modules: parseLegacyModules(draft.modules), checkedModules: Object.fromEntries(legacyModuleFields.filter(([key]) => !key.startsWith("commute")).map(([key]) => [key, draft.modules[key].map(cell => cell.checked)])), rateBp, adSpendCents: cents(draft.adSpend, "投流"), formulaExpr: draft.formulaExpr, note: draft.note, reason: requireReason(draft.reason), version: draft.version };
      if (draft.id && !confirmed) { setRevisionOpen(true); return; }
      const target = draft.id; void mutation.run(requestId => m5Api.saveShift(target, body, requestId), target ? "历史修订已保存" : "手工补录已保存", () => { setDraft(null); setRevisionOpen(false); });
    } catch (error) { mutation.setError((error as Error).message); }
  }
  function patchDraft(patch: Partial<Draft>) { if (!mutation.locked && !revisionOpen) setDraft(value => value ? { ...value, ...patch } : value); }
  function updateCell(key: ModuleKey, index: number, patch: Partial<Cell>) { if (!draft) return; patchDraft({ modules: { ...draft.modules, [key]: draft.modules[key].map((cell, position) => position === index ? { ...cell, ...patch } : cell) } }); }
  function addCell(key: ModuleKey) { if (draft && draft.modules[key].length < 100) patchDraft({ modules: { ...draft.modules, [key]: [...draft.modules[key], { value: "", checked: false }] } }); }
  function removeCell(key: ModuleKey, index: number) { if (draft) patchDraft({ modules: { ...draft.modules, [key]: draft.modules[key].filter((_, position) => position !== index) } }); }
  return { file, setFile, batches, batch, batchId, chooseBatch, preview, prepare, shopMappings, employeeMappings, updateMapping, conflicts, setConflicts, commitOpen, setCommitOpen, commitReason, setCommitReason, commit, result, accountsWithPasswords, accountsNeedingReset, showPasswords, setShowPasswords, downloadAccounts, downloadOriginal, reconciliation,
    shops: shops.data?.items ?? [], users: users.data?.items ?? [], month, setMonth: (value: string) => { if (value) { setMonth(value); setOffset(0); } }, shopId, setShopId: (value: string) => { setShopId(value); setOffset(0); }, employeeId, setEmployeeId: (value: string) => { setEmployeeId(value); setOffset(0); }, offset, setOffset, mobileOpen, setMobileOpen, shifts, draft, openShift, patchDraft, updateCell, addCell, removeCell, saveShift, revisionOpen, setRevisionOpen, reading, mutation,
    closeDraft: () => { if (!mutation.locked) { setDraft(null); setRevisionOpen(false); mutation.clear(); } },
    refresh: async () => { mutation.clear(); if (batchId) { const updated = (await batch.refetch()).data; if (updated) acceptPreview(updated); } await shifts.refetch(); } };
}

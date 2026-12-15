import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { m5Api, saveDownload, type M5 } from "@/api/m5";
import { resetAllCsrfTokens } from "@/api/client";
import { requireReason } from "@/features/pay/shared";
import { useM5Mutation } from "@/features/finance/useM5Mutation";

export function useBackupStatus() {
  return useQuery({ queryKey: ["m5", "backups"], queryFn: m5Api.backups, staleTime: 15000,
    refetchInterval: query => query.state.data?.jobs?.some(job => job.status === "queued" || job.status === "running") ? 3000 : 60000 });
}
export function useEmployerBackupsData() {
  const qc = useQueryClient(), query = useBackupStatus();
  const [kind, setKind] = React.useState<"full" | "snapshot">("full"), [reason, setReason] = React.useState("手动备份");
  const [file, setFileValue] = React.useState<File | null>(null), [preview, setPreview] = React.useState<M5["RestorePreviewResponse"] | null>(null), [restoreOpen, setRestoreOpen] = React.useState(false);
  const [diagnostics, setDiagnostics] = React.useState<M5["DiagnosticsResponse"] | null>(null);
  const [createdJob, setCreatedJob] = React.useState<M5["BackupJobItem"] | null>(null);
  const mutation = useM5Mutation("backups");
  function create() {
    if (mutation.locked) return;
    try { const body = { kind, reason: requireReason(reason) }; void mutation.run(requestId => m5Api.createBackup(body, requestId), "备份任务已建立，请等待完成", result => setCreatedJob(result.job)); }
    catch (error) { mutation.setError((error as Error).message); }
  }
  function download(job: M5["BackupJobItem"]) { if (!mutation.locked && job.downloadable) void mutation.run(() => m5Api.downloadBackup(job.id), "完整备份已下载", blob => saveDownload(blob, `paydesk-backup-${job.id}.zip`)); }
  function prepareRestore() {
    if (!file || mutation.locked) return;
    if (file.size > 8 * 1024 ** 3) { mutation.setError("恢复包不能超过 8 GiB"); return; }
    const selected = file; setPreview(null);
    void mutation.run(requestId => m5Api.previewRestore(selected, requestId), "恢复包预检已完成", setPreview);
  }
  function restore(reason = "") {
    if (!preview?.canApply || mutation.locked) return;
    try { const target = preview, body = { version: target.version, reason: requireReason(reason) };
      void mutation.run(requestId => m5Api.restore(target.id, body, requestId), "数据已恢复，请重新登录", result => {
        if (result.success && result.requiresRelogin) { resetAllCsrfTokens(); qc.clear(); window.location.assign(`${import.meta.env.BASE_URL}login`); }
      });
    } catch (error) { mutation.setError((error as Error).message); }
  }
  function diagnose() {
    if (mutation.locked) return;
    setDiagnostics(null);
    void mutation.run(() => m5Api.diagnostics(), "只读诊断已完成", setDiagnostics);
  }
  return { query, kind, setKind, reason, setReason, createdJob, setCreatedJob, create, download, file, setFile: (value: File | null) => { setFileValue(value); setPreview(null); setRestoreOpen(false); }, preview, prepareRestore, restoreOpen, setRestoreOpen, restore, diagnostics, diagnose, mutation };
}

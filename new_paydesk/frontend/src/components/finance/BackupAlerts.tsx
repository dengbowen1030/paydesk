import { Link } from "react-router-dom";
import { useBackupStatus } from "@/features/backups/useEmployerBackupsData";

export function BackupAlerts() {
  const query = useBackupStatus(), alerts = query.data?.alerts?.filter(alert => ["CAPACITY_75", "CAPACITY_85", "BACKUP_FAILED", "OFFSITE_FAILED"].includes(alert.code)) ?? [];
  if (!alerts.length) return null;
  return <div className="mb-4 space-y-2" role="status">{alerts.map(alert => <div key={alert.code} className={`rounded-lg border p-3 text-sm ${alert.level === "critical" ? "border-rose-200 bg-rose-50 text-rose-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}><span className="break-words">{alert.message}</span> <Link className="inline-flex min-h-[44px] items-center font-medium underline" to="/employer/backups">查看备份状态</Link></div>)}</div>;
}

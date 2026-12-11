import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { useAuth } from "@/contexts/AuthContext";
import { resolveDefaultLandingPath } from "@/config/navigation";
import { formatBeijingDateTime } from "@/lib/format";

const statuses = {
  pending: {
    title: "等待店长审核",
    label: "待审核",
    lines: [
      "你的账号已创建，正在等待店长审核。",
      "请联系店长完成审核后，刷新账号状态。",
    ],
  },
  rejected: {
    title: "注册申请未通过",
    label: "注册未通过",
    lines: ["请联系店长核实姓名。", "店长可以重新批准你的注册申请。"],
  },
  disabled: {
    title: "账号已停用",
    label: "已停用",
    lines: ["当前账号已暂停使用。", "请联系店长恢复账号后，刷新账号状态。"],
  },
};
export function AccountStatusPage() {
  const navigate = useNavigate();
  const { user, refreshBootstrap, logoutAndClear } = useAuth();
  const [busy, setBusy] = useState<"refresh" | "logout" | null>(null);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  if (!user) return null;
  const meta =
    statuses[user.status as keyof typeof statuses] ?? statuses.pending;
  const refresh = async () => {
    if (busy) return;
    setBusy("refresh");
    setFailed(false);
    setNotice("");
    try {
      const result = await refreshBootstrap();
      if (!result.user) {
        toast.info("当前会话已失效，请重新登录");
        navigate("/login", { replace: true });
      } else if (result.user.status === "approved") {
        toast.success("您的账号已通过审核，正在进入工作台");
        navigate(resolveDefaultLandingPath(result.user.role), {
          replace: true,
        });
      } else
        setNotice(
          "状态已同步，当前仍为：" +
            (statuses[result.user.status as keyof typeof statuses]?.label ??
              result.user.status),
        );
    } catch {
      setFailed(true);
      setNotice("暂时无法刷新状态，原账号信息已保留，请重试。");
    } finally {
      setBusy(null);
    }
  };
  const logout = async () => {
    if (busy) return;
    setBusy("logout");
    setFailed(false);
    try {
      await logoutAndClear();
      navigate("/login", { replace: true });
    } catch (caught) {
      setFailed(true);
      setNotice(caught instanceof Error ? caught.message : "退出失败，请重试");
      toast.error("服务端会话尚未注销，请确认网络恢复后重新退出");
    } finally {
      setBusy(null);
    }
  };
  return (
    <AuthLayout
      mode="status"
      onLogout={() => void logout()}
      busy={Boolean(busy)}
    >
      <div className="pd-status-content">
        <div className="pd-auth-title">
          <p className="pd-auth-eyebrow">账号状态</p>
          <h1>{meta.title}</h1>
          <p>
            {meta.lines[0]}
            <br />
            {meta.lines[1]}
          </p>
        </div>
        <div className="space-y-4">
          <span
            className={`pd-badge ${user.status === "pending" ? "" : "pd-badge-danger"}`}
          >
            {meta.label}
          </span>
          <dl className="pd-auth-info pd-account-details">
            <div>
              <dt>姓名</dt>
              <dd>{user.name}</dd>
            </div>
            <div>
              <dt>角色</dt>
              <dd>{user.role === "manager" ? "店长" : "员工"}</dd>
            </div>
            <div>
              <dt>账号状态</dt>
              <dd>{meta.label}</dd>
            </div>
            <div>
              <dt>创建时间</dt>
              <dd>{formatBeijingDateTime(user.createdAt)}（北京时间）</dd>
            </div>
          </dl>
        </div>
        <div className="space-y-3">
          <Button
            className="pd-primary pd-auth-submit"
            disabled={Boolean(busy)}
            onClick={() => void refresh()}
          >
            {busy === "refresh" && <Loader2 className="animate-spin" />}
            {busy === "refresh" ? "刷新中…" : "刷新状态"}
          </Button>
          <Button
            variant="outline"
            className="pd-auth-submit"
            disabled={Boolean(busy)}
            onClick={() => void logout()}
          >
            {busy === "logout" ? "退出中…" : "退出登录"}
          </Button>
        </div>
        {notice && (
          <p
            className={failed ? "pd-field-error" : "pd-muted"}
            role={failed ? "alert" : "status"}
          >
            {notice}
          </p>
        )}
        <p className="pd-auth-submit-hint">
          联系店长处理后，点击“刷新状态”查看结果。
        </p>
      </div>
    </AuthLayout>
  );
}

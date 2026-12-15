import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import { ApiClientError } from "@/api/client";
import { AdminAvatar, AdminBadge, AdminIcon, adminDate } from "@/features/admin/AdminUI";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { formatBeijingDateTime } from "@/lib/format";
import {
  existingPasswordSchema,
  passwordSchema,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from "@/lib/validators";
import { DesignIcon } from "@/components/employee/PayDeskUI";
import { FieldError } from "@/components/auth/AuthLayout";

const changePwdSchema = z
  .object({
    oldPassword: existingPasswordSchema,
    newPassword: passwordSchema,
    newPasswordConfirm: passwordSchema,
  })
  .refine((vals) => vals.newPassword === vals.newPasswordConfirm, {
    path: ["newPasswordConfirm"],
    message: "两次输入的新密码不一致",
  });

type ChangePwdFormValues = z.infer<typeof changePwdSchema>;

export function AccountPage() {
  const { user, setAuthenticatedUser } = useAuth();
  const submitIntent = useSubmitIntent();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePwdFormValues>({
    resolver: zodResolver(changePwdSchema),
    defaultValues: {
      oldPassword: "",
      newPassword: "",
      newPasswordConfirm: "",
    },
  });

  if (!user) return null;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await submitIntent.execute((requestId) =>
        m1Api.changePassword(
          {
            oldPassword: values.oldPassword,
            newPassword: values.newPassword,
            newPasswordConfirm: values.newPasswordConfirm,
          },
          requestId,
        ),
      );
      // apiRequest 已自动旋转内存 sessionCsrfToken，同步更新用户公开资料
      setAuthenticatedUser(res.user);
      reset();
      toast.success("密码已修改成功，其他设备上的旧登录会话已自动吊销");
    } catch (err) {
      if (user.role === "manager" && err instanceof ApiClientError && err.code === "INVALID_CREDENTIALS") {
        setError("oldPassword", { type: "server", message: "当前密码错误，请重新输入" });
      } else {
        toast.error(err instanceof Error ? err.message : "修改密码失败");
      }
    }
  });

  if (user.role === "employee")
    return (
      <div className="pd-account-page">
        <header className="pd-page-heading">
          <h1 className="pd-page-title">个人账号</h1>
        </header>
        <div className="pd-account-grid">
          <section className="pd-card pd-account-profile">
            <h2>账号资料</h2>
            <div className="flex min-h-[75px] items-center gap-3 rounded-xl bg-[var(--pd-bg)] px-3 py-2">
              <span className="flex size-[49px] shrink-0 items-center justify-center rounded-full bg-[#f2eafd] font-bold text-[#6423c6]">
                {Array.from(user.name).at(-1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[19px] font-bold text-[var(--pd-ink)]">{user.name}</p>
                <div className="mt-1 flex gap-[7px]">
                  <span className="pd-badge">员工</span>
                  <span className="pd-badge pd-badge-success">已通过</span>
                </div>
              </div>
            </div>
            <dl>
              <div>
                <dt>登录姓名</dt>
                <dd>{user.name}</dd>
              </div>
              <div className="border-t border-[var(--pd-border)] pt-[15px]">
                <dt>注册时间（北京时间）</dt>
                <dd>{formatBeijingDateTime(user.createdAt)}</dd>
              </div>
            </dl>
            <p className="text-xs text-[#67576e]">资料版本 v{user.version}</p>
          </section>
          <section className="pd-card pd-account-password">
            <h2 className="mb-[14px] flex items-center gap-2">
              <DesignIcon name="5c1dd" />
              修改登录密码
            </h2>
            <form onSubmit={onSubmit} onChange={() => submitIntent.resetIntent()} noValidate>
              <div className="pd-field">
                <Label htmlFor="acc-old-password">当前密码</Label>
                <Input
                  id="acc-old-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="请输入当前密码"
                  disabled={submitIntent.isSubmitting}
                  aria-invalid={Boolean(errors.oldPassword)}
                  {...register("oldPassword")}
                />
                <FieldError message={errors.oldPassword?.message} />
              </div>
              <div className="pd-field">
                <Label htmlFor="acc-new-password">新密码</Label>
                <Input
                  id="acc-new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="请输入新密码"
                  disabled={submitIntent.isSubmitting}
                  aria-invalid={Boolean(errors.newPassword)}
                  {...register("newPassword")}
                />
                <FieldError message={errors.newPassword?.message} />
                {!errors.newPassword && (
                  <p className="text-xs text-[#67576e]">
                    {PASSWORD_MIN_LENGTH}～{PASSWORD_MAX_LENGTH} 个字符
                  </p>
                )}
              </div>
              <div className="pd-field">
                <Label htmlFor="acc-new-password-confirm">确认新密码</Label>
                <Input
                  id="acc-new-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="请再次输入新密码"
                  disabled={submitIntent.isSubmitting}
                  aria-invalid={Boolean(errors.newPasswordConfirm)}
                  {...register("newPasswordConfirm")}
                />
                <FieldError message={errors.newPasswordConfirm?.message} />
              </div>
              <p className="flex min-h-[43px] items-center gap-2 rounded-[9px] bg-[var(--pd-bg)] px-[11px] py-2 text-xs text-[#67576e]">
                <DesignIcon name="5c1dd" />
                保存后，其他设备需要重新登录。
              </p>
              <Button type="submit" className="pd-primary h-10 self-start" disabled={submitIntent.isSubmitting}>
                {submitIntent.isSubmitting && <Loader2 className="animate-spin" />}
                保存新密码
              </Button>
            </form>
          </section>
        </div>
      </div>
    );

  const fields = [
    ["oldPassword", "当前密码", "请输入当前密码"],
    ["newPassword", "新密码", "请输入新密码"],
    ["newPasswordConfirm", "确认新密码", "请再次输入新密码"],
  ] as const;

  return (
    <div className="pda pda-account">
      <section className="pd-card pda-box">
        <h2>账号资料</h2>
        <div className="pda-profile">
          <AdminAvatar name={user.name} />
          <div>
            <p className="pd-muted">登录姓名</p>
            <strong>{user.name}</strong>
          </div>
        </div>
        <dl className="pda-facts">
          <div>
            <dt>账号角色</dt>
            <dd>店长</dd>
          </div>
          <div>
            <dt>管理范围</dt>
            <dd>全部门店</dd>
          </div>
          <div>
            <dt>账号状态</dt>
            <dd>
              <AdminBadge tone={user.status === "approved" ? "success" : "muted"}>
                {user.status === "approved" ? "在职" : "未启用"}
              </AdminBadge>
            </dd>
          </div>
          <div>
            <dt>注册时间（北京时间）</dt>
            <dd>{adminDate(user.createdAt)}</dd>
          </div>
        </dl>
      </section>
      <section className="pd-card pda-box">
        <h2>
          <AdminIcon name="lock" />
          修改登录密码
        </h2>
        <form onSubmit={onSubmit} onChange={() => submitIntent.resetIntent()} noValidate>
          {fields.map(([field, label, placeholder]) => {
            const id = `manager-${field}`;
            const message = errors[field]?.message;
            return (
              <div key={field} className="pda-field">
                <div className="flex justify-between gap-2">
                  <Label htmlFor={id}>{label}</Label>
                  {field === "newPassword" && (
                    <span className="pd-muted">
                      {PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} 个字符
                    </span>
                  )}
                </div>
                <Input
                  id={id}
                  type="password"
                  placeholder={placeholder}
                  autoComplete={field === "oldPassword" ? "current-password" : "new-password"}
                  disabled={submitIntent.isSubmitting}
                  aria-invalid={Boolean(message)}
                  aria-describedby={message ? id + "-error" : undefined}
                  {...register(field)}
                />
                {message && (
                  <p id={id + "-error"} role="alert">
                    {message}
                  </p>
                )}
              </div>
            );
          })}
          <div className="pd-toolbar pda-save">
            <Button type="submit" disabled={submitIntent.isSubmitting}>
              {submitIntent.isSubmitting && <Loader2 className="animate-spin" />}
              {submitIntent.isSubmitting ? "保存中…" : "保存新密码"}
            </Button>
            <span className="pd-muted flex items-center gap-1.5">
              <AdminIcon name="shield" />
              保存后，本机保持登录，其他设备需重新登录。
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}

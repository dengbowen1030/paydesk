import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, Loader2, ShieldCheck, UserCog } from "lucide-react";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { formatBeijingDateTime } from "@/lib/format";
import { existingPasswordSchema, passwordSchema, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/validators";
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
      toast.error(err instanceof Error ? err.message : "修改密码失败");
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
                <p className="truncate text-[19px] font-bold text-[var(--pd-ink)]">
                  {user.name}
                </p>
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
            <form
              onSubmit={onSubmit}
              onChange={() => submitIntent.resetIntent()}
              noValidate
            >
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
                  <p className="text-xs text-[#67576e]">{PASSWORD_MIN_LENGTH}～{PASSWORD_MAX_LENGTH} 个字符</p>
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
              <Button
                type="submit"
                className="pd-primary h-10 self-start"
                disabled={submitIntent.isSubmitting}
              >
                {submitIntent.isSubmitting && (
                  <Loader2 className="animate-spin" />
                )}
                保存新密码
              </Button>
            </form>
          </section>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">个人账号设置</h1>
        <p className="text-sm text-slate-500">
          查看当前登录账号档案并安全更新本人登录密码
        </p>
      </div>

      {/* 个人基本资料卡片 */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2">
            <UserCog className="h-4 w-4 text-slate-600" />
            <CardTitle>账号档案信息</CardTitle>
          </div>
          <CardDescription>
            系统以真实姓名作为唯一登录标识，全站不绑定邮箱。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs text-slate-500">登录姓名</div>
              <div className="text-sm font-semibold text-slate-900">
                {user.name}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-500">当前角色与状态</div>
              <div className="flex items-center gap-2">
                <StatusBadge kind="role" value={user.role} />
                <StatusBadge kind="userStatus" value={user.status} />
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-500">注册时间（北京时间）</div>
              <div className="text-sm text-slate-800 tabular-nums">
                {formatBeijingDateTime(user.createdAt)}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-slate-500">资料数据版本</div>
              <div className="font-mono text-xs text-slate-600 tabular-nums">
                v{user.version}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 修改密码卡片 */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-600" />
            <CardTitle>修改登录密码</CardTitle>
          </div>
          <CardDescription>
            修改密码后将强制吊销您账号在其他浏览器或手机上的全部旧会话，当前窗口自动平滑续期无需重登。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={onSubmit}
            onChange={() => submitIntent.resetIntent()}
            className="max-w-md space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="acc-old-password">当前密码</Label>
              <Input
                id="acc-old-password"
                type="password"
                autoComplete="current-password"
                placeholder="请输入正在使用的旧密码"
                className="h-10"
                disabled={submitIntent.isSubmitting}
                {...register("oldPassword")}
              />
              {errors.oldPassword && (
                <p className="text-xs text-rose-600">
                  {errors.oldPassword.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-new-password">新密码</Label>
              <Input
                id="acc-new-password"
                type="password"
                autoComplete="new-password"
                placeholder={`请输入至少 ${PASSWORD_MIN_LENGTH} 位新密码`}
                className="h-10"
                disabled={submitIntent.isSubmitting}
                {...register("newPassword")}
              />
              {errors.newPassword ? (
                <p className="text-xs text-rose-600">
                  {errors.newPassword.message}
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  密码长度至少 {PASSWORD_MIN_LENGTH} 位（{PASSWORD_MIN_LENGTH}~{PASSWORD_MAX_LENGTH} 字符），建议包含字母与数字组合
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-new-password-confirm">确认新密码</Label>
              <Input
                id="acc-new-password-confirm"
                type="password"
                autoComplete="new-password"
                placeholder="请再次输入新密码"
                className="h-10"
                disabled={submitIntent.isSubmitting}
                {...register("newPasswordConfirm")}
              />
              {errors.newPasswordConfirm && (
                <p className="text-xs text-rose-600">
                  {errors.newPasswordConfirm.message}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button
                type="submit"
                size="touch"
                disabled={submitIntent.isSubmitting}
              >
                {submitIntent.isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                保存新密码
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

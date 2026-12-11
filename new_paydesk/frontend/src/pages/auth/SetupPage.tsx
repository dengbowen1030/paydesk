import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { resolveDefaultLandingPath } from "@/config/navigation";
import { nameSchema, passwordSchema, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/validators";

export function SetupPage() {
  const navigate = useNavigate();
  const { setupStatus, markInitializedWithUser } = useAuth();
  const tokenRequired = setupStatus?.setupTokenRequired ?? false;
  const submitIntent = useSubmitIntent();

  const formSchema = React.useMemo(
    () =>
      z
        .object({
          name: nameSchema,
          password: passwordSchema,
          passwordConfirm: passwordSchema,
          setupToken: tokenRequired
            ? z.string().min(1, "生产环境必须输入服务器初始化令牌")
            : z.string().optional(),
        })
        .refine((vals) => vals.password === vals.passwordConfirm, {
          path: ["passwordConfirm"],
          message: "两次输入的密码不一致",
        }),
    [tokenRequired]
  );

  type FormValues = z.infer<typeof formSchema>;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      password: "",
      passwordConfirm: "",
      setupToken: "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await submitIntent.execute((requestId) =>
        m1Api.setupFirstManager(
          {
            name: values.name,
            password: values.password,
            passwordConfirm: values.passwordConfirm,
            setupToken:
              tokenRequired && values.setupToken
                ? values.setupToken
                : undefined,
          },
          requestId
        )
      );
      markInitializedWithUser(res.user);
      toast.success("首位店长账号初始化成功，欢迎进入 PayDesk 工作台");
      navigate(resolveDefaultLandingPath(res.user.role), { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "初始化失败，请稍后重试");
    }
  });

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 px-4 py-8 sm:py-16 flex flex-col items-center justify-center">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            PayDesk · 系统首次初始化
          </h1>
          <p className="text-sm text-slate-500">
            创建第一位店长账号，后续可在「人员管理」中添加多名并行店长
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle>创建首位店长</CardTitle>
              <Badge variant={tokenRequired ? "amber" : "emerald"}>
                {tokenRequired ? "生产安全模式" : "开发环境免令牌"}
              </Badge>
            </div>
            <CardDescription>
              账号采用「真实姓名 + 密码」极简登录，全站无需填写邮箱。
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={onSubmit}
              onChange={() => submitIntent.resetIntent()}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="setup-name">店长姓名</Label>
                <Input
                  id="setup-name"
                  autoComplete="username"
                  placeholder="请输入店长真实姓名"
                  className="h-11"
                  disabled={submitIntent.isSubmitting}
                  {...register("name")}
                />
                {errors.name ? (
                  <p className="text-xs text-rose-600">{errors.name.message}</p>
                ) : (
                  <p className="text-xs text-slate-500">
                    真实姓名 2~20 字，不含空格；重名可加数字后缀如 张三2
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setup-password">登录密码</Label>
                <Input
                  id="setup-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={`请设置至少 ${PASSWORD_MIN_LENGTH} 位登录密码`}
                  className="h-11"
                  disabled={submitIntent.isSubmitting}
                  {...register("password")}
                />
                {errors.password ? (
                  <p className="text-xs text-rose-600">
                    {errors.password.message}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    密码长度至少 {PASSWORD_MIN_LENGTH} 位（{PASSWORD_MIN_LENGTH}~{PASSWORD_MAX_LENGTH} 字符），区分大小写与符号
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setup-password-confirm">确认登录密码</Label>
                <Input
                  id="setup-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="请再次输入登录密码"
                  className="h-11"
                  disabled={submitIntent.isSubmitting}
                  {...register("passwordConfirm")}
                />
                {errors.passwordConfirm && (
                  <p className="text-xs text-rose-600">
                    {errors.passwordConfirm.message}
                  </p>
                )}
              </div>

              {tokenRequired ? (
                <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/60 p-3.5">
                  <Label
                    htmlFor="setup-token"
                    className="flex items-center gap-1.5 text-amber-900"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                    服务器初始化令牌（Setup Token）
                  </Label>
                  <Input
                    id="setup-token"
                    type="password"
                    autoComplete="off"
                    placeholder="请输入服务器环境变量 PAYDESK_SETUP_TOKEN"
                    className="h-11 bg-white"
                    disabled={submitIntent.isSubmitting}
                    {...register("setupToken")}
                  />
                  {errors.setupToken ? (
                    <p className="text-xs text-rose-600">
                      {errors.setupToken.message}
                    </p>
                  ) : (
                    <p className="text-xs text-amber-700">
                      生产环境首次建号必须校验服务器启动令牌，确保初始化不被抢注。
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  当前服务端未开启强制初始化令牌（开发调试环境免填 Setup Token）。
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitIntent.isSubmitting}
              >
                {submitIntent.isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                完成初始化并进入工作台
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

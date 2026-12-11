import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { m1Api } from "@/api/m1";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthLayout,
  AuthAvailability,
  FieldError,
} from "@/components/auth/AuthLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { nameSchema, passwordSchema, PASSWORD_MIN_LENGTH } from "@/lib/validators";
const schema = z
  .object({
    name: nameSchema,
    password: passwordSchema,
    passwordConfirm: passwordSchema,
  })
  .refine((v) => v.password === v.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "两次输入的密码不一致",
  });
export function RegisterPage() {
  const [registeredName, setRegisteredName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { setupStatus } = useAuth();
  const intent = useSubmitIntent();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", password: "", passwordConfirm: "" },
  });
  const onSubmit = handleSubmit(async (values) => {
    setError("");
    try {
      const result = await intent.execute((id) =>
        m1Api.registerEmployee(values, id),
      );
      setRegisteredName(result.user.name);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "注册失败，请重试");
    }
  });
  return (
    <AuthLayout mode="register">
      {registeredName ? (
        <div className="pd-register-result" role="status">
          <div className="pd-register-result-body">
            <div className="pd-auth-title">
              <h1>申请已提交。</h1>
              <p>
                请联系店长审核你的注册申请。
                <br />
                审核通过后，即可开始使用 PayDesk。
              </p>
            </div>
            <div className="pd-auth-info">
              <span className="pd-badge">待审核</span>
              <dl>
                <div>
                  <dt>登录姓名</dt>
                  <dd>{registeredName}</dd>
                </div>
                <div>
                  <dt>账号类型</dt>
                  <dd>员工</dd>
                </div>
              </dl>
            </div>
            <p>
              你可以先登录查看审核状态。
              <br />
              店长审核通过后，刷新状态即可进入工作台。
            </p>
          </div>
          <Button className="pd-primary pd-auth-submit" asChild>
            <Link to="/login">前往登录查看审核状态</Link>
          </Button>
          <Link className="pd-auth-return" to="/">
            返回展示页
          </Link>
        </div>
      ) : (
        <>
          <div className="pd-auth-title">
            <h1>加入你的团队。</h1>
            <p>
              填写以下资料，提交后由店长审核。
              <br />
              审核通过后即可使用门店功能。
            </p>
          </div>
          <AuthAvailability />
          <form
            className="pd-auth-form"
            onSubmit={onSubmit}
            onChange={() => {
              intent.resetIntent();
              setError("");
            }}
            noValidate
          >
            <div className="pd-auth-fields">
              <div className="pd-field">
                <Label htmlFor="reg-name">姓名</Label>
                <Input
                  id="reg-name"
                  placeholder="请输入真实姓名"
                  autoComplete="username"
                  disabled={intent.isSubmitting}
                  aria-invalid={Boolean(errors.name)}
                  {...register("name")}
                />
                <FieldError message={errors.name?.message} />
              </div>
              <div className="pd-field">
                <Label htmlFor="reg-password">密码</Label>
                <Input
                  id="reg-password"
                  type="password"
                  placeholder="设置登录密码"
                  autoComplete="new-password"
                  disabled={intent.isSubmitting}
                  aria-invalid={Boolean(errors.password)}
                  {...register("password")}
                />
                <FieldError message={errors.password?.message} />
                {!errors.password && (
                  <p className="pd-field-hint">至少 {PASSWORD_MIN_LENGTH} 个字符</p>
                )}
              </div>
              <div className="pd-field">
                <Label htmlFor="reg-password-confirm">确认密码</Label>
                <Input
                  id="reg-password-confirm"
                  type="password"
                  placeholder="再次输入密码"
                  autoComplete="new-password"
                  disabled={intent.isSubmitting}
                  aria-invalid={Boolean(errors.passwordConfirm)}
                  {...register("passwordConfirm")}
                />
                <FieldError message={errors.passwordConfirm?.message} />
              </div>
            </div>
            <FieldError message={error} />
            <div>
              <Button
                className="pd-primary pd-auth-submit"
                disabled={
                  intent.isSubmitting || setupStatus?.initialized === false
                }
              >
                {intent.isSubmitting && <Loader2 className="animate-spin" />}
                {intent.isSubmitting ? "正在提交…" : "提交注册申请"}
              </Button>
              <p className="pd-auth-submit-hint">
                提交后请联系店长审核。
                <br />
                你可以先登录查看当前审核状态。
              </p>
            </div>
          </form>
        </>
      )}
    </AuthLayout>
  );
}

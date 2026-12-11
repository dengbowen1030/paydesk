import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import { resolveDefaultLandingPath } from "@/config/navigation";
import { existingPasswordSchema, nameSchema } from "@/lib/validators";
const loginSchema = z.object({
  name: nameSchema,
  password: existingPasswordSchema,
});
export function LoginPage() {
  const navigate = useNavigate();
  const { setAuthenticatedUser, setupStatus } = useAuth();
  const intent = useSubmitIntent();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { name: "", password: "" },
  });
  const onSubmit = handleSubmit(async (values) => {
    setError("");
    try {
      const res = await intent.execute((id) => m1Api.login(values, id));
      setAuthenticatedUser(res.user);
      if (res.user.status === "approved")
        toast.success(`欢迎回来，${res.user.name}`);
      navigate(
        res.user.status === "approved"
          ? resolveDefaultLandingPath(res.user.role)
          : "/account-status",
        { replace: true },
      );
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "登录失败，请稍后重试",
      );
    }
  });
  return (
    <AuthLayout>
      <div className="pd-auth-title">
        <h1>欢迎回来。</h1>
        <p>使用姓名和密码，继续你的门店工作。</p>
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
            <Label htmlFor="login-name">姓名</Label>
            <Input
              id="login-name"
              autoComplete="username"
              placeholder="请输入姓名"
              disabled={intent.isSubmitting}
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            <FieldError message={errors.name?.message} />
            {!errors.name && (
              <p className="pd-field-hint">使用注册时填写的姓名。</p>
            )}
          </div>
          <div className="pd-field">
            <Label htmlFor="login-password">密码</Label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="请输入密码"
              disabled={intent.isSubmitting}
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
            />
            <FieldError message={errors.password?.message} />
          </div>
        </div>
        <FieldError message={error} />
        <Button
          type="submit"
          className="pd-primary pd-auth-submit"
          disabled={intent.isSubmitting || setupStatus?.initialized === false}
        >
          {intent.isSubmitting && <Loader2 className="animate-spin" />}
          {intent.isSubmitting ? "登录中…" : "登录系统"}
        </Button>
      </form>
    </AuthLayout>
  );
}

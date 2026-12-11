import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { resolveDefaultLandingPath } from "@/config/navigation";

export function ForbiddenCard() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const fallbackPath = user
    ? resolveDefaultLandingPath(user.role)
    : "/login";
  const accountPath =
    user?.role === "manager" ? "/employer/account" : "/employee/account";

  return (
    <div className="mx-auto flex max-w-lg items-center justify-center py-12">
      <Card className="w-full border-slate-200">
        <CardContent className="flex flex-col items-center p-8 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-600 tabular-nums">
            403 FORBIDDEN
          </div>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            无权限访问该管理模块
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            当前模块仅对对应角色开放。请返回您的专属工作台继续操作。
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button
              type="button"
              variant="default"
              size="touch"
              onClick={() => navigate(fallbackPath, { replace: true })}
            >
              <ArrowLeft className="h-4 w-4" />
              返回我的主页
            </Button>
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => navigate(accountPath)}
            >
              个人账号设置
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

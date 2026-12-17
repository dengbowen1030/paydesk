import * as React from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertCircle, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import {
  ALL_EMPLOYER_NAV_ITEMS,
  EMPLOYEE_NAV_ITEMS,
} from "@/config/navigation";
import { EmployeeShell } from "@/layouts/EmployeeShell";
import { EmployerShell } from "@/layouts/EmployerShell";
import { LandingPage } from "@/pages/auth/LandingPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { AccountStatusPage } from "@/pages/auth/AccountStatusPage";
import { EmployeeHomePage } from "@/pages/employee/EmployeeHomePage";
import { EmployeeGrabPage } from "@/pages/employee/EmployeeGrabPage";
import { EmployeeSchedulesPage } from "@/pages/employee/EmployeeSchedulesPage";
import { EmployeeWorkPage } from "@/pages/employee/EmployeeWorkPage";
import { EmployeeChatPage } from "@/pages/employee/EmployeeChatPage";
import { EmployeeWagesPage } from "@/pages/employee/EmployeeWagesPage";
import { EmployerOverviewPage } from "@/pages/employer/EmployerOverviewPage";
import { AccountPage } from "@/pages/shared/AccountPage";
import { MilestonePlaceholderPage } from "@/pages/shared/MilestonePlaceholderPage";
import { resolveRouterBasename } from "@/lib/basePath";

export { resolveRouterBasename };

const EmployerHandoffPage = React.lazy(() =>
  import("@/pages/employer/EmployerHandoffPage").then(module => ({ default: module.EmployerHandoffPage }))
);
const EmployerChatPage = React.lazy(() =>
  import("@/pages/employer/EmployerChatPage").then(module => ({ default: module.EmployerChatPage }))
);
const EmployerReviewsPage = React.lazy(() =>
  import("@/pages/employer/EmployerReviewsPage").then(module => ({ default: module.EmployerReviewsPage }))
);
const EmployerFormulasPage = React.lazy(() =>
  import("@/pages/employer/EmployerFormulasPage").then(module => ({ default: module.EmployerFormulasPage }))
);
const EmployerPayrollPage = React.lazy(() =>
  import("@/pages/employer/EmployerPayrollPage").then(module => ({ default: module.EmployerPayrollPage }))
);
const EmployerAdjustmentsPage = React.lazy(() =>
  import("@/pages/employer/EmployerAdjustmentsPage").then(module => ({ default: module.EmployerAdjustmentsPage }))
);
const EmployerWagesPage = React.lazy(() =>
  import("@/pages/employer/EmployerWagesPage").then(module => ({ default: module.EmployerWagesPage }))
);
const EmployerDailyLedgersPage = React.lazy(() =>
  import("@/pages/employer/EmployerDailyLedgersPage").then(module => ({ default: module.EmployerDailyLedgersPage }))
);
const EmployerExpensesPage = React.lazy(() =>
  import("@/pages/employer/EmployerExpensesPage").then(module => ({ default: module.EmployerExpensesPage }))
);
const EmployerProfitReportsPage = React.lazy(() =>
  import("@/pages/employer/EmployerProfitReportsPage").then(module => ({ default: module.EmployerProfitReportsPage }))
);
const EmployerImportPage = React.lazy(() =>
  import("@/pages/employer/EmployerImportPage").then(module => ({ default: module.EmployerImportPage }))
);
const EmployerWecomPage = React.lazy(() =>
  import("@/pages/employer/EmployerWecomPage").then(module => ({ default: module.EmployerWecomPage }))
);
const EmployerWecomRecordsPage = React.lazy(() =>
  import("@/pages/employer/EmployerWecomRecordsPage").then(module => ({ default: module.EmployerWecomRecordsPage }))
);
const EmployerBackupsPage = React.lazy(() =>
  import("@/pages/employer/EmployerBackupsPage").then(module => ({ default: module.EmployerBackupsPage }))
);
const EmployerSchedulesPage = React.lazy(() =>
  import("@/pages/employer/EmployerSchedulesPage").then(module => ({ default: module.EmployerSchedulesPage }))
);
const EmployerGrabPlansPage = React.lazy(() =>
  import("@/pages/employer/EmployerGrabPlansPage").then(module => ({ default: module.EmployerGrabPlansPage }))
);
const EmployerShiftChangesPage = React.lazy(() =>
  import("@/pages/employer/EmployerShiftChangesPage").then(module => ({ default: module.EmployerShiftChangesPage }))
);
const ShopsPage = React.lazy(() =>
  import("@/pages/employer/ShopsPage").then(module => ({ default: module.ShopsPage }))
);
const StaffPage = React.lazy(() =>
  import("@/pages/employer/StaffPage").then(module => ({ default: module.StaffPage }))
);
const AuditLogsPage = React.lazy(() =>
  import("@/pages/employer/AuditLogsPage").then(module => ({ default: module.AuditLogsPage }))
);

const PENDING_EMPLOYEE_ITEMS = EMPLOYEE_NAV_ITEMS.filter(
  (item) => !item.implemented
);

const PENDING_EMPLOYER_ITEMS = ALL_EMPLOYER_NAV_ITEMS.filter(
  (item) => !item.implemented
);

function AppRouterGuard() {
  const { isBootstrapping, bootstrapError, setupStatus, user, refreshBootstrap } =
    useAuth();
  const [retrying, setRetrying] = React.useState(false);
  const location = useLocation();

  // The public product page remains useful even while the backend is unavailable.
  if (location.pathname === "/" && (!user || bootstrapError)) return <LandingPage />;

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-slate-50 px-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-slate-900" />
          正在初始化安全会话与工作台配置...
        </div>
      </div>
    );
  }

  if (bootstrapError || !setupStatus) {
    const handleRetry = async () => {
      setRetrying(true);
      try {
        await refreshBootstrap();
      } catch {
        // 错误已同步至 bootstrapError
      } finally {
        setRetrying(false);
      }
    };

    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 px-4">
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center p-6 text-center space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                暂时无法连接后端服务
              </h2>
              <p className="text-xs leading-relaxed text-slate-500">
                {bootstrapError ??
                  "请确认后端 FastAPI 服务已在 127.0.0.1:8000 启动。"}
              </p>
            </div>
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={retrying}
              onClick={handleRetry}
            >
              {retrying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              重新连接
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Initialization belongs to deployment; anonymous CSRF bootstrap remains intact.
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // 3. 已登录但非 approved 状态 -> 强制停留在 /account-status
  if (user.status !== "approved") {
    return (
      <Routes>
        <Route path="/account-status" element={<AccountStatusPage />} />
        <Route path="*" element={<Navigate to="/account-status" replace />} />
      </Routes>
    );
  }

  // 4A. 已登录且 approved 的普通员工 -> 物理硬隔离，仅挂载 EmployeeShell (/employee/*)
  if (user.role === "employee") {
    return (
      <Routes>
        <Route path="/employee" element={<EmployeeShell key={`${user.role}:${user.id}`} />}>
          <Route index element={<EmployeeHomePage />} />
          <Route path="grab" element={<EmployeeGrabPage />} />
          <Route path="schedules" element={<EmployeeSchedulesPage />} />
          <Route path="work" element={<EmployeeWorkPage />} />
          <Route path="chat" element={<EmployeeChatPage />} />
          <Route path="wages" element={<EmployeeWagesPage />} />
          <Route path="account" element={<AccountPage />} />

          {/* M3 ~ M4 员工规划路由占位页 */}
          {PENDING_EMPLOYEE_ITEMS.map((item) => (
            <Route
              key={item.key}
              path={item.path.replace(/^\/employee\//, "")}
              element={<MilestonePlaceholderPage moduleConfig={item} />}
            />
          ))}

          <Route path="*" element={<Navigate to="/employee" replace />} />
        </Route>

        {/* 访问 /、/login、/employer/* 或任意未知路径一律硬重定向回 /employee */}
        <Route path="*" element={<Navigate to="/employee" replace />} />
      </Routes>
    );
  }

  // 4B. 已登录且 approved 的店长/老板 -> 物理硬隔离，仅挂载 EmployerShell (/employer/*)
  return (
    <Routes>
      <Route path="/employer" element={<EmployerShell key={`${user.role}:${user.id}`} />}>
        <Route index element={<EmployerOverviewPage />} />
        <Route path="schedules" element={<EmployerSchedulesPage />} />
        <Route path="grab-plans" element={<EmployerGrabPlansPage />} />
        <Route path="shift-changes" element={<EmployerShiftChangesPage />} />
        <Route path="handoff" element={<EmployerHandoffPage />} />
        <Route path="chat" element={<EmployerChatPage />} />
        <Route path="reviews" element={<EmployerReviewsPage />} />
        <Route path="formulas" element={<EmployerFormulasPage />} />
        <Route path="payroll" element={<EmployerPayrollPage />} />
        <Route path="adjustments" element={<EmployerAdjustmentsPage />} />
        <Route path="wages" element={<EmployerWagesPage />} />
        <Route path="daily-ledgers" element={<EmployerDailyLedgersPage />} />
        <Route path="expenses" element={<EmployerExpensesPage />} />
        <Route path="profit-reports" element={<EmployerProfitReportsPage />} />
        <Route path="import" element={<EmployerImportPage />} />
        <Route path="backups" element={<EmployerBackupsPage />} />
        <Route path="wecom" element={<EmployerWecomPage />} />
        <Route path="wecom-records" element={<EmployerWecomRecordsPage />} />
        <Route path="shops" element={<ShopsPage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />

        {/* M3 ~ M5 店长规划路由占位页 */}
        {PENDING_EMPLOYER_ITEMS.map((item) => (
          <Route
            key={item.key}
            path={item.path.replace(/^\/employer\//, "")}
            element={<MilestonePlaceholderPage moduleConfig={item} />}
          />
        ))}

        <Route path="*" element={<Navigate to="/employer" replace />} />
      </Route>

      {/* 访问 /、/login、/employee/* 或任意未知路径一律硬重定向回 /employer */}
      <Route path="*" element={<Navigate to="/employer" replace />} />
    </Routes>
  );
}

export function App() {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: import.meta.env.MODE === "test" ? false : 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={resolveRouterBasename(import.meta.env.BASE_URL)}>
        <AuthProvider>
          <AppRouterGuard />
          <Toaster />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;

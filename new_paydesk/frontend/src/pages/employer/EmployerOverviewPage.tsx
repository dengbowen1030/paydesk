import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Percent,
  Repeat,
  Store,
  Timer,
  UserCheck,
  Users,
} from "lucide-react";
import { isManagerShop } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { RateText } from "@/components/shared/RateText";
import {
  ScheduleLockBadges,
  ShopCheckinList,
} from "@/components/shared/ShopCheckinBadges";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useEmployerOverviewData } from "@/features/overview/useEmployerOverviewData";
import { SHIFT_META, formatBeijingDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function EmployerOverviewPage() {
  const navigate = useNavigate();
  const {
    todayYmd,
    usersLoading,
    shopsLoading,
    defaultsLoading,
    todaySchedulesLoading,
    allUsers,
    pendingUsers,
    approvedManagers,
    approvedEmployees,
    allShops,
    activeShops,
    defaultRateBp,
    todaySchedules,
    openGrabPlans,
    approvingUser,
    setApprovingUser,
    isApproving,
    handleQuickApprove,
  } = useEmployerOverviewData();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">老板总览首页</h1>
          <p className="text-sm text-slate-500">
            全店实时排班打卡、人员入职审批、在营门店与薪酬默认基准一览
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="default" size="touch" className="sm:h-9 sm:min-h-0" asChild>
            <Link to="/employer/schedules">
              <CalendarDays className="h-4 w-4" />
              实时查班与周表
            </Link>
          </Button>
          <Button variant="outline" size="touch" className="sm:h-9 sm:min-h-0" asChild>
            <Link to="/employer/grab-plans">
              <Timer className="h-4 w-4" />
              抢班管理
            </Link>
          </Button>
          <Button variant="outline" size="touch" className="sm:h-9 sm:min-h-0" asChild>
            <Link to="/employer/shift-changes">
              <Repeat className="h-4 w-4" />
              退转/换班记录
            </Link>
          </Button>
        </div>
      </div>

      {/* 顶部 4 张财务风核心指标卡片 */}
      <div className="flex flex-wrap gap-2" aria-label="核对与薪酬快捷入口">
        <Button size="touch" variant="outline" asChild><Link to="/employer/reviews">店长核对</Link></Button>
        <Button size="touch" variant="outline" asChild><Link to="/employer/formulas">计算公式</Link></Button>
        <Button size="touch" variant="outline" asChild><Link to="/employer/payroll">逐店算薪</Link></Button>
        <Button size="touch" variant="outline" asChild><Link to="/employer/adjustments">奖惩记录</Link></Button>
        <Button size="touch" variant="outline" asChild><Link to="/employer/wages">月度工资</Link></Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. 待审批注册人数 */}
        <Card
          className={cn(
            pendingUsers.length > 0 && "border-amber-300 bg-amber-50/30"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-slate-600">
              待审批注册申请
            </CardDescription>
            <UserCheck
              className={cn(
                "h-4 w-4",
                pendingUsers.length > 0 ? "text-amber-600" : "text-slate-400"
              )}
            />
          </CardHeader>
          <CardContent className="space-y-2">
            {usersLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={cn(
                    "text-2xl font-bold tabular-nums",
                    pendingUsers.length > 0
                      ? "text-amber-600"
                      : "text-slate-900"
                  )}
                >
                  {pendingUsers.length}
                </span>
                <Button
                  type="button"
                  variant={pendingUsers.length > 0 ? "default" : "ghost"}
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => navigate("/employer/staff?status=pending")}
                >
                  去审批
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
            <p className="text-xs text-slate-500">
              {pendingUsers.length > 0
                ? "有新员工提交自助注册，请及时核实通过"
                : "当前无积压入职注册申请"}
            </p>
          </CardContent>
        </Card>

        {/* 2. 今日排班与开放抢班 */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-slate-600">
              今日排班班次数
            </CardDescription>
            <CalendarDays className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {todaySchedulesLoading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    {todaySchedules.length}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    ({todayYmd})
                  </span>
                </div>
                {openGrabPlans.length > 0 && (
                  <Badge variant="emerald" className="tabular-nums">
                    抢班开放中 · {openGrabPlans.length}
                  </Badge>
                )}
              </div>
            )}
            <p className="text-xs text-slate-500">
              在职员工{" "}
              <span className="tabular-nums font-medium text-slate-700">
                {approvedEmployees.length}
              </span>{" "}
              人 · 店长{" "}
              <span className="tabular-nums font-medium text-slate-700">
                {approvedManagers.length}
              </span>{" "}
              人（总档 {allUsers.length} 人）
            </p>
          </CardContent>
        </Card>

        {/* 3. 在营店铺数 */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-slate-600">
              在营店铺数
            </CardDescription>
            <Store className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {shopsLoading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-emerald-600 tabular-nums">
                    {activeShops.length}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    / 共 {allShops.length} 家门店
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => navigate("/employer/shops")}
                >
                  管理店铺
                </Button>
              </div>
            )}
            <p className="text-xs text-slate-500">
              全体在职店长共享全部门店管理权限
            </p>
          </CardContent>
        </Card>

        {/* 4. 全局默认提成比例 */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-slate-600">
              全局默认提成比例
            </CardDescription>
            <Percent className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {defaultsLoading ? (
              <Skeleton className="h-8 w-24" />
            ) : defaultRateBp === null ? (
              <div className="flex items-center justify-between gap-2">
                <Badge variant="amber">尚未配置</Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={() => navigate("/employer/shops?tab=defaults")}
                >
                  立即配置
                </Button>
              </div>
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <RateText
                  rateBp={defaultRateBp}
                  className="text-2xl font-bold text-slate-900"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => navigate("/employer/shops?tab=defaults")}
                >
                  调整基准
                </Button>
              </div>
            )}
            <p className="text-xs text-slate-500">
              优先级：员工专属提成 &gt; 分店覆盖 &gt; 全局默认
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 今日实时值班速览 */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>今日实时值班与打卡速览（{todayYmd}）</CardTitle>
            <CardDescription className="mt-1">
              直接读取各店真实上班打卡记录（work_entries），支持一键进入排班中心增改调配
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/employer/schedules">
              完整排班周表
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {todaySchedulesLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : todaySchedules.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="今日暂无日常排班记录"
              description="可前往「实时查班与排班周表」手动新增排班，或在「三轮抢班管理」发布开放计划。"
              action={
                <Button size="touch" asChild>
                  <Link to="/employer/schedules">前往安排班次</Link>
                </Button>
              }
              className="py-8"
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {todaySchedules.slice(0, 6).map((item) => {
                const slotMeta = SHIFT_META[item.slot];
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="default">{slotMeta.label}</Badge>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {slotMeta.timeRange}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {item.employeeName}
                        </span>
                      </div>
                      <ScheduleLockBadges
                        workStarted={item.workStarted}
                        isHistorical={item.isHistorical}
                        status={item.status}
                        viewerRole="manager"
                      />
                    </div>
                    <ShopCheckinList
                      shopCheckins={item.shopCheckins}
                      shopIds={item.shopIds}
                      shopNames={item.shopNames}
                      isHistorical={item.isHistorical}
                      compact
                    />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 下半区：待审核员工快捷列表 & 店铺快捷状态概览 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>待审核员工快捷列表</CardTitle>
              <CardDescription className="mt-1">
                新员工自助注册后在此快速核验通过
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/employer/staff">
                <Users className="h-3.5 w-3.5" />
                全部人员
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {usersLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : pendingUsers.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                title="暂无待审批的员工申请"
                description="新员工通过注册页提交姓名与密码后，将自动出现在此列表。"
                className="py-8"
              />
            ) : (
              <div className="rounded-md border border-slate-200">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>姓名</TableHead>
                      <TableHead>申请时间</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingUsers.slice(0, 5).map((pending) => (
                      <TableRow key={pending.id}>
                        <TableCell className="font-medium text-slate-900">
                          {pending.name}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500 tabular-nums">
                          {formatBeijingDateTime(pending.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setApprovingUser(pending)}
                          >
                            通过审核
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>门店档案状态概览</CardTitle>
              <CardDescription className="mt-1">
                当前系统全部门店营业状态与版本号一览
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/employer/shops">
                管理店铺
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {shopsLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : allShops.length === 0 ? (
              <EmptyState
                icon={<Store className="h-5 w-5" />}
                title="尚未创建门店档案"
                description="请前往「店铺与班次管理」新增您的第一家在营店铺。"
                action={
                  <Button size="sm" asChild>
                    <Link to="/employer/shops">新增店铺</Link>
                  </Button>
                }
                className="py-8"
              />
            ) : (
              <div className="rounded-md border border-slate-200">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>门店名称</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead>备注</TableHead>
                      <TableHead className="text-right">版本</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allShops.map((shop) => (
                      <TableRow key={shop.id}>
                        <TableCell className="font-medium text-slate-900">
                          {shop.name}
                        </TableCell>
                        <TableCell>
                          <StatusBadge kind="shopStatus" value={shop.status} />
                        </TableCell>
                        <TableCell className="max-w-[160px] truncate text-xs text-slate-500">
                          {isManagerShop(shop) && shop.note ? shop.note : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-slate-600 tabular-nums">
                          {isManagerShop(shop) ? `v${shop.version}` : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmActionDialog
        open={Boolean(approvingUser)}
        onOpenChange={(open) => !open && setApprovingUser(null)}
        title={`确认通过「${approvingUser?.name ?? ""}」的注册申请？`}
        description="审核通过后，该员工账号将变为「已通过」状态，可正常登录参与抢班与查看个人排班。"
        confirmLabel="确认通过"
        withReason
        isSubmitting={isApproving}
        onConfirm={handleQuickApprove}
      />
    </div>
  );
}

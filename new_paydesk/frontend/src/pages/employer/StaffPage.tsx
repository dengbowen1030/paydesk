import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Percent,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import type { Role, UserPublic, UserStatus } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ForbiddenCard } from "@/components/shared/ForbiddenCard";
import {
  OneTimePasswordDialog,
  type OneTimePasswordInfo,
} from "@/components/shared/OneTimePasswordDialog";
import { RateText } from "@/components/shared/RateText";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { TableSkeleton } from "@/components/shared/TableSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { passwordSchema, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/validators";
import {
  formatBeijingDateTime,
  parsePercentToRateBp,
  rateBpToPercentInput,
  validateNormalizedName,
} from "@/lib/format";

type GovernanceActionType =
  | "approve"
  | "reject"
  | "disable"
  | "enable"
  | "promote"
  | "demote"
  | "resetPassword";

interface PendingGovernanceAction {
  type: GovernanceActionType;
  target: UserPublic;
}

export function StaffPage() {
  const { user: currentUser, refreshBootstrap } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatusParam = searchParams.get("status");
  const validInitialStatus =
    initialStatusParam &&
    ["pending", "approved", "rejected", "disabled"].includes(initialStatusParam)
      ? initialStatusParam
      : "all";

  const [statusFilter, setStatusFilter] =
    React.useState<string>(validInitialStatus);
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [qDraft, setQDraft] = React.useState<string>("");
  const [appliedQ, setAppliedQ] = React.useState<string>("");

  const [createOpen, setCreateOpen] = React.useState(false);
  const [rateTarget, setRateTarget] = React.useState<UserPublic | null>(null);
  const [pendingAction, setPendingAction] =
    React.useState<PendingGovernanceAction | null>(null);
  const [otpInfo, setOtpInfo] = React.useState<OneTimePasswordInfo | null>(
    null
  );

  const actionIntent = useSubmitIntent();
  const { resetIntent: resetActionIntent } = actionIntent;
  const pendingTargetId = pendingAction?.target.id;
  const pendingActionType = pendingAction?.type;

  React.useEffect(() => {
    if (!pendingTargetId || !pendingActionType) {
      resetActionIntent();
    }
  }, [pendingTargetId, pendingActionType, resetActionIntent]);

  const isManager = currentUser?.role === "manager";

  const usersQuery = useQuery({
    queryKey: [
      "users",
      {
        status: statusFilter === "all" ? null : statusFilter,
        role: roleFilter === "all" ? null : roleFilter,
        q: appliedQ || null,
      },
    ],
    queryFn: () =>
      m1Api.listUsers({
        status:
          statusFilter === "all" ? undefined : (statusFilter as UserStatus),
        role: roleFilter === "all" ? undefined : (roleFilter as Role),
        q: appliedQ ? appliedQ : undefined,
      }),
    enabled: isManager,
  });

  if (!currentUser) return null;
  if (!isManager) {
    return <ForbiddenCard />;
  }

  const users = usersQuery.data?.items ?? [];

  const handleStatusFilterChange = (val: string) => {
    setStatusFilter(val);
    const next = new URLSearchParams(searchParams);
    if (val === "all") {
      next.delete("status");
    } else {
      next.set("status", val);
    }
    setSearchParams(next, { replace: true });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQ(qDraft.trim());
  };

  const handleResetFilters = () => {
    handleStatusFilterChange("all");
    setRoleFilter("all");
    setQDraft("");
    setAppliedQ("");
  };

  const handleConfirmGovernance = async (reason?: string) => {
    if (!pendingAction) return;
    const { type, target } = pendingAction;

    try {
      if (type === "approve") {
        await actionIntent.execute((reqId) =>
          m1Api.approveUser(
            target.id,
            { version: target.version, reason },
            reqId
          )
        );
        toast.success(`已通过「${target.name}」的注册审核`);
      } else if (type === "reject") {
        await actionIntent.execute((reqId) =>
          m1Api.rejectUser(
            target.id,
            { version: target.version, reason },
            reqId
          )
        );
        toast.success(`已拒绝「${target.name}」的注册申请`);
      } else if (type === "disable") {
        await actionIntent.execute((reqId) =>
          m1Api.disableUser(
            target.id,
            { version: target.version, reason },
            reqId
          )
        );
        if (target.id === currentUser.id) {
          setPendingAction(null);
          toast.success("您已停用本人账号，会话已注销");
          await refreshBootstrap();
          return;
        }
        toast.success(`已停用账号「${target.name}」并吊销其在线会话`);
      } else if (type === "enable") {
        await actionIntent.execute((reqId) =>
          m1Api.enableUser(
            target.id,
            { version: target.version, reason },
            reqId
          )
        );
        toast.success(`已恢复启用账号「${target.name}」`);
      } else if (type === "promote" || type === "demote") {
        const nextRole: Role = type === "promote" ? "manager" : "employee";
        await actionIntent.execute((reqId) =>
          m1Api.changeUserRole(
            target.id,
            { role: nextRole, version: target.version, reason },
            reqId
          )
        );
        toast.success(
          type === "promote"
            ? `已将「${target.name}」提升为店长`
            : `已将「${target.name}」调整为普通员工`
        );
        if (target.id === currentUser.id) {
          setPendingAction(null);
          await refreshBootstrap();
          return;
        }
      } else if (type === "resetPassword") {
        if (target.id === currentUser.id) {
          setPendingAction(null);
          navigate("/employer/account");
          return;
        }
        const res = await actionIntent.execute((reqId) =>
          m1Api.resetUserPassword(target.id, reqId)
        );
        setOtpInfo({
          name: target.name,
          temporaryPassword: res.temporaryPassword,
          scene: "reset",
        });
        toast.success(`已重置「${target.name}」的登录密码`);
      }

      setPendingAction(null);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败，请重试");
    }
  };

  const confirmDialogProps = getGovernanceDialogConfig(pendingAction);

  return (
    <div className="space-y-5">
      {/* 页头与右上角新建按钮 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            员工与店长管理
          </h1>
          <p className="text-sm text-slate-500">
            审批新注册员工、创建账号、设置个人专属提成比例、调整多店长角色与重置密码
          </p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          新建账号
        </Button>
      </div>

      {/* 顶部筛选栏 */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end"
          >
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">账号状态</Label>
              <Select
                value={statusFilter}
                onValueChange={handleStatusFilterChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="全部状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="pending">待审核 (pending)</SelectItem>
                  <SelectItem value="approved">已通过 (approved)</SelectItem>
                  <SelectItem value="rejected">已拒绝 (rejected)</SelectItem>
                  <SelectItem value="disabled">已停用 (disabled)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-slate-600">角色类型</Label>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="全部角色" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部角色</SelectItem>
                  <SelectItem value="manager">店长 (manager)</SelectItem>
                  <SelectItem value="employee">员工 (employee)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-q-input" className="text-xs text-slate-600">
                姓名搜索
              </Label>
              <Input
                id="staff-q-input"
                value={qDraft}
                onChange={(e) => setQDraft(e.target.value)}
                placeholder="输入姓名关键词回车检索"
                maxLength={20}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" variant="default" className="flex-1">
                <Search className="h-4 w-4" />
                查询
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleResetFilters}
              >
                <RotateCcw className="h-4 w-4" />
                重置
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 人员宽屏表格 */}
      {usersQuery.isLoading ? (
        <TableSkeleton columns={7} rows={6} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="没有符合筛选条件的人员记录"
          description="您可以重置筛选条件，或点击右上角「新建账号」直接为员工或新店长开通账号。"
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              新建账号
            </Button>
          }
        />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>姓名</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>账号状态</TableHead>
                <TableHead className="text-right">专属提成比例</TableHead>
                <TableHead className="text-right">版本号</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((item) => {
                const isSelf = item.id === currentUser.id;
                return (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{item.name}</span>
                        {isSelf && (
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 text-[10px]"
                          >
                            本人
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <StatusBadge kind="role" value={item.role} />
                    </TableCell>

                    <TableCell>
                      <StatusBadge kind="userStatus" value={item.status} />
                    </TableCell>

                    <TableCell className="text-right tabular-nums">
                      {item.role === "manager" ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRateTarget(item)}
                          className="inline-flex items-center justify-end gap-1.5 rounded px-2 py-1 text-right transition-colors hover:bg-slate-100"
                          title="点击设置员工专属提成比例"
                        >
                          <RateText
                            rateBp={item.rateBp}
                            fallback="继承默认"
                          />
                          <Percent className="h-3 w-3 text-slate-400" />
                        </button>
                      )}
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs text-slate-600 tabular-nums">
                      v{item.version}
                    </TableCell>

                    <TableCell className="text-xs text-slate-600 tabular-nums">
                      {formatBeijingDateTime(item.createdAt)}
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {/* 状态主操作按钮 */}
                        {(item.status === "pending" ||
                          item.status === "rejected") && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              setPendingAction({
                                type: "approve",
                                target: item,
                              })
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                            通过审核
                          </Button>
                        )}

                        {item.status === "pending" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            onClick={() =>
                              setPendingAction({
                                type: "reject",
                                target: item,
                              })
                            }
                          >
                            <X className="h-3.5 w-3.5" />
                            拒绝
                          </Button>
                        )}

                        {item.status === "disabled" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPendingAction({
                                type: "enable",
                                target: item,
                              })
                            }
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            恢复启用
                          </Button>
                        )}

                        {item.status === "approved" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            onClick={() =>
                              setPendingAction({
                                type: "disable",
                                target: item,
                              })
                            }
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            停用账号
                          </Button>
                        )}

                        {/* 更多治理操作菜单 */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              aria-label={`更多操作 ${item.name}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuLabel>
                              账号治理 · {item.name}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />

                            {item.role === "employee" && (
                              <DropdownMenuItem
                                onSelect={() => setRateTarget(item)}
                              >
                                <Percent className="h-4 w-4" />
                                专属提成设置
                              </DropdownMenuItem>
                            )}

                            {item.status === "approved" &&
                              item.role === "employee" && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    setPendingAction({
                                      type: "promote",
                                      target: item,
                                    })
                                  }
                                >
                                  <ShieldCheck className="h-4 w-4" />
                                  提升为店长
                                </DropdownMenuItem>
                              )}

                            {item.role === "manager" && (
                              <DropdownMenuItem
                                onSelect={() =>
                                  setPendingAction({
                                    type: "demote",
                                    target: item,
                                  })
                                }
                              >
                                <ShieldAlert className="h-4 w-4" />
                                降为普通员工
                              </DropdownMenuItem>
                            )}

                            <DropdownMenuSeparator />
                            {isSelf ? (
                              <DropdownMenuItem
                                onSelect={() => navigate("/employer/account")}
                              >
                                <KeyRound className="h-4 w-4" />
                                修改本人密码
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                destructive
                                onSelect={() =>
                                  setPendingAction({
                                    type: "resetPassword",
                                    target: item,
                                  })
                                }
                              >
                                <KeyRound className="h-4 w-4" />
                                重置密码
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* 新建账号 Dialog */}
      <CreateStaffDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={async (createdName, temporaryPassword) => {
          await queryClient.invalidateQueries({ queryKey: ["users"] });
          if (temporaryPassword) {
            setOtpInfo({
              name: createdName,
              temporaryPassword,
              scene: "create",
            });
          }
        }}
      />

      {/* 员工专属提成设置 Dialog */}
      <EmployeeRateDialog
        target={rateTarget}
        onClose={() => setRateTarget(null)}
        onSaved={async () => {
          setRateTarget(null);
          await queryClient.invalidateQueries({ queryKey: ["users"] });
        }}
      />

      {/* 二次确认治理弹窗 */}
      {confirmDialogProps && (
        <ConfirmActionDialog
          open={Boolean(pendingAction)}
          onOpenChange={(open) => !open && setPendingAction(null)}
          title={confirmDialogProps.title}
          description={confirmDialogProps.description}
          confirmLabel={confirmDialogProps.confirmLabel}
          destructive={confirmDialogProps.destructive}
          withReason={confirmDialogProps.withReason}
          isSubmitting={actionIntent.isSubmitting}
          onConfirm={handleConfirmGovernance}
        />
      )}

      {/* 一次性密码弹窗 */}
      <OneTimePasswordDialog
        info={otpInfo}
        onClose={() => setOtpInfo(null)}
      />
    </div>
  );
}

function getGovernanceDialogConfig(action: PendingGovernanceAction | null) {
  if (!action) return null;
  const { type, target } = action;

  switch (type) {
    case "approve":
      return {
        title: `确认通过「${target.name}」的注册审核？`,
        description:
          "审核通过后，该员工账号立即切换为「已通过 (approved)」，可登录系统参与抢班与查看个人排班。",
        confirmLabel: "确认通过",
        destructive: false,
        withReason: true,
      };
    case "reject":
      return {
        title: `确认拒绝「${target.name}」的注册申请？`,
        description:
          "拒绝后该账号将标记为「已拒绝 (rejected)」，无法访问业务接口。后续如核实无误仍可重新审批通过。",
        confirmLabel: "确认拒绝",
        destructive: true,
        withReason: true,
      };
    case "disable":
      return {
        title: `确认停用账号「${target.name}」？`,
        description:
          "停用后将立即强制吊销该账号的全部在线会话。其历史排班、交接班、工资单与奖惩记录由系统永久归档保留，历史账目不受影响（最后一名在职店长受系统保护禁止停用）。",
        confirmLabel: "确认停用账号",
        destructive: true,
        withReason: true,
      };
    case "enable":
      return {
        title: `确认恢复启用账号「${target.name}」？`,
        description:
          "恢复启用后，该账号状态将切回「已通过 (approved)」，可重新使用原有姓名登录工作台。",
        confirmLabel: "确认恢复启用",
        destructive: false,
        withReason: true,
      };
    case "promote":
      return {
        title: `确认将「${target.name}」提升为店长？`,
        description: (
          <div className="space-y-1.5">
            <p>
              全体店长<strong>权限完全一致、不按门店隔离</strong>
              ，将共同拥有全店人员审批、店铺配置、核对、公式与财务结算的最高管理权。
            </p>
            <p className="text-amber-700 font-medium">
              注意：角色变更生效后将立即强制吊销该账号当前的全部在线会话，对方需重新登录生效；且店长不适用员工个人提成覆盖。
            </p>
          </div>
        ),
        confirmLabel: "确认提升为店长",
        destructive: false,
        withReason: true,
      };
    case "demote":
      return {
        title: `确认将店长「${target.name}」降为普通员工？`,
        description: (
          <div className="space-y-1.5">
            <p>
              降级后该账号将失去店长管理权限，仅保留普通员工端权限（系统禁止降级最后一名在职店长）。
            </p>
            <p className="text-rose-600 font-medium">
              注意：角色变更将立即强制吊销该账号全部在线登录会话，需重新登录。
            </p>
          </div>
        ),
        confirmLabel: "确认降为员工",
        destructive: true,
        withReason: true,
      };
    case "resetPassword":
      return {
        title: `确认重置「${target.name}」的登录密码？`,
        description:
          "重置后系统将生成一个随机一次性临时密码（仅展示一次），并立即吊销该账号的全部在线会话。",
        confirmLabel: "确认重置密码",
        destructive: true,
        withReason: false,
      };
  }
}

function CreateStaffDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (
    createdName: string,
    temporaryPassword: string | null
  ) => Promise<void>;
}) {
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;
  const [name, setName] = React.useState("");
  const [role, setRole] = React.useState<Role>("employee");
  const [pwdMode, setPwdMode] = React.useState<"auto" | "manual">("auto");
  const [manualPassword, setManualPassword] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setName("");
      setRole("employee");
      setPwdMode("auto");
      setManualPassword("");
      setFormError(null);
      resetIntent();
    }
  }, [open, resetIntent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nameCheck = validateNormalizedName(name);
    if (!nameCheck.valid) {
      setFormError(nameCheck.error);
      return;
    }

    if (pwdMode === "manual") {
      if (!passwordSchema.safeParse(manualPassword).success) {
        setFormError(`手动指定的初始密码长度须为 ${PASSWORD_MIN_LENGTH} ~ ${PASSWORD_MAX_LENGTH} 位`);
        return;
      }
    }

    try {
      const res = await submitIntent.execute((reqId) =>
        m1Api.createUser(
          {
            name: nameCheck.normalized,
            role,
            initialPassword: pwdMode === "manual" ? manualPassword : null,
          },
          reqId
        )
      );
      toast.success(`已创建账号「${res.user.name}」`);
      onOpenChange(false);
      await onCreated(res.user.name, res.temporaryPassword);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建账号失败");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !submitIntent.isSubmitting && onOpenChange(next)}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>新建人员账号</DialogTitle>
          <DialogDescription>
            店长直接创建的账号将立即处于「已通过」可用状态，无需再次审批。
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          onChange={() => {
            setFormError(null);
            resetIntent();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="create-staff-name">真实姓名</Label>
            <Input
              id="create-staff-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="请输入员工或店长姓名"
              disabled={submitIntent.isSubmitting}
            />
            <p className="text-xs text-slate-500">
              真实姓名 2~20 字，不含空格；重名可加数字后缀如 张三2
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>分配角色</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as Role)}
              disabled={submitIntent.isSubmitting}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="employee">员工（参与抢班与当班录入）</SelectItem>
                <SelectItem value="manager">
                  店长（拥有全店最高并行管理权）
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>初始密码设置方式</Label>
            <Tabs
              value={pwdMode}
              onValueChange={(v) => setPwdMode(v as "auto" | "manual")}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="auto">自动生成随机密码</TabsTrigger>
                <TabsTrigger value="manual">手动指定初始密码</TabsTrigger>
              </TabsList>
            </Tabs>

            {pwdMode === "auto" ? (
              <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                创建成功后将弹出一次性随机初始密码供一键复制，服务端不保存明文。
              </p>
            ) : (
              <div className="space-y-1.5 pt-1">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={manualPassword}
                  onChange={(e) => setManualPassword(e.target.value)}
                  placeholder={`请输入至少 ${PASSWORD_MIN_LENGTH} 位初始密码`}
                  disabled={submitIntent.isSubmitting}
                />
                <p className="text-xs text-slate-500">
                  密码长度至少 {PASSWORD_MIN_LENGTH} 位（{PASSWORD_MIN_LENGTH}~{PASSWORD_MAX_LENGTH} 字符），原样保存不做裁剪
                </p>
              </div>
            )}
          </div>

          {formError && (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-600">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitIntent.isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" disabled={submitIntent.isSubmitting}>
              {submitIntent.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              确认创建
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EmployeeRateDialog({
  target,
  onClose,
  onSaved,
}: {
  target: UserPublic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;
  const [percentText, setPercentText] = React.useState("");
  const [inputError, setInputError] = React.useState<string | null>(null);

  const targetId = target?.id;
  const targetVersion = target?.version;
  const targetRateBp = target?.rateBp ?? null;

  React.useEffect(() => {
    if (targetId !== undefined) {
      setPercentText(rateBpToPercentInput(targetRateBp));
      setInputError(null);
      resetIntent();
    }
  }, [targetId, targetVersion, targetRateBp, resetIntent]);

  if (!target) return null;

  const submitRate = async (nextRateBp: number | null) => {
    try {
      await submitIntent.execute((reqId) =>
        m1Api.changeUserRate(
          target.id,
          { rateBp: nextRateBp, version: target.version },
          reqId
        )
      );
      toast.success(
        nextRateBp === null
          ? `已清除「${target.name}」的专属提成，恢复继承分店/全局默认`
          : `已更新「${target.name}」的专属提成比例`
      );
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存提成比例失败");
    }
  };

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);

    if (!percentText.trim()) {
      await submitRate(null);
      return;
    }

    const parsedBp = parsePercentToRateBp(percentText);
    if (parsedBp === null) {
      setInputError("请输入 0 ~ 100 之间的合法百分比（最多支持两位小数，如 70 或 72.5）");
      return;
    }

    await submitRate(parsedBp);
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => !open && !submitIntent.isSubmitting && onClose()}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>设置员工专属提成 · {target.name}</DialogTitle>
          <DialogDescription>
            员工专属提成优先级最高（高于分店覆盖与全局默认）；清空后自动继承当班门店或全局默认提成。历史已冻结工资快照不受修改影响。
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSaveCustom}
          onChange={() => {
            setInputError(null);
            resetIntent();
          }}
          className="space-y-4"
        >
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs flex items-center justify-between">
            <span className="text-slate-500">当前配置状态</span>
            <RateText
              rateBp={target.rateBp}
              fallback="继承分店 / 全局默认 (null)"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-rate-input">专属提成百分比（%）</Label>
            <div className="relative">
              <Input
                id="emp-rate-input"
                inputMode="decimal"
                value={percentText}
                onChange={(e) => setPercentText(e.target.value)}
                placeholder="留空继承默认，或输入如 70 / 72.5"
                className="pr-8 tabular-nums"
                disabled={submitIntent.isSubmitting}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                %
              </span>
            </div>
            <p className="text-xs text-slate-500">
              范围 0% ~ 100%，最多两位小数（内部以整数基点 0~10000 精确存储）
            </p>
            {inputError && (
              <p className="text-xs text-rose-600">{inputError}</p>
            )}
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="outline"
              disabled={submitIntent.isSubmitting || target.rateBp === null}
              onClick={() => void submitRate(null)}
            >
              清空并恢复继承默认
            </Button>
            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="ghost"
                disabled={submitIntent.isSubmitting}
                onClick={onClose}
              >
                取消
              </Button>
              <Button type="submit" disabled={submitIntent.isSubmitting}>
                {submitIntent.isSubmitting && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                保存设置
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

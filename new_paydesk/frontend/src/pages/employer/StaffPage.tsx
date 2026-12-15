import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  ChevronRight,
  KeyRound,
  Loader2,
  Percent,
  Power,
  RotateCcw,
  ShieldCheck,
  UserRound,
  UserRoundCheck,
  UserRoundPlus,
  UserRoundX,
  type LucideIcon,
} from "lucide-react";
import { PageActions } from "@/components/employer/PageActions";
import { AdminDialog } from "@/features/admin/AdminUI";
import { TeamAvatar, TeamBadge, TeamDirectory, TeamSelect } from "@/features/admin/TeamDirectory";
import { StaffProfile, StaffRatePreview, useStaffShops } from "@/features/admin/StaffProfile";
import { StaffWeekDialog, StaffWeekStrip, useStaffWeek } from "@/features/admin/StaffWeek";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import type { Role, UserPublic, UserStatus } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { ForbiddenCard } from "@/components/shared/ForbiddenCard";
import { OneTimePasswordDialog, type OneTimePasswordInfo } from "@/components/shared/OneTimePasswordDialog";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { passwordSchema, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/validators";
import {
  formatRateBp,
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

function StaffQuickActions({
  person,
  manage,
  review,
}: {
  person: UserPublic;
  manage: () => void;
  review: (type: "approve" | "reject" | "enable") => void;
}) {
  switch (person.status) {
    case "pending":
      return (
        <>
          <button type="button" className="pill" onClick={() => review("approve")}>
            通过
          </button>
          <button type="button" className="quiet" onClick={() => review("reject")}>
            拒绝
          </button>
        </>
      );
    case "rejected":
      return (
        <button type="button" className="link" onClick={() => review("approve")}>
          重新通过
        </button>
      );
    case "disabled":
      return (
        <button type="button" className="link" onClick={() => review("enable")}>
          重新启用
        </button>
      );
    case "approved":
      return (
        <button type="button" className="link" aria-label={`更多操作 ${person.name}`} onClick={manage}>
          管理
          <ChevronRight />
        </button>
      );
  }
}

function AccountAction({
  icon: Icon,
  text,
  onClick,
  danger,
}: {
  icon: LucideIcon;
  text: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button type="button" className={danger ? "menuItem red" : "menuItem"} onClick={onClick}>
      <Icon />
      {text}
      <span className="space" />
      <ChevronRight />
    </button>
  );
}

export function StaffPage() {
  const { user: currentUser, refreshBootstrap } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatusParam = searchParams.get("status");
  const validInitialStatus =
    initialStatusParam && ["pending", "approved", "rejected", "disabled"].includes(initialStatusParam)
      ? initialStatusParam
      : "all";

  const statusFilter = validInitialStatus;
  const [managed, setManaged] = React.useState<UserPublic | null>(null);
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [rateFilter, setRateFilter] = React.useState("all");
  const [focusId, setFocusId] = React.useState<string>();
  const [weekPerson, setWeekPerson] = React.useState<UserPublic | null>(null);
  const [qDraft, setQDraft] = React.useState<string>("");
  const [appliedQ, setAppliedQ] = React.useState<string>("");

  React.useEffect(() => {
    if (qDraft.trim() === appliedQ) return;
    const timer = window.setTimeout(() => setAppliedQ(qDraft.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [qDraft, appliedQ]);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [rateTarget, setRateTarget] = React.useState<UserPublic | null>(null);
  const [pendingAction, setPendingAction] = React.useState<PendingGovernanceAction | null>(null);
  const [otpInfo, setOtpInfo] = React.useState<OneTimePasswordInfo | null>(null);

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

  const shops = useStaffShops(isManager);
  const week = useStaffWeek(isManager);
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
        status: statusFilter === "all" ? undefined : (statusFilter as UserStatus),
        role: roleFilter === "all" ? undefined : (roleFilter as Role),
        q: appliedQ ? appliedQ : undefined,
      }),
    enabled: isManager,
  });

  const allUsers = useQuery({
    queryKey: ["users", "overview-all"],
    queryFn: () => m1Api.listUsers(),
    enabled: isManager && Boolean(statusFilter !== "all" || appliedQ || roleFilter !== "all"),
  });
  if (!currentUser) return null;
  if (!isManager) {
    return <ForbiddenCard />;
  }

  // 账号状态、角色、姓名保持服务端筛选，专属提成只对员工生效，0% 也是专属配置。
  const users = (usersQuery.data?.items ?? []).filter(
    (user) =>
      rateFilter === "all" || (user.role === "employee" && (rateFilter === "own") === (user.rateBp != null)),
  );
  // 默认先展示一位可排班的员工，其余账号保留接口的稳定顺序。
  const firstEmployee = users.findIndex((user) => user.status === "approved" && user.role === "employee");
  if (firstEmployee > 0) users.unshift(...users.splice(firstEmployee, 1));
  const directory =
    statusFilter === "all" && !appliedQ && roleFilter === "all"
      ? usersQuery.data?.items
      : allUsers.data?.items;
  const approvedManagers = directory?.filter((item) => item.role === "manager" && item.status === "approved");
  const isLastManager = (person: UserPublic) =>
    person.role === "manager" && person.status === "approved" && approvedManagers?.length === 1;
  const lastManager = managed && isLastManager(managed);
  const openShop = (userId: string, shopId: string) => {
    navigate("/employer/shops?" + new URLSearchParams({ shopId, userId }));
  };
  const selectAction = (type: GovernanceActionType) => {
    if (!managed) return;
    setPendingAction({ type, target: managed });
    setManaged(null);
  };

  const handleStatusFilterChange = (val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val === "all") {
      next.delete("status");
    } else {
      next.set("status", val);
    }
    setSearchParams(next, { replace: true });
  };

  const handleResetFilters = () => {
    handleStatusFilterChange("all");
    setRoleFilter("all");
    setRateFilter("all");
    setQDraft("");
    setAppliedQ("");
  };

  const handleConfirmGovernance = async (reason?: string) => {
    if (!pendingAction) return;
    const { type, target } = pendingAction;

    try {
      if (type === "approve") {
        await actionIntent.execute((reqId) =>
          m1Api.approveUser(target.id, { version: target.version, reason }, reqId),
        );
        toast.success(`已通过「${target.name}」的注册审核`);
      } else if (type === "reject") {
        await actionIntent.execute((reqId) =>
          m1Api.rejectUser(target.id, { version: target.version, reason }, reqId),
        );
        toast.success(`已拒绝「${target.name}」的注册申请`);
      } else if (type === "disable") {
        await actionIntent.execute((reqId) =>
          m1Api.disableUser(target.id, { version: target.version, reason }, reqId),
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
          m1Api.enableUser(target.id, { version: target.version, reason }, reqId),
        );
        toast.success(`已恢复启用账号「${target.name}」`);
      } else if (type === "promote" || type === "demote") {
        const nextRole: Role = type === "promote" ? "manager" : "employee";
        await actionIntent.execute((reqId) =>
          m1Api.changeUserRole(target.id, { role: nextRole, version: target.version, reason }, reqId),
        );
        toast.success(
          type === "promote" ? `已将「${target.name}」提升为店长` : `已将「${target.name}」调整为普通员工`,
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
        const res = await actionIntent.execute((reqId) => m1Api.resetUserPassword(target.id, reqId));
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
    <>
      <PageActions>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <UserRoundPlus className="h-4 w-4" />
          创建账号
        </Button>
      </PageActions>
      <TeamDirectory
        kind="staff"
        items={users}
        counts={directory}
        filter={statusFilter}
        onFilter={handleStatusFilterChange}
        focusId={otpInfo?.scene === "create" ? undefined : focusId}
        query={qDraft}
        onQuery={(value) => {
          setQDraft(value);
          if (!value) setAppliedQ("");
        }}
        controls={
          <>
            <TeamSelect
              label="筛选角色"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                ["all", "全部角色"],
                ["employee", "员工"],
                ["manager", "店长"],
              ]}
            />
            <TeamSelect
              label="专属提成筛选"
              value={rateFilter}
              onChange={setRateFilter}
              options={[
                ["all", "全部提成"],
                ["own", "专属提成"],
                ["auto", "跟随门店"],
              ]}
            />
          </>
        }
        onReset={handleResetFilters}
        currentUserId={currentUser.id}
        renderRate={(person) =>
          person.role === "manager" ? (
            <span className="muted">—</span>
          ) : (
            <button
              type="button"
              title="点击设置员工专属提成比例"
              aria-label={`设置${person.name}的专属提成`}
              className={person.rateBp == null ? "sub" : "purple bold"}
              onClick={() => setRateTarget(person)}
            >
              {person.rateBp == null ? "跟随门店" : formatRateBp(person.rateBp)}
            </button>
          )
        }
        renderActions={(person) => (
          <StaffQuickActions
            person={person}
            manage={() => setManaged(person)}
            review={(type) => setPendingAction({ type, target: person })}
          />
        )}
        renderWeek={week.label}
        renderDetail={(person, { schedule, close }) => (
          <StaffProfile
            key={person.id}
            person={person}
            shops={shops}
            lastManager={isLastManager(person)}
            manage={() => {
              close();
              setManaged(person);
            }}
            editRate={() => {
              close();
              setRateTarget(person);
            }}
            review={(type) => {
              close();
              setPendingAction({ type, target: person });
            }}
            openShop={(shopId) => openShop(person.id, shopId)}
          >
            {schedule && (
              <StaffWeekStrip
                person={person}
                week={week}
                onOpen={() => {
                  close();
                  setWeekPerson(person);
                }}
              />
            )}
          </StaffProfile>
        )}
        loading={usersQuery.isLoading}
        error={
          usersQuery.error ? (
            <ErrorNotice error={usersQuery.error} retry={() => void usersQuery.refetch()} />
          ) : null
        }
      />

      {weekPerson && (
        <StaffWeekDialog
          person={weekPerson}
          week={week}
          shops={shops.data?.items ?? []}
          close={() => setWeekPerson(null)}
          openShop={(shopId) => openShop(weekPerson.id, shopId)}
        />
      )}

      <AdminDialog title="账号管理" open={Boolean(managed)} close={() => setManaged(null)}>
        {managed && (
          <div className="pd-team">
            <div className="stack">
              <div className="row">
                <TeamAvatar item={managed} />
                <b className="clip" title={managed.name}>
                  {managed.name}
                </b>
                {managed.id === currentUser.id && <small className="self">本人</small>}
                <span className="space" />
                <span className="muted">{managed.role === "manager" ? "店长" : "员工"}</span>
                <TeamBadge status={managed.status} />
              </div>
              {lastManager && <div className="note">当前仅有一名在职店长，不能停用本人账号或降为员工。</div>}
              <div>
                {(managed.status === "pending" || managed.status === "rejected") && (
                  <AccountAction
                    icon={UserRoundCheck}
                    text={managed.status === "rejected" ? "重新通过审核" : "通过审核"}
                    onClick={() => selectAction("approve")}
                  />
                )}
                {managed.status === "pending" && (
                  <AccountAction
                    icon={UserRoundX}
                    text="拒绝申请"
                    danger
                    onClick={() => selectAction("reject")}
                  />
                )}
                {managed.status === "disabled" && (
                  <AccountAction icon={Power} text="重新启用" onClick={() => selectAction("enable")} />
                )}
                {managed.role === "employee" && (
                  <AccountAction
                    icon={Percent}
                    text="设置专属提成"
                    onClick={() => {
                      setRateTarget(managed);
                      setManaged(null);
                    }}
                  />
                )}
                {managed.status === "approved" && managed.role === "employee" && (
                  <AccountAction
                    icon={ShieldCheck}
                    text="提升为店长"
                    onClick={() => selectAction("promote")}
                  />
                )}
                {managed.role === "manager" && !lastManager && (
                  <AccountAction
                    icon={UserRound}
                    text="降为普通员工"
                    onClick={() => selectAction("demote")}
                  />
                )}
                {managed.id === currentUser.id ? (
                  <AccountAction
                    icon={KeyRound}
                    text="修改本人密码"
                    onClick={() => navigate("/employer/account")}
                  />
                ) : (
                  <AccountAction
                    icon={KeyRound}
                    text="重置密码"
                    onClick={() => selectAction("resetPassword")}
                  />
                )}
                {managed.status !== "disabled" && !lastManager && (
                  <AccountAction icon={Ban} text="停用账号" danger onClick={() => selectAction("disable")} />
                )}
              </div>
            </div>
          </div>
        )}
      </AdminDialog>

      {/* 新建账号 Dialog */}
      <CreateStaffDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={async (created, temporaryPassword) => {
          handleResetFilters();
          setFocusId(created.id);
          if (temporaryPassword) {
            setOtpInfo({
              name: created.name,
              temporaryPassword,
              scene: "create",
            });
          }
          await queryClient.invalidateQueries({ queryKey: ["users"] });
        }}
      />

      {/* 员工专属提成设置 Dialog */}
      {rateTarget && (
        <EmployeeRateDialog
          target={rateTarget}
          shops={shops}
          onClose={() => setRateTarget(null)}
          onSaved={async () => {
            setRateTarget(null);
            await queryClient.invalidateQueries({ queryKey: ["users"] });
          }}
        />
      )}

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
          onReasonChange={resetActionIntent}
          onConfirm={handleConfirmGovernance}
        />
      )}

      {/* 一次性密码弹窗 */}
      <OneTimePasswordDialog info={otpInfo} onClose={() => setOtpInfo(null)} />
    </>
  );
}

function getGovernanceDialogConfig(action: PendingGovernanceAction | null) {
  if (!action) return null;
  const { type, target } = action;

  switch (type) {
    case "approve":
      return {
        title: `确认通过「${target.name}」的注册审核？`,
        description: "通过后，该员工可进入工作台、参与抢班和查看个人排班。",
        confirmLabel: "确认通过",
        destructive: false,
        withReason: true,
      };
    case "reject":
      return {
        title: `确认拒绝「${target.name}」的注册申请？`,
        description: "拒绝后，该员工无法进入工作台。核实身份后，可在「已拒绝」中重新通过审核。",
        confirmLabel: "确认拒绝",
        destructive: true,
        withReason: true,
      };
    case "disable":
      return {
        title: `确认停用账号「${target.name}」？`,
        description:
          "该账号会立即退出所有设备，已排班次不会自动取消。历史排班、交接班、工资单和奖惩记录保留。",
        confirmLabel: "确认停用账号",
        destructive: true,
        withReason: true,
      };
    case "enable":
      return {
        title: `确认恢复启用账号「${target.name}」？`,
        description: "账号将恢复为「已通过」，可使用原有姓名重新登录工作台。",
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
              店长可以管理<strong>全部门店</strong>的人员、门店配置、核对、公式与财务结算。
            </p>
            <p className="text-amber-700 font-medium">
              提升后将清除该员工的专属提成，并立即退出所有设备，须重新登录。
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
            <p>降级后该账号将失去店长管理权限，仅保留普通员工端权限（系统禁止降级最后一名在职店长）。</p>
            <p className="text-rose-600 font-medium">
              变更后该账号会立即退出所有设备，须重新登录。提成默认跟随门店。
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
        description: "该账号会立即退出所有设备，原密码失效。请在下一步复制临时密码，系统仅展示一次。",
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
  onCreated: (created: UserPublic, temporaryPassword: string | null) => Promise<void>;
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
          reqId,
        ),
      );
      toast.success(`已创建账号「${res.user.name}」`);
      onOpenChange(false);
      await onCreated(res.user, res.temporaryPassword);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建账号失败");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitIntent.isSubmitting && onOpenChange(next)}>
      <DialogContent className="pda-dialog">
        <DialogHeader>
          <DialogTitle>创建账号</DialogTitle>
          <DialogDescription>创建后即可登录，无需再审核。系统生成的临时密码只显示一次。</DialogDescription>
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
              姓名用于登录，需为 2–20 个字符，不含空格。重名时请添加后缀。
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>账号角色</Label>
            <Tabs
              value={role}
              onValueChange={(v) => {
                setRole(v as Role);
                resetIntent();
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="employee" disabled={submitIntent.isSubmitting}>
                  员工
                </TabsTrigger>
                <TabsTrigger value="manager" disabled={submitIntent.isSubmitting}>
                  店长
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="pd-team">
              {role === "manager" ? (
                <p className="warn">创建后即为店长，可管理全部门店，包括审核人员与财务结算。</p>
              ) : (
                <p className="note">员工负责的门店在排班时指定，同一班可以负责多家门店。</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>初始密码设置方式</Label>
            <Tabs
              value={pwdMode}
              onValueChange={(v) => {
                setPwdMode(v as "auto" | "manual");
                resetIntent();
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="auto" disabled={submitIntent.isSubmitting}>
                  自动生成
                </TabsTrigger>
                <TabsTrigger value="manual" disabled={submitIntent.isSubmitting}>
                  手动设置
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {pwdMode === "auto" ? (
              <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                创建后请复制临时密码并交给本人。关闭弹窗后无法再次查看。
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
                  密码长度为 {PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} 个字符，首尾空格会保留。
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
              {submitIntent.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              确认创建
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EmployeeRateDialog({
  shops,
  target,
  onClose,
  onSaved,
}: {
  target: UserPublic;
  shops: ReturnType<typeof useStaffShops>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;
  const [percentText, setPercentText] = React.useState(() => rateBpToPercentInput(target.rateBp));

  const preview = parsePercentToRateBp(percentText);
  const invalid = Boolean(percentText.trim()) && preview == null;

  const submitRate = async (nextRateBp: number | null) => {
    try {
      await submitIntent.execute((reqId) =>
        m1Api.changeUserRate(target.id, { rateBp: nextRateBp, version: target.version }, reqId),
      );
      toast.success(
        nextRateBp === null
          ? `已清除「${target.name}」的专属提成，恢复继承分店/全局默认`
          : `已更新「${target.name}」的专属提成比例`,
      );
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存提成比例失败");
    }
  };

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    await submitRate(preview);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !submitIntent.isSubmitting && onClose()}>
      <DialogContent className="pda-dialog">
        <DialogHeader>
          <DialogTitle>设置专属提成 · {target.name}</DialogTitle>
          <DialogDescription>留空则跟随门店，填 0 表示专属提成为 0%。</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSaveCustom} onChange={resetIntent} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="emp-rate-input">专属提成百分比（%）</Label>
            <div className="relative">
              <Input
                id="emp-rate-input"
                inputMode="decimal"
                value={percentText}
                onChange={(e) => setPercentText(e.target.value)}
                placeholder="跟随门店"
                aria-invalid={invalid}
                className="pr-8 tabular-nums"
                disabled={submitIntent.isSubmitting}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                %
              </span>
            </div>
            {invalid && (
              <p role="alert" className="text-xs text-rose-600">
                请输入 0–100 之间的百分比，最多两位小数。
              </p>
            )}
          </div>
          <div className="pd-team">
            <div className="stack">
              <h3>各店生效预览</h3>
              {invalid ? (
                <p className="muted">输入有效比例后显示预览。</p>
              ) : (
                <StaffRatePreview shops={shops} rateBp={preview} />
              )}
              <p className="note">
                专属提成优先于门店设置和全局默认。单独调整过的班次和已冻结的工资保留原值。
              </p>
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={submitIntent.isSubmitting || !percentText}
              onClick={() => {
                setPercentText("");
                resetIntent();
              }}
            >
              <RotateCcw className="h-4 w-4" />
              恢复继承
            </Button>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="ghost" disabled={submitIntent.isSubmitting} onClick={onClose}>
                取消
              </Button>
              <Button type="submit" disabled={submitIntent.isSubmitting || invalid}>
                {submitIntent.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                保存设置
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import { m2Api } from "@/api/m2";
import {
  isManagerGrabPlansResponse,
  isManagerSchedulesResponse,
  type UserPublic,
} from "@/api/types";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { getBeijingTodayYmd } from "@/lib/format";

export function useEmployerOverviewData() {
  const queryClient = useQueryClient();
  const approveIntent = useSubmitIntent();
  const { resetIntent: resetApproveIntent } = approveIntent;

  const [approvingUser, setApprovingUser] = React.useState<UserPublic | null>(
    null
  );
  const approvingUserId = approvingUser?.id;

  React.useEffect(() => {
    if (!approvingUserId) {
      resetApproveIntent();
    }
  }, [approvingUserId, resetApproveIntent]);

  const todayYmd = React.useMemo(() => getBeijingTodayYmd(), []);

  const usersQuery = useQuery({
    queryKey: ["users", "overview-all"],
    queryFn: () => m1Api.listUsers(),
  });

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listManagerShops(),
  });

  const defaultsQuery = useQuery({
    queryKey: ["payroll-defaults"],
    queryFn: () => m1Api.getPayrollDefaults(),
  });

  const todaySchedulesQuery = useQuery({
    queryKey: ["schedules", "overview-today", todayYmd],
    queryFn: () => m2Api.getSchedules({ date: todayYmd }),
  });

  const grabPlansQuery = useQuery({
    queryKey: ["grab-plans"],
    queryFn: () => m2Api.getGrabPlans(),
  });

  const allUsers = usersQuery.data?.items ?? [];
  const pendingUsers = allUsers.filter((u) => u.status === "pending");
  const approvedManagers = allUsers.filter(
    (u) => u.status === "approved" && u.role === "manager"
  );
  const approvedEmployees = allUsers.filter(
    (u) => u.status === "approved" && u.role === "employee"
  );

  const allShops = shopsQuery.data?.items ?? [];
  const activeShops = allShops.filter((s) => s.status === "active");
  const defaultRateBp = defaultsQuery.data?.rateBp ?? null;

  const todaySchedules =
    todaySchedulesQuery.data &&
    isManagerSchedulesResponse(todaySchedulesQuery.data)
      ? todaySchedulesQuery.data.items.filter((s) => s.status === "active")
      : [];

  const grabPlans =
    grabPlansQuery.data && isManagerGrabPlansResponse(grabPlansQuery.data)
      ? grabPlansQuery.data.items
      : [];
  const openGrabPlans = grabPlans.filter(
    (p) => !p.closed && p.currentRound !== null
  );

  const handleQuickApprove = async (reason?: string) => {
    if (!approvingUser) return;
    try {
      await approveIntent.execute((requestId) =>
        m1Api.approveUser(
          approvingUser.id,
          { version: approvingUser.version, reason },
          requestId
        )
      );
      toast.success(`已通过「${approvingUser.name}」的入职申请`);
      setApprovingUser(null);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "审批操作失败");
    }
  };

  return {
    todayYmd,
    usersLoading: usersQuery.isLoading,
    shopsLoading: shopsQuery.isLoading,
    defaultsLoading: defaultsQuery.isLoading,
    todaySchedulesLoading: todaySchedulesQuery.isLoading,
    allUsers,
    pendingUsers,
    approvedManagers,
    approvedEmployees,
    allShops,
    activeShops,
    defaultRateBp,
    todaySchedules,
    grabPlans,
    openGrabPlans,
    approvingUser,
    setApprovingUser,
    isApproving: approveIntent.isSubmitting,
    handleQuickApprove,
  };
}

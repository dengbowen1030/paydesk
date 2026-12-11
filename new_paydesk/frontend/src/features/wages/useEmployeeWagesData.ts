import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m4Api } from "@/api/m4";
import { verifySessionIdentity } from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";

export function useEmployeeWagesData() {
  const { user } = useAuth();
  const [month, setMonth] = React.useState("");
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const query = useQuery({
    queryKey: ["m4", "employee-wages", user?.id],
    queryFn: async () => {
      const verified = await verifySessionIdentity();
      if (
        !verified ||
        verified.id !== user?.id ||
        verified.role !== "employee" ||
        verified.status !== "approved"
      )
        throw new Error("登录账号已变化，请等待界面同步");
      const result = await m4Api.wages();
      if (result.role !== "employee")
        throw new Error("当前会话角色已变更，请重新登录");
      // Whitelist the three fields this page may ever consume.
      return result.items
        .map(({ month, totalAmountCents, lastPublishedAt }) => ({
          month,
          totalAmountCents,
          lastPublishedAt,
        }))
        .sort((a, b) => b.month.localeCompare(a.month));
    },
    enabled: user?.role === "employee",
  });
  return {
    query,
    month,
    setMonth,
    mobileOpen,
    setMobileOpen,
    months: query.data?.map((item) => item.month) ?? [],
    items: (query.data ?? []).filter((item) => !month || item.month === month),
  };
}

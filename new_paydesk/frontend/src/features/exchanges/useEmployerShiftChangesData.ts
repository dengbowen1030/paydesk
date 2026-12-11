import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { m2Api } from "@/api/m2";
import {
  isManagerShiftChangesResponse,
  type ShiftChangeItem,
  type ShiftChangeKind,
  type ShiftChangeStatus,
} from "@/api/types";

export function useEmployerShiftChangesData() {
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | ShiftChangeStatus
  >("all");
  const [kindFilter, setKindFilter] = React.useState<"all" | ShiftChangeKind>(
    "all"
  );
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>(
    {}
  );

  const listQuery = useQuery({
    queryKey: [
      "shift-changes",
      "employer-readonly",
      {
        status: statusFilter === "all" ? null : statusFilter,
        kind: kindFilter === "all" ? null : kindFilter,
      },
    ],
    queryFn: () =>
      m2Api.getShiftChanges({
        status: statusFilter === "all" ? undefined : statusFilter,
        kind: kindFilter === "all" ? undefined : kindFilter,
      }),
  });

  const items: ShiftChangeItem[] = React.useMemo(() => {
    if (!listQuery.data || !isManagerShiftChangesResponse(listQuery.data)) {
      return [];
    }
    return listQuery.data.items;
  }, [listQuery.data]);

  const toggleExpanded = React.useCallback((id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const resetFilters = React.useCallback(() => {
    setStatusFilter("all");
    setKindFilter("all");
  }, []);

  return {
    isLoading: listQuery.isLoading,
    statusFilter,
    setStatusFilter,
    kindFilter,
    setKindFilter,
    resetFilters,
    items,
    expandedIds,
    toggleExpanded,
  };
}

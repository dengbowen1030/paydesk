import { apiRequest } from "./client";
import type { ShiftKey } from "./types";
import type { components } from "./schema";

export function saveScheduleCell(
  body: {
    shopId: string;
    date: string;
    slot: ShiftKey;
    employeeId: string | null;
    previousId?: string;
    previousVersion?: number;
    reason?: string;
  },
  requestId: string,
) {
  return apiRequest<components["schemas"]["ScheduleCellResult"]>("/api/v1/schedules/cell", {
    method: "POST",
    body,
    requestId,
  });
}

type Inbox = components["schemas"]["ScheduleInbox"];
export const getScheduleInbox = () => apiRequest<Inbox>("/api/v1/schedules/notifications");
export const readScheduleNotice = (id: number) =>
  apiRequest<Inbox>(`/api/v1/schedules/notifications/${id}/read`, { method: "POST" });

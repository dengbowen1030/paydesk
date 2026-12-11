import { apiRequest } from "@/api/client";
import type { ShiftKey } from "@/api/types";

export interface PublicScheduleItem {
  id: string;
  date: string;
  slot: ShiftKey;
  employeeId: string;
  employeeName: string;
  shopIds: string[];
  shopNames: string[];
  startsAt: string;
  endsAt: string;
}

export interface PublicWeekResponse {
  startDate: string;
  endDate: string;
  published: boolean;
  publishedAt: string | null;
  items: PublicScheduleItem[];
}

export const schedulePublicationApi = {
  getWeek: (date: string, shopId?: string) =>
    apiRequest<PublicWeekResponse>("/api/v1/schedules/public-week", {
      query: { date, shopId },
    }),
  publishWeek: (date: string, requestId: string) =>
    apiRequest<PublicWeekResponse>("/api/v1/schedules/week/publish", {
      method: "POST",
      body: { date },
      requestId,
    }),
};

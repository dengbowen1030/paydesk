import { apiRequest } from "@/api/client";
import type { components } from "@/api/schema";

type Schema = components["schemas"];
export type WecomConfig = Schema["WecomConfigResponse"];
export type WecomBot = Schema["WecomBot"];
export type WecomRoutes = Schema["WecomRoutes"];
export type WecomRecord = Schema["WecomRecord"];
export type WecomRecords = Schema["WecomRecordsResponse"];
export type WecomFilters = { kind?: string; status?: string; botId?: string; limit: number; offset: number };

const base = "/api/v1/wecom";
function post<T>(path: string, body: object, requestId: string) {
  return apiRequest<T>(base + path, { method: "POST", body, requestId });
}

export const wecomApi = {
  config: () => apiRequest<WecomConfig>(base + "/config"),
  records: (query: WecomFilters) => apiRequest<WecomRecords>(base + "/records", { query }),
  saveConfig: (body: Schema["WecomSaveConfigRequest"], requestId: string) =>
    post<WecomConfig>("/config", body, requestId),
  saveBot: (body: Schema["WecomSaveBotRequest"], requestId: string) =>
    post<WecomConfig>("/bots", body, requestId),
  test: (id: string, requestId: string) =>
    post<Schema["WecomQueuedResponse"]>(`/bots/${encodeURIComponent(id)}/test`, {}, requestId),
  retry: (id: string, requestId: string) =>
    post<Schema["WecomQueuedResponse"]>(`/records/${encodeURIComponent(id)}/retry`, {}, requestId),
};

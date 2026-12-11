import { apiRequest } from "@/api/client";
import type { components } from "@/api/schema";

export type Conversation = components["schemas"]["ConversationItem"];
export type ConversationMessage =
  components["schemas"]["ConversationMessageItem"];
export type ConversationMessages =
  components["schemas"]["ConversationMessagesResponse"];
export type ConversationBody =
  components["schemas"]["SendConversationMessageRequest"];
const path = (id: string) =>
  `/api/v1/chat/conversations/${encodeURIComponent(id)}`;

export const chatRoomsApi = {
  list: () =>
    apiRequest<components["schemas"]["ConversationsResponse"]>(
      "/api/v1/chat/conversations",
    ),
  messages: (
    id: string,
    query: {
      date: string;
      q?: string;
      after?: number | null;
      before?: number | null;
    },
  ) => apiRequest<ConversationMessages>(`${path(id)}/messages`, { query }),
  send: (id: string, date: string, body: ConversationBody, requestId: string) =>
    apiRequest<components["schemas"]["SendConversationMessageResponse"]>(
      `${path(id)}/messages`,
      {
        method: "POST",
        query: { date },
        body,
        requestId,
      },
    ),
  upload: (id: string, date: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return apiRequest<components["schemas"]["UploadedFileResponse"]>(
      `${path(id)}/upload`,
      {
        method: "POST",
        query: { date },
        body,
      },
    );
  },
  fileUrl: (id: string) => `/api/v1/chat/files/${encodeURIComponent(id)}`,
};

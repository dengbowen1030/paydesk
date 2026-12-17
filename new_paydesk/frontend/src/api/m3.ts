import { apiRequest } from "@/api/client";
import type {
  BusinessTargetsQuery,
  BusinessTargetsResponse,
  ChatMessagesQuery,
  ChatMessagesResponse,
  ChatShopsResponse,
  HandoffRecordsQuery,
  HandoffRecordsResponse,
  HandoffWorkspaceResponse,
  ProofPhase,
  SaveBusinessEntryRequest,
  SaveBusinessEntryResponse,
  Schemas,
  SaveProofBatchRequest,
  SaveProofBatchResponse,
  SendChatMessageRequest,
  SendChatMessageResponse,
  ShiftBusinessEntriesResponse,
  ShiftProofsResponse,
  UploadedFileResponse,
  WorkCheckInRequest,
  WorkCheckInResponse,
  WorkCheckOutRequest,
  WorkCheckOutResponse,
} from "@/api/types";

export const m3Api = {
  // 1. 当班工作台、上下班打卡与交接记录查阅
  getHandoffWorkspace: () =>
    apiRequest<HandoffWorkspaceResponse>("/api/v1/handoff/workspace"),

  checkInWork: (body: WorkCheckInRequest, requestId: string) =>
    apiRequest<WorkCheckInResponse>("/api/v1/handoff/check-in", {
      method: "POST",
      body,
      requestId,
    }),

  checkOutWork: (body: WorkCheckOutRequest, requestId: string) =>
    apiRequest<WorkCheckOutResponse>("/api/v1/handoff/check-out", {
      method: "POST",
      body,
      requestId,
    }),

  getHandoffRecords: (query?: HandoffRecordsQuery) =>
    apiRequest<HandoffRecordsResponse>("/api/v1/handoff/records", {
      method: "GET",
      query: query as Record<string, string | null | undefined>,
    }),

  // 2. 上下班防伪凭证上传、批量保存与鉴权读图
  getShiftProofs: (shiftId: string) =>
    apiRequest<ShiftProofsResponse>(
      `/api/v1/shifts/${encodeURIComponent(shiftId)}/proofs`
    ),

  uploadProofImage: (params: {
    shiftId: string;
    shopId: string;
    phase: ProofPhase;
    file: File;
  }) => {
    const formData = new FormData();
    formData.append("shiftId", params.shiftId);
    formData.append("shopId", params.shopId);
    formData.append("phase", params.phase);
    formData.append("file", params.file);

    return apiRequest<UploadedFileResponse>("/api/v1/proofs/upload", {
      method: "POST",
      body: formData,
    });
  },

  saveProofBatch: (body: SaveProofBatchRequest, requestId: string) =>
    apiRequest<SaveProofBatchResponse>("/api/v1/proofs/save-batch", {
      method: "POST",
      body,
      requestId,
    }),

  getProofFileUrl: (fileId: string): string =>
    `/api/v1/proofs/files/${encodeURIComponent(fileId)}`,

  // 3. 分类业务及换号调薪录入、候选班次、上传与鉴权读图
  getShiftBusinessEntries: (shiftId: string) =>
    apiRequest<ShiftBusinessEntriesResponse>(
      `/api/v1/shifts/${encodeURIComponent(shiftId)}/business-entries`
    ),

  getBusinessTargets: (shiftId: string, query: BusinessTargetsQuery) =>
    apiRequest<BusinessTargetsResponse>(
      `/api/v1/shifts/${encodeURIComponent(shiftId)}/business-targets`,
      {
        method: "GET",
        query: query as Record<string, string | null | undefined>,
      }
    ),

  uploadBusinessImage: (params: {
    entryId: string;
    sourceShiftId: string;
    shopId: string;
    isAfterShiftSupplement?: boolean;
    file: File;
  }) => {
    const formData = new FormData();
    formData.append("entryId", params.entryId);
    formData.append("sourceShiftId", params.sourceShiftId);
    formData.append("shopId", params.shopId);
    if (params.isAfterShiftSupplement) formData.append("isAfterShiftSupplement", "true");
    formData.append("file", params.file);

    return apiRequest<UploadedFileResponse>("/api/v1/business-entries/upload", {
      method: "POST",
      body: formData,
    });
  },

  saveBusinessEntry: (
    entryId: string,
    body: SaveBusinessEntryRequest,
    requestId: string
  ) =>
    apiRequest<SaveBusinessEntryResponse>(
      `/api/v1/business-entries/${encodeURIComponent(entryId)}`,
      {
        method: "PUT",
        body,
        requestId,
      }
    ),

  withdrawBusinessEntry: (
    entryId: string,
    body: Schemas["WithdrawBusinessEntryRequest"],
    requestId: string
  ) =>
    apiRequest<SaveBusinessEntryResponse>(
      `/api/v1/business-entries/${encodeURIComponent(entryId)}/withdraw`,
      { method: "POST", body, requestId }
    ),

  getBusinessFileUrl: (fileId: string): string =>
    `/api/v1/business-entries/files/${encodeURIComponent(fileId)}`,

  // 4. 兼容旧分店群聊接口；新界面使用 chatRooms 会话接口。
  getChatShops: () => apiRequest<ChatShopsResponse>("/api/v1/chat/shops"),

  getChatMessages: (query?: ChatMessagesQuery) =>
    apiRequest<ChatMessagesResponse>("/api/v1/chat/messages", {
      method: "GET",
      query: query as Record<string, string | number | null | undefined>,
    }),

  uploadChatImage: (params: {
    shopId: string;
    file: File;
    date?: string | null;
  }) => {
    const formData = new FormData();
    formData.append("shopId", params.shopId);
    formData.append("file", params.file);

    return apiRequest<UploadedFileResponse>("/api/v1/chat/upload", {
      method: "POST",
      query: params.date ? { date: params.date } : undefined,
      body: formData,
    });
  },

  sendChatMessage: (
    body: SendChatMessageRequest,
    requestId: string,
    options?: { date?: string | null }
  ) =>
    apiRequest<SendChatMessageResponse>("/api/v1/chat/messages", {
      method: "POST",
      query: options?.date ? { date: options.date } : undefined,
      body,
      requestId,
    }),

  getChatFileUrl: (fileId: string): string =>
    `/api/v1/chat/files/${encodeURIComponent(fileId)}`,
};

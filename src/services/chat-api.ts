import type { Conversation, Message } from '@/types';

import { authenticatedApiClient } from './authenticated-api-client';
import { toUserSummary, type ApiUserSummaryLike } from './user-mapper';

/**
 * REST contract for Module 2, taken from the live OpenAPI document at
 * https://webrtc.nguyenhuy.id.vn/docs-json (version 1.0).
 * Every protected route uses the shared Bearer token client, so 401 handling,
 * refresh and retry stay in one place.
 */

export interface ApiResponseMeta {
  requestId?: string;
  timestamp: string;
  nextCursor?: string | null;
  pagination?: { page: number; limit: number; total: number; totalPages: number };
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: ApiResponseMeta;
}

export interface ApiChatRef {
  type: 'direct' | 'group';
  userId?: string;
  groupId?: string;
}

export interface ApiCallInfo {
  type: 'audio' | 'video';
  status: 'ended' | 'missed' | 'rejected' | 'cancelled';
  startedAt: string;
  duration: number | null;
}

export interface ApiMessage {
  id: string;
  senderId: string;
  kind: 'text' | 'call';
  text: string | null;
  call: ApiCallInfo | null;
  createdAt: string;
}

/** Mirrors ChatGroupDto in the current OpenAPI contract. */
export interface ApiChatGroup {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface ApiChatListItem {
  chat: ApiChatRef;
  user?: ApiUserSummaryLike;
  group?: ApiChatGroup;
  lastMessage: ApiMessage | null;
  unreadCount: number;
}

export interface ApiGroupMember extends ApiUserSummaryLike {
  role: 'owner' | 'member';
}

export interface ApiGroup {
  id: string;
  name: string;
  avatarUrl?: string | null;
  createdAt: string;
  members: ApiGroupMember[];
}

export interface ApiGroupListItem {
  id: string;
  name: string;
  avatarUrl?: string | null;
  memberCount: number;
  myRole: 'owner' | 'member';
}

export interface ApiSearchResult extends ApiUserSummaryLike {
  relationship: 'none' | 'friends' | 'request_sent' | 'request_received';
}

export interface ApiFriendRequest {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  since: string;
}

interface ApiPaged<T> {
  data: T[];
  meta?: { pagination?: { totalPages: number } };
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

function query(params: Record<string, string | number | undefined>): string {
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== '',
  );
  if (entries.length === 0) return '';
  return `?${entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')}`;
}

function callMessageText(call: ApiCallInfo): string {
  const kind = call.type === 'video' ? 'Cuộc gọi video' : 'Cuộc gọi thoại';
  switch (call.status) {
    case 'missed':
      return `${kind} nhỡ`;
    case 'rejected':
      return `${kind} bị từ chối`;
    case 'cancelled':
      return `${kind} đã huỷ`;
    case 'ended':
      return kind;
  }
}

/** Fetches every page of a paginated list (max 50 per request). */
async function listAllPages<T>(path: string): Promise<T[]> {
  const items = new Map<string, T>();
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages) {
    const separator = path.includes('?') ? '&' : '?';
    const response = await authenticatedApiClient.request<ApiPaged<T>>(
      `${path}${separator}page=${page}&limit=50`,
    );
    for (const item of response.data) {
      const key = (item as { id?: string }).id ?? `${page}-${items.size}`;
      items.set(key, item);
    }
    totalPages = response.meta?.pagination?.totalPages ?? 1;
    page += 1;
  }
  return [...items.values()];
}

/** The API has no delivery or seen receipts, so saved messages are simply "sent". */
export function mapMessage(message: ApiMessage, conversationId: string): Message {
  if (message.kind === 'call') {
    return {
      id: message.id,
      conversationId,
      senderId: message.senderId,
      type: 'call_log',
      text: message.call ? callMessageText(message.call) : 'Cuộc gọi',
      durationSec: message.call?.duration ?? 0,
      createdAt: message.createdAt,
      status: 'sent',
    };
  }
  return {
    id: message.id,
    conversationId,
    senderId: message.senderId,
    type: 'text',
    text: message.text ?? '',
    createdAt: message.createdAt,
    status: 'sent',
  };
}

export function mapGroupToConversation(
  group: ApiGroup,
  lastMessage?: Message,
  unreadCount = 0,
): Conversation {
  return {
    id: group.id,
    groupId: group.id,
    type: 'group',
    title: group.name,
    avatarUrl: group.avatarUrl ?? undefined,
    members: group.members.map(toUserSummary),
    lastMessage,
    unreadCount,
    updatedAt: lastMessage?.createdAt ?? group.createdAt,
    adminIds: group.members.filter(({ role }) => role === 'owner').map(({ id }) => id),
  };
}

export const chatApi = {
  /** GET /api/chats */
  async listChats(params?: { limit?: number; cursor?: string }): Promise<Page<ApiChatListItem>> {
    const response = await authenticatedApiClient.request<ApiEnvelope<ApiChatListItem[]>>(
      `/api/chats${query({ limit: params?.limit, cursor: params?.cursor })}`,
    );
    return { items: response.data, nextCursor: response.meta?.nextCursor ?? null };
  },

  /** GET /api/chats/users/{userId}/messages */
  async getDirectMessages(
    userId: string,
    params?: { limit?: number; before?: string },
  ): Promise<Page<ApiMessage>> {
    return getMessages(`/api/chats/users/${encodeURIComponent(userId)}/messages`, params);
  },

  /** GET /api/chats/groups/{groupId}/messages */
  async getGroupMessages(
    groupId: string,
    params?: { limit?: number; before?: string },
  ): Promise<Page<ApiMessage>> {
    return getMessages(`/api/chats/groups/${encodeURIComponent(groupId)}/messages`, params);
  },

  /** GET /api/groups/{groupId} */
  getGroup(groupId: string): Promise<ApiGroup> {
    return authenticatedApiClient.requestData<ApiGroup>(
      `/api/groups/${encodeURIComponent(groupId)}`,
    );
  },

  /** GET /api/groups */
  async listGroups(params?: { page?: number; limit?: number }): Promise<ApiGroupListItem[]> {
    const response = await authenticatedApiClient.request<ApiEnvelope<ApiGroupListItem[]>>(
      `/api/groups${query({ page: params?.page, limit: params?.limit })}`,
    );
    return response.data;
  },

  /** POST /api/groups */
  createGroup(input: { name: string; userIds: string[] }): Promise<ApiGroup> {
    return authenticatedApiClient.requestData<ApiGroup>('/api/groups', {
      method: 'POST',
      json: input,
    });
  },

  /** PATCH /api/groups/{groupId} */
  renameGroup(groupId: string, name: string): Promise<void> {
    return authenticatedApiClient.request<void>(`/api/groups/${encodeURIComponent(groupId)}`, {
      method: 'PATCH',
      json: { name },
    });
  },

  /** DELETE /api/groups/{groupId} */
  deleteGroup(groupId: string): Promise<void> {
    return authenticatedApiClient.request<void>(`/api/groups/${encodeURIComponent(groupId)}`, {
      method: 'DELETE',
    });
  },

  /** POST /api/groups/{groupId}/members */
  addGroupMembers(groupId: string, userIds: string[]): Promise<void> {
    return authenticatedApiClient.request<void>(
      `/api/groups/${encodeURIComponent(groupId)}/members`,
      { method: 'POST', json: { userIds } },
    );
  },

  /** DELETE /api/groups/{groupId}/members/{userId} */
  removeGroupMember(groupId: string, userId: string): Promise<void> {
    return authenticatedApiClient.request<void>(
      `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    );
  },

  /** GET /api/friends */
  async listFriends(params?: { page?: number; limit?: number }): Promise<{
    items: ApiUserSummaryLike[];
    totalPages: number;
  }> {
    const response = await authenticatedApiClient.request<ApiEnvelope<ApiUserSummaryLike[]>>(
      `/api/friends${query({ page: params?.page, limit: params?.limit })}`,
    );
    return {
      items: response.data,
      totalPages: response.meta?.pagination?.totalPages ?? 1,
    };
  },

  /** GET /api/users/search (all pages, max 50 per request). */
  async searchUsers(q: string): Promise<ApiSearchResult[]> {
    return listAllPages<ApiSearchResult>(`/api/users/search${query({ q })}`);
  },

  /** GET /api/friends/requests (all pages, max 50 per request). */
  async listFriendRequests(direction: 'incoming' | 'outgoing'): Promise<ApiFriendRequest[]> {
    return listAllPages<ApiFriendRequest>(`/api/friends/requests?direction=${direction}`);
  },
};

async function getMessages(
  path: string,
  params?: { limit?: number; before?: string },
): Promise<Page<ApiMessage>> {
  const response = await authenticatedApiClient.request<ApiEnvelope<ApiMessage[]>>(
    `${path}${query({ limit: params?.limit, before: params?.before })}`,
  );
  return { items: response.data, nextCursor: response.meta?.nextCursor ?? null };
}

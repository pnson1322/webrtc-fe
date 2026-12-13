import { env } from '@/config/env';
import { colors } from '@/theme';
import type { CallKind, CallLog, User } from '@/types';

import { callTokenProvider } from './call-token-provider';
import type { IceServerEntry } from './webrtc-config';

export type BackendCallType = 'audio' | 'video';

export type BackendCallMessageStatus = 'ended' | 'missed' | 'rejected' | 'cancelled';

export interface BackendResponseMetaDto {
  requestId: string;
  timestamp: string;
}

export interface BackendCursorPageMetaDto extends BackendResponseMetaDto {
  nextCursor: string | null;
}

export interface BackendSuccessEnvelope<T, M = BackendResponseMetaDto> {
  success: true;
  data: T;
  meta: M;
}

export interface BackendErrorEnvelope {
  success: false;
  statusCode: number;
  message: string;
  details?: string[];
  path?: string;
  meta?: BackendResponseMetaDto;
}

export interface BackendIceServerDto {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface BackendIceServersDto {
  iceServers: BackendIceServerDto[];
}

export interface BackendUserSummaryDto {
  id: string;
  username: string;
  displayName: string;
}

export interface BackendUserProfileDto extends BackendUserSummaryDto {
  email: string;
  phone: string | null;
  createdAt: string;
}

export interface BackendGroupCallDto {
  callId: string;
  type: BackendCallType;
  startedBy: BackendUserSummaryDto;
  startedAt: string;
  participantCount: number;
}

export interface BackendChatRefDto {
  type: 'direct' | 'group';
  userId?: string;
  groupId?: string;
}

export interface BackendChatGroupDto {
  id: string;
  name: string;
}

export interface BackendGroupDto {
  id: string;
  name: string;
  createdAt: string;
}

export interface BackendCallInfoDto {
  type: BackendCallType;
  status: BackendCallMessageStatus;
  startedAt: string;
  duration: number | null;
}

export interface BackendMessageDto {
  id: string;
  senderId: string;
  kind: 'text' | 'call';
  text: string | null;
  call: BackendCallInfoDto | null;
  createdAt: string;
}

export interface BackendChatListItemDto {
  chat: BackendChatRefDto;
  user?: BackendUserSummaryDto;
  group?: BackendChatGroupDto;
  lastMessage: BackendMessageDto | null;
  unreadCount: number;
}

export interface CursorPageResult<T> {
  items: T[];
  nextCursor: string | null;
}

export class CallsApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: string[],
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'CallsApiError';
  }
}

export function toBackendCallType(kind: CallKind): BackendCallType {
  return kind === 'video' ? 'video' : 'audio';
}

export function fromBackendCallType(type: BackendCallType): CallKind {
  return type === 'video' ? 'video' : 'voice';
}

const AVATAR_PALETTE = [
  colors.sky,
  colors.lilac,
  colors.peach,
  colors.mint,
  colors.coralSoft,
] as const;

function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function toUser(summary: BackendUserSummaryDto): User {
  return {
    id: summary.id,
    username: summary.username,
    displayName: summary.displayName,
    avatarColor: pickAvatarColor(summary.id),
    isOnline: false,
  };
}

function mapCallMessageStatus(
  status: BackendCallMessageStatus,
  direction: 'incoming' | 'outgoing',
): CallLog['status'] {
  switch (status) {
    case 'ended':
      return 'completed';
    case 'rejected':
      return 'declined';
    case 'missed':
      return 'missed';
    case 'cancelled':
      return direction === 'outgoing' ? 'no_answer' : 'missed';
  }
}

export function mapCallMessageToCallLog(
  message: BackendMessageDto,
  peer: CallLog['peer'],
  isGroup: boolean,
  currentUserId: string,
): CallLog | null {
  if (message.kind !== 'call' || !message.call) return null;

  const direction: CallLog['direction'] =
    message.senderId === currentUserId ? 'outgoing' : 'incoming';

  return {
    id: message.id,
    peer,
    kind: fromBackendCallType(message.call.type),
    isGroup,
    direction,
    status: mapCallMessageStatus(message.call.status, direction),
    startedAt: message.call.startedAt,
    durationSec: message.call.duration ?? 0,
  };
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== '',
  );
  if (entries.length === 0) return '';
  const search = entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
  return `?${search}`;
}

async function requestEnvelope<T, M = BackendResponseMetaDto>(
  path: string,
  init: RequestInit = {},
  allowRefreshRetry = true,
): Promise<{ data: T; meta: M }> {
  const baseUrl = env.apiUrl.replace(/\/+$/, '');
  if (!baseUrl) {
    throw new CallsApiError(0, 'API_URL is not configured.');
  }

  const accessToken = await callTokenProvider.getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  const response = await fetch(`${baseUrl}/${path.replace(/^\/+/, '')}`, {
    ...init,
    headers,
  });

  if (response.status === 401 && allowRefreshRetry) {
    const refreshed = await callTokenProvider.refreshAccessToken();
    if (refreshed) {
      return requestEnvelope<T, M>(path, init, false);
    }
  }

  const body = (await response.json().catch(() => null)) as
    | BackendSuccessEnvelope<T, M>
    | BackendErrorEnvelope
    | null;

  if (!response.ok) {
    const errBody = body && 'success' in body && body.success === false ? body : null;
    throw new CallsApiError(
      response.status,
      errBody?.message ?? `HTTP ${response.status}`,
      errBody?.details,
      errBody?.meta?.requestId,
    );
  }

  if (!body || !('success' in body) || body.success !== true) {
    throw new CallsApiError(response.status, 'Unexpected API response envelope.');
  }

  return { data: body.data, meta: body.meta };
}

export const callsApi = {
  /** GET /api/calls/ice-servers */
  async getIceServers(): Promise<IceServerEntry[]> {
    const { data } = await requestEnvelope<BackendIceServersDto>('/api/calls/ice-servers', {
      method: 'GET',
    });
    return data.iceServers.map((server) => ({
      urls: server.urls,
      username: server.username,
      credential: server.credential,
    }));
  },

  /** GET /api/calls/groups/{groupId} */
  async getRunningGroupCall(groupId: string): Promise<BackendGroupCallDto | null> {
    const { data } = await requestEnvelope<BackendGroupCallDto | null>(
      `/api/calls/groups/${encodeURIComponent(groupId)}`,
      { method: 'GET' },
    );
    return data;
  },

  /** GET /api/users/me */
  async getCurrentUser(): Promise<BackendUserProfileDto> {
    const { data } = await requestEnvelope<BackendUserProfileDto>('/api/users/me', {
      method: 'GET',
    });
    return data;
  },

  /** GET /api/friends */
  async listFriends(limit = 50): Promise<User[]> {
    const query = buildQuery({ limit });
    const { data } = await requestEnvelope<BackendUserSummaryDto[]>(`/api/friends${query}`, {
      method: 'GET',
    });
    return data.map(toUser);
  },

  /** GET /api/groups */
  async listGroups(limit = 50): Promise<BackendGroupDto[]> {
    const query = buildQuery({ limit });
    const { data } = await requestEnvelope<BackendGroupDto[]>(`/api/groups${query}`, {
      method: 'GET',
    });
    return data;
  },

  /** GET /api/chats */
  async listChats(params?: {
    limit?: number;
    cursor?: string;
  }): Promise<CursorPageResult<BackendChatListItemDto>> {
    const query = buildQuery({
      limit: params?.limit,
      cursor: params?.cursor,
    });
    const { data, meta } = await requestEnvelope<
      BackendChatListItemDto[],
      BackendCursorPageMetaDto
    >(`/api/chats${query}`, { method: 'GET' });
    return {
      items: data,
      nextCursor: meta.nextCursor ?? null,
    };
  },

  /** GET /api/chats/users/{userId}/messages */
  async getDirectMessages(
    userId: string,
    params?: { limit?: number; before?: string },
  ): Promise<CursorPageResult<BackendMessageDto>> {
    const query = buildQuery({
      limit: params?.limit,
      before: params?.before,
    });
    const { data, meta } = await requestEnvelope<BackendMessageDto[], BackendCursorPageMetaDto>(
      `/api/chats/users/${encodeURIComponent(userId)}/messages${query}`,
      { method: 'GET' },
    );
    return {
      items: data,
      nextCursor: meta.nextCursor ?? null,
    };
  },

  /** GET /api/chats/groups/{groupId}/messages */
  async getGroupMessages(
    groupId: string,
    params?: { limit?: number; before?: string },
  ): Promise<CursorPageResult<BackendMessageDto>> {
    const query = buildQuery({
      limit: params?.limit,
      before: params?.before,
    });
    const { data, meta } = await requestEnvelope<BackendMessageDto[], BackendCursorPageMetaDto>(
      `/api/chats/groups/${encodeURIComponent(groupId)}/messages${query}`,
      { method: 'GET' },
    );
    return {
      items: data,
      nextCursor: meta.nextCursor ?? null,
    };
  },

  /**
   * Aggregates call history from /api/chats and per-chat message history
   * because finished calls are stored as call messages (kind === 'call').
   */
  async getCallHistory(options?: {
    chatLimit?: number;
    messagesPerChat?: number;
  }): Promise<CallLog[]> {
    const chatLimit = options?.chatLimit ?? 20;
    const messagesPerChat = options?.messagesPerChat ?? 30;

    const [me, chatPage] = await Promise.all([
      this.getCurrentUser(),
      this.listChats({ limit: chatLimit }),
    ]);

    const perChatLogs = await Promise.all(
      chatPage.items.map(async (item): Promise<CallLog[]> => {
        try {
          if (item.chat.type === 'direct' && item.chat.userId && item.user) {
            const page = await this.getDirectMessages(item.chat.userId, {
              limit: messagesPerChat,
            });
            const peer = toUser(item.user);
            return page.items
              .map((msg) => mapCallMessageToCallLog(msg, peer, false, me.id))
              .filter((log): log is CallLog => log !== null);
          }

          if (item.chat.type === 'group' && item.chat.groupId && item.group) {
            const page = await this.getGroupMessages(item.chat.groupId, {
              limit: messagesPerChat,
            });
            const peer = { groupId: item.group.id, title: item.group.name };
            return page.items
              .map((msg) => mapCallMessageToCallLog(msg, peer, true, me.id))
              .filter((log): log is CallLog => log !== null);
          }
        } catch {
          return [];
        }
        return [];
      }),
    );

    const seen = new Set<string>();
    const logs: CallLog[] = [];
    for (const batch of perChatLogs) {
      for (const log of batch) {
        if (!seen.has(log.id)) {
          seen.add(log.id);
          logs.push(log);
        }
      }
    }

    logs.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return logs;
  },
};

import AsyncStorage from '@react-native-async-storage/async-storage';

import { mockBlockedUsers, mockFriendRequests, mockUsers } from '@/mocks';
import { colors } from '@/theme';
import type { BlockedUser, FriendRequest, User } from '@/types';

import { authService, isApiAuthEnabled } from './auth';
import { authenticatedApiClient } from './authenticated-api-client';
import { chatApi, type ApiFriendRequest, type ApiSearchResult } from './chat-api';
import { getSessionUser } from './session-user';
import { toUserSummary, type ApiUserSummaryLike } from './user-mapper';

/** Mirrors the Relationship enum of SearchResultDto in the OpenAPI contract. */
export type FriendRelationship = 'none' | 'friends' | 'request_sent' | 'request_received';

export interface ContactSearchResult {
  user: User;
  relationship: FriendRelationship;
}

export interface ContactService {
  listFriends(): Promise<User[]>;
  listRequests(): Promise<FriendRequest[]>;
  listOutgoingRequests(): Promise<FriendRequest[]>;
  searchUsers(query: string): Promise<User[]>;
  /** Search results with the relationship to each user, for the action button. */
  searchUsersDetailed(query: string): Promise<ContactSearchResult[]>;
  sendRequest(userId: string): Promise<FriendRequest>;
  cancelRequest(userId: string): Promise<void>;
  removeFriend(userId: string): Promise<void>;
  respondRequest(requestId: string, status: 'accepted' | 'declined'): Promise<FriendRequest>;
  /** Everyone the current user blocked, newest first. */
  listBlocked(): Promise<BlockedUser[]>;
  countBlocked(): Promise<number>;
  /** Also ends any friendship or friend request with this user. */
  block(userId: string): Promise<void>;
  /** Does not restore the friendship that the block ended. */
  unblock(userId: string): Promise<void>;
}

/** Mirrors UserSummaryDto in the current OpenAPI contract. */
interface ApiUserSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

interface ApiPage<T> {
  data: T[];
  meta: { pagination: { total: number; totalPages: number } };
}

const avatarColors = [colors.lilac, colors.sky, colors.peach, colors.mint, colors.coralSoft];

function getAvatarColor(userId: string) {
  let hash = 0;
  for (const character of userId) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return avatarColors[hash % avatarColors.length];
}

function getBlockPage(page: number, limit: number) {
  return authenticatedApiClient.request<ApiPage<ApiUserSummary>>(
    `/api/blocks?page=${page}&limit=${limit}`,
  );
}

type BlockDates = Record<string, string>;

// The API omits the block date, so this device remembers when it blocked someone.
async function getBlockDatesKey() {
  const session = await authService.getSession();
  return `webrtc.block-dates.${session?.user.id ?? 'unknown'}`;
}

async function readBlockDates(): Promise<BlockDates> {
  try {
    const value = await AsyncStorage.getItem(await getBlockDatesKey());
    return value ? (JSON.parse(value) as BlockDates) : {};
  } catch {
    return {};
  }
}

async function saveBlockDate(userId: string, date?: string) {
  try {
    const dates = await readBlockDates();
    if (date) dates[userId] = date;
    else delete dates[userId];
    await AsyncStorage.setItem(await getBlockDatesKey(), JSON.stringify(dates));
  } catch {
    // The server has already applied the change. Only the date label is lost.
  }
}

/** FriendRequest rows need a from/to pair; the API only returns the other person. */
async function toFriendRequest(
  request: ApiFriendRequest,
  direction: 'incoming' | 'outgoing',
): Promise<FriendRequest> {
  const self = await getSessionUser();
  const other: User = {
    id: request.id,
    username: request.username,
    displayName: request.displayName,
    avatarColor: getAvatarColor(request.id),
    isOnline: false,
  };
  return {
    id: request.id,
    from: direction === 'incoming' ? other : self,
    to: direction === 'incoming' ? self : other,
    // The API does not count mutual friends.
    mutualCount: 0,
    createdAt: request.since,
    status: 'pending',
  };
}

const apiContacts = {
  async listFriends(): Promise<User[]> {
    const friends = new Map<string, ApiUserSummaryLike>();
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page += 1) {
      const response = await chatApi.listFriends({ page, limit: 50 });
      for (const friend of response.items) friends.set(friend.id, friend);
      totalPages = response.totalPages;
    }
    return [...friends.values()].map(toUserSummary);
  },

  async listRequests(): Promise<FriendRequest[]> {
    const response = await authenticatedApiClient.request<{
      data: ApiFriendRequest[];
    }>('/api/friends/requests?direction=incoming');
    return Promise.all(response.data.map((request) => toFriendRequest(request, 'incoming')));
  },

  async listOutgoingRequests(): Promise<FriendRequest[]> {
    const response = await authenticatedApiClient.request<{
      data: ApiFriendRequest[];
    }>('/api/friends/requests?direction=outgoing');
    return Promise.all(response.data.map((request) => toFriendRequest(request, 'outgoing')));
  },

  async searchUsers(query: string): Promise<User[]> {
    if (query.trim().length < 2) return [];
    const results: ApiSearchResult[] = await chatApi.searchUsers(query.trim());
    return results.map(toUserSummary);
  },

  async searchUsersDetailed(query: string): Promise<ContactSearchResult[]> {
    if (query.trim().length < 2) return [];
    const results: ApiSearchResult[] = await chatApi.searchUsers(query.trim());
    return results.map((result) => ({
      user: toUserSummary(result),
      relationship: result.relationship,
    }));
  },

  async cancelRequest(userId: string): Promise<void> {
    await authenticatedApiClient.request<void>(
      `/api/friends/requests/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    );
  },

  async removeFriend(userId: string): Promise<void> {
    await authenticatedApiClient.request<void>(`/api/friends/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },

  async sendRequest(userId: string): Promise<FriendRequest> {
    await authenticatedApiClient.requestData<null>(
      `/api/friends/requests/${encodeURIComponent(userId)}`,
      { method: 'POST' },
    );
    const self = await getSessionUser();
    const target =
      mockUsers.find(({ id }) => id === userId) ??
      ({
        id: userId,
        username: userId,
        displayName: 'Người dùng',
        avatarColor: getAvatarColor(userId),
        isOnline: false,
      } as User);
    return {
      id: userId,
      from: self,
      to: target,
      mutualCount: 0,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
  },

  async respondRequest(requestId: string, status: 'accepted' | 'declined'): Promise<FriendRequest> {
    const action = status === 'accepted' ? 'accept' : 'decline';
    await authenticatedApiClient.requestData<null>(
      `/api/friends/requests/${encodeURIComponent(requestId)}/${action}`,
      { method: 'POST' },
    );
    const self = await getSessionUser();
    return {
      id: requestId,
      from: {
        id: requestId,
        username: requestId,
        displayName: 'Người dùng',
        avatarColor: getAvatarColor(requestId),
        isOnline: false,
      },
      to: self,
      mutualCount: 0,
      createdAt: new Date().toISOString(),
      status,
    };
  },
};

const apiBlocks = {
  async listBlocked(): Promise<BlockedUser[]> {
    const users = new Map<string, ApiUserSummary>();
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page += 1) {
      const { data, meta } = await getBlockPage(page, 50);
      for (const user of data) users.set(user.id, user);
      totalPages = meta.pagination.totalPages;
    }
    const dates = await readBlockDates();
    return [...users.values()].map(({ id, username, displayName, avatarUrl }) => ({
      id,
      username,
      displayName,
      avatarUrl: avatarUrl ?? undefined,
      avatarColor: getAvatarColor(id),
      blockedAt: dates[id],
    }));
  },
  async countBlocked() {
    return (await getBlockPage(1, 1)).meta.pagination.total;
  },
  async block(userId: string) {
    await authenticatedApiClient.request<void>(`/api/blocks/${encodeURIComponent(userId)}`, {
      method: 'PUT',
    });
    await saveBlockDate(userId, new Date().toISOString());
  },
  async unblock(userId: string) {
    await authenticatedApiClient.request<void>(`/api/blocks/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
    await saveBlockDate(userId);
  },
};

let demoBlocked = mockBlockedUsers;

const mockBlocks: typeof apiBlocks = {
  async listBlocked() {
    return demoBlocked;
  },
  async countBlocked() {
    return demoBlocked.length;
  },
  async block(userId) {
    const user = mockUsers.find(({ id }) => id === userId);
    if (!user) throw new Error('Không tìm thấy người dùng.');
    const { id, username, displayName, avatarColor, avatarUrl } = user;
    demoBlocked = [
      { id, username, displayName, avatarColor, avatarUrl, blockedAt: new Date().toISOString() },
      ...demoBlocked.filter((blocked) => blocked.id !== userId),
    ];
  },
  async unblock(userId) {
    demoBlocked = demoBlocked.filter(({ id }) => id !== userId);
  },
};

let demoFriends = mockUsers.slice(0, 4);
let demoOutgoingRequests: FriendRequest[] = [];
let demoIncomingRequests: FriendRequest[] = [...mockFriendRequests];

const mockContacts = {
  async listFriends() {
    return [...demoFriends];
  },
  async listRequests() {
    return [...demoIncomingRequests];
  },
  async listOutgoingRequests() {
    return [...demoOutgoingRequests];
  },
  async searchUsers(query: string) {
    const needle = query.trim().toLocaleLowerCase('vi');
    if (!needle) return mockUsers;
    return mockUsers.filter(
      (user) =>
        user.displayName.toLocaleLowerCase('vi').includes(needle) ||
        user.username.toLocaleLowerCase('vi').includes(needle),
    );
  },
  async searchUsersDetailed(query: string): Promise<ContactSearchResult[]> {
    const users = await mockContacts.searchUsers(query);
    return users.map((user) => {
      const isFriend = demoFriends.some((friend) => friend.id === user.id);
      const sent = demoOutgoingRequests.some((request) => request.to.id === user.id);
      const received = demoIncomingRequests.some((request) => request.from.id === user.id);
      return {
        user,
        relationship: isFriend
          ? ('friends' as FriendRelationship)
          : sent
            ? ('request_sent' as FriendRelationship)
            : received
              ? ('request_received' as FriendRelationship)
              : ('none' as FriendRelationship),
      };
    });
  },
  async cancelRequest(userId: string): Promise<void> {
    demoOutgoingRequests = demoOutgoingRequests.filter((request) => request.to.id !== userId);
  },
  async removeFriend(userId: string): Promise<void> {
    demoFriends = demoFriends.filter((friend) => friend.id !== userId);
  },
  async sendRequest(userId: string) {
    const target = mockUsers.find(({ id }) => id === userId);
    if (!target) throw new Error('Không tìm thấy người dùng.');
    const request: FriendRequest = {
      id: `request-${Date.now()}`,
      from: await getSessionUser(),
      to: target,
      mutualCount: 0,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    demoOutgoingRequests = [request, ...demoOutgoingRequests.filter((r) => r.to.id !== userId)];
    return request;
  },
  async respondRequest(requestId: string, status: 'accepted' | 'declined') {
    const incoming = demoIncomingRequests.find((request) => request.id === requestId);
    const target =
      incoming?.from ?? mockUsers.find((user) => user.id === requestId) ?? mockUsers[0];
    demoIncomingRequests = demoIncomingRequests.filter((request) => request.id !== requestId);
    const request: FriendRequest = {
      id: requestId,
      from: target,
      to: await getSessionUser(),
      mutualCount: incoming?.mutualCount ?? 0,
      createdAt: incoming?.createdAt ?? new Date().toISOString(),
      status,
    };
    if (status === 'accepted' && !demoFriends.some((friend) => friend.id === target.id)) {
      demoFriends = [target, ...demoFriends];
    }
    return request;
  },
};

export const contactService: ContactService = {
  ...(isApiAuthEnabled ? { ...apiContacts, ...apiBlocks } : { ...mockContacts, ...mockBlocks }),
};

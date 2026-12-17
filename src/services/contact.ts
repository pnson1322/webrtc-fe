import AsyncStorage from '@react-native-async-storage/async-storage';

import { mockBlockedUsers, mockUsers } from '@/mocks';
import { colors } from '@/theme';
import type { BlockedUser, FriendRequest, User } from '@/types';

import { authService, isApiAuthEnabled } from './auth';
import { authenticatedApiClient } from './authenticated-api-client';
import { notImplemented } from './not-implemented';

export interface ContactService {
  listFriends(): Promise<User[]>;
  listRequests(): Promise<FriendRequest[]>;
  searchUsers(query: string): Promise<User[]>;
  sendRequest(userId: string): Promise<FriendRequest>;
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
    return [...users.values()].map(({ id, username, displayName }) => ({
      id,
      username,
      displayName,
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
    const { id, username, displayName, avatarColor } = user;
    demoBlocked = [
      { id, username, displayName, avatarColor, blockedAt: new Date().toISOString() },
      ...demoBlocked.filter((blocked) => blocked.id !== userId),
    ];
  },
  async unblock(userId) {
    demoBlocked = demoBlocked.filter(({ id }) => id !== userId);
  },
};

export const contactService: ContactService = {
  async listFriends() {
    return notImplemented('contactService.listFriends');
  },
  async listRequests() {
    return notImplemented('contactService.listRequests');
  },
  async searchUsers() {
    return notImplemented('contactService.searchUsers');
  },
  async sendRequest() {
    return notImplemented('contactService.sendRequest');
  },
  async respondRequest() {
    return notImplemented('contactService.respondRequest');
  },
  ...(isApiAuthEnabled ? apiBlocks : mockBlocks),
};

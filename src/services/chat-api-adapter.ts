import type { Conversation, Message, User } from '@/types';

import {
  chatApi,
  mapGroupToConversation,
  mapMessage,
  type ApiChatListItem,
  type ApiGroup,
} from './chat-api';
import type {
  ChatService,
  ConversationPage,
  CreateConversationInput,
  MessagePage,
} from './chat';
import { avatarApi } from './avatar-api';
import { chatPreferences } from './chat-preferences';
import { ChatSocketError, chatSocketClient, type ChatTarget } from './chat-socket';
import { callsApi, type BackendGroupCallDto } from './calls-api';
import { getSessionUser } from './session-user';
import { toUserSummary, type ApiUserSummaryLike } from './user-mapper';

/**
 * Real backend adapter for Module 2.
 *
 * REST covers history, the chat list and group management. Sending, read
 * receipts and new-message delivery go through the `/chat` Socket.IO
 * namespace, because the backend has no REST route for them.
 *
 * Known backend gaps surface as errors instead of being faked: image/voice
 * attachments, muting, message search, media lists and deleting 1:1 chats.
 */

const PAGE_LIMIT = 20;

/** People seen through the chat list, so direct chats keep a name and avatar. */
const knownUsers = new Map<string, User>();
/** Group ids seen so far, so a chat id can be addressed without probing the API. */
const knownGroupIds = new Set<string>();

export class ChatUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatUnsupportedError';
  }
}

function remember(summary: ApiUserSummaryLike): User {
  const user = toUserSummary(summary);
  knownUsers.set(user.id, user);
  return user;
}

function targetOf(conversationId: string): ChatTarget {
  return knownGroupIds.has(conversationId)
    ? { type: 'group', groupId: conversationId }
    : { type: 'direct', userId: conversationId };
}

/** GET /api/calls/groups/{groupId} returns the call started before we came online. */
function toActiveCall(running: BackendGroupCallDto | null): Conversation['activeCall'] {
  if (!running) return undefined;
  return {
    callId: running.callId,
    kind: running.type === 'video' ? 'video' : 'voice',
    participantCount: running.participantCount,
    startedAt: running.startedAt,
  };
}

async function getRunningCall(groupId: string): Promise<Conversation['activeCall']> {
  try {
    return toActiveCall(await callsApi.getRunningGroupCall(groupId));
  } catch {
    // An unavailable or transient group-call lookup must not hide the chat.
    return undefined;
  }
}

function mapChatListItem(item: ApiChatListItem, self: User): Conversation | null {
  if (item.chat.type === 'direct' && item.chat.userId) {
    const conversationId = item.chat.userId;
    const peer = item.user ? remember(item.user) : knownUsers.get(conversationId);
    const lastMessage = item.lastMessage ? mapMessage(item.lastMessage, conversationId) : undefined;
    return {
      id: conversationId,
      type: 'direct',
      title: peer?.displayName ?? 'Người dùng',
      members: peer ? [self, peer] : [self],
      lastMessage,
      unreadCount: item.unreadCount,
      updatedAt: lastMessage?.createdAt ?? '',
    };
  }

  if (item.chat.type === 'group' && item.chat.groupId) {
    const groupId = item.chat.groupId;
    knownGroupIds.add(groupId);
    const lastMessage = item.lastMessage ? mapMessage(item.lastMessage, groupId) : undefined;
    return {
      id: groupId,
      groupId,
      type: 'group',
      title: item.group?.name ?? 'Nhóm',
      avatarUrl: item.group?.avatarUrl ?? undefined,
      // Real members are loaded by listConversations through the group endpoint.
      members: [self],
      lastMessage,
      unreadCount: item.unreadCount,
      updatedAt: lastMessage?.createdAt ?? '',
    };
  }

  return null;
}

function toPage(messages: Message[], nextCursor: string | null): MessagePage {
  // The backend returns newest first and asks clients to keep that order.
  // The thread renders oldest at the top, so each page is reversed.
  return { messages: [...messages].reverse(), nextCursor };
}

/**
 * Chat ids are peer user ids or group ids, and only the chat list says which.
 * A deep link can open a thread before that list is loaded, so one list request
 * fills both caches when the id is still unknown.
 */
async function ensureKnownChat(conversationId: string): Promise<void> {
  if (knownGroupIds.has(conversationId) || knownUsers.has(conversationId)) return;
  const page = await chatApi.listChats({ limit: PAGE_LIMIT }).catch(() => null);
  if (!page) return;
  for (const item of page.items) {
    if (item.chat.type === 'group' && item.chat.groupId) knownGroupIds.add(item.chat.groupId);
    if (item.chat.type === 'direct' && item.user) remember(item.user);
  }
}

/**
 * Resolves a peer that has never chatted with us yet (e.g. tapping "Nhắn tin"
 * in Danh bạ or the friend strip). The chat list cannot know them, so fall
 * back to the friends list, which is who a 1:1 conversation can be opened with.
 */
async function ensureKnownUser(userId: string): Promise<User | undefined> {
  if (knownUsers.has(userId)) return knownUsers.get(userId);
  await ensureKnownChat(userId);
  const fromChats = knownUsers.get(userId);
  if (fromChats) return fromChats;
  try {
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page += 1) {
      const response = await chatApi.listFriends({ page, limit: 50 });
      for (const friend of response.items) remember(friend);
      totalPages = response.totalPages;
      const found = knownUsers.get(userId);
      if (found) return found;
    }
  } catch {
    // Fall through: the caller surfaces "not found" with a retry hint.
  }
  return knownUsers.get(userId);
}

async function hydrateGroup(conversation: Conversation & { groupId: string }): Promise<Conversation> {
  const group = await chatApi.getGroup(conversation.groupId);
  return {
    ...conversation,
    title: group.name,
    avatarUrl: group.avatarUrl ?? undefined,
    members: group.members.map(toUserSummary),
    adminIds: group.members.filter(({ role }) => role === 'owner').map(({ id }) => id),
    activeCall: await getRunningCall(conversation.groupId),
  };
}

export const apiChatAdapter: ChatService = {
  isMock: false,

  getCurrentUser: getSessionUser,

  async listConversations(cursor?: string): Promise<ConversationPage> {
    const self = await getSessionUser();
    knownUsers.set(self.id, self);

    const page = await chatApi.listChats({ limit: PAGE_LIMIT, cursor });
    const conversations = page.items
      .map((item) => mapChatListItem(item, self))
      .filter((item): item is Conversation => item !== null);

    // The chat list only carries a group name, so members and running group
    // calls come from the group and call endpoints.
    await Promise.allSettled(
      conversations
        .filter(
          (conversation): conversation is Conversation & { groupId: string } =>
            conversation.type === 'group' && Boolean(conversation.groupId),
        )
        .map(async (conversation) => {
          const hydrated = await hydrateGroup(conversation);
          conversation.title = hydrated.title;
          conversation.avatarUrl = hydrated.avatarUrl;
          conversation.members = hydrated.members;
          conversation.adminIds = hydrated.adminIds;
          conversation.activeCall = hydrated.activeCall;
        }),
    );

    const muted = new Set(await chatPreferences.readMuted(self.id));
    for (const conversation of conversations) {
      if (muted.has(conversation.id)) conversation.muted = true;
    }

    return { conversations, nextCursor: page.nextCursor };
  },

  async listMessages(conversationId, cursor?: string): Promise<MessagePage> {
    await ensureKnownChat(conversationId);
    const page = knownGroupIds.has(conversationId)
      ? await chatApi.getGroupMessages(conversationId, { limit: PAGE_LIMIT, before: cursor })
      : await chatApi.getDirectMessages(conversationId, { limit: PAGE_LIMIT, before: cursor });
    return toPage(
      page.items.map((message) => mapMessage(message, conversationId)),
      page.nextCursor,
    );
  },

  async getConversation(conversationId): Promise<Conversation | null> {
    const self = await getSessionUser();
    knownUsers.set(self.id, self);
    await ensureKnownChat(conversationId);

    if (knownGroupIds.has(conversationId)) {
      const group = await chatApi.getGroup(conversationId);
      return {
        ...mapGroupToConversation(group),
        activeCall: await getRunningCall(conversationId),
      };
    }

    const peer = knownUsers.get(conversationId);
    if (!peer) return null;
    return {
      id: peer.id,
      type: 'direct',
      title: peer.displayName,
      members: [self, peer],
      unreadCount: 0,
      updatedAt: '',
    };
  },

  async getSelfId() {
    return (await getSessionUser()).id;
  },

  async sendMessage(input) {
    if (input.type === 'image' || input.type === 'voice') {
      throw new ChatUnsupportedError(
        'Máy chủ chưa hỗ trợ gửi ảnh và tin nhắn thoại. Hiện chỉ gửi được tin nhắn văn bản.',
      );
    }
    const text = input.text?.trim();
    if (!text) throw new ChatUnsupportedError('Tin nhắn văn bản không được để trống.');

    await ensureKnownChat(input.conversationId);
    if (input.conversationType === 'group') knownGroupIds.add(input.conversationId);
    const saved = await chatSocketClient.sendMessage(targetOf(input.conversationId), text);
    return mapMessage(saved, input.conversationId);
  },

  async createConversation({ memberIds, title }: CreateConversationInput): Promise<Conversation> {
    const self = await getSessionUser();
    knownUsers.set(self.id, self);

    if (memberIds.length === 1) {
      // A 1:1 chat has no create endpoint: it exists implicitly per user pair.
      const peer = await ensureKnownUser(memberIds[0]);
      if (!peer) {
        throw new Error('Không tìm thấy người dùng này. Hãy tải lại danh sách bạn bè.');
      }
      return {
        id: peer.id,
        type: 'direct',
        title: peer.displayName,
        members: [self, peer],
        unreadCount: 0,
        updatedAt: new Date().toISOString(),
      };
    }

    const name = title?.trim();
    if (!name) throw new Error('Nhóm cần có tên.');
    if (memberIds.length < 2) throw new Error('Nhóm cần ít nhất 2 người bạn.');
    const group = await chatApi.createGroup({ name, userIds: memberIds });
    knownGroupIds.add(group.id);
    return mapGroupToConversation(group);
  },

  async addMembers(conversationId, memberIds): Promise<Conversation> {
    await chatApi.addGroupMembers(conversationId, memberIds);
    const group: ApiGroup = await chatApi.getGroup(conversationId);
    return mapGroupToConversation(group);
  },

  async renameGroup(groupId, name): Promise<Conversation> {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) {
      throw new Error('Tên nhóm phải từ 1 đến 100 ký tự.');
    }
    await chatApi.renameGroup(groupId, trimmed);
    const group = await chatApi.getGroup(groupId);
    knownGroupIds.add(groupId);
    return mapGroupToConversation(group);
  },

  async deleteGroup(groupId): Promise<void> {
    await chatApi.deleteGroup(groupId);
    knownGroupIds.delete(groupId);
  },

  async removeGroupMember(groupId, userId): Promise<Conversation> {
    await chatApi.removeGroupMember(groupId, userId);
    const group = await chatApi.getGroup(groupId);
    knownGroupIds.add(groupId);
    return mapGroupToConversation(group);
  },

  async setGroupAvatar(groupId, avatar): Promise<Conversation> {
    const { avatarUrl } = await avatarApi.setGroupAvatar(groupId, avatar);
    const group = await chatApi.getGroup(groupId);
    knownGroupIds.add(groupId);
    return { ...mapGroupToConversation(group), avatarUrl };
  },

  async deleteGroupAvatar(groupId): Promise<Conversation> {
    await avatarApi.deleteGroupAvatar(groupId);
    const group = await chatApi.getGroup(groupId);
    knownGroupIds.add(groupId);
    return mapGroupToConversation(group);
  },

  async markRead(conversationId, messageId?: string): Promise<void> {
    if (!messageId) return;
    await ensureKnownChat(conversationId);
    try {
      await chatSocketClient.markRead(targetOf(conversationId), messageId);
    } catch (error) {
      // A read pointer is best effort: never break the thread over it.
      if (error instanceof ChatSocketError) return;
      throw error;
    }
  },

  async setMuted(conversationId, muted): Promise<void> {
    const self = await getSessionUser();
    await chatPreferences.setMuted(self.id, conversationId, muted);
  },

  async isMuted(conversationId): Promise<boolean> {
    const self = await getSessionUser();
    return (await chatPreferences.readMuted(self.id)).includes(conversationId);
  },

  async leaveConversation(conversationId): Promise<void> {
    if (!knownGroupIds.has(conversationId)) {
      throw new ChatUnsupportedError(
        'Máy chủ chưa hỗ trợ xoá hội thoại 1:1. Bạn có thể chặn người dùng nếu không muốn nhận tin nhắn.',
      );
    }
    const self = await getSessionUser();
    await chatApi.removeGroupMember(conversationId, self.id);
    knownGroupIds.delete(conversationId);
  },

  subscribe(conversationId, onMessage) {
    return chatSocketClient.onMessage(({ chat, message }) => {
      const id = chat.type === 'group' ? chat.groupId : chat.userId;
      if (id === conversationId) onMessage(mapMessage(message, conversationId));
    });
  },

  subscribeInbox(onMessage) {
    return chatSocketClient.onMessage(({ chat, message }) => {
      const id = chat.type === 'group' ? chat.groupId : chat.userId;
      if (id) onMessage(id, mapMessage(message, id));
    });
  },

  subscribeReconnect(onReconnect) {
    return chatSocketClient.onReconnect(onReconnect);
  },
};

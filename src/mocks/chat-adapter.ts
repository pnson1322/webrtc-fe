import type { PickedAvatar } from '@/features/settings/pick-avatar';
import type {
  ChatService,
  ConversationPage,
  CreateConversationInput,
  MessagePage,
  SendMessageInput,
} from '@/services/chat';
import type { Conversation, Message } from '@/types';

import { mockChatConversations, mockChatMessages } from './chat-data';
import { currentUser } from './index';

const LATENCY_MS = 180;

function wait(ms = LATENCY_MS) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function cloneMessage(message: Message): Message {
  return { ...message };
}

function cloneConversation(conversation: Conversation): Conversation {
  return { ...conversation, members: [...conversation.members] };
}

function lastMessageOf(conversationId: string): Message | undefined {
  return mockChatMessages.filter(({ conversationId: id }) => id === conversationId).at(-1);
}

// In-memory demo state. Each call returns copies so screens never mutate the store directly.
const conversations: Conversation[] = mockChatConversations.map(cloneConversation);
const messages: Message[] = mockChatMessages.map(cloneMessage);
const subscribers = new Map<string, Set<(message: Message) => void>>();
const inboxSubscribers = new Set<(conversationId: string, message: Message) => void>();
const muted = new Set<string>(conversations.filter(({ muted: on }) => on).map(({ id }) => id));

function withLastMessage(conversation: Conversation): Conversation {
  const last = lastMessageOf(conversation.id);
  return {
    ...conversation,
    lastMessage: last && cloneMessage(last),
    muted: muted.has(conversation.id) || undefined,
  };
}

let nextId = 0;
function createId(prefix: string) {
  nextId += 1;
  return `${prefix}-${Date.now()}-${nextId}`;
}

export const mockChatAdapter: ChatService = {
  isMock: true,

  async getCurrentUser() {
    return currentUser;
  },
  async getSelfId() {
    return currentUser.id;
  },

  async listConversations(cursor?: string): Promise<ConversationPage> {
    await wait();
    const items = conversations
      .map(withLastMessage)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(cloneConversation);
    // The demo adapter has a single in-memory page.
    return { conversations: items, nextCursor: null };
  },

  async listMessages(conversationId, cursor?: string): Promise<MessagePage> {
    await wait();
    const ordered = messages
      .filter(({ conversationId: id }) => id === conversationId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    // Matches the backend: a page ends where the cursor points, newest first.
    const end = cursor ? ordered.findIndex(({ id }) => id === cursor) : ordered.length;
    const stop = end === -1 ? 0 : end;
    const start = Math.max(0, stop - 20);
    return {
      messages: ordered.slice(start, stop),
      nextCursor: start > 0 ? ordered[start].id : null,
    };
  },

  async getConversation(conversationId) {
    await wait(0);
    const conversation = conversations.find(({ id }) => id === conversationId);
    return conversation ? cloneConversation(withLastMessage(conversation)) : null;
  },

  async sendMessage(input: SendMessageInput) {
    await wait(120);
    const conversation = conversations.find(({ id }) => id === input.conversationId);
    if (!conversation) throw new Error('Không tìm thấy cuộc trò chuyện.');

    const message: Message = {
      id: createId('message'),
      conversationId: input.conversationId,
      senderId: currentUser.id,
      type: input.type,
      text: input.text,
      mediaUrl: input.mediaUrl,
      mediaColor: input.mediaColor,
      durationSec: input.durationSec,
      createdAt: new Date().toISOString(),
      status: 'sent',
    };
    messages.push(message);
    conversation.updatedAt = message.createdAt;
    for (const listener of subscribers.get(input.conversationId) ?? []) {
      listener(cloneMessage(message));
    }
    for (const listener of inboxSubscribers) {
      listener(input.conversationId, cloneMessage(message));
    }
    return cloneMessage(message);
  },

  async createConversation({ memberIds, title }: CreateConversationInput) {
    await wait();
    const isGroup = memberIds.length > 1;
    const members = [
      currentUser,
      ...memberIds
        .map((id) => conversations.flatMap((c) => c.members).find((user) => user.id === id))
        .filter((user): user is NonNullable<typeof user> => Boolean(user)),
    ];
    const uniqueMembers = [...new Map(members.map((user) => [user.id, user])).values()];

    const existing = isGroup
      ? undefined
      : conversations.find(
          (conversation) =>
            conversation.type === 'direct' &&
            conversation.members.some((member) => member.id === memberIds[0]),
        );
    if (existing) return cloneConversation(withLastMessage(existing));

    const conversation: Conversation = {
      id: isGroup ? createId('group') : (memberIds[0] ?? createId('direct')),
      groupId: isGroup ? createId('group') : undefined,
      type: isGroup ? 'group' : 'direct',
      title: title?.trim() || uniqueMembers[1]?.displayName || 'Hội thoại mới',
      members: uniqueMembers,
      unreadCount: 0,
      updatedAt: new Date().toISOString(),
      adminIds: isGroup ? [currentUser.id] : undefined,
    };
    if (isGroup && conversation.groupId) conversation.id = conversation.groupId;
    conversations.push(conversation);
    return cloneConversation(conversation);
  },

  async markRead(conversationId) {
    const conversation = conversations.find(({ id }) => id === conversationId);
    if (conversation) conversation.unreadCount = 0;
  },

  async addMembers(conversationId, memberIds) {
    await wait();
    const conversation = conversations.find(({ id }) => id === conversationId);
    if (!conversation) throw new Error('Không tìm thấy cuộc trò chuyện.');
    const known = new Map(conversations.flatMap((c) => c.members).map((user) => [user.id, user]));
    const added = memberIds
      .map((id) => known.get(id))
      .filter((user): user is NonNullable<typeof user> => Boolean(user));
    conversation.members = [
      ...new Map([...conversation.members, ...added].map((user) => [user.id, user])).values(),
    ];
    if (conversation.type === 'direct' && conversation.members.length > 2) {
      conversation.type = 'group';
      conversation.title = `Nhóm ${conversation.title} & ${conversation.members.length - 2} người`;
    }
    return cloneConversation(withLastMessage(conversation));
  },

  async renameGroup(groupId, name) {
    await wait();
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) throw new Error('Tên nhóm phải từ 1 đến 100 ký tự.');
    const conversation = conversations.find(({ id }) => id === groupId);
    if (!conversation) throw new Error('Không tìm thấy nhóm.');
    conversation.title = trimmed;
    return cloneConversation(withLastMessage(conversation));
  },

  async deleteGroup(groupId) {
    await wait();
    const index = conversations.findIndex(({ id }) => id === groupId);
    if (index >= 0) conversations.splice(index, 1);
    for (let position = messages.length - 1; position >= 0; position -= 1) {
      if (messages[position].conversationId === groupId) messages.splice(position, 1);
    }
    subscribers.delete(groupId);
  },

  async removeGroupMember(groupId, userId) {
    await wait();
    const conversation = conversations.find(({ id }) => id === groupId);
    if (!conversation) throw new Error('Không tìm thấy nhóm.');
    conversation.members = conversation.members.filter((member) => member.id !== userId);
    if (conversation.adminIds) {
      conversation.adminIds = conversation.adminIds.filter((id) => id !== userId);
    }
    return cloneConversation(withLastMessage(conversation));
  },

  async setGroupAvatar(groupId, avatar: PickedAvatar) {
    await wait();
    const conversation = conversations.find(({ id }) => id === groupId);
    if (!conversation) throw new Error('Không tìm thấy nhóm.');
    conversation.avatarUrl = avatar.uri;
    return cloneConversation(withLastMessage(conversation));
  },

  async deleteGroupAvatar(groupId) {
    await wait();
    const conversation = conversations.find(({ id }) => id === groupId);
    if (!conversation) throw new Error('Không tìm thấy nhóm.');
    conversation.avatarUrl = undefined;
    return cloneConversation(withLastMessage(conversation));
  },

  async setMuted(conversationId, value) {
    await wait(80);
    if (value) muted.add(conversationId);
    else muted.delete(conversationId);
  },

  async isMuted(conversationId) {
    return muted.has(conversationId);
  },

  async leaveConversation(conversationId) {
    await wait();
    const index = conversations.findIndex(({ id }) => id === conversationId);
    if (index >= 0) conversations.splice(index, 1);
    for (let position = messages.length - 1; position >= 0; position -= 1) {
      if (messages[position].conversationId === conversationId) messages.splice(position, 1);
    }
    subscribers.delete(conversationId);
  },

  subscribe(conversationId, onMessage) {
    const listeners = subscribers.get(conversationId) ?? new Set();
    listeners.add(onMessage);
    subscribers.set(conversationId, listeners);
    return () => {
      listeners.delete(onMessage);
    };
  },

  subscribeInbox(onMessage) {
    inboxSubscribers.add(onMessage);
    return () => {
      inboxSubscribers.delete(onMessage);
    };
  },

  subscribeReconnect() {
    return () => {};
  },
};

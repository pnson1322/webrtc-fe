import type { ChatService, CreateConversationInput, SendMessageInput } from '@/services/chat';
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

function withLastMessage(conversation: Conversation): Conversation {
  const last = lastMessageOf(conversation.id);
  return { ...conversation, lastMessage: last && cloneMessage(last) };
}

let nextId = 0;
function createId(prefix: string) {
  nextId += 1;
  return `${prefix}-${Date.now()}-${nextId}`;
}

export const mockChatAdapter: ChatService = {
  async listConversations() {
    await wait();
    return conversations
      .map(withLastMessage)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(cloneConversation);
  },

  async listMessages(conversationId) {
    await wait();
    return messages
      .filter(({ conversationId: id }) => id === conversationId)
      .map(cloneMessage)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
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
      id: createId(isGroup ? 'group' : 'direct'),
      type: isGroup ? 'group' : 'direct',
      title: title?.trim() || uniqueMembers[1]?.displayName || 'Hội thoại mới',
      members: uniqueMembers,
      unreadCount: 0,
      updatedAt: new Date().toISOString(),
      adminIds: isGroup ? [currentUser.id] : undefined,
    };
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

  async setMuted(conversationId, muted) {
    await wait(80);
    const conversation = conversations.find(({ id }) => id === conversationId);
    if (conversation) conversation.muted = muted;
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
};

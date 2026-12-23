import { create } from 'zustand';

import { mockChatFriends } from '@/mocks/chat-data';
import { chatService, type SendMessageInput } from '@/services/chat';
import type { Conversation, Message, User } from '@/types';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ChatState {
  conversations: Conversation[];
  conversationsStatus: LoadStatus;
  conversationsError: string | null;
  friends: User[];

  messages: Record<string, Message[]>;
  messagesStatus: Record<string, LoadStatus>;
  messagesError: Record<string, string | null>;

  loadConversations: () => Promise<void>;
  loadMessages: (conversationId: string) => Promise<void>;
  sendMessage: (input: SendMessageInput) => Promise<Message | null>;
  createConversation: (memberIds: string[], title?: string) => Promise<Conversation | null>;
  addMembers: (conversationId: string, memberIds: string[]) => Promise<Conversation | null>;
  markRead: (conversationId: string) => Promise<void>;
  setMuted: (conversationId: string, muted: boolean) => Promise<void>;
  leaveConversation: (conversationId: string) => Promise<void>;
  getConversation: (conversationId: string) => Conversation | undefined;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Đã có lỗi xảy ra. Hãy thử lại.';
}

/** Keeps the inbox preview in sync after a message is sent or received. */
function withLatestMessage(conversations: Conversation[], message: Message): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === message.conversationId
      ? { ...conversation, lastMessage: message, updatedAt: message.createdAt }
      : conversation,
  );
}

export const useChatStore = create<ChatState>()((set, get) => ({
  conversations: [],
  conversationsStatus: 'idle',
  conversationsError: null,
  // Friends come from the contact service. It is still a placeholder, so the
  // demo roster is used until Module 4 connects it.
  friends: mockChatFriends,

  messages: {},
  messagesStatus: {},
  messagesError: {},

  async loadConversations() {
    set({ conversationsStatus: 'loading', conversationsError: null });
    try {
      const conversations = await chatService.listConversations();
      set({ conversations, conversationsStatus: 'ready' });
    } catch (error) {
      set({ conversationsStatus: 'error', conversationsError: errorMessage(error) });
    }
  },

  async loadMessages(conversationId) {
    set((state) => ({
      messagesStatus: { ...state.messagesStatus, [conversationId]: 'loading' },
      messagesError: { ...state.messagesError, [conversationId]: null },
    }));
    try {
      const messages = await chatService.listMessages(conversationId);
      set((state) => ({
        messages: { ...state.messages, [conversationId]: messages },
        messagesStatus: { ...state.messagesStatus, [conversationId]: 'ready' },
      }));
      void get().markRead(conversationId);
    } catch (error) {
      set((state) => ({
        messagesStatus: { ...state.messagesStatus, [conversationId]: 'error' },
        messagesError: { ...state.messagesError, [conversationId]: errorMessage(error) },
      }));
    }
  },

  async sendMessage(input) {
    const conversationId = input.conversationId;
    const optimistic: Message = {
      id: `pending-${Date.now()}`,
      conversationId,
      senderId: 'current-user',
      type: input.type,
      text: input.text,
      mediaUrl: input.mediaUrl,
      mediaColor: input.mediaColor,
      durationSec: input.durationSec,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    set((state) => ({
      messages: {
        ...state.messages,
        [conversationId]: [...(state.messages[conversationId] ?? []), optimistic],
      },
    }));

    try {
      const saved = await chatService.sendMessage(input);
      set((state) => ({
        messages: {
          ...state.messages,
          [conversationId]: (state.messages[conversationId] ?? []).map((message) =>
            message.id === optimistic.id ? saved : message,
          ),
        },
        conversations: withLatestMessage(state.conversations, saved).sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        ),
      }));
      return saved;
    } catch {
      set((state) => ({
        messages: {
          ...state.messages,
          [conversationId]: (state.messages[conversationId] ?? []).map((message) =>
            message.id === optimistic.id ? { ...message, status: 'failed' } : message,
          ),
        },
      }));
      return null;
    }
  },

  async createConversation(memberIds, title) {
    try {
      const conversation = await chatService.createConversation({ memberIds, title });
      set((state) => ({
        conversations: state.conversations.some(({ id }) => id === conversation.id)
          ? state.conversations
          : [conversation, ...state.conversations],
      }));
      return conversation;
    } catch {
      return null;
    }
  },

  async markRead(conversationId) {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, unreadCount: 0 } : conversation,
      ),
    }));
    await chatService.markRead(conversationId).catch(() => undefined);
  },

  async addMembers(conversationId, memberIds) {
    try {
      const conversation = await chatService.addMembers(conversationId, memberIds);
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === conversationId ? conversation : item,
        ),
      }));
      return conversation;
    } catch {
      return null;
    }
  },

  async setMuted(conversationId, muted) {
    set((state) => ({
      conversations: state.conversations.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, muted } : conversation,
      ),
    }));
    await chatService.setMuted(conversationId, muted).catch(() => {
      set((state) => ({
        conversations: state.conversations.map((conversation) =>
          conversation.id === conversationId ? { ...conversation, muted: !muted } : conversation,
        ),
      }));
    });
  },

  async leaveConversation(conversationId) {
    await chatService.leaveConversation(conversationId);
    set((state) => {
      const messages = { ...state.messages };
      delete messages[conversationId];
      return {
        conversations: state.conversations.filter(({ id }) => id !== conversationId),
        messages,
      };
    });
  },

  getConversation(conversationId) {
    return get().conversations.find(({ id }) => id === conversationId);
  },
}));

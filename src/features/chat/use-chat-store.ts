import { create } from 'zustand';

import { mockChatFriends } from '@/mocks/chat-data';
import type { PickedAvatar } from '@/features/settings/pick-avatar';
import { callsApi } from '@/services/calls-api';
import { chatService, type SendMessageInput } from '@/services/chat';
import { chatSocketClient } from '@/services/chat-socket';
import { contactService } from '@/services/contact';
import { toUserFriendlyAvatarError, toUserFriendlyError } from '@/services/user-friendly-error';
import type { Conversation, Message, User } from '@/types';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ChatState {
  conversations: Conversation[];
  conversationsStatus: LoadStatus;
  conversationsError: string | null;
  /** Cursor for the next (older) page of conversations; null means no more. */
  conversationsCursor: string | null;
  loadingMoreConversations: boolean;
  groupError: string | null;
  friends: User[];
  /** Signed-in user, resolved from the session when the store starts. */
  currentUser: User | null;

  messages: Record<string, Message[]>;
  messagesStatus: Record<string, LoadStatus>;
  messagesError: Record<string, string | null>;
  /** Cursor for the next (older) page per conversation; null means no more. */
  messagesCursor: Record<string, string | null>;
  loadingMore: Record<string, boolean>;

  /** The thread on screen; new messages there are read instead of counted. */
  activeConversationId: string | null;
  setActiveConversation: (conversationId: string | null) => void;
  /** Called once when the chat feature mounts. Returns a cleanup callback. */
  startRealtime: () => () => void;
  loadFriends: () => Promise<void>;
  loadConversations: () => Promise<void>;
  loadConversation: (conversationId: string) => Promise<Conversation | null>;
  refreshGroupCall: (groupId: string) => Promise<void>;
  loadMoreConversations: () => Promise<void>;
  loadMessages: (conversationId: string) => Promise<void>;
  loadMoreMessages: (conversationId: string) => Promise<void>;
  sendMessage: (input: SendMessageInput) => Promise<Message | null>;
  createConversation: (memberIds: string[], title?: string) => Promise<Conversation | null>;
  addMembers: (conversationId: string, memberIds: string[]) => Promise<Conversation | null>;
  renameGroup: (groupId: string, name: string) => Promise<Conversation | null>;
  deleteGroup: (groupId: string) => Promise<boolean>;
  removeGroupMember: (groupId: string, userId: string) => Promise<Conversation | null>;
  setGroupAvatar: (groupId: string, avatar: PickedAvatar) => Promise<Conversation | null>;
  deleteGroupAvatar: (groupId: string) => Promise<Conversation | null>;
  markRead: (conversationId: string) => Promise<void>;
  setMuted: (conversationId: string, muted: boolean) => Promise<void>;
  leaveConversation: (conversationId: string) => Promise<void>;
  /** Drops a conversation from the local inbox without touching the backend. */
  removeConversation: (conversationId: string) => void;
  getConversation: (conversationId: string) => Conversation | undefined;
}

function errorMessage(error: unknown) {
  return toUserFriendlyError(error, 'Đã có lỗi xảy ra. Hãy thử lại.');
}

/**
 * Merges messages by id and keeps the order they were given in. The backend
 * asks clients not to re-sort by createdAt, and older pages are passed first.
 */
function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  const byId = new Map<string, Message>();
  for (const message of [...existing, ...incoming]) {
    if (!byId.has(message.id)) byId.set(message.id, message);
  }
  return [...byId.values()];
}

/** Keeps the inbox preview in sync after a message is sent or received. */
function withLatestMessage(conversations: Conversation[], message: Message): Conversation[] {
  return conversations.map((conversation) =>
    conversation.id === message.conversationId
      ? { ...conversation, lastMessage: message, updatedAt: message.createdAt }
      : conversation,
  );
}

type StoreSet = (update: Partial<ChatState> | ((state: ChatState) => Partial<ChatState>)) => void;
type StoreGet = () => ChatState;

let realtimeConsumers = 0;
let stopRealtime: () => void = () => {};

/** Wires socket events to the store. Returns the cleanup for all listeners. */
function openRealtime(set: StoreSet, get: StoreGet): () => void {
  if (chatService.isMock) return () => {};

  void chatSocketClient.connect().catch(() => {
    // Sends and reconnect handlers retry when the network is back.
  });

  const stopInbox = chatService.subscribeInbox((conversationId, message) => {
    const isOpen = get().activeConversationId === conversationId;
    const isMine = message.senderId === get().currentUser?.id;
    const shouldCountUnread = !isOpen && !isMine && message.type !== 'call_log';
    const exists = get().conversations.some((conversation) => conversation.id === conversationId);

    if (!exists) {
      void get().loadConversations();
    }

    set((state) => ({
      conversations: withLatestMessage(state.conversations, message)
        .map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                unreadCount: isOpen
                  ? 0
                  : shouldCountUnread
                    ? conversation.unreadCount + 1
                    : conversation.unreadCount,
              }
            : conversation,
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      messages: state.messages[conversationId]
        ? {
            ...state.messages,
            [conversationId]: mergeMessages(state.messages[conversationId], [message]),
          }
        : state.messages,
    }));
    if (isOpen) void get().markRead(conversationId);
  });

  const stopReconnect = chatService.subscribeReconnect(() => {
    // The server does not replay missed events, so reload after reconnecting.
    void get().loadConversations();
    const openId = get().activeConversationId;
    if (openId) void get().loadMessages(openId);
  });

  return () => {
    stopInbox();
    stopReconnect();
  };
}

function mergeConversations(existing: Conversation[], incoming: Conversation[]): Conversation[] {
  const byId = new Map<string, Conversation>();
  for (const conversation of [...existing, ...incoming]) {
    byId.set(conversation.id, { ...byId.get(conversation.id), ...conversation });
  }
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export const useChatStore = create<ChatState>()((set, get) => ({
  conversations: [],
  conversationsStatus: 'idle',
  conversationsError: null,
  conversationsCursor: null,
  loadingMoreConversations: false,
  groupError: null,
  // Friends come from the contact service. It is still a placeholder, so the
  // demo roster is used until Module 4 connects it.
  friends: mockChatFriends,
  currentUser: null,
  messages: {},
  messagesStatus: {},
  messagesError: {},
  messagesCursor: {},
  loadingMore: {},
  activeConversationId: null,

  setActiveConversation(conversationId) {
    set({ activeConversationId: conversationId });
  },

  startRealtime() {
    void chatService.getCurrentUser().then((user) => set({ currentUser: user }));

    // Screens call this independently, so the socket subscriptions live until
    // the last of them unmounts.
    realtimeConsumers += 1;
    if (realtimeConsumers === 1) stopRealtime = openRealtime(set, get);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      realtimeConsumers -= 1;
      if (realtimeConsumers === 0) {
        stopRealtime();
        stopRealtime = () => {};
      }
    };
  },

  async loadFriends() {
    try {
      set({ friends: await contactService.listFriends() });
    } catch {
      // The friend strip is optional; the inbox still works without it.
    }
  },

  async loadConversations() {
    set({ conversationsStatus: 'loading', conversationsError: null });
    try {
      const page = await chatService.listConversations();
      set({
        conversations: page.conversations,
        conversationsCursor: page.nextCursor,
        conversationsStatus: 'ready',
      });
    } catch (error) {
      set({ conversationsStatus: 'error', conversationsError: errorMessage(error) });
    }
  },

  async loadConversation(conversationId) {
    try {
      const conversation = await chatService.getConversation(conversationId);
      if (!conversation) return null;
      set((state) => {
        const exists = state.conversations.some((item) => item.id === conversationId);
        return {
          conversations: exists
            ? state.conversations.map((item) =>
                item.id === conversationId ? { ...item, ...conversation } : item,
              )
            : [conversation, ...state.conversations],
        };
      });
      return conversation;
    } catch {
      return null;
    }
  },

  async refreshGroupCall(groupId) {
    if (chatService.isMock) return;
    try {
      const running = await callsApi.getRunningGroupCall(groupId);
      const activeCall = running
        ? {
            callId: running.callId,
            kind: (running.type === 'video' ? 'video' : 'voice') as 'voice' | 'video',
            participantCount: running.participantCount,
            startedAt: running.startedAt,
          }
        : undefined;
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === groupId ? { ...item, activeCall } : item,
        ),
      }));
    } catch {
      // Keep the existing banner state if the lookup fails transiently.
    }
  },

  async loadMoreConversations() {
    const cursor = get().conversationsCursor;
    if (!cursor || get().loadingMoreConversations) return;
    set({ loadingMoreConversations: true });
    try {
      const page = await chatService.listConversations(cursor);
      set((state) => ({
        conversations: mergeConversations(state.conversations, page.conversations),
        conversationsCursor: page.nextCursor,
      }));
    } catch (error) {
      set({ conversationsError: errorMessage(error) });
    } finally {
      set({ loadingMoreConversations: false });
    }
  },

  async loadMessages(conversationId) {
    set((state) => ({
      messagesStatus: { ...state.messagesStatus, [conversationId]: 'loading' },
      messagesError: { ...state.messagesError, [conversationId]: null },
    }));
    try {
      const page = await chatService.listMessages(conversationId);
      set((state) => ({
        messages: { ...state.messages, [conversationId]: page.messages },
        messagesCursor: { ...state.messagesCursor, [conversationId]: page.nextCursor },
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

  async loadMoreMessages(conversationId) {
    const cursor = get().messagesCursor[conversationId];
    if (!cursor || get().loadingMore[conversationId]) return;
    set((state) => ({ loadingMore: { ...state.loadingMore, [conversationId]: true } }));
    try {
      const page = await chatService.listMessages(conversationId, cursor);
      set((state) => ({
        messages: {
          ...state.messages,
          [conversationId]: mergeMessages(page.messages, state.messages[conversationId] ?? []),
        },
        messagesCursor: { ...state.messagesCursor, [conversationId]: page.nextCursor },
      }));
    } catch (error) {
      set((state) => ({
        messagesError: { ...state.messagesError, [conversationId]: errorMessage(error) },
      }));
    } finally {
      set((state) => ({ loadingMore: { ...state.loadingMore, [conversationId]: false } }));
    }
  },

  async sendMessage(input) {
    const conversationId = input.conversationId;
    const conversation = get().conversations.find(({ id }) => id === conversationId);
    const selfId = get().currentUser?.id ?? (await chatService.getSelfId());
    const optimistic: Message = {
      id: `pending-${Date.now()}`,
      conversationId,
      senderId: selfId,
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
      const saved = await chatService.sendMessage({
        ...input,
        conversationType: conversation?.type,
      });
      set((state) => {
        const existing = (state.messages[conversationId] ?? []).filter(
          (message) => message.id !== optimistic.id,
        );
        return {
          messages: {
            ...state.messages,
            [conversationId]: mergeMessages(existing, [saved]),
          },
          conversations: withLatestMessage(state.conversations, saved).sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt),
          ),
        };
      });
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
    const latest = (get().messages[conversationId] ?? []).at(-1);
    await chatService.markRead(conversationId, latest?.id).catch(() => undefined);
  },

  async addMembers(conversationId, memberIds) {
    set({ groupError: null });
    try {
      const conversation = await chatService.addMembers(conversationId, memberIds);
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === conversationId ? conversation : item,
        ),
      }));
      return conversation;
    } catch (error) {
      set({ groupError: errorMessage(error) });
      return null;
    }
  },

  async renameGroup(groupId, name) {
    try {
      const conversation = await chatService.renameGroup(groupId, name);
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === groupId ? { ...item, ...conversation } : item,
        ),
      }));
      return conversation;
    } catch {
      return null;
    }
  },

  async deleteGroup(groupId) {
    try {
      await chatService.deleteGroup(groupId);
      get().removeConversation(groupId);
      return true;
    } catch {
      return false;
    }
  },

  async removeGroupMember(groupId, userId) {
    try {
      const conversation = await chatService.removeGroupMember(groupId, userId);
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === groupId ? { ...item, ...conversation } : item,
        ),
      }));
      return conversation;
    } catch {
      return null;
    }
  },

  async setGroupAvatar(groupId, avatar) {
    set({ groupError: null });
    try {
      const conversation = await chatService.setGroupAvatar(groupId, avatar);
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === groupId ? { ...item, ...conversation } : item,
        ),
      }));
      return conversation;
    } catch (error) {
      if (__DEV__) console.warn('[group-avatar] upload failed:', error);
      set({ groupError: toUserFriendlyAvatarError(error, 'Không cập nhật được ảnh nhóm. Hãy thử lại.') });
      return null;
    }
  },

  async deleteGroupAvatar(groupId) {
    set({ groupError: null });
    try {
      const conversation = await chatService.deleteGroupAvatar(groupId);
      set((state) => ({
        conversations: state.conversations.map((item) =>
          item.id === groupId ? { ...item, ...conversation } : item,
        ),
      }));
      return conversation;
    } catch (error) {
      if (__DEV__) console.warn('[group-avatar] delete failed:', error);
      set({ groupError: toUserFriendlyAvatarError(error, 'Không xoá được ảnh nhóm. Hãy thử lại.') });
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
    get().removeConversation(conversationId);
  },

  removeConversation(conversationId) {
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

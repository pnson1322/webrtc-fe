import { env } from '@/config/env';
import { mockChatAdapter } from '@/mocks/chat-adapter';
import type { Conversation, Message, User } from '@/types';

import { apiChatAdapter } from './chat-api-adapter';
import type { SendMessageInput } from './chat-message-input';

export type { SendMessageInput } from './chat-message-input';

export interface CreateConversationInput {
  memberIds: string[];
  /** Used for groups. Direct conversations take the other member's name. */
  title?: string;
}

export interface MessagePage {
  /** Newest first, exactly in the order the backend returned them. */
  messages: Message[];
  /** Pass back as `cursor` for the next (older) page; null means no more. */
  nextCursor: string | null;
}

export interface ChatService {
  /** True for the in-memory demo adapter, which has no socket to subscribe to. */
  readonly isMock: boolean;
  /** The signed-in user, used to tell my messages from the peer's. */
  getCurrentUser(): Promise<User>;
  listConversations(): Promise<Conversation[]>;
  listMessages(conversationId: string, cursor?: string): Promise<MessagePage>;
  /** Group members and roles; direct chats resolve the peer from friends. */
  getConversation(conversationId: string): Promise<Conversation | null>;
  sendMessage(input: SendMessageInput): Promise<Message>;
  createConversation(input: CreateConversationInput): Promise<Conversation>;
  addMembers(conversationId: string, memberIds: string[]): Promise<Conversation>;
  /** `messageId` moves the server read pointer forward when it is known. */
  markRead(conversationId: string, messageId?: string): Promise<void>;
  setMuted(conversationId: string, muted: boolean): Promise<void>;
  isMuted(conversationId: string): Promise<boolean>;
  leaveConversation(conversationId: string): Promise<void>;
  /** Returns an unsubscribe callback. */
  subscribe(conversationId: string, onMessage: (message: Message) => void): () => void;
  /** Every incoming message, for the inbox list and unread counts. */
  subscribeInbox(onMessage: (conversationId: string, message: Message) => void): () => void;
  /** Fires after the chat socket reconnects, so state can be reloaded over REST. */
  subscribeReconnect(onReconnect: () => void): () => void;
}

/** Chat runs against the backend whenever an API URL is configured, like auth. */
export const isApiChatEnabled = env.apiUrl !== '';

export const chatService: ChatService = isApiChatEnabled ? apiChatAdapter : mockChatAdapter;

/** Kept for tests and docs: the backend routes Module 2 is allowed to call. */
export const chatBackendCapabilities = {
  rest: [
    'GET /api/chats',
    'GET /api/chats/users/{userId}/messages',
    'GET /api/chats/groups/{groupId}/messages',
  ],
  socket: ['message:send', 'message:read', 'message:new'],
  missing: [
    'image and voice attachments',
    'mute notifications',
    'message search',
    'media list',
    'delete a 1:1 chat',
    'delivery and seen receipts',
    'typing indicator',
  ],
} as const;

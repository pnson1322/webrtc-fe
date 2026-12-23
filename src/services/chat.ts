import { mockChatAdapter } from '@/mocks/chat-adapter';
import type { Conversation, Message } from '@/types';

export type SendMessageInput = Pick<
  Message,
  'conversationId' | 'type' | 'text' | 'mediaUrl' | 'mediaColor' | 'durationSec'
>;

export interface CreateConversationInput {
  memberIds: string[];
  /** Used for groups. Direct conversations take the other member's name. */
  title?: string;
}

export interface ChatService {
  listConversations(): Promise<Conversation[]>;
  listMessages(conversationId: string): Promise<Message[]>;
  sendMessage(input: SendMessageInput): Promise<Message>;
  createConversation(input: CreateConversationInput): Promise<Conversation>;
  addMembers(conversationId: string, memberIds: string[]): Promise<Conversation>;
  markRead(conversationId: string): Promise<void>;
  setMuted(conversationId: string, muted: boolean): Promise<void>;
  leaveConversation(conversationId: string): Promise<void>;
  /** Returns an unsubscribe callback. */
  subscribe(conversationId: string, onMessage: (message: Message) => void): () => void;
}

/**
 * Chat data for Module 2. The backend exposes chat REST endpoints and the `/chat`
 * Socket.IO namespace, but their payload contract is not documented in this repo,
 * so the screens run on the mock adapter until the contract is confirmed.
 */
export const chatService: ChatService = mockChatAdapter;

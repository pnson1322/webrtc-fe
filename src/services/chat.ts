import type { Conversation, Message } from '@/types';

import { notImplemented } from './not-implemented';

export type SendMessageInput = Pick<
  Message,
  'conversationId' | 'type' | 'text' | 'mediaUrl' | 'durationSec'
>;

export interface ChatService {
  listConversations(): Promise<Conversation[]>;
  listMessages(conversationId: string): Promise<Message[]>;
  sendMessage(input: SendMessageInput): Promise<Message>;
  /** Returns an unsubscribe callback. */
  subscribe(conversationId: string, onMessage: (message: Message) => void): () => void;
}

export const chatService: ChatService = {
  async listConversations() {
    return notImplemented('chatService.listConversations');
  },
  async listMessages() {
    return notImplemented('chatService.listMessages');
  },
  async sendMessage() {
    return notImplemented('chatService.sendMessage');
  },
  subscribe() {
    return notImplemented('chatService.subscribe');
  },
};

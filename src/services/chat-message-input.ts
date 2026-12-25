import type { Message } from '@/types';

export type SendMessageInput = Pick<
  Message,
  'conversationId' | 'type' | 'text' | 'mediaUrl' | 'mediaColor' | 'durationSec'
> & {
  /** Direct chats address the other user, groups address the group. */
  conversationType?: 'direct' | 'group';
};

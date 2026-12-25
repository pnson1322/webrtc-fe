import type { Socket } from 'socket.io-client';

import { subscribeToApiSessionEnd } from './api-auth-service';
import { createAuthenticatedSocket } from './authenticated-socket';
import type { ApiChatRef, ApiMessage } from './chat-api';

/**
 * Socket.IO client for the `/chat` namespace, as documented in the backend
 * socket event notes. One socket serves every chat of the signed-in account.
 * The server does not replay missed events, so listeners must reload over REST
 * after a reconnect.
 */

export type ChatSocketErrorCode =
  | 'invalid_payload'
  | 'not_friends'
  | 'group_not_found'
  | 'message_not_found'
  | 'internal_error'
  | 'timeout'
  | 'not_connected';

export interface SocketAckSuccess<T> {
  ok: true;
  data: T;
}

export interface SocketAckFailure {
  ok: false;
  error: { code: ChatSocketErrorCode; message: string; details?: unknown };
}

export type SocketAckResponse<T> = SocketAckSuccess<T> | SocketAckFailure;

export interface ChatMessageEvent {
  chat: ApiChatRef;
  message: ApiMessage;
}

export class ChatSocketError extends Error {
  constructor(
    public readonly code: ChatSocketErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ChatSocketError';
  }
}

export function getChatSocketErrorMessage(code: ChatSocketErrorCode): string {
  switch (code) {
    case 'invalid_payload':
      return 'Dữ liệu gửi đi không hợp lệ.';
    case 'not_friends':
      return 'Chỉ nhắn được cho bạn bè hoặc thành viên cùng nhóm.';
    case 'group_not_found':
      return 'Không tìm thấy nhóm hoặc bạn không phải thành viên.';
    case 'message_not_found':
      return 'Tin nhắn không thuộc hội thoại này.';
    case 'timeout':
      return 'Máy chủ phản hồi quá lâu. Hãy thử lại.';
    case 'not_connected':
      return 'Chưa kết nối được tới máy chủ trò chuyện.';
    case 'internal_error':
    default:
      return 'Máy chủ gặp lỗi. Hãy thử lại.';
  }
}

export type ChatTarget = { type: 'direct'; userId: string } | { type: 'group'; groupId: string };

function targetPayload(target: ChatTarget): { userId: string } | { groupId: string } {
  return target.type === 'direct' ? { userId: target.userId } : { groupId: target.groupId };
}

/** Chat ref from the server to the local conversation id (peer id or group id). */
export function conversationIdOf(chat: ApiChatRef): string | null {
  if (chat.type === 'direct') return chat.userId ?? null;
  return chat.groupId ?? null;
}

const ACK_TIMEOUT_MS = 8000;
const CONNECT_TIMEOUT_MS = 10000;

class ChatSocketClient {
  private handle: Awaited<ReturnType<typeof createAuthenticatedSocket>> | null = null;
  private socket: Socket | null = null;
  private connecting: Promise<void> | null = null;
  private hasConnectedOnce = false;
  private messageListeners = new Set<(event: ChatMessageEvent) => void>();
  private reconnectListeners = new Set<() => void>();

  constructor() {
    subscribeToApiSessionEnd(() => this.reset());
  }

  private reset(): void {
    this.handle = null;
    this.socket = null;
    this.connecting = null;
    this.hasConnectedOnce = false;
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  /** Opens the shared socket if needed. Safe to call many times. */
  connect(): Promise<void> {
    if (this.socket?.connected) return Promise.resolve();
    if (this.connecting) return this.connecting;

    this.connecting = this.open().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async open(): Promise<void> {
    if (!this.handle) {
      const handle = await createAuthenticatedSocket('/chat', {
        onAuthError: () => this.reset(),
      });
      this.handle = handle;
      this.socket = handle.socket;
      this.bind(handle.socket);
    }
    this.handle.connect();
    await this.waitForConnection();
  }

  private bind(socket: Socket): void {
    socket.on('connect', () => {
      if (this.hasConnectedOnce) {
        // Events missed while offline are not replayed, so features resync over REST.
        for (const listener of this.reconnectListeners) listener();
      }
      this.hasConnectedOnce = true;
    });

    socket.on('message:new', (event: ChatMessageEvent) => {
      for (const listener of this.messageListeners) listener(event);
    });
  }

  private waitForConnection(timeoutMs = CONNECT_TIMEOUT_MS): Promise<void> {
    const socket = this.socket;
    if (!socket)
      return Promise.reject(new ChatSocketError('not_connected', 'Socket chưa sẵn sàng.'));
    if (socket.connected) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        socket.off('connect', onConnect);
        socket.off('connect_error', onError);
      };
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (error: Error) => {
        cleanup();
        reject(
          new ChatSocketError(
            'not_connected',
            error.message === 'unauthorized'
              ? 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.'
              : getChatSocketErrorMessage('not_connected'),
          ),
        );
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new ChatSocketError('timeout', getChatSocketErrorMessage('timeout')));
      }, timeoutMs);
      socket.once('connect', onConnect);
      socket.once('connect_error', onError);
    });
  }

  private async emitWithAck<T>(event: string, payload: Record<string, unknown>): Promise<T> {
    await this.connect();
    const socket = this.socket;
    if (!socket?.connected) {
      throw new ChatSocketError('not_connected', getChatSocketErrorMessage('not_connected'));
    }
    try {
      const response = (await socket
        .timeout(ACK_TIMEOUT_MS)
        .emitWithAck(event, payload)) as SocketAckResponse<T>;
      if (!response || typeof response !== 'object' || !('ok' in response)) {
        throw new ChatSocketError('internal_error', getChatSocketErrorMessage('internal_error'));
      }
      if (!response.ok) {
        const code = response.error?.code ?? 'internal_error';
        throw new ChatSocketError(
          code,
          response.error?.message || getChatSocketErrorMessage(code),
          response.error?.details,
        );
      }
      return response.data;
    } catch (error) {
      if (error instanceof ChatSocketError) throw error;
      throw new ChatSocketError('timeout', getChatSocketErrorMessage('timeout'));
    }
  }

  /** `message:send` returns the message the server saved. */
  sendMessage(target: ChatTarget, text: string): Promise<ApiMessage> {
    return this.emitWithAck<ApiMessage>('message:send', { ...targetPayload(target), text });
  }

  /** `message:read` moves the read pointer forward to this message. */
  markRead(target: ChatTarget, messageId: string): Promise<null> {
    return this.emitWithAck<null>('message:read', { ...targetPayload(target), messageId });
  }

  /** `message:new`, sent to every socket of the chat except the sender's. */
  onMessage(listener: (event: ChatMessageEvent) => void): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  /** Fires after a reconnect, never on the first connect. */
  onReconnect(listener: () => void): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }
}

export const chatSocketClient = new ChatSocketClient();

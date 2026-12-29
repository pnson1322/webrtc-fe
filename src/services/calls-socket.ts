import { io, type Socket } from 'socket.io-client';

import { env } from '@/config/env';

import { callTokenProvider } from './call-token-provider';
import type { BackendCallType, BackendUserSummaryDto } from './calls-api';

export type CallEndReason =
  | 'timeout'
  | 'rejected'
  | 'cancelled'
  | 'hangup'
  | 'connection_lost';

export type GroupCallEndReason = 'timeout' | 'ended' | 'connection_lost';

export type CallSocketErrorCode =
  | 'invalid_payload'
  | 'not_friends'
  | 'already_in_call'
  | 'unavailable'
  | 'busy'
  | 'call_not_found'
  | 'invalid_state'
  | 'group_not_found'
  | 'call_in_progress'
  | 'call_full'
  | 'not_configured'
  | 'internal_error'
  | 'timeout'
  | 'not_connected';

export interface SocketAckSuccess<T> {
  ok: true;
  data: T;
}

export interface SocketAckFailure {
  ok: false;
  error: {
    code: CallSocketErrorCode;
    message: string;
    details?: unknown;
  };
}

export type SocketAckResponse<T> = SocketAckSuccess<T> | SocketAckFailure;

export interface IncomingCallEvent {
  callId: string;
  type: BackendCallType;
  caller: BackendUserSummaryDto;
}

export interface CallAcceptedEvent {
  callId: string;
}

export interface CallEndedEvent {
  callId: string;
  reason: CallEndReason;
}

export interface CallResumedEvent {
  callId: string;
}

export interface CallSdpEvent {
  callId: string;
  sdp: string;
}

export interface IceCandidateJson {
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface CallIceCandidateEvent {
  callId: string;
  candidate: IceCandidateJson;
}

export interface CallMediaStateEvent {
  callId: string;
  audio: boolean;
  video: boolean;
}

export interface GroupCallCredentials {
  callId: string;
  url: string;
  token: string;
}

export interface GroupCallStartedEvent {
  callId: string;
  groupId: string;
  type: BackendCallType;
  startedBy: BackendUserSummaryDto;
}

export interface GroupCallEndedEvent {
  callId: string;
  groupId: string;
  reason: GroupCallEndReason;
}

export class CallSocketError extends Error {
  constructor(
    public readonly code: CallSocketErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'CallSocketError';
  }
}

export function getCallSocketErrorMessage(code: CallSocketErrorCode): string {
  switch (code) {
    case 'invalid_payload':
      return 'Yêu cầu cuộc gọi không hợp lệ.';
    case 'not_friends':
      return 'Chỉ có thể gọi cho bạn bè đã kết bạn.';
    case 'already_in_call':
      return 'Bạn đang ở trong một cuộc gọi khác.';
    case 'unavailable':
      return 'Người nhận hiện không trực tuyến.';
    case 'busy':
      return 'Người nhận đang trong một cuộc gọi khác.';
    case 'call_not_found':
      return 'Cuộc gọi đã kết thúc hoặc không còn tồn tại.';
    case 'invalid_state':
      return 'Thao tác không hợp lệ ở trạng thái cuộc gọi hiện tại.';
    case 'group_not_found':
      return 'Không tìm thấy nhóm hoặc bạn không phải thành viên.';
    case 'call_in_progress':
      return 'Nhóm đã có cuộc gọi đang diễn ra.';
    case 'call_full':
      return 'Cuộc gọi nhóm đã đủ tối đa 20 người.';
    case 'not_configured':
      return 'Máy chủ chưa cấu hình dịch vụ gọi nhóm.';
    case 'timeout':
      return 'Máy chủ phản hồi quá lâu, vui lòng kiểm tra kết nối mạng.';
    case 'not_connected':
      return 'Chưa kết nối được máy chủ cuộc gọi.';
    case 'internal_error':
    default:
      return 'Đã có lỗi máy chủ. Vui lòng thử lại.';
  }
}

const DEFAULT_ACK_TIMEOUT_MS = 8000;
const CONNECT_TIMEOUT_MS = 10000;

type Listener<T> = (payload: T) => void;
type VoidListener = () => void;

class CallsSocketClient {
  private socket: Socket | null = null;
  private isReplaced = false;
  private isDisconnecting = false;
  private isRefreshingOnUnauthorized = false;
  private connectingPromise: Promise<void> | null = null;

  private connectListeners = new Set<VoidListener>();
  private disconnectListeners = new Set<Listener<string>>();
  private incomingCallListeners = new Set<Listener<IncomingCallEvent>>();
  private callAcceptedListeners = new Set<Listener<CallAcceptedEvent>>();
  private callEndedListeners = new Set<Listener<CallEndedEvent>>();
  private callResumedListeners = new Set<Listener<CallResumedEvent>>();
  private offerListeners = new Set<Listener<CallSdpEvent>>();
  private answerListeners = new Set<Listener<CallSdpEvent>>();
  private iceCandidateListeners = new Set<Listener<CallIceCandidateEvent>>();
  private mediaStateListeners = new Set<Listener<CallMediaStateEvent>>();
  private sessionReplacedListeners = new Set<VoidListener>();
  private groupCallStartedListeners = new Set<Listener<GroupCallStartedEvent>>();
  private groupCallEndedListeners = new Set<Listener<GroupCallEndedEvent>>();

  constructor() {
    callTokenProvider.onAuthExpired(() => {
      this.disconnect();
    });
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  wasSessionReplaced(): boolean {
    return this.isReplaced;
  }

  connect(): Promise<void> {
    if (this.socket?.connected) {
      return Promise.resolve();
    }
    if (this.connectingPromise) {
      return this.connectingPromise;
    }

    const task = this.openConnection().finally(() => {
      this.connectingPromise = null;
    });
    this.connectingPromise = task;
    return task;
  }

  private async openConnection(): Promise<void> {
    const baseUrl = (env.signalingUrl || env.apiUrl).replace(/\/+$/, '');
    if (!baseUrl) {
      throw new CallSocketError('not_connected', getCallSocketErrorMessage('not_connected'));
    }

    const token = await callTokenProvider.getAccessToken();
    if (!token) {
      throw new CallSocketError('not_connected', 'Phiên đăng nhập chưa sẵn sàng.');
    }

    this.isReplaced = false;
    this.isDisconnecting = false;

    if (!this.socket) {
      const socket = io(`${baseUrl}/calls`, {
        auth: (send) => {
          void callTokenProvider
            .getAccessToken()
            .then((currentToken) => {
              send({ token: currentToken ?? '' });
            })
            .catch(() => {
              send({ token: '' });
            });
        },
        transports: ['websocket'],
        autoConnect: false,
        reconnection: true,
      });

      this.bindSocketEvents(socket);
      this.socket = socket;
    }

    if (!this.socket.connected) {
      this.socket.connect();
    }

    await this.waitForConnection(CONNECT_TIMEOUT_MS);
  }

  private waitForConnection(timeoutMs: number): Promise<void> {
    const socket = this.socket;
    if (!socket) {
      return Promise.reject(
        new CallSocketError('not_connected', getCallSocketErrorMessage('not_connected')),
      );
    }
    if (socket.connected) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        clearTimeout(timer);
        socket.off('connect', onConnect);
        socket.off('connect_error', onConnectError);
        socket.off('session:replaced', onReplaced);
      };

      const finish = (error?: CallSocketError) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };

      const onConnect = () => {
        finish();
      };

      const onConnectError = (error: Error) => {
        if (error.message === 'unauthorized') {
          // Give the unauthorized refresh handler a chance to rotate the token and retry.
          return;
        }
        finish(new CallSocketError('not_connected', getCallSocketErrorMessage('not_connected')));
      };

      const onReplaced = () => {
        finish(new CallSocketError('not_connected', 'Phiên cuộc gọi đã chuyển sang thiết bị khác.'));
      };

      const timer = setTimeout(() => {
        finish(new CallSocketError('timeout', getCallSocketErrorMessage('timeout')));
      }, timeoutMs);

      socket.on('connect', onConnect);
      socket.on('connect_error', onConnectError);
      socket.on('session:replaced', onReplaced);
    });
  }

  disconnect(): void {
    this.isDisconnecting = true;
    this.connectingPromise = null;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private bindSocketEvents(socket: Socket): void {
    socket.on('connect', () => {
      for (const listener of this.connectListeners) {
        listener();
      }
    });

    socket.on('disconnect', (reason: string) => {
      for (const listener of this.disconnectListeners) {
        listener(reason);
      }
    });

    socket.on('connect_error', (error: Error) => {
      if (error.message === 'unauthorized') {
        void this.handleUnauthorizedConnectError(socket);
      }
    });

    socket.on('session:replaced', () => {
      this.isReplaced = true;
      socket.disconnect();
      for (const listener of this.sessionReplacedListeners) {
        listener();
      }
    });

    socket.on('call:incoming', (payload: IncomingCallEvent) => {
      for (const listener of this.incomingCallListeners) {
        listener(payload);
      }
    });

    socket.on('call:accepted', (payload: CallAcceptedEvent) => {
      for (const listener of this.callAcceptedListeners) {
        listener(payload);
      }
    });

    socket.on('call:ended', (payload: CallEndedEvent) => {
      for (const listener of this.callEndedListeners) {
        listener(payload);
      }
    });

    socket.on('call:resumed', (payload: CallResumedEvent) => {
      for (const listener of this.callResumedListeners) {
        listener(payload);
      }
    });

    socket.on('call:offer', (payload: CallSdpEvent) => {
      for (const listener of this.offerListeners) {
        listener(payload);
      }
    });

    socket.on('call:answer', (payload: CallSdpEvent) => {
      for (const listener of this.answerListeners) {
        listener(payload);
      }
    });

    socket.on('call:ice-candidate', (payload: CallIceCandidateEvent) => {
      for (const listener of this.iceCandidateListeners) {
        listener(payload);
      }
    });

    socket.on('call:media-state', (payload: CallMediaStateEvent) => {
      for (const listener of this.mediaStateListeners) {
        listener(payload);
      }
    });

    socket.on('group-call:started', (payload: GroupCallStartedEvent) => {
      for (const listener of this.groupCallStartedListeners) {
        listener(payload);
      }
    });

    socket.on('group-call:ended', (payload: GroupCallEndedEvent) => {
      for (const listener of this.groupCallEndedListeners) {
        listener(payload);
      }
    });
  }

  private async handleUnauthorizedConnectError(socket: Socket): Promise<void> {
    if (this.isDisconnecting || this.isReplaced || this.isRefreshingOnUnauthorized) {
      return;
    }

    this.isRefreshingOnUnauthorized = true;
    try {
      const nextToken = await callTokenProvider.refreshAccessToken();
      if (nextToken && !this.isDisconnecting && !this.isReplaced && this.socket === socket) {
        socket.connect();
      } else if (this.socket === socket) {
        socket.disconnect();
      }
    } finally {
      this.isRefreshingOnUnauthorized = false;
    }
  }

  private async emitWithAck<T>(
    event: string,
    payload: Record<string, unknown>,
    timeoutMs = DEFAULT_ACK_TIMEOUT_MS,
  ): Promise<T> {
    if (!this.socket || !this.socket.connected) {
      throw new CallSocketError('not_connected', getCallSocketErrorMessage('not_connected'));
    }

    try {
      const response = (await this.socket
        .timeout(timeoutMs)
        .emitWithAck(event, payload)) as SocketAckResponse<T>;

      if (!response || typeof response !== 'object' || !('ok' in response)) {
        throw new CallSocketError('internal_error', getCallSocketErrorMessage('internal_error'));
      }

      if (!response.ok) {
        const code = response.error?.code ?? 'internal_error';
        const message = response.error?.message || getCallSocketErrorMessage(code);
        throw new CallSocketError(code, message, response.error?.details);
      }

      return response.data;
    } catch (error) {
      if (error instanceof CallSocketError) {
        throw error;
      }
      throw new CallSocketError('timeout', getCallSocketErrorMessage('timeout'));
    }
  }

  // 1:1 call client -> server events

  invite(calleeId: string, type: BackendCallType): Promise<{ callId: string }> {
    return this.emitWithAck<{ callId: string }>('call:invite', { calleeId, type });
  }

  accept(callId: string): Promise<null> {
    return this.emitWithAck<null>('call:accept', { callId });
  }

  reject(callId: string): Promise<null> {
    return this.emitWithAck<null>('call:reject', { callId });
  }

  cancel(callId: string): Promise<null> {
    return this.emitWithAck<null>('call:cancel', { callId });
  }

  hangup(callId: string): Promise<null> {
    return this.emitWithAck<null>('call:hangup', { callId });
  }

  sendOffer(callId: string, sdp: string): Promise<null> {
    return this.emitWithAck<null>('call:offer', { callId, sdp });
  }

  sendAnswer(callId: string, sdp: string): Promise<null> {
    return this.emitWithAck<null>('call:answer', { callId, sdp });
  }

  sendIceCandidate(callId: string, candidate: IceCandidateJson): Promise<null> {
    return this.emitWithAck<null>('call:ice-candidate', { callId, candidate });
  }

  sendMediaState(callId: string, audio: boolean, video: boolean): Promise<null> {
    return this.emitWithAck<null>('call:media-state', { callId, audio, video });
  }

  resume(callId: string): Promise<null> {
    return this.emitWithAck<null>('call:resume', { callId });
  }

  // Group call (LiveKit) client -> server events

  startGroupCall(groupId: string, type: BackendCallType): Promise<GroupCallCredentials> {
    return this.emitWithAck<GroupCallCredentials>('group-call:start', { groupId, type });
  }

  joinGroupCall(groupId: string): Promise<GroupCallCredentials> {
    return this.emitWithAck<GroupCallCredentials>('group-call:join', { groupId });
  }

  // Subscriptions

  onConnect(listener: VoidListener): () => void {
    this.connectListeners.add(listener);
    return () => {
      this.connectListeners.delete(listener);
    };
  }

  onDisconnect(listener: Listener<string>): () => void {
    this.disconnectListeners.add(listener);
    return () => {
      this.disconnectListeners.delete(listener);
    };
  }

  onIncomingCall(listener: Listener<IncomingCallEvent>): () => void {
    this.incomingCallListeners.add(listener);
    return () => {
      this.incomingCallListeners.delete(listener);
    };
  }

  onCallAccepted(listener: Listener<CallAcceptedEvent>): () => void {
    this.callAcceptedListeners.add(listener);
    return () => {
      this.callAcceptedListeners.delete(listener);
    };
  }

  onCallEnded(listener: Listener<CallEndedEvent>): () => void {
    this.callEndedListeners.add(listener);
    return () => {
      this.callEndedListeners.delete(listener);
    };
  }

  onCallResumed(listener: Listener<CallResumedEvent>): () => void {
    this.callResumedListeners.add(listener);
    return () => {
      this.callResumedListeners.delete(listener);
    };
  }

  onOffer(listener: Listener<CallSdpEvent>): () => void {
    this.offerListeners.add(listener);
    return () => {
      this.offerListeners.delete(listener);
    };
  }

  onAnswer(listener: Listener<CallSdpEvent>): () => void {
    this.answerListeners.add(listener);
    return () => {
      this.answerListeners.delete(listener);
    };
  }

  onIceCandidate(listener: Listener<CallIceCandidateEvent>): () => void {
    this.iceCandidateListeners.add(listener);
    return () => {
      this.iceCandidateListeners.delete(listener);
    };
  }

  onMediaState(listener: Listener<CallMediaStateEvent>): () => void {
    this.mediaStateListeners.add(listener);
    return () => {
      this.mediaStateListeners.delete(listener);
    };
  }

  onSessionReplaced(listener: VoidListener): () => void {
    this.sessionReplacedListeners.add(listener);
    return () => {
      this.sessionReplacedListeners.delete(listener);
    };
  }

  onGroupCallStarted(listener: Listener<GroupCallStartedEvent>): () => void {
    this.groupCallStartedListeners.add(listener);
    return () => {
      this.groupCallStartedListeners.delete(listener);
    };
  }

  onGroupCallEnded(listener: Listener<GroupCallEndedEvent>): () => void {
    this.groupCallEndedListeners.add(listener);
    return () => {
      this.groupCallEndedListeners.delete(listener);
    };
  }
}

export const callsSocketClient = new CallsSocketClient();

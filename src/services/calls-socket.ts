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
      return 'Invalid call request payload.';
    case 'not_friends':
      return 'You can only call accepted friends.';
    case 'already_in_call':
      return 'You are already in another call.';
    case 'unavailable':
      return 'The recipient is currently offline.';
    case 'busy':
      return 'The recipient is in another call.';
    case 'call_not_found':
      return 'This call no longer exists or has already ended.';
    case 'invalid_state':
      return 'This action is not allowed in the current call state.';
    case 'group_not_found':
      return 'Group not found or you are not a member.';
    case 'call_in_progress':
      return 'A call is already running in this group.';
    case 'call_full':
      return 'This group call has reached the maximum of 20 participants.';
    case 'not_configured':
      return 'Group calls are not configured on the server.';
    case 'timeout':
      return 'The server took too long to respond.';
    case 'not_connected':
      return 'Call signaling connection is not active.';
    case 'internal_error':
    default:
      return 'Unexpected server error. Please try again.';
  }
}

const DEFAULT_ACK_TIMEOUT_MS = 8000;

type Listener<T> = (payload: T) => void;
type VoidListener = () => void;

class CallsSocketClient {
  private socket: Socket | null = null;
  private isReplaced = false;
  private isDisconnecting = false;
  private isRefreshingOnUnauthorized = false;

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

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  wasSessionReplaced(): boolean {
    return this.isReplaced;
  }

  async connect(): Promise<void> {
    const baseUrl = env.signalingUrl.replace(/\/+$/, '');
    if (!baseUrl) return;

    const token = await callTokenProvider.getAccessToken();
    if (!token) return;

    this.isReplaced = false;
    this.isDisconnecting = false;

    if (this.socket) {
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return;
    }

    const socket = io(`${baseUrl}/calls`, {
      auth: (send) => {
        send({ token: callTokenProvider.getCachedAccessToken() ?? '' });
      },
      transports: ['websocket'],
      autoConnect: false,
      reconnection: true,
    });

    this.bindSocketEvents(socket);
    this.socket = socket;
    socket.connect();
  }

  disconnect(): void {
    this.isDisconnecting = true;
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

import { env } from '@/config/env';
import { mockCallAdapter } from '@/mocks/call-adapter';
import type { CallKind, CallLog } from '@/types';

import { callTokenProvider } from './call-token-provider';
import { realCallAdapter } from './real-call-adapter';

export interface ActiveCall {
  callId: string;
  conversationId: string;
  kind: CallKind;
}

export interface CallEndSummaryPayload {
  conversationId: string;
  kind: CallKind;
  isGroup: boolean;
  durationSec: number;
  quality?: CallLog['quality'];
}

export interface CallFeedbackInput {
  stars: number;
  tags: string[];
}

export interface StartCallOptions {
  isGroup?: boolean;
}

export interface AcceptCallOptions {
  isGroup?: boolean;
  kind?: CallKind;
  conversationId?: string;
}

export interface DeclineCallOptions {
  isGroup?: boolean;
}

export interface CallService {
  startCall(
    conversationId: string,
    kind: CallKind,
    options?: StartCallOptions,
  ): Promise<ActiveCall>;
  acceptCall(callId: string, options?: AcceptCallOptions): Promise<void>;
  declineCall(callId: string, options?: DeclineCallOptions): Promise<void>;
  endCall(callId: string, summary?: CallEndSummaryPayload): Promise<void>;
  /** Returns an unsubscribe callback. */
  onIncomingCall(listener: (call: ActiveCall) => void): () => void;
  toggleMic(callId: string, enabled: boolean): Promise<void>;
  toggleCamera(callId: string, enabled: boolean): Promise<void>;
  switchCamera(callId: string): Promise<void>;
  toggleSpeaker(callId: string, enabled: boolean): Promise<void>;
  toggleHold(callId: string, onHold: boolean): Promise<void>;
  upgradeToVideo(callId: string): Promise<void>;
  downgradeToVoice(callId: string): Promise<void>;
  startScreenShare(callId: string): Promise<void>;
  stopScreenShare(callId: string): Promise<void>;
  inviteParticipants(callId: string, userIds: string[]): Promise<void>;
  submitFeedback(callId: string, feedback: CallFeedbackInput): Promise<void>;
  getCallHistory(): Promise<CallLog[]>;
}

/**
 * Synchronous check for whether the app currently has a real JWT session
 * and configured backend URLs (used by UI screens to hide demo-only controls).
 */
export function isRealCallBackendActive(): boolean {
  return Boolean(env.apiUrl && env.signalingUrl && callTokenProvider.getCachedAccessToken());
}

async function resolveAdapter(): Promise<CallService> {
  if (!env.apiUrl || !env.signalingUrl) {
    return mockCallAdapter;
  }
  const hasToken = await callTokenProvider.hasRealAccessToken();
  return hasToken ? realCallAdapter : mockCallAdapter;
}

export const callService: CallService = {
  async startCall(conversationId, kind, options) {
    const adapter = await resolveAdapter();
    return adapter.startCall(conversationId, kind, options);
  },
  async acceptCall(callId, options) {
    const adapter = await resolveAdapter();
    return adapter.acceptCall(callId, options);
  },
  async declineCall(callId, options) {
    const adapter = await resolveAdapter();
    return adapter.declineCall(callId, options);
  },
  async endCall(callId, summary) {
    const adapter = await resolveAdapter();
    return adapter.endCall(callId, summary);
  },
  onIncomingCall(listener) {
    const unsubMock = mockCallAdapter.onIncomingCall(listener);
    const unsubReal = realCallAdapter.onIncomingCall(listener);
    return () => {
      unsubMock();
      unsubReal();
    };
  },
  async toggleMic(callId, enabled) {
    const adapter = await resolveAdapter();
    return adapter.toggleMic(callId, enabled);
  },
  async toggleCamera(callId, enabled) {
    const adapter = await resolveAdapter();
    return adapter.toggleCamera(callId, enabled);
  },
  async switchCamera(callId) {
    const adapter = await resolveAdapter();
    return adapter.switchCamera(callId);
  },
  async toggleSpeaker(callId, enabled) {
    const adapter = await resolveAdapter();
    return adapter.toggleSpeaker(callId, enabled);
  },
  async toggleHold(callId, onHold) {
    const adapter = await resolveAdapter();
    return adapter.toggleHold(callId, onHold);
  },
  async upgradeToVideo(callId) {
    const adapter = await resolveAdapter();
    return adapter.upgradeToVideo(callId);
  },
  async downgradeToVoice(callId) {
    const adapter = await resolveAdapter();
    return adapter.downgradeToVoice(callId);
  },
  async startScreenShare(callId) {
    const adapter = await resolveAdapter();
    return adapter.startScreenShare(callId);
  },
  async stopScreenShare(callId) {
    const adapter = await resolveAdapter();
    return adapter.stopScreenShare(callId);
  },
  async inviteParticipants(callId, userIds) {
    const adapter = await resolveAdapter();
    return adapter.inviteParticipants(callId, userIds);
  },
  async submitFeedback(callId, feedback) {
    const adapter = await resolveAdapter();
    return adapter.submitFeedback(callId, feedback);
  },
  async getCallHistory() {
    const adapter = await resolveAdapter();
    return adapter.getCallHistory();
  },
};

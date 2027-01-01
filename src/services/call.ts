import { env } from '@/config/env';
import { mockCallAdapter } from '@/mocks/call-adapter';
import type { CallKind, CallLog } from '@/types';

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

export interface StartCallOptions {
  isGroup?: boolean;
  speakerOn?: boolean;
}

export interface AcceptCallOptions {
  isGroup?: boolean;
  kind?: CallKind;
  conversationId?: string;
  speakerOn?: boolean;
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
  /** Resolves to the live camera facing, or null when none could be opened. */
  switchCamera(callId: string): Promise<'front' | 'back' | null>;
  toggleSpeaker(callId: string, enabled: boolean): Promise<void>;
  toggleHold(callId: string, onHold: boolean): Promise<void>;
  upgradeToVideo(callId: string): Promise<void>;
  downgradeToVoice(callId: string): Promise<void>;
  getCallHistory(): Promise<CallLog[]>;
}

/** True when a real backend API / signaling URL is configured (matches auth & chat). */
export const isApiCallEnabled = Boolean(env.apiUrl || env.signalingUrl);

/**
 * Synchronous check for whether Module 3 runs against the real backend.
 */
export function isRealCallBackendActive(): boolean {
  return isApiCallEnabled;
}

function resolveAdapter(): CallService {
  return isApiCallEnabled ? realCallAdapter : mockCallAdapter;
}

export const callService: CallService = {
  startCall(conversationId, kind, options) {
    return resolveAdapter().startCall(conversationId, kind, options);
  },
  acceptCall(callId, options) {
    return resolveAdapter().acceptCall(callId, options);
  },
  declineCall(callId, options) {
    return resolveAdapter().declineCall(callId, options);
  },
  endCall(callId, summary) {
    return resolveAdapter().endCall(callId, summary);
  },
  onIncomingCall(listener) {
    return resolveAdapter().onIncomingCall(listener);
  },
  toggleMic(callId, enabled) {
    return resolveAdapter().toggleMic(callId, enabled);
  },
  toggleCamera(callId, enabled) {
    return resolveAdapter().toggleCamera(callId, enabled);
  },
  switchCamera(callId) {
    return resolveAdapter().switchCamera(callId);
  },
  toggleSpeaker(callId, enabled) {
    return resolveAdapter().toggleSpeaker(callId, enabled);
  },
  toggleHold(callId, onHold) {
    return resolveAdapter().toggleHold(callId, onHold);
  },
  upgradeToVideo(callId) {
    return resolveAdapter().upgradeToVideo(callId);
  },
  downgradeToVoice(callId) {
    return resolveAdapter().downgradeToVoice(callId);
  },
  getCallHistory() {
    return resolveAdapter().getCallHistory();
  },
};

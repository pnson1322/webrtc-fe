import { mockCallAdapter } from '@/mocks/call-adapter';
import type { CallKind, CallLog } from '@/types';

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

export interface CallService {
  startCall(conversationId: string, kind: CallKind): Promise<ActiveCall>;
  acceptCall(callId: string): Promise<void>;
  declineCall(callId: string): Promise<void>;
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

export const callService: CallService = mockCallAdapter;

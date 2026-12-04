import type { CallKind } from '@/types';

import { notImplemented } from './not-implemented';

export interface ActiveCall {
  callId: string;
  conversationId: string;
  kind: CallKind;
}

export interface CallService {
  startCall(conversationId: string, kind: CallKind): Promise<ActiveCall>;
  acceptCall(callId: string): Promise<void>;
  declineCall(callId: string): Promise<void>;
  endCall(callId: string): Promise<void>;
  /** Returns an unsubscribe callback. */
  onIncomingCall(listener: (call: ActiveCall) => void): () => void;
  toggleMic(callId: string, enabled: boolean): Promise<void>;
  toggleCamera(callId: string, enabled: boolean): Promise<void>;
  switchCamera(callId: string): Promise<void>;
  startScreenShare(callId: string): Promise<void>;
}

export const callService: CallService = {
  async startCall() {
    return notImplemented('callService.startCall');
  },
  async acceptCall() {
    return notImplemented('callService.acceptCall');
  },
  async declineCall() {
    return notImplemented('callService.declineCall');
  },
  async endCall() {
    return notImplemented('callService.endCall');
  },
  onIncomingCall() {
    return notImplemented('callService.onIncomingCall');
  },
  async toggleMic() {
    return notImplemented('callService.toggleMic');
  },
  async toggleCamera() {
    return notImplemented('callService.toggleCamera');
  },
  async switchCamera() {
    return notImplemented('callService.switchCamera');
  },
  async startScreenShare() {
    return notImplemented('callService.startScreenShare');
  },
};

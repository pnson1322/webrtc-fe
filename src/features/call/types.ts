import type { CallKind, User } from '@/types';

export type CallPhase =
  | 'idle'
  | 'outgoing'
  | 'incoming'
  | 'voice'
  | 'video'
  | 'group'
  | 'reconnecting'
  | 'ended';

export type ActiveMediaPhase = 'voice' | 'video' | 'group';

export type OutgoingStatus = 'connecting' | 'ringing';

export type CallBusyAction =
  | 'starting'
  | 'accepting'
  | 'ending'
  | 'camera'
  | 'switching-camera'
  | null;

export interface PermissionDeniedState {
  visible: boolean;
  permission: 'microphone' | 'camera';
  canAskAgain: boolean;
  reason: string;
  context: 'outgoing' | 'incoming' | 'in-call';
}

export interface CallParticipant {
  user: User;
  isSelf?: boolean;
  isSpeaking: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  tileBg: string;
  videoStream?: unknown;
}

export interface CallMetrics {
  resolution: string;
  transport: 'p2p' | 'sfu' | 'relay';
  latencyMs: number;
  packetLossPct: number;
  qualityLabel: string;
}

export interface CallSummary {
  callId: string;
  conversationId: string;
  peerName: string;
  peerAvatarColor: string;
  kind: CallKind;
  isGroup: boolean;
  wasConnected: boolean;
  endReason: string | null;
  durationSec: number;
  resolution: string;
  transport: 'p2p' | 'sfu' | 'relay';
  avgLatencyMs: number;
}

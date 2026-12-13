import type { CallKind, User } from '@/types';

export type CallPhase =
  | 'idle'
  | 'outgoing'
  | 'incoming'
  | 'voice'
  | 'video'
  | 'group'
  | 'reconnecting'
  | 'screen-share'
  | 'ended';

export type ActiveMediaPhase = 'voice' | 'video' | 'group';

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
  durationSec: number;
  resolution: string;
  transport: 'p2p' | 'sfu' | 'relay';
  avgLatencyMs: number;
}

export type CallFeedbackTag = 'Âm thanh rõ' | 'Hình mượt' | 'Bị giật, lag' | 'Tiếng vọng';

export const CALL_FEEDBACK_TAGS: readonly CallFeedbackTag[] = [
  'Âm thanh rõ',
  'Hình mượt',
  'Bị giật, lag',
  'Tiếng vọng',
] as const;

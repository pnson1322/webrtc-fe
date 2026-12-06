import { mockCallLogs, mockConversations, mockUsers } from '@/mocks';
import type { CallService, CallFeedbackInput } from '@/services/call';
import type { CallKind, CallLog } from '@/types';

const LATENCY_MS = 120;

interface MockCallRecord {
  callId: string;
  conversationId: string;
  kind: CallKind;
  isGroup: boolean;
  direction: 'incoming' | 'outgoing';
  startedAt: string;
  micEnabled: boolean;
  cameraEnabled: boolean;
  speakerOn: boolean;
  onHold: boolean;
  screenSharing: boolean;
}

const activeCalls = new Map<string, MockCallRecord>();
const callHistoryStore: CallLog[] = [...mockCallLogs];
const feedbackStore = new Map<string, CallFeedbackInput>();
const incomingListeners = new Set<(call: { callId: string; conversationId: string; kind: CallKind }) => void>();

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

function resolvePeer(conversationId: string, isGroup: boolean): CallLog['peer'] {
  const conversation = mockConversations.find((item) => item.id === conversationId);
  if (conversation && (conversation.type === 'group' || isGroup)) {
    return { groupId: conversation.id, title: conversation.title };
  }
  if (conversation) {
    const other = conversation.members.find((member) => member.id !== 'current-user');
    if (other) return other;
  }
  const matchedUser = mockUsers.find((user) => user.id === conversationId);
  if (matchedUser) return matchedUser;
  return mockUsers[0];
}

export function triggerMockIncomingCall(conversationId: string, kind: CallKind) {
  const call = {
    callId: `mock-in-${Date.now()}`,
    conversationId,
    kind,
  };
  activeCalls.set(call.callId, {
    callId: call.callId,
    conversationId,
    kind,
    isGroup: false,
    direction: 'incoming',
    startedAt: new Date().toISOString(),
    micEnabled: true,
    cameraEnabled: kind === 'video',
    speakerOn: kind === 'video',
    onHold: false,
    screenSharing: false,
  });
  for (const listener of incomingListeners) {
    listener(call);
  }
  return call;
}

export const mockCallAdapter: CallService = {
  async startCall(conversationId, kind) {
    await wait(LATENCY_MS);
    const callId = `mock-call-${Date.now()}`;
    const conversation = mockConversations.find((item) => item.id === conversationId);
    const isGroup = conversation?.type === 'group';
    activeCalls.set(callId, {
      callId,
      conversationId,
      kind,
      isGroup: Boolean(isGroup),
      direction: 'outgoing',
      startedAt: new Date().toISOString(),
      micEnabled: true,
      cameraEnabled: kind === 'video',
      speakerOn: kind === 'video',
      onHold: false,
      screenSharing: false,
    });
    return { callId, conversationId, kind };
  },

  async acceptCall(callId) {
    await wait(LATENCY_MS);
    const record = activeCalls.get(callId);
    if (record) {
      record.startedAt = new Date().toISOString();
    }
  },

  async declineCall(callId) {
    await wait(LATENCY_MS);
    const record = activeCalls.get(callId);
    if (record) {
      callHistoryStore.unshift({
        id: callId,
        peer: resolvePeer(record.conversationId, record.isGroup),
        kind: record.kind,
        isGroup: record.isGroup,
        direction: record.direction,
        status: 'declined',
        startedAt: record.startedAt,
        durationSec: 0,
      });
      activeCalls.delete(callId);
    }
  },

  async endCall(callId, summary) {
    await wait(LATENCY_MS);
    const record = activeCalls.get(callId);
    const durationSec = summary?.durationSec ?? 0;
    const kind = summary?.kind ?? record?.kind ?? 'video';
    const isGroup = summary?.isGroup ?? record?.isGroup ?? false;
    const conversationId = summary?.conversationId ?? record?.conversationId ?? 'lan-anh';

    callHistoryStore.unshift({
      id: callId || `call-${Date.now()}`,
      peer: resolvePeer(conversationId, isGroup),
      kind,
      isGroup,
      direction: record?.direction ?? 'outgoing',
      status: durationSec > 0 ? 'completed' : 'no_answer',
      startedAt: record?.startedAt ?? new Date().toISOString(),
      durationSec,
      quality: summary?.quality ?? {
        resolution: kind === 'video' ? 'HD 720p' : 'Opus',
        transport: isGroup ? 'sfu' : 'p2p',
        avgLatencyMs: 48,
      },
    });
    activeCalls.delete(callId);
  },

  onIncomingCall(listener) {
    incomingListeners.add(listener);
    return () => {
      incomingListeners.delete(listener);
    };
  },

  async toggleMic(callId, enabled) {
    const record = activeCalls.get(callId);
    if (record) record.micEnabled = enabled;
  },

  async toggleCamera(callId, enabled) {
    const record = activeCalls.get(callId);
    if (record) record.cameraEnabled = enabled;
  },

  async switchCamera() {
    await wait(50);
  },

  async toggleSpeaker(callId, enabled) {
    const record = activeCalls.get(callId);
    if (record) record.speakerOn = enabled;
  },

  async toggleHold(callId, onHold) {
    const record = activeCalls.get(callId);
    if (record) record.onHold = onHold;
  },

  async upgradeToVideo(callId) {
    await wait(80);
    const record = activeCalls.get(callId);
    if (record) {
      record.kind = 'video';
      record.cameraEnabled = true;
    }
  },

  async downgradeToVoice(callId) {
    await wait(80);
    const record = activeCalls.get(callId);
    if (record) {
      record.kind = 'voice';
      record.cameraEnabled = false;
    }
  },

  async startScreenShare(callId) {
    await wait(80);
    const record = activeCalls.get(callId);
    if (record) record.screenSharing = true;
  },

  async stopScreenShare(callId) {
    await wait(60);
    const record = activeCalls.get(callId);
    if (record) record.screenSharing = false;
  },

  async inviteParticipants() {
    await wait(LATENCY_MS);
  },

  async submitFeedback(callId, feedback) {
    await wait(LATENCY_MS);
    feedbackStore.set(callId, feedback);
  },

  async getCallHistory() {
    await wait(80);
    return [...callHistoryStore];
  },
};

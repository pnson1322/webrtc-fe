import { create } from 'zustand';

import { useSettingsStore } from '@/features/settings/settings-store';
import {
  currentUser,
  hoangPhuc,
  lanAnh,
  minhKhoa,
  mockCallLogs,
  thuHa,
} from '@/mocks';
import { callService, isRealCallBackendActive } from '@/services/call';
import { callAudioSession } from '@/services/call-audio-session';
import { callNotificationsService } from '@/services/call-notifications';
import { callRingtoneService } from '@/services/call-ringtone';
import {
  liveKitGroupEngine,
  type LiveKitParticipantSnapshot,
} from '@/services/livekit-group-engine';
import { webRtcEngine } from '@/services/webrtc-engine';
import { colors } from '@/theme';
import type { CallKind, CallLog, User } from '@/types';

import type {
  ActiveMediaPhase,
  CallFeedbackTag,
  CallMetrics,
  CallParticipant,
  CallPhase,
  CallSummary,
} from '../types';

const TILE_PALETTE = ['#2A2142', '#3A2A1C', '#3A1F1C', '#1E3245', '#1F332B'] as const;

function tileColorForIndex(index: number) {
  return TILE_PALETTE[index % TILE_PALETTE.length];
}

function buildGroupParticipants(members: User[], selfUser: User): CallParticipant[] {
  const uniqueMembers = [
    ...members.filter((m) => m.id !== selfUser.id),
    selfUser,
  ];
  return uniqueMembers.map((member, index) => ({
    user: member,
    isSelf: member.id === selfUser.id,
    isSpeaking: index === 0,
    micEnabled: true,
    cameraEnabled: true,
    tileBg: tileColorForIndex(index),
  }));
}

function buildDirectParticipants(peer: User, selfUser: User, videoOn: boolean): CallParticipant[] {
  return [
    {
      user: peer,
      isSelf: false,
      isSpeaking: true,
      micEnabled: true,
      cameraEnabled: videoOn,
      tileBg: '#1E3245',
    },
    {
      user: selfUser,
      isSelf: true,
      isSpeaking: false,
      micEnabled: true,
      cameraEnabled: videoOn,
      tileBg: '#2A2142',
    },
  ];
}

function mapLiveKitSnapshotsToParticipants(
  snapshots: LiveKitParticipantSnapshot[],
): CallParticipant[] {
  return snapshots.map((item, index) => ({
    user: {
      id: item.identity,
      username: item.identity,
      displayName: item.name,
      avatarColor: item.isSelf ? colors.lime : colors.sky,
      isOnline: true,
    },
    isSelf: item.isSelf,
    isSpeaking: item.isSpeaking,
    micEnabled: item.micEnabled,
    cameraEnabled: item.cameraEnabled,
    tileBg: tileColorForIndex(index),
    videoStream: item.videoStream,
  }));
}

const DEFAULT_GROUP_MEMBERS: User[] = [minhKhoa, thuHa, hoangPhuc];

interface StartOutgoingInput {
  conversationId?: string;
  peer?: User;
  kind?: CallKind;
  isGroup?: boolean;
  title?: string;
  selfUser?: User;
}

interface SimulateIncomingInput {
  conversationId?: string;
  peer?: User;
  kind?: CallKind;
  selfUser?: User;
}

interface StartGroupInput {
  conversationId?: string;
  title?: string;
  members?: User[];
  selfUser?: User;
}

interface CallStoreState {
  phase: CallPhase;
  previousActivePhase: ActiveMediaPhase;
  callId: string;
  conversationId: string;
  title: string;
  peer: User;
  isGroup: boolean;
  kind: CallKind;
  engineMode: 'web-loopback' | 'signaling' | 'mock';
  participants: CallParticipant[];
  micEnabled: boolean;
  cameraEnabled: boolean;
  remoteMicEnabled: boolean;
  remoteCameraEnabled: boolean;
  isCaller: boolean;
  endReason: string | null;
  speakerOn: boolean;
  isOnHold: boolean;
  cameraFacing: 'front' | 'back';
  isScreenSharing: boolean;
  permissionModalVisible: boolean;
  permissionReason: string;
  reminderNotice: string | null;
  durationSec: number;
  audioLevel: number;
  metrics: CallMetrics;
  reconnectAttempt: number;
  maxReconnectAttempts: number;
  streamVersion: number;
  lastSummary: CallSummary | null;
  feedbackStars: number;
  feedbackTags: CallFeedbackTag[];
  feedbackSubmitted: boolean;
  callHistory: CallLog[];

  ensureSessionForPhase: (phase: Exclude<CallPhase, 'idle'>, selfUser?: User) => void;
  startOutgoingCall: (input?: StartOutgoingInput) => Promise<void>;
  simulateIncomingCall: (input?: SimulateIncomingInput) => void;
  startGroupCall: (input?: StartGroupInput) => Promise<void>;
  connectOutgoingCall: (targetKind?: CallKind) => Promise<void>;
  acceptIncomingCall: (mode: 'video' | 'voice') => Promise<void>;
  declineIncomingCall: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<boolean>;
  switchCamera: () => Promise<void>;
  toggleSpeaker: () => Promise<void>;
  toggleHold: () => Promise<void>;
  upgradeToVideo: () => Promise<boolean>;
  downgradeToVoice: () => Promise<void>;
  switchLayout: (mode: 'group' | '1-1') => void;
  startScreenShare: () => Promise<boolean>;
  stopScreenShare: () => Promise<void>;
  triggerReconnect: () => void;
  completeReconnect: () => Promise<void>;
  advanceReconnectAttempt: () => void;
  endCurrentCall: () => Promise<void>;
  setFeedbackStars: (stars: number) => void;
  toggleFeedbackTag: (tag: CallFeedbackTag) => void;
  submitFeedback: () => Promise<void>;
  tickTimer: () => void;
  applyEngineStats: (stats: {
    resolution: string;
    transport: 'p2p' | 'sfu' | 'relay';
    latencyMs: number;
    packetLossPct: number;
    audioLevel: number;
  }) => void;
  bumpStreamVersion: () => void;
  rotateActiveSpeaker: (userId?: string) => void;
  closePermissionModal: () => void;
  triggerPermissionDeniedDemo: () => void;
  setReminderNotice: (notice: string | null) => void;
  refreshCallHistory: () => Promise<void>;
  receiveIncomingCall: (input: {
    callId: string;
    caller: User;
    kind: CallKind;
    selfUser?: User;
  }) => void;
  receiveIncomingGroupCall: (input: {
    callId: string;
    groupId: string;
    groupName?: string;
    startedBy: User;
    kind: CallKind;
    selfUser?: User;
  }) => void;
  setRemoteMediaState: (audio: boolean, video: boolean) => void;
  promoteToVideoViewFromRemote: () => void;
  markOutgoingAccepted: (callId: string) => ActiveMediaPhase | null;
  syncLiveKitParticipants: (snapshots: LiveKitParticipantSnapshot[]) => void;
  handleRemoteCallEnded: (callId: string, reason: string) => Promise<boolean>;
  handleSessionReplaced: () => Promise<boolean>;
}

const DEFAULT_PEER: User = { ...lanAnh, avatarColor: colors.sky };

export const useCallStore = create<CallStoreState>()((set, get) => ({
  phase: 'idle',
  previousActivePhase: 'video',
  callId: 'mock-call-initial',
  conversationId: 'lan-anh',
  title: DEFAULT_PEER.displayName,
  peer: DEFAULT_PEER,
  isGroup: false,
  kind: 'video',
  engineMode: 'mock',
  participants: buildDirectParticipants(DEFAULT_PEER, currentUser, true),
  micEnabled: true,
  cameraEnabled: false,
  remoteMicEnabled: true,
  remoteCameraEnabled: true,
  isCaller: false,
  endReason: null,
  speakerOn: true,
  isOnHold: false,
  cameraFacing: 'front',
  isScreenSharing: false,
  permissionModalVisible: false,
  permissionReason: '',
  reminderNotice: null,
  durationSec: 127,
  audioLevel: 0.55,
  metrics: {
    resolution: 'HD 720p',
    transport: 'p2p',
    latencyMs: 48,
    packetLossPct: 0,
    qualityLabel: 'Kết nối tốt',
  },
  reconnectAttempt: 2,
  maxReconnectAttempts: 5,
  streamVersion: 0,
  lastSummary: {
    callId: 'mock-call-initial',
    conversationId: 'lan-anh',
    peerName: DEFAULT_PEER.displayName,
    peerAvatarColor: colors.sky,
    kind: 'video',
    isGroup: false,
    durationSec: 768,
    resolution: 'HD 720p',
    transport: 'p2p',
    avgLatencyMs: 48,
  },
  feedbackStars: 4,
  feedbackTags: ['Âm thanh rõ', 'Hình mượt'],
  feedbackSubmitted: false,
  callHistory: [...mockCallLogs],

  ensureSessionForPhase: (phase, selfUser = currentUser) => {
    const state = get();
    if (state.phase === phase) return;
    if (isRealCallBackendActive() && state.phase !== 'idle') return;

    if (phase === 'incoming') {
      const caller: User = { ...thuHa, avatarColor: colors.peach };
      set({
        phase: 'incoming',
        callId: `mock-in-${Date.now()}`,
        conversationId: 'thu-ha',
        title: caller.displayName,
        peer: caller,
        isGroup: false,
        kind: 'video',
        participants: buildDirectParticipants(caller, selfUser, true),
        micEnabled: true,
        cameraEnabled: true,
        speakerOn: true,
        isOnHold: false,
        isScreenSharing: false,
        durationSec: 0,
        reminderNotice: null,
      });
      return;
    }

    if (phase === 'outgoing') {
      set({
        phase: 'outgoing',
        callId: `mock-out-${Date.now()}`,
        conversationId: 'lan-anh',
        title: DEFAULT_PEER.displayName,
        peer: DEFAULT_PEER,
        isGroup: false,
        kind: 'voice',
        participants: buildDirectParticipants(DEFAULT_PEER, selfUser, false),
        micEnabled: true,
        cameraEnabled: false,
        speakerOn: false,
        isOnHold: false,
        isScreenSharing: false,
        durationSec: 0,
        reminderNotice: null,
      });
      return;
    }

    if (phase === 'voice') {
      set({
        phase: 'voice',
        previousActivePhase: 'voice',
        title: state.isGroup ? state.title : DEFAULT_PEER.displayName,
        peer: state.peer ?? DEFAULT_PEER,
        isGroup: false,
        kind: 'voice',
        speakerOn: true,
        cameraEnabled: false,
        isScreenSharing: false,
        durationSec: state.durationSec > 0 ? state.durationSec : 127,
        metrics: { ...state.metrics, transport: 'p2p', qualityLabel: 'Kết nối tốt' },
      });
      return;
    }

    if (phase === 'video') {
      set({
        phase: 'video',
        previousActivePhase: 'video',
        title: DEFAULT_PEER.displayName,
        peer: DEFAULT_PEER,
        isGroup: false,
        kind: 'video',
        cameraEnabled: true,
        speakerOn: true,
        isScreenSharing: false,
        durationSec: state.durationSec > 0 ? state.durationSec : 312,
        metrics: { ...state.metrics, resolution: 'HD 720p', transport: 'p2p' },
      });
      return;
    }

    if (phase === 'group') {
      const members =
        state.isGroup && state.participants.length >= 3
          ? state.participants.map((p) => p.user)
          : DEFAULT_GROUP_MEMBERS;
      set({
        phase: 'group',
        previousActivePhase: 'group',
        conversationId: 'du-an-q4',
        title: 'Nhóm Dự án Q4',
        isGroup: true,
        kind: 'video',
        cameraEnabled: true,
        speakerOn: true,
        isScreenSharing: false,
        participants: buildGroupParticipants(members, selfUser),
        durationSec: state.durationSec > 0 ? state.durationSec : 312,
        metrics: { ...state.metrics, transport: 'sfu', resolution: 'HD 720p' },
      });
      return;
    }

    if (phase === 'reconnecting') {
      set({
        phase: 'reconnecting',
        previousActivePhase:
          state.phase === 'voice' || state.phase === 'video' || state.phase === 'group'
            ? state.phase
            : state.previousActivePhase,
        durationSec: state.durationSec > 0 ? state.durationSec : 314,
        reconnectAttempt: 2,
        metrics: {
          ...state.metrics,
          latencyMs: 640,
          packetLossPct: 18,
          qualityLabel: 'Mạng yếu',
        },
      });
      return;
    }

    if (phase === 'screen-share') {
      set({
        phase: 'screen-share',
        isScreenSharing: true,
        durationSec: state.durationSec > 0 ? state.durationSec : 511,
      });
      return;
    }

    if (phase === 'ended') {
      set({
        phase: 'ended',
        isScreenSharing: false,
        lastSummary: state.lastSummary ?? {
          callId: state.callId,
          conversationId: state.conversationId,
          peerName: state.title || DEFAULT_PEER.displayName,
          peerAvatarColor: state.peer.avatarColor,
          kind: state.kind,
          isGroup: state.isGroup,
          durationSec: 768,
          resolution: 'HD 720p',
          transport: state.isGroup ? 'sfu' : 'p2p',
          avgLatencyMs: 48,
        },
      });
    }
  },

  startOutgoingCall: async (input = {}) => {
    const selfUser = input.selfUser ?? currentUser;
    const peer = input.peer ?? DEFAULT_PEER;
    const isGroup = Boolean(input.isGroup);
    const kind: CallKind = input.kind ?? 'voice';
    const conversationId = input.conversationId ?? (isGroup ? 'du-an-q4' : peer.id);
    const title = input.title ?? (isGroup ? 'Nhóm Dự án Q4' : peer.displayName);

    await webRtcEngine.dispose();
    const useRealBackend = isRealCallBackendActive();
    const active = await callService.startCall(conversationId, kind, { isGroup, speakerOn: true });
    const nextParticipants = isGroup
      ? useRealBackend
        ? mapLiveKitSnapshotsToParticipants(liveKitGroupEngine.getParticipantsSnapshot())
        : buildGroupParticipants(DEFAULT_GROUP_MEMBERS, selfUser)
      : buildDirectParticipants(peer, selfUser, kind === 'video');

    set({
      phase: 'outgoing',
      previousActivePhase: isGroup ? 'group' : kind,
      callId: active.callId,
      conversationId,
      title,
      peer,
      isGroup,
      isCaller: true,
      endReason: null,
      kind,
      participants: nextParticipants,
      micEnabled: true,
      cameraEnabled: kind === 'video',
      remoteMicEnabled: true,
      remoteCameraEnabled: kind === 'video',
      speakerOn: true,
      isOnHold: false,
      isScreenSharing: false,
      durationSec: 0,
      reconnectAttempt: 1,
      feedbackSubmitted: false,
      reminderNotice: null,
      metrics: {
        resolution: kind === 'video' ? 'HD 720p' : 'Opus',
        transport: isGroup ? 'sfu' : 'p2p',
        latencyMs: 48,
        packetLossPct: 0,
        qualityLabel: 'Kết nối tốt',
      },
    });
  },

  simulateIncomingCall: (input = {}) => {
    const selfUser = input.selfUser ?? currentUser;
    const peer = input.peer ?? { ...thuHa, avatarColor: colors.peach };
    const kind = input.kind ?? 'video';
    const conversationId = input.conversationId ?? 'thu-ha';

    set({
      phase: 'incoming',
      previousActivePhase: kind,
      callId: `mock-in-${Date.now()}`,
      conversationId,
      title: peer.displayName,
      peer,
      isGroup: false,
      kind,
      participants: buildDirectParticipants(peer, selfUser, kind === 'video'),
      micEnabled: true,
      cameraEnabled: kind === 'video',
      speakerOn: true,
      isOnHold: false,
      isScreenSharing: false,
      durationSec: 0,
      reminderNotice: null,
      feedbackSubmitted: false,
    });
  },

  startGroupCall: async (input = {}) => {
    const selfUser = input.selfUser ?? currentUser;
    const members = input.members ?? DEFAULT_GROUP_MEMBERS;
    const conversationId = input.conversationId ?? 'du-an-q4';
    const title = input.title ?? 'Nhóm Dự án Q4';
    const settings = useSettingsStore.getState().settings;

    await webRtcEngine.dispose();
    const active = await callService.startCall(conversationId, 'video', {
      isGroup: true,
      speakerOn: true,
    });
    webRtcEngine.setTransportKind('sfu');
    const useRealBackend = isRealCallBackendActive();
    const mediaResult = useRealBackend
      ? ({ ok: true, mode: 'signaling' } as const)
      : await webRtcEngine.startSession('video', settings, get().cameraFacing);

    set({
      phase: 'group',
      previousActivePhase: 'group',
      callId: active.callId,
      conversationId,
      title,
      peer: members[0] ?? DEFAULT_PEER,
      isGroup: true,
      isCaller: true,
      endReason: null,
      kind: 'video',
      engineMode: mediaResult.ok ? mediaResult.mode : 'mock',
      participants: useRealBackend
        ? mapLiveKitSnapshotsToParticipants(liveKitGroupEngine.getParticipantsSnapshot())
        : buildGroupParticipants(members, selfUser),
      micEnabled: true,
      cameraEnabled: true,
      speakerOn: true,
      isOnHold: false,
      isScreenSharing: false,
      durationSec: 0,
      streamVersion: get().streamVersion + 1,
      metrics: {
        resolution: 'HD 720p',
        transport: 'sfu',
        latencyMs: 46,
        packetLossPct: 0,
        qualityLabel: 'Kết nối tốt',
      },
    });
  },

  connectOutgoingCall: async (targetKind) => {
    callRingtoneService.stop();
    const state = get();
    const effectiveKind = targetKind ?? (state.cameraEnabled ? 'video' : state.kind);
    const settings = useSettingsStore.getState().settings;

    webRtcEngine.setTransportKind(state.isGroup ? 'sfu' : 'p2p');
    const mediaResult = await webRtcEngine.startSession(
      effectiveKind,
      settings,
      state.cameraFacing,
    );

    if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
      set({
        permissionModalVisible: true,
        permissionReason: mediaResult.message,
      });
      return;
    }

    await webRtcEngine.setMicEnabled(state.micEnabled);
    const nextPhase: ActiveMediaPhase = state.isGroup
      ? 'group'
      : effectiveKind === 'video'
        ? 'video'
        : 'voice';

    set({
      phase: nextPhase,
      previousActivePhase: nextPhase,
      kind: effectiveKind,
      cameraEnabled: effectiveKind === 'video',
      speakerOn: effectiveKind === 'video' ? true : state.speakerOn,
      engineMode: mediaResult.ok ? mediaResult.mode : 'mock',
      durationSec: 1,
      streamVersion: get().streamVersion + 1,
    });
  },

  acceptIncomingCall: async (mode) => {
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();

    const state = get();
    const settings = useSettingsStore.getState().settings;
    const useRealBackend = isRealCallBackendActive();

    await callService.acceptCall(state.callId, {
      isGroup: state.isGroup,
      kind: mode,
      conversationId: state.conversationId,
      speakerOn: true,
    });

    webRtcEngine.setTransportKind(state.isGroup ? 'sfu' : 'p2p');
    const mediaResult = useRealBackend
      ? ({ ok: true, mode: 'signaling' } as const)
      : await webRtcEngine.startSession(mode, settings, state.cameraFacing);

    if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
      set({
        permissionModalVisible: true,
        permissionReason: mediaResult.message,
      });
      return;
    }

    const nextPhase: ActiveMediaPhase = state.isGroup ? 'group' : mode;
    set({
      phase: nextPhase,
      previousActivePhase: nextPhase,
      kind: mode,
      cameraEnabled: mode === 'video',
      speakerOn: true,
      micEnabled: true,
      participants:
        state.isGroup && useRealBackend
          ? mapLiveKitSnapshotsToParticipants(liveKitGroupEngine.getParticipantsSnapshot())
          : state.participants,
      engineMode: mediaResult.ok ? mediaResult.mode : 'mock',
      durationSec: 1,
      streamVersion: get().streamVersion + 1,
    });
  },

  declineIncomingCall: async () => {
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();
    const state = get();
    await callService.declineCall(state.callId, { isGroup: state.isGroup });
    await webRtcEngine.dispose();
    const history = await callService.getCallHistory();
    set({
      phase: 'ended',
      callHistory: history,
      lastSummary: {
        callId: state.callId,
        conversationId: state.conversationId,
        peerName: state.title,
        peerAvatarColor: state.peer.avatarColor,
        kind: state.kind,
        isGroup: state.isGroup,
        durationSec: 0,
        resolution: state.metrics.resolution,
        transport: state.metrics.transport,
        avgLatencyMs: state.metrics.latencyMs,
      },
    });
  },

  toggleMic: async () => {
    const next = !get().micEnabled;
    await webRtcEngine.setMicEnabled(next);
    await callService.toggleMic(get().callId, next);
    set((state) => ({
      micEnabled: next,
      participants: state.participants.map((p) =>
        p.isSelf ? { ...p, micEnabled: next } : p,
      ),
    }));
  },

  toggleCamera: async () => {
    const state = get();
    const next = !state.cameraEnabled;
    const settings = useSettingsStore.getState().settings;

    const res = await webRtcEngine.setCameraEnabled(next, settings, state.cameraFacing);
    if (!res.ok && res.reason === 'permission-denied') {
      set({
        permissionModalVisible: true,
        permissionReason: res.message,
      });
      return false;
    }

    await callService.toggleCamera(state.callId, next);
    set((prev) => ({
      cameraEnabled: next,
      kind: next ? 'video' : prev.kind,
      streamVersion: prev.streamVersion + 1,
      participants: prev.participants.map((p) =>
        p.isSelf ? { ...p, cameraEnabled: next } : p,
      ),
    }));
    return true;
  },

  switchCamera: async () => {
    const state = get();
    const nextFacing = state.cameraFacing === 'front' ? 'back' : 'front';
    const settings = useSettingsStore.getState().settings;
    await webRtcEngine.switchCamera(settings, nextFacing);
    await callService.switchCamera(state.callId);
    set({ cameraFacing: nextFacing, streamVersion: get().streamVersion + 1 });
  },

  toggleSpeaker: async () => {
    const next = !get().speakerOn;
    await callService.toggleSpeaker(get().callId, next);
    set({ speakerOn: next });
  },

  toggleHold: async () => {
    const next = !get().isOnHold;
    await webRtcEngine.setHold(next);
    await callService.toggleHold(get().callId, next);
    set({ isOnHold: next, audioLevel: next ? 0 : get().audioLevel });
  },

  upgradeToVideo: async () => {
    const state = get();
    const settings = useSettingsStore.getState().settings;
    const res = await webRtcEngine.setCameraEnabled(true, settings, state.cameraFacing);
    if (!res.ok && res.reason === 'permission-denied') {
      set({
        permissionModalVisible: true,
        permissionReason: res.message,
      });
      return false;
    }
    await callService.upgradeToVideo(state.callId);
    await callService.toggleSpeaker(state.callId, true);
    set({
      phase: state.isGroup ? 'group' : 'video',
      previousActivePhase: state.isGroup ? 'group' : 'video',
      kind: 'video',
      cameraEnabled: true,
      speakerOn: true,
      streamVersion: state.streamVersion + 1,
    });
    return true;
  },

  downgradeToVoice: async () => {
    const state = get();
    const settings = useSettingsStore.getState().settings;
    await webRtcEngine.setCameraEnabled(false, settings, state.cameraFacing);
    if (state.isScreenSharing) {
      await webRtcEngine.stopScreenShare();
      await callService.stopScreenShare(state.callId);
    }
    await callService.downgradeToVoice(state.callId);
    set({
      phase: 'voice',
      previousActivePhase: 'voice',
      kind: 'voice',
      isGroup: false,
      cameraEnabled: false,
      isScreenSharing: false,
      metrics: { ...state.metrics, transport: 'p2p', qualityLabel: 'Kết nối tốt', packetLossPct: 0 },
      streamVersion: state.streamVersion + 1,
    });
  },

  switchLayout: (mode) => {
    const state = get();
    if (mode === 'group') {
      const hasGroupMembers = state.participants.length >= 3;
      const participants = hasGroupMembers
        ? state.participants
        : buildGroupParticipants(DEFAULT_GROUP_MEMBERS, currentUser);
      webRtcEngine.setTransportKind('sfu');
      set({
        phase: 'group',
        previousActivePhase: 'group',
        isGroup: true,
        title: state.isGroup ? state.title : 'Nhóm Dự án Q4',
        participants,
        metrics: { ...state.metrics, transport: 'sfu' },
      });
      return;
    }
    webRtcEngine.setTransportKind('p2p');
    set({
      phase: 'video',
      previousActivePhase: 'video',
      isGroup: false,
      title: state.peer.displayName,
      metrics: { ...state.metrics, transport: 'p2p' },
    });
  },

  startScreenShare: async () => {
    const state = get();
    const ok = await webRtcEngine.startScreenShare(() => {
      const current = get();
      if (current.isScreenSharing) {
        set({
          isScreenSharing: false,
          phase: current.previousActivePhase,
          streamVersion: current.streamVersion + 1,
        });
      }
    });
    if (!ok) return false;
    await callService.startScreenShare(state.callId);
    const activePhase: ActiveMediaPhase =
      state.phase === 'group' || state.isGroup ? 'group' : 'video';
    set({
      phase: 'screen-share',
      previousActivePhase: activePhase,
      isScreenSharing: true,
      streamVersion: state.streamVersion + 1,
    });
    return true;
  },

  stopScreenShare: async () => {
    const state = get();
    await webRtcEngine.stopScreenShare();
    await callService.stopScreenShare(state.callId);
    set({
      phase: state.previousActivePhase === 'voice' ? 'video' : state.previousActivePhase,
      isScreenSharing: false,
      streamVersion: state.streamVersion + 1,
    });
  },

  triggerReconnect: () => {
    const state = get();
    const prev: ActiveMediaPhase =
      state.phase === 'voice' || state.phase === 'video' || state.phase === 'group'
        ? state.phase
        : state.previousActivePhase;
    set({
      phase: 'reconnecting',
      previousActivePhase: prev,
      reconnectAttempt: 1,
      metrics: {
        ...state.metrics,
        latencyMs: 640,
        packetLossPct: 18,
        qualityLabel: 'Mạng yếu',
      },
    });
  },

  completeReconnect: async () => {
    const state = get();
    await webRtcEngine.restartIce();
    set({
      phase: state.previousActivePhase,
      reconnectAttempt: 1,
      metrics: {
        ...state.metrics,
        latencyMs: 48,
        packetLossPct: 0,
        qualityLabel: 'Kết nối tốt',
      },
    });
  },

  advanceReconnectAttempt: () => {
    const state = get();
    if (state.phase !== 'reconnecting') return;
    if (state.reconnectAttempt < state.maxReconnectAttempts) {
      set({
        reconnectAttempt: state.reconnectAttempt + 1,
        metrics: {
          ...state.metrics,
          latencyMs: Math.max(220, state.metrics.latencyMs - 90),
          packetLossPct: Math.max(4, state.metrics.packetLossPct - 3),
        },
      });
    } else {
      void get().completeReconnect();
    }
  },

  endCurrentCall: async () => {
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();
    const state = get();
    const summary: CallSummary = {
      callId: state.callId,
      conversationId: state.conversationId,
      peerName: state.title || state.peer.displayName,
      peerAvatarColor: state.peer.avatarColor,
      kind: state.kind,
      isGroup: state.isGroup,
      durationSec: state.durationSec,
      resolution: state.metrics.resolution,
      transport: state.metrics.transport,
      avgLatencyMs: state.metrics.latencyMs,
    };

    await webRtcEngine.dispose();
    await callService.endCall(state.callId, {
      conversationId: state.conversationId,
      kind: state.kind,
      isGroup: state.isGroup,
      durationSec: state.durationSec,
      quality: {
        resolution: state.metrics.resolution,
        transport: state.metrics.transport,
        avgLatencyMs: state.metrics.latencyMs,
      },
    });
    const history = await callService.getCallHistory();

    set({
      phase: 'ended',
      isScreenSharing: false,
      isOnHold: false,
      lastSummary: summary,
      callHistory: history,
      feedbackStars: 4,
      feedbackTags: ['Âm thanh rõ', 'Hình mượt'],
      feedbackSubmitted: false,
    });
  },

  setFeedbackStars: (stars) => {
    set({ feedbackStars: stars });
  },

  toggleFeedbackTag: (tag) => {
    set((state) => {
      const exists = state.feedbackTags.includes(tag);
      return {
        feedbackTags: exists
          ? state.feedbackTags.filter((t) => t !== tag)
          : [...state.feedbackTags, tag],
      };
    });
  },

  submitFeedback: async () => {
    const state = get();
    await callService.submitFeedback(state.lastSummary?.callId ?? state.callId, {
      stars: state.feedbackStars,
      tags: state.feedbackTags,
    });
    set({ feedbackSubmitted: true });
  },

  tickTimer: () => {
    const state = get();
    if (
      state.phase === 'voice' ||
      state.phase === 'video' ||
      state.phase === 'group' ||
      state.phase === 'screen-share' ||
      state.phase === 'reconnecting'
    ) {
      set({ durationSec: state.durationSec + 1 });
    }
  },

  applyEngineStats: (stats) => {
    const state = get();
    if (state.phase === 'reconnecting') {
      set({ audioLevel: state.isOnHold ? 0 : stats.audioLevel });
      return;
    }
    set({
      audioLevel: state.isOnHold ? 0 : stats.audioLevel,
      metrics: {
        resolution: stats.resolution,
        transport: stats.transport,
        latencyMs: stats.latencyMs,
        packetLossPct: stats.packetLossPct,
        qualityLabel: stats.packetLossPct > 8 ? 'Mạng yếu' : 'Kết nối tốt',
      },
    });
  },

  bumpStreamVersion: () => {
    set((state) => ({ streamVersion: state.streamVersion + 1 }));
  },

  rotateActiveSpeaker: (userId) => {
    set((state) => {
      if (state.participants.length === 0) return state;
      if (userId) {
        return {
          participants: state.participants.map((p) => ({
            ...p,
            isSpeaking: p.user.id === userId,
          })),
        };
      }
      const currentIdx = state.participants.findIndex((p) => p.isSpeaking);
      const nextIdx = (currentIdx + 1) % state.participants.length;
      return {
        participants: state.participants.map((p, index) => ({
          ...p,
          isSpeaking: index === nextIdx,
        })),
      };
    });
  },

  closePermissionModal: () => {
    set({ permissionModalVisible: false });
  },

  triggerPermissionDeniedDemo: () => {
    set({
      permissionModalVisible: true,
      permissionReason: 'Ứng dụng chưa được cấp quyền truy cập camera để bật video.',
    });
  },

  setReminderNotice: (notice) => {
    set({ reminderNotice: notice });
  },

  refreshCallHistory: async () => {
    const history = await callService.getCallHistory();
    set({ callHistory: history });
  },

  receiveIncomingCall: ({ callId, caller, kind, selfUser = currentUser }) => {
    set({
      phase: 'incoming',
      previousActivePhase: kind,
      callId,
      conversationId: caller.id,
      title: caller.displayName,
      peer: caller,
      isGroup: false,
      isCaller: false,
      endReason: null,
      kind,
      participants: buildDirectParticipants(caller, selfUser, kind === 'video'),
      micEnabled: true,
      cameraEnabled: kind === 'video',
      remoteMicEnabled: true,
      remoteCameraEnabled: kind === 'video',
      speakerOn: true,
      isOnHold: false,
      isScreenSharing: false,
      durationSec: 0,
      reminderNotice: null,
      feedbackSubmitted: false,
    });
  },

  receiveIncomingGroupCall: ({
    callId,
    groupId,
    groupName,
    startedBy,
    kind,
    selfUser = currentUser,
  }) => {
    const displayTitle = groupName || startedBy.displayName;
    set({
      phase: 'incoming',
      previousActivePhase: 'group',
      callId,
      conversationId: groupId,
      title: displayTitle,
      peer: startedBy,
      isGroup: true,
      isCaller: false,
      endReason: null,
      kind,
      participants: buildGroupParticipants([startedBy], selfUser),
      micEnabled: true,
      cameraEnabled: kind === 'video',
      remoteMicEnabled: true,
      remoteCameraEnabled: kind === 'video',
      speakerOn: true,
      isOnHold: false,
      isScreenSharing: false,
      durationSec: 0,
      reminderNotice: null,
      feedbackSubmitted: false,
    });
  },

  setRemoteMediaState: (audio, video) => {
    set((state) => ({
      remoteMicEnabled: audio,
      remoteCameraEnabled: video,
      participants: state.participants.map((p) =>
        p.isSelf ? p : { ...p, micEnabled: audio, cameraEnabled: video },
      ),
    }));
  },

  promoteToVideoViewFromRemote: () => {
    const state = get();
    if (state.isGroup || state.phase !== 'voice') return;
    void callService.toggleSpeaker(state.callId, true);
    set({
      phase: 'video',
      previousActivePhase: 'video',
      kind: 'video',
      speakerOn: true,
      streamVersion: state.streamVersion + 1,
    });
  },

  markOutgoingAccepted: (callId) => {
    const state = get();
    if (state.phase !== 'outgoing' || state.callId !== callId) {
      return null;
    }
    callRingtoneService.stop();
    const nextPhase: ActiveMediaPhase = state.isGroup
      ? 'group'
      : state.kind === 'video'
        ? 'video'
        : 'voice';
    set({
      phase: nextPhase,
      previousActivePhase: nextPhase,
      engineMode: 'signaling',
      durationSec: 1,
      streamVersion: state.streamVersion + 1,
    });
    return nextPhase;
  },

  syncLiveKitParticipants: (snapshots) => {
    set((state) => ({
      participants: mapLiveKitSnapshotsToParticipants(snapshots),
      streamVersion: state.streamVersion + 1,
    }));
  },

  handleRemoteCallEnded: async (callId, reason) => {
    const state = get();
    if (state.phase === 'idle' || state.phase === 'ended') {
      return false;
    }
    if (state.callId && state.callId !== callId) {
      return false;
    }

    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();

    const summary: CallSummary = {
      callId: state.callId,
      conversationId: state.conversationId,
      peerName: state.title || state.peer.displayName,
      peerAvatarColor: state.peer.avatarColor,
      kind: state.kind,
      isGroup: state.isGroup,
      durationSec: state.durationSec,
      resolution: state.metrics.resolution,
      transport: state.metrics.transport,
      avgLatencyMs: state.metrics.latencyMs,
    };

    await webRtcEngine.dispose();
    if (state.isGroup) {
      await liveKitGroupEngine.disconnect();
    }
    await callAudioSession.stopCallAudioSession();
    const history = await callService.getCallHistory().catch(() => state.callHistory);

    set({
      phase: 'ended',
      endReason: reason,
      isScreenSharing: false,
      isOnHold: false,
      lastSummary: summary,
      callHistory: history,
      feedbackSubmitted: false,
    });
    return true;
  },

  handleSessionReplaced: async () => {
    const state = get();
    // Per backend rules, session:replaced only affects 1:1 calls, not LiveKit group calls.
    if (state.isGroup || state.phase === 'idle' || state.phase === 'ended') {
      return false;
    }
    return get().handleRemoteCallEnded(state.callId, 'session_replaced');
  },
}));

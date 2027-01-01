import { router } from 'expo-router';
import { create } from 'zustand';

import { useSettingsStore } from '@/features/settings/settings-store';
import {
  currentUser,
  hoangPhuc,
  lanAnh,
  mockCallLogs,
  minhKhoa,
  thuHa,
} from '@/mocks';
import { callService, isApiCallEnabled } from '@/services/call';
import { callAudioSession } from '@/services/call-audio-session';
import { callNotificationsService } from '@/services/call-notifications';
import { clearActiveIncomingCall, markCallIdEnded } from '@/services/call-push-state';
import { callRingtoneService } from '@/services/call-ringtone';
import { CallSocketError } from '@/services/calls-socket';
import {
  liveKitGroupEngine,
  type LiveKitParticipantSnapshot,
} from '@/services/livekit-group-engine';
import { MediaPermissionError, webRtcEngine } from '@/services/webrtc-engine';
import { colors } from '@/theme';
import type { CallKind, CallLog, User } from '@/types';

import type {
  ActiveMediaPhase,
  CallBusyAction,
  CallMetrics,
  CallParticipant,
  CallPhase,
  CallSummary,
  OutgoingStatus,
  PermissionDeniedState,
} from '../types';

const TILE_PALETTE = ['#2A2142', '#3A2A1C', '#3A1F1C', '#1E3245', '#1F332B'] as const;

function tileColorForIndex(index: number) {
  return TILE_PALETTE[index % TILE_PALETTE.length];
}

function buildGroupParticipants(members: User[], selfUser: User): CallParticipant[] {
  const uniqueMembers = [...members.filter((m) => m.id !== selfUser.id), selfUser];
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
      isSpeaking: false,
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
      username: '',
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

const EMPTY_PEER: User = {
  id: '',
  username: '',
  displayName: 'Người dùng',
  avatarColor: colors.sky,
  isOnline: false,
};

const EMPTY_PERMISSION_STATE: PermissionDeniedState = {
  visible: false,
  permission: 'camera',
  canAskAgain: true,
  reason: '',
  context: 'in-call',
};

const DEFAULT_METRICS: CallMetrics = {
  resolution: 'Opus',
  transport: 'p2p',
  latencyMs: 0,
  packetLossPct: 0,
  qualityLabel: 'Đang kết nối',
};

let sessionSeq = 0;

function isLivePhase(phase: CallPhase): boolean {
  return phase !== 'idle' && phase !== 'ended';
}

function resolveEndReasonCode(error: unknown): string {
  if (error instanceof CallSocketError) {
    return error.code;
  }
  return 'internal_error';
}

function isMediaPermissionError(error: unknown): error is MediaPermissionError {
  return error instanceof MediaPermissionError;
}

interface StartOutgoingInput {
  conversationId?: string;
  peer?: User;
  kind?: CallKind;
  isGroup?: boolean;
  title?: string;
  selfUser?: User;
}

interface StartGroupInput {
  conversationId?: string;
  title?: string;
  kind?: CallKind;
  members?: User[];
  selfUser?: User;
}

interface CallStoreState {
  phase: CallPhase;
  previousActivePhase: ActiveMediaPhase;
  outgoingStatus: OutgoingStatus;
  isConnectingGroup: boolean;
  busyAction: CallBusyAction;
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
  permissionState: PermissionDeniedState;
  reminderNotice: string | null;
  connectedAtMs: number | null;
  durationSec: number;
  audioLevel: number;
  metrics: CallMetrics;
  reconnectAttempt: number;
  maxReconnectAttempts: number;
  streamVersion: number;
  lastSummary: CallSummary | null;
  callHistory: CallLog[];

  ensureSessionForPhase: (phase: Exclude<CallPhase, 'idle'>, selfUser?: User) => void;
  startOutgoingCall: (input?: StartOutgoingInput) => Promise<void>;
  startGroupCall: (input?: StartGroupInput) => Promise<void>;
  connectOutgoingCall: (targetKind?: CallKind) => Promise<void>;
  acceptIncomingCall: (mode: 'video' | 'voice') => Promise<void>;
  declineIncomingCall: () => Promise<void>;
  silenceIncomingGroupRing: () => void;
  cancelOutgoingCall: () => Promise<void>;
  resetToIdle: () => void;
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<boolean>;
  switchCamera: () => Promise<void>;
  toggleSpeaker: () => Promise<void>;
  toggleHold: () => Promise<void>;
  upgradeToVideo: () => Promise<boolean>;
  downgradeToVoice: () => Promise<void>;
  triggerReconnect: () => void;
  completeReconnect: () => Promise<void>;
  advanceReconnectAttempt: () => void;
  endCurrentCall: (overrideReason?: string) => Promise<void>;
  syncDurationFromClock: () => void;
  applyEngineStats: (stats: {
    resolution: string;
    transport: 'p2p' | 'sfu' | 'relay';
    latencyMs: number;
    packetLossPct: number;
    audioLevel: number;
  }) => void;
  bumpStreamVersion: () => void;
  closePermissionModal: () => void;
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

const DEMO_PEER: User = { ...lanAnh, avatarColor: colors.sky };

export const useCallStore = create<CallStoreState>()((set, get) => ({
  phase: 'idle',
  previousActivePhase: 'video',
  outgoingStatus: 'connecting',
  isConnectingGroup: false,
  busyAction: null,
  callId: '',
  conversationId: '',
  title: '',
  peer: EMPTY_PEER,
  isGroup: false,
  kind: 'voice',
  engineMode: isApiCallEnabled ? 'signaling' : 'mock',
  participants: [],
  micEnabled: true,
  cameraEnabled: false,
  remoteMicEnabled: true,
  remoteCameraEnabled: false,
  isCaller: false,
  endReason: null,
  speakerOn: true,
  isOnHold: false,
  cameraFacing: 'front',
  permissionState: EMPTY_PERMISSION_STATE,
  reminderNotice: null,
  connectedAtMs: null,
  durationSec: 0,
  audioLevel: 0,
  metrics: DEFAULT_METRICS,
  reconnectAttempt: 1,
  maxReconnectAttempts: 5,
  streamVersion: 0,
  lastSummary: null,
  callHistory: isApiCallEnabled ? [] : [...mockCallLogs],

  ensureSessionForPhase: (phase, selfUser = currentUser) => {
    // Never inject fake demo data when connected to a real backend.
    if (isApiCallEnabled) return;

    const state = get();
    if (state.phase === phase) return;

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
        connectedAtMs: null,
        durationSec: 0,
        reminderNotice: null,
      });
      return;
    }

    if (phase === 'outgoing') {
      set({
        phase: 'outgoing',
        outgoingStatus: 'ringing',
        callId: `mock-out-${Date.now()}`,
        conversationId: 'lan-anh',
        title: DEMO_PEER.displayName,
        peer: DEMO_PEER,
        isGroup: false,
        kind: 'voice',
        participants: buildDirectParticipants(DEMO_PEER, selfUser, false),
        micEnabled: true,
        cameraEnabled: false,
        speakerOn: false,
        isOnHold: false,
        connectedAtMs: null,
        durationSec: 0,
        reminderNotice: null,
      });
      return;
    }

    if (phase === 'voice') {
      set({
        phase: 'voice',
        previousActivePhase: 'voice',
        title: state.title || DEMO_PEER.displayName,
        peer: state.peer.id ? state.peer : DEMO_PEER,
        isGroup: false,
        kind: 'voice',
        speakerOn: true,
        cameraEnabled: false,
        connectedAtMs: state.connectedAtMs ?? Date.now(),
        metrics: { ...state.metrics, transport: 'p2p', qualityLabel: 'Kết nối tốt' },
      });
      return;
    }

    if (phase === 'video') {
      set({
        phase: 'video',
        previousActivePhase: 'video',
        title: state.title || DEMO_PEER.displayName,
        peer: state.peer.id ? state.peer : DEMO_PEER,
        isGroup: false,
        kind: 'video',
        cameraEnabled: true,
        speakerOn: true,
        connectedAtMs: state.connectedAtMs ?? Date.now(),
        metrics: { ...state.metrics, resolution: 'HD 720p', transport: 'p2p' },
      });
      return;
    }

    if (phase === 'group') {
      set({
        phase: 'group',
        previousActivePhase: 'group',
        conversationId: 'du-an-q4',
        title: 'Nhóm Dự án Q4',
        isGroup: true,
        kind: 'video',
        cameraEnabled: true,
        speakerOn: true,
        participants: buildGroupParticipants(DEFAULT_GROUP_MEMBERS, selfUser),
        connectedAtMs: state.connectedAtMs ?? Date.now(),
        metrics: { ...state.metrics, transport: 'sfu', resolution: 'HD 720p' },
      });
      return;
    }

    if (phase === 'reconnecting') {
      set({
        phase: 'reconnecting',
        reconnectAttempt: 2,
        metrics: {
          ...state.metrics,
          latencyMs: 640,
          packetLossPct: 18,
          qualityLabel: 'Mạng yếu',
        },
      });
    }
  },

  startOutgoingCall: async (input = {}) => {
    const current = get();
    const selfUser = input.selfUser ?? currentUser;
    const isGroup = Boolean(input.isGroup);
    const kind: CallKind = input.kind ?? 'voice';
    const peer = input.peer ?? (isApiCallEnabled ? EMPTY_PEER : DEMO_PEER);
    const conversationId = input.conversationId ?? peer.id;
    const title = input.title ?? peer.displayName;

    // Prevent starting a second call while one is already live.
    if (isLivePhase(current.phase)) {
      return;
    }

    const mySeq = ++sessionSeq;
    const nextParticipants = isGroup
      ? isApiCallEnabled
        ? []
        : buildGroupParticipants(DEFAULT_GROUP_MEMBERS, selfUser)
      : buildDirectParticipants(peer, selfUser, kind === 'video');

    // Update UI immediately so navigation to /call/outgoing has zero lag.
    set({
      phase: 'outgoing',
      previousActivePhase: isGroup ? 'group' : kind,
      outgoingStatus: 'connecting',
      isConnectingGroup: isGroup,
      busyAction: 'starting',
      callId: '',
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
      cameraFacing: 'front',
      remoteMicEnabled: true,
      remoteCameraEnabled: kind === 'video',
      speakerOn: kind === 'video' || isGroup,
      isOnHold: false,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      reconnectAttempt: 1,
      reminderNotice: null,
      permissionState: EMPTY_PERMISSION_STATE,
      lastSummary: null,
      metrics: {
        resolution: kind === 'video' ? 'HD 720p' : 'Opus',
        transport: isGroup ? 'sfu' : 'p2p',
        latencyMs: 0,
        packetLossPct: 0,
        qualityLabel: 'Đang kết nối',
      },
    });

    void (async () => {
      try {
        const active = await callService.startCall(conversationId, kind, {
          isGroup,
          speakerOn: kind === 'video' || isGroup,
        });
        if (mySeq !== sessionSeq) return;

        set({
          callId: active.callId,
          outgoingStatus: 'ringing',
          busyAction: null,
          isConnectingGroup: false,
          engineMode: isApiCallEnabled ? 'signaling' : 'mock',
        });
      } catch (error) {
        if (mySeq !== sessionSeq) return;

        if (isMediaPermissionError(error)) {
          set({
            busyAction: null,
            outgoingStatus: 'connecting',
            permissionState: {
              visible: true,
              permission: error.deniedPermission,
              canAskAgain: error.canAskAgain,
              reason: error.message,
              context: 'outgoing',
            },
          });
          return;
        }

        const reason = resolveEndReasonCode(error);
        const state = get();
        const summary: CallSummary = {
          callId: state.callId,
          conversationId: state.conversationId,
          peerName: state.title || state.peer.displayName,
          peerAvatarColor: state.peer.avatarColor,
          kind: state.kind,
          isGroup: state.isGroup,
          wasConnected: false,
          endReason: reason,
          durationSec: 0,
          resolution: state.metrics.resolution,
          transport: state.metrics.transport,
          avgLatencyMs: 0,
        };

        set({
          phase: 'ended',
          busyAction: null,
          isConnectingGroup: false,
          endReason: reason,
          lastSummary: summary,
          connectedAtMs: null,
          durationSec: 0,
        });
        router.replace('/call/ended');
      }
    })();
  },

  startGroupCall: async (input = {}) => {
    const current = get();
    const selfUser = input.selfUser ?? currentUser;
    const kind: CallKind = input.kind ?? 'video';
    const members = input.members ?? (isApiCallEnabled ? [] : DEFAULT_GROUP_MEMBERS);
    const conversationId = input.conversationId ?? '';
    const title = input.title ?? 'Cuộc gọi nhóm';

    // If the user is already in this group call, keep it alive instead of re-entering.
    if (isLivePhase(current.phase)) {
      return;
    }

    const mySeq = ++sessionSeq;

    // Switch immediately to the group screen with a connecting indicator.
    set({
      phase: 'group',
      previousActivePhase: 'group',
      isConnectingGroup: true,
      busyAction: 'starting',
      callId: '',
      conversationId,
      title,
      peer: members[0] ?? EMPTY_PEER,
      isGroup: true,
      isCaller: true,
      endReason: null,
      kind,
      participants: isApiCallEnabled ? [] : buildGroupParticipants(members, selfUser),
      micEnabled: true,
      cameraEnabled: kind === 'video',
      cameraFacing: 'front',
      speakerOn: true,
      isOnHold: false,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      permissionState: EMPTY_PERMISSION_STATE,
      lastSummary: null,
      metrics: {
        resolution: kind === 'video' ? 'HD 720p' : 'Opus',
        transport: 'sfu',
        latencyMs: 0,
        packetLossPct: 0,
        qualityLabel: 'Đang kết nối',
      },
    });

    void (async () => {
      try {
        const active = await callService.startCall(conversationId, kind, {
          isGroup: true,
          speakerOn: true,
        });
        if (mySeq !== sessionSeq) return;

        webRtcEngine.setTransportKind('sfu');
        if (!isApiCallEnabled) {
          const settings = useSettingsStore.getState().settings;
          await webRtcEngine.startSession(kind, settings, get().cameraFacing);
        }

        const liveParticipants = isApiCallEnabled
          ? mapLiveKitSnapshotsToParticipants(liveKitGroupEngine.getParticipantsSnapshot())
          : buildGroupParticipants(members, selfUser);

        set({
          callId: active.callId,
          isConnectingGroup: false,
          busyAction: null,
          engineMode: isApiCallEnabled ? 'signaling' : 'mock',
          participants: liveParticipants,
          connectedAtMs: Date.now(),
          durationSec: 0,
          streamVersion: get().streamVersion + 1,
          metrics: {
            resolution: kind === 'video' ? 'HD 720p' : 'Opus',
            transport: 'sfu',
            latencyMs: 0,
            packetLossPct: 0,
            qualityLabel: 'Kết nối tốt',
          },
        });
      } catch (error) {
        if (mySeq !== sessionSeq) return;

        if (isMediaPermissionError(error)) {
          set({
            busyAction: null,
            isConnectingGroup: false,
            permissionState: {
              visible: true,
              permission: error.deniedPermission,
              canAskAgain: error.canAskAgain,
              reason: error.message,
              context: 'in-call',
            },
          });
          return;
        }

        const reason = resolveEndReasonCode(error);
        const state = get();
        const summary: CallSummary = {
          callId: state.callId,
          conversationId: state.conversationId,
          peerName: state.title,
          peerAvatarColor: colors.mint,
          kind: state.kind,
          isGroup: true,
          wasConnected: false,
          endReason: reason,
          durationSec: 0,
          resolution: state.metrics.resolution,
          transport: 'sfu',
          avgLatencyMs: 0,
        };

        set({
          phase: 'ended',
          busyAction: null,
          isConnectingGroup: false,
          endReason: reason,
          lastSummary: summary,
          connectedAtMs: null,
          durationSec: 0,
        });
        router.replace('/call/ended');
      }
    })();
  },

  connectOutgoingCall: async (targetKind) => {
    if (isApiCallEnabled) return;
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
        permissionState: {
          visible: true,
          permission: mediaResult.deniedPermission ?? 'camera',
          canAskAgain: mediaResult.canAskAgain ?? true,
          reason: mediaResult.message,
          context: 'outgoing',
        },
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
      connectedAtMs: Date.now(),
      durationSec: 0,
      streamVersion: get().streamVersion + 1,
    });
  },

  acceptIncomingCall: async (mode) => {
    const state = get();
    if (state.busyAction === 'accepting' || state.busyAction === 'ending') return;

    const mySeq = sessionSeq;
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification(state.callId);
    void clearActiveIncomingCall(state.callId);
    set({ busyAction: 'accepting', permissionState: EMPTY_PERMISSION_STATE });

    try {
      await callService.acceptCall(state.callId, {
        isGroup: state.isGroup,
        kind: mode,
        conversationId: state.conversationId,
        speakerOn: true,
      });

      if (mySeq !== sessionSeq) return;

      webRtcEngine.setTransportKind(state.isGroup ? 'sfu' : 'p2p');
      if (!isApiCallEnabled) {
        const settings = useSettingsStore.getState().settings;
        const mediaResult = await webRtcEngine.startSession(mode, settings, state.cameraFacing);
        if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
          set({
            busyAction: null,
            permissionState: {
              visible: true,
              permission: mediaResult.deniedPermission ?? 'camera',
              canAskAgain: mediaResult.canAskAgain ?? true,
              reason: mediaResult.message,
              context: 'incoming',
            },
          });
          return;
        }
      }

      const nextPhase: ActiveMediaPhase = state.isGroup ? 'group' : mode;
      set({
        phase: nextPhase,
        previousActivePhase: nextPhase,
        busyAction: null,
        kind: mode,
        cameraEnabled: mode === 'video',
        speakerOn: true,
        micEnabled: true,
        participants:
          state.isGroup && isApiCallEnabled
            ? mapLiveKitSnapshotsToParticipants(liveKitGroupEngine.getParticipantsSnapshot())
            : state.participants,
        engineMode: isApiCallEnabled ? 'signaling' : 'mock',
        connectedAtMs: Date.now(),
        durationSec: 0,
        streamVersion: get().streamVersion + 1,
        metrics: {
          resolution: mode === 'video' ? 'HD 720p' : 'Opus',
          transport: state.isGroup ? 'sfu' : 'p2p',
          latencyMs: 0,
          packetLossPct: 0,
          qualityLabel: 'Kết nối tốt',
        },
      });
    } catch (error) {
      if (mySeq !== sessionSeq) return;

      if (isMediaPermissionError(error)) {
        set({
          busyAction: null,
          permissionState: {
            visible: true,
            permission: error.deniedPermission,
            canAskAgain: error.canAskAgain,
            reason: error.message,
            context: 'incoming',
          },
        });
        return;
      }

      const reason = resolveEndReasonCode(error);
      set({
        phase: 'ended',
        busyAction: null,
        endReason: reason,
        connectedAtMs: null,
        durationSec: 0,
        lastSummary: {
          callId: state.callId,
          conversationId: state.conversationId,
          peerName: state.title || state.peer.displayName,
          peerAvatarColor: state.peer.avatarColor,
          kind: mode,
          isGroup: state.isGroup,
          wasConnected: false,
          endReason: reason,
          durationSec: 0,
          resolution: state.metrics.resolution,
          transport: state.isGroup ? 'sfu' : 'p2p',
          avgLatencyMs: 0,
        },
      });
      router.replace('/call/ended');
    }
  },

  declineIncomingCall: async () => {
    const state = get();
    if (state.busyAction === 'ending') return;

    sessionSeq += 1;
    set({ busyAction: 'ending' });
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification(state.callId);
    void markCallIdEnded(state.callId);
    void clearActiveIncomingCall(state.callId);

    await callService.declineCall(state.callId, { isGroup: state.isGroup }).catch(() => {});
    await webRtcEngine.dispose();

    set({
      phase: 'idle',
      busyAction: null,
      callId: '',
      endReason: null,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      permissionState: EMPTY_PERMISSION_STATE,
    });
  },

  silenceIncomingGroupRing: () => {
    const state = get();
    if (!state.isGroup || state.phase !== 'incoming') return;
    sessionSeq += 1;
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification(state.callId);
    void clearActiveIncomingCall(state.callId);
    set({
      phase: 'idle',
      busyAction: null,
      callId: '',
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      permissionState: EMPTY_PERMISSION_STATE,
    });
  },

  cancelOutgoingCall: async () => {
    const state = get();
    if (state.busyAction === 'ending') return;

    sessionSeq += 1;
    set({ busyAction: 'ending' });
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();

    await webRtcEngine.dispose();
    await callService
      .endCall(state.callId, {
        conversationId: state.conversationId,
        kind: state.kind,
        isGroup: state.isGroup,
        durationSec: 0,
      })
      .catch(() => {});

    set({
      phase: 'idle',
      outgoingStatus: 'connecting',
      isConnectingGroup: false,
      busyAction: null,
      callId: '',
      endReason: null,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      permissionState: EMPTY_PERMISSION_STATE,
    });
  },

  resetToIdle: () => {
    set({
      phase: 'idle',
      outgoingStatus: 'connecting',
      isConnectingGroup: false,
      busyAction: null,
      callId: '',
      endReason: null,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      permissionState: EMPTY_PERMISSION_STATE,
      reminderNotice: null,
    });
  },

  toggleMic: async () => {
    const state = get();
    const next = !state.micEnabled;
    set((prev) => ({
      micEnabled: next,
      participants: prev.participants.map((p) => (p.isSelf ? { ...p, micEnabled: next } : p)),
    }));
    if (state.isGroup && isApiCallEnabled) {
      await liveKitGroupEngine.setMicEnabled(next).catch(() => {});
    } else {
      await webRtcEngine.setMicEnabled(next);
      await callService.toggleMic(state.callId, next).catch(() => {});
    }
  },

  toggleCamera: async () => {
    const state = get();
    if (state.busyAction === 'camera') return state.cameraEnabled;

    const next = !state.cameraEnabled;
    set({ busyAction: 'camera' });
    try {
      if (state.isGroup && isApiCallEnabled) {
        await callService.toggleCamera(state.callId, next);
        set((prev) => ({
          busyAction: null,
          cameraEnabled: next,
          kind: next ? 'video' : prev.kind,
          streamVersion: prev.streamVersion + 1,
          participants: prev.participants.map((p) =>
            p.isSelf ? { ...p, cameraEnabled: next } : p,
          ),
        }));
        return true;
      }

      const settings = useSettingsStore.getState().settings;
      const res = await webRtcEngine.setCameraEnabled(next, settings, state.cameraFacing);
      if (!res.ok && res.reason === 'permission-denied') {
        set({
          busyAction: null,
          permissionState: {
            visible: true,
            permission: 'camera',
            canAskAgain: res.canAskAgain ?? true,
            reason: res.message,
            context: state.phase === 'outgoing' ? 'outgoing' : 'in-call',
          },
        });
        return false;
      }
      if (!res.ok) {
        set({ busyAction: null });
        return false;
      }

      await callService.toggleCamera(state.callId, next).catch(() => {});
      set((prev) => ({
        busyAction: null,
        cameraEnabled: next,
        kind: next ? 'video' : prev.kind,
        streamVersion: prev.streamVersion + 1,
        participants: prev.participants.map((p) =>
          p.isSelf ? { ...p, cameraEnabled: next } : p,
        ),
      }));
      return true;
    } catch (error) {
      if (isMediaPermissionError(error)) {
        set({
          busyAction: null,
          permissionState: {
            visible: true,
            permission: 'camera',
            canAskAgain: error.canAskAgain,
            reason: error.message,
            context: state.phase === 'outgoing' ? 'outgoing' : 'in-call',
          },
        });
        return false;
      }
      set({ busyAction: null });
      return false;
    }
  },

  switchCamera: async () => {
    const state = get();
    if (!state.cameraEnabled || state.busyAction === 'switching-camera') return;

    const nextFacing = state.cameraFacing === 'front' ? 'back' : 'front';
    const mySeq = sessionSeq;
    set({ busyAction: 'switching-camera' });
    const settings = useSettingsStore.getState().settings;
    const isLiveKit = state.isGroup && isApiCallEnabled;
    const facing = await (
      isLiveKit
        ? callService.switchCamera(state.callId)
        : webRtcEngine.switchCamera(settings, nextFacing)
    ).catch(() => null);
    if (mySeq !== sessionSeq) return;

    if (facing) {
      set((prev) => ({
        busyAction: null,
        cameraFacing: facing,
        streamVersion: prev.streamVersion + 1,
      }));
      return;
    }

    // Neither camera could be reopened: show it as off here and on the peer's screen.
    set((prev) => ({
      busyAction: null,
      cameraEnabled: false,
      streamVersion: prev.streamVersion + 1,
      participants: prev.participants.map((p) => (p.isSelf ? { ...p, cameraEnabled: false } : p)),
    }));
    if (!isLiveKit) await callService.toggleCamera(state.callId, false).catch(() => {});
  },

  toggleSpeaker: async () => {
    const state = get();
    const next = !state.speakerOn;
    set({ speakerOn: next });
    await callService.toggleSpeaker(state.callId, next).catch(() => {});
  },

  toggleHold: async () => {
    const state = get();
    const next = !state.isOnHold;
    set({ isOnHold: next, audioLevel: next ? 0 : state.audioLevel });
    if (state.isGroup && isApiCallEnabled) {
      await liveKitGroupEngine.setHold(next).catch(() => {});
    } else {
      await webRtcEngine.setHold(next);
      await callService.toggleHold(state.callId, next).catch(() => {});
    }
  },

  upgradeToVideo: async () => {
    const state = get();
    if (state.busyAction === 'camera') return false;

    set({ busyAction: 'camera' });
    const settings = useSettingsStore.getState().settings;
    const res = await webRtcEngine.setCameraEnabled(true, settings, state.cameraFacing);
    if (!res.ok && res.reason === 'permission-denied') {
      set({
        busyAction: null,
        permissionState: {
          visible: true,
          permission: 'camera',
          canAskAgain: res.canAskAgain ?? true,
          reason: res.message,
          context: 'in-call',
        },
      });
      return false;
    }
    if (!res.ok) {
      set({ busyAction: null });
      return false;
    }

    await callService.upgradeToVideo(state.callId).catch(() => {});
    await callService.toggleSpeaker(state.callId, true).catch(() => {});
    set((prev) => ({
      busyAction: null,
      phase: prev.isGroup ? 'group' : 'video',
      previousActivePhase: prev.isGroup ? 'group' : 'video',
      kind: 'video',
      cameraEnabled: true,
      speakerOn: true,
      streamVersion: prev.streamVersion + 1,
    }));
    return true;
  },

  downgradeToVoice: async () => {
    const state = get();
    await callService.downgradeToVoice(state.callId).catch(() => {});
    if (state.isGroup) {
      set((prev) => ({
        kind: 'voice',
        cameraEnabled: false,
        streamVersion: prev.streamVersion + 1,
        participants: prev.participants.map((p) =>
          p.isSelf ? { ...p, cameraEnabled: false } : p,
        ),
      }));
      return;
    }

    await webRtcEngine.stopVideoCapture();
    set((prev) => ({
      phase: prev.phase === 'reconnecting' ? 'reconnecting' : 'voice',
      previousActivePhase: 'voice',
      kind: 'voice',
      cameraEnabled: false,
      metrics: { ...prev.metrics, resolution: 'Opus', transport: 'p2p' },
      streamVersion: prev.streamVersion + 1,
    }));
  },

  triggerReconnect: () => {
    const state = get();
    if (state.phase === 'reconnecting' || state.phase === 'idle' || state.phase === 'ended') {
      return;
    }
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
        qualityLabel: 'Đang kết nối lại',
      },
    });
  },

  completeReconnect: async () => {
    const state = get();
    if (state.phase !== 'reconnecting') return;
    if (!state.isGroup) {
      await webRtcEngine.restartIce();
    }
    set({
      phase: state.previousActivePhase,
      reconnectAttempt: 1,
      metrics: {
        ...state.metrics,
        latencyMs: state.metrics.latencyMs > 300 ? 0 : state.metrics.latencyMs,
        packetLossPct: 0,
        qualityLabel: 'Kết nối tốt',
      },
    });
  },

  advanceReconnectAttempt: () => {
    const state = get();
    if (state.phase !== 'reconnecting') return;
    if (state.reconnectAttempt < state.maxReconnectAttempts) {
      set({ reconnectAttempt: state.reconnectAttempt + 1 });
    }
  },

  endCurrentCall: async (overrideReason = 'hangup') => {
    const state = get();
    if (state.busyAction === 'ending') return;

    sessionSeq += 1;
    set({ busyAction: 'ending' });
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification(state.callId);
    void markCallIdEnded(state.callId);
    void clearActiveIncomingCall(state.callId);

    const wasConnected = state.connectedAtMs !== null;
    const durationSec = wasConnected
      ? Math.max(0, Math.floor((Date.now() - state.connectedAtMs!) / 1000))
      : 0;

    const summary: CallSummary = {
      callId: state.callId,
      conversationId: state.conversationId,
      peerName: state.title || state.peer.displayName,
      peerAvatarColor: state.peer.avatarColor,
      kind: state.kind,
      isGroup: state.isGroup,
      wasConnected,
      endReason: overrideReason,
      durationSec,
      resolution: state.metrics.resolution,
      transport: state.metrics.transport,
      avgLatencyMs: state.metrics.latencyMs,
    };

    await callService
      .endCall(state.callId, {
        conversationId: state.conversationId,
        kind: state.kind,
        isGroup: state.isGroup,
        durationSec,
        quality: {
          resolution: state.metrics.resolution,
          transport: state.metrics.transport,
          avgLatencyMs: state.metrics.latencyMs,
        },
      })
      .catch(() => {});

    await webRtcEngine.dispose();
    if (state.isGroup) {
      await liveKitGroupEngine.disconnect();
    }
    await callAudioSession.stopCallAudioSession();
    const history = await callService.getCallHistory().catch(() => state.callHistory);

    set({
      phase: 'ended',
      outgoingStatus: 'connecting',
      isConnectingGroup: false,
      busyAction: null,
      endReason: overrideReason,
      isOnHold: false,
      connectedAtMs: null,
      durationSec,
      audioLevel: 0,
      lastSummary: summary,
      callHistory: history,
      permissionState: EMPTY_PERMISSION_STATE,
    });
  },

  syncDurationFromClock: () => {
    const state = get();
    if (state.connectedAtMs === null) return;
    if (
      state.phase !== 'voice' &&
      state.phase !== 'video' &&
      state.phase !== 'group' &&
      state.phase !== 'reconnecting'
    ) {
      return;
    }
    const nextSec = Math.max(0, Math.floor((Date.now() - state.connectedAtMs) / 1000));
    if (nextSec !== state.durationSec) {
      set({ durationSec: nextSec });
    }
  },

  applyEngineStats: (stats) => {
    const state = get();
    const nextAudio = state.isOnHold ? 0 : stats.audioLevel;
    const nextQuality = stats.packetLossPct > 8 ? 'Mạng yếu' : 'Kết nối tốt';

    if (state.phase === 'reconnecting') {
      if (Math.abs(state.audioLevel - nextAudio) > 0.04) {
        set({ audioLevel: nextAudio });
      }
      return;
    }

    const metricsChanged =
      state.metrics.resolution !== stats.resolution ||
      state.metrics.transport !== stats.transport ||
      Math.abs(state.metrics.latencyMs - stats.latencyMs) >= 4 ||
      state.metrics.packetLossPct !== stats.packetLossPct ||
      state.metrics.qualityLabel !== nextQuality;

    const audioChanged =
      state.phase === 'voice' && Math.abs(state.audioLevel - nextAudio) > 0.03;

    if (!metricsChanged && !audioChanged) return;

    set({
      audioLevel: nextAudio,
      metrics: metricsChanged
        ? {
            resolution: stats.resolution,
            transport: stats.transport,
            latencyMs: stats.latencyMs,
            packetLossPct: stats.packetLossPct,
            qualityLabel: nextQuality,
          }
        : state.metrics,
    });
  },

  bumpStreamVersion: () => {
    set((state) => ({ streamVersion: state.streamVersion + 1 }));
  },

  closePermissionModal: () => {
    set({ permissionState: EMPTY_PERMISSION_STATE });
  },

  setReminderNotice: (notice) => {
    set({ reminderNotice: notice });
  },

  refreshCallHistory: async () => {
    const history = await callService.getCallHistory();
    set({ callHistory: history });
  },

  receiveIncomingCall: ({ callId, caller, kind, selfUser = currentUser }) => {
    sessionSeq += 1;
    set({
      phase: 'incoming',
      previousActivePhase: kind,
      outgoingStatus: 'connecting',
      isConnectingGroup: false,
      busyAction: null,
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
      cameraFacing: 'front',
      remoteMicEnabled: true,
      remoteCameraEnabled: kind === 'video',
      speakerOn: true,
      isOnHold: false,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      reminderNotice: null,
      permissionState: EMPTY_PERMISSION_STATE,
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
    sessionSeq += 1;
    const displayTitle = groupName || startedBy.displayName;
    set({
      phase: 'incoming',
      previousActivePhase: 'group',
      outgoingStatus: 'connecting',
      isConnectingGroup: false,
      busyAction: null,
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
      cameraFacing: 'front',
      remoteMicEnabled: true,
      remoteCameraEnabled: kind === 'video',
      speakerOn: true,
      isOnHold: false,
      connectedAtMs: null,
      durationSec: 0,
      audioLevel: 0,
      reminderNotice: null,
      permissionState: EMPTY_PERMISSION_STATE,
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
    void callService.toggleSpeaker(state.callId, true).catch(() => {});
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
      outgoingStatus: 'ringing',
      busyAction: null,
      engineMode: 'signaling',
      connectedAtMs: Date.now(),
      durationSec: 0,
      streamVersion: state.streamVersion + 1,
      metrics: {
        ...state.metrics,
        qualityLabel: 'Kết nối tốt',
      },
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
    if (callId && state.callId && state.callId !== callId) {
      return false;
    }

    sessionSeq += 1;
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification(callId || state.callId);
    void markCallIdEnded(callId || state.callId);
    void clearActiveIncomingCall(callId || state.callId);

    const wasConnected = state.connectedAtMs !== null;
    const durationSec = wasConnected
      ? Math.max(0, Math.floor((Date.now() - state.connectedAtMs!) / 1000))
      : 0;

    const summary: CallSummary = {
      callId: state.callId,
      conversationId: state.conversationId,
      peerName: state.title || state.peer.displayName,
      peerAvatarColor: state.peer.avatarColor,
      kind: state.kind,
      isGroup: state.isGroup,
      wasConnected,
      endReason: reason,
      durationSec,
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
      outgoingStatus: 'connecting',
      isConnectingGroup: false,
      busyAction: null,
      endReason: reason,
      isOnHold: false,
      connectedAtMs: null,
      durationSec,
      audioLevel: 0,
      lastSummary: summary,
      callHistory: history,
      permissionState: EMPTY_PERMISSION_STATE,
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

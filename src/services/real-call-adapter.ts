import AsyncStorage from '@react-native-async-storage/async-storage';

import { useSettingsStore } from '@/features/settings/settings-store';
import type { CallKind, CallLog } from '@/types';

import type {
  ActiveCall,
  CallEndSummaryPayload,
  CallFeedbackInput,
  CallService,
} from './call';
import { callsApi, fromBackendCallType, toBackendCallType } from './calls-api';
import { CallSocketError, callsSocketClient } from './calls-socket';
import { liveKitGroupEngine } from './livekit-group-engine';
import type { IceServerEntry } from './webrtc-config';
import { webRtcEngine } from './webrtc-engine';

const FEEDBACK_STORAGE_KEY = 'webrtc.call_feedback_v1';

interface RealCallContext {
  callId: string;
  conversationId: string;
  kind: CallKind;
  isGroup: boolean;
  isCaller: boolean;
  hasBeenAccepted: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  iceServers: IceServerEntry[];
  unsubscribers: (() => void)[];
}

let activeContext: RealCallContext | null = null;

function clearActiveContext(): void {
  if (!activeContext) return;
  for (const unsub of activeContext.unsubscribers) {
    unsub();
  }
  activeContext = null;
}

function attachP2pSignalingListeners(ctx: RealCallContext): void {
  const signaling = {
    sendOffer: (callId: string, sdp: string) => callsSocketClient.sendOffer(callId, sdp),
    sendAnswer: (callId: string, sdp: string) => callsSocketClient.sendAnswer(callId, sdp),
    sendIceCandidate: (callId: string, candidate: Parameters<typeof callsSocketClient.sendIceCandidate>[1]) =>
      callsSocketClient.sendIceCandidate(callId, candidate),
  };

  if (ctx.isCaller) {
    const unsubAccepted = callsSocketClient.onCallAccepted((event) => {
      if (event.callId !== ctx.callId) return;
      ctx.hasBeenAccepted = true;
      webRtcEngine.startP2pPeerConnection({
        callId: ctx.callId,
        isCaller: true,
        iceServers: ctx.iceServers,
        signaling,
      });
      void webRtcEngine.createAndSendOffer();
    });

    const unsubAnswer = callsSocketClient.onAnswer((event) => {
      if (event.callId !== ctx.callId) return;
      void webRtcEngine.handleRemoteAnswer(event.callId, event.sdp);
    });

    const unsubResumed = callsSocketClient.onCallResumed((event) => {
      if (event.callId !== ctx.callId) return;
      // Only the caller restarts ICE after a resume to prevent glare.
      void webRtcEngine.createAndSendOffer({ iceRestart: true });
    });

    ctx.unsubscribers.push(unsubAccepted, unsubAnswer, unsubResumed);
  } else {
    const unsubOffer = callsSocketClient.onOffer((event) => {
      if (event.callId !== ctx.callId) return;
      void webRtcEngine.handleRemoteOffer(event.callId, event.sdp);
    });

    ctx.unsubscribers.push(unsubOffer);
  }

  const unsubIce = callsSocketClient.onIceCandidate((event) => {
    if (event.callId !== ctx.callId) return;
    void webRtcEngine.addRemoteIceCandidate(event.callId, event.candidate);
  });

  ctx.unsubscribers.push(unsubIce);
}

export const realCallAdapter: CallService = {
  async startCall(conversationId, kind, options): Promise<ActiveCall> {
    clearActiveContext();
    await webRtcEngine.dispose();
    await liveKitGroupEngine.disconnect();

    if (!callsSocketClient.isConnected()) {
      await callsSocketClient.connect();
    }

    const isGroup = Boolean(options?.isGroup);
    if (isGroup) {
      let creds;
      try {
        creds = await callsSocketClient.startGroupCall(
          conversationId,
          toBackendCallType(kind),
        );
      } catch (error) {
        if (error instanceof CallSocketError && error.code === 'call_in_progress') {
          creds = await callsSocketClient.joinGroupCall(conversationId);
        } else {
          throw error;
        }
      }

      await liveKitGroupEngine.connect(creds.url, creds.token, kind);
      activeContext = {
        callId: creds.callId,
        conversationId,
        kind,
        isGroup: true,
        isCaller: true,
        hasBeenAccepted: true,
        micEnabled: true,
        cameraEnabled: kind === 'video',
        iceServers: [],
        unsubscribers: [],
      };
      return { callId: creds.callId, conversationId, kind };
    }

    // 1:1 P2P caller sequence: fetch ICE servers -> acquire local media -> emit call:invite
    const settings = useSettingsStore.getState().settings;
    const iceServers = await callsApi.getIceServers();
    const mediaResult = await webRtcEngine.prepareLocalMedia(kind, settings, 'front');
    if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
      throw new Error(mediaResult.message);
    }

    const { callId } = await callsSocketClient.invite(conversationId, toBackendCallType(kind));
    const ctx: RealCallContext = {
      callId,
      conversationId,
      kind,
      isGroup: false,
      isCaller: true,
      hasBeenAccepted: false,
      micEnabled: true,
      cameraEnabled: kind === 'video',
      iceServers,
      unsubscribers: [],
    };
    activeContext = ctx;
    attachP2pSignalingListeners(ctx);

    return { callId, conversationId, kind };
  },

  async acceptCall(callId, options): Promise<void> {
    const isGroup = Boolean(options?.isGroup);
    const kind: CallKind = options?.kind ?? 'video';
    const conversationId = options?.conversationId ?? '';

    if (isGroup) {
      clearActiveContext();
      await webRtcEngine.dispose();
      const creds = await callsSocketClient.joinGroupCall(conversationId);
      await liveKitGroupEngine.connect(creds.url, creds.token, kind);
      activeContext = {
        callId: creds.callId,
        conversationId,
        kind,
        isGroup: true,
        isCaller: false,
        hasBeenAccepted: true,
        micEnabled: true,
        cameraEnabled: kind === 'video',
        iceServers: [],
        unsubscribers: [],
      };
      return;
    }

    // 1:1 P2P callee sequence: fetch ICE servers -> open media -> create RTCPeerConnection -> call:accept
    clearActiveContext();
    const settings = useSettingsStore.getState().settings;
    const iceServers = await callsApi.getIceServers();
    const mediaResult = await webRtcEngine.prepareLocalMedia(kind, settings, 'front');
    if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
      throw new Error(mediaResult.message);
    }

    const ctx: RealCallContext = {
      callId,
      conversationId,
      kind,
      isGroup: false,
      isCaller: false,
      hasBeenAccepted: true,
      micEnabled: true,
      cameraEnabled: kind === 'video',
      iceServers,
      unsubscribers: [],
    };
    activeContext = ctx;
    attachP2pSignalingListeners(ctx);

    webRtcEngine.startP2pPeerConnection({
      callId,
      isCaller: false,
      iceServers,
      signaling: {
        sendOffer: (id, sdp) => callsSocketClient.sendOffer(id, sdp),
        sendAnswer: (id, sdp) => callsSocketClient.sendAnswer(id, sdp),
        sendIceCandidate: (id, candidate) => callsSocketClient.sendIceCandidate(id, candidate),
      },
    });

    await callsSocketClient.accept(callId);
    if (kind === 'voice') {
      await callsSocketClient.sendMediaState(callId, true, false).catch(() => {});
    }
  },

  async declineCall(callId, options): Promise<void> {
    const isGroup = Boolean(options?.isGroup);
    clearActiveContext();
    await webRtcEngine.dispose();

    // Per backend rules, declining a group-call:started only silences locally; nothing is sent.
    if (!isGroup && callId) {
      await callsSocketClient.reject(callId).catch(() => {});
    }
  },

  async endCall(callId, summary?: CallEndSummaryPayload): Promise<void> {
    const ctx = activeContext;
    const isGroup = Boolean(summary?.isGroup ?? ctx?.isGroup);
    const preferCancel = Boolean(
      ctx && !ctx.isGroup && ctx.isCaller && !ctx.hasBeenAccepted,
    );

    clearActiveContext();
    await webRtcEngine.dispose();

    if (isGroup) {
      // Leaving a LiveKit group call only disconnects from LiveKit.
      await liveKitGroupEngine.disconnect();
      return;
    }

    if (callId && callsSocketClient.isConnected()) {
      if (preferCancel) {
        try {
          await callsSocketClient.cancel(callId);
        } catch (error) {
          if (error instanceof CallSocketError && error.code === 'invalid_state') {
            await callsSocketClient.hangup(callId).catch(() => {});
          }
        }
      } else {
        try {
          await callsSocketClient.hangup(callId);
        } catch (error) {
          if (error instanceof CallSocketError && error.code === 'invalid_state') {
            await callsSocketClient.cancel(callId).catch(() => {});
          }
        }
      }
    }
  },

  onIncomingCall(listener) {
    return callsSocketClient.onIncomingCall((event) => {
      listener({
        callId: event.callId,
        conversationId: event.caller.id,
        kind: fromBackendCallType(event.type),
      });
    });
  },

  async toggleMic(callId, enabled): Promise<void> {
    if (activeContext?.isGroup) {
      activeContext.micEnabled = enabled;
      await liveKitGroupEngine.setMicEnabled(enabled);
      return;
    }

    if (activeContext) {
      activeContext.micEnabled = enabled;
      await callsSocketClient
        .sendMediaState(callId, enabled, activeContext.cameraEnabled)
        .catch(() => {});
    }
  },

  async toggleCamera(callId, enabled): Promise<void> {
    if (activeContext?.isGroup) {
      activeContext.cameraEnabled = enabled;
      await liveKitGroupEngine.setCameraEnabled(enabled);
      return;
    }

    if (activeContext) {
      activeContext.cameraEnabled = enabled;
      await callsSocketClient
        .sendMediaState(callId, activeContext.micEnabled, enabled)
        .catch(() => {});
    }
  },

  async switchCamera(): Promise<void> {
    if (activeContext?.isGroup) {
      await liveKitGroupEngine.switchCamera();
    }
  },

  async toggleSpeaker(): Promise<void> {
    // Speaker routing is handled locally by the OS audio session.
  },

  async toggleHold(callId, onHold): Promise<void> {
    if (activeContext?.isGroup) {
      await liveKitGroupEngine.setHold(onHold);
      return;
    }

    if (activeContext) {
      const audio = onHold ? false : activeContext.micEnabled;
      const video = onHold ? false : activeContext.cameraEnabled;
      await callsSocketClient.sendMediaState(callId, audio, video).catch(() => {});
    }
  },

  async upgradeToVideo(callId): Promise<void> {
    if (activeContext?.isGroup) {
      activeContext.kind = 'video';
      activeContext.cameraEnabled = true;
      await liveKitGroupEngine.setCameraEnabled(true);
      return;
    }

    if (activeContext) {
      activeContext.kind = 'video';
      activeContext.cameraEnabled = true;
      await callsSocketClient
        .sendMediaState(callId, activeContext.micEnabled, true)
        .catch(() => {});
    }
  },

  async downgradeToVoice(callId): Promise<void> {
    if (activeContext?.isGroup) {
      activeContext.kind = 'voice';
      activeContext.cameraEnabled = false;
      await liveKitGroupEngine.setCameraEnabled(false);
      return;
    }

    if (activeContext) {
      activeContext.kind = 'voice';
      activeContext.cameraEnabled = false;
      await callsSocketClient
        .sendMediaState(callId, activeContext.micEnabled, false)
        .catch(() => {});
    }
  },

  async startScreenShare(): Promise<void> {
    if (activeContext?.isGroup) {
      throw new Error('Screen sharing is not supported in LiveKit group calls.');
    }
  },

  async stopScreenShare(): Promise<void> {
    // Handled locally by webRtcEngine.stopScreenShare() via track replacement.
  },

  async inviteParticipants(): Promise<void> {
    // Backend group calls only operate on saved groups (groupId).
  },

  async submitFeedback(callId, feedback: CallFeedbackInput): Promise<void> {
    // Backend has no call feedback endpoint yet; persist feedback locally.
    try {
      const raw = await AsyncStorage.getItem(FEEDBACK_STORAGE_KEY);
      const parsed: Record<string, CallFeedbackInput> = raw ? JSON.parse(raw) : {};
      parsed[callId] = feedback;
      await AsyncStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(parsed));
    } catch {
      // Non-blocking local persistence.
    }
  },

  async getCallHistory(): Promise<CallLog[]> {
    return callsApi.getCallHistory();
  },
};

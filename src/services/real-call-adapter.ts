import { useSettingsStore } from '@/features/settings/settings-store';
import type { CallKind, CallLog } from '@/types';

import type {
  ActiveCall,
  CallEndSummaryPayload,
  CallService,
} from './call';
import { callAudioSession } from './call-audio-session';
import { callNotificationsService } from './call-notifications';
import { callRingtoneService } from './call-ringtone';
import { callTokenProvider } from './call-token-provider';
import { callsApi, fromBackendCallType, toBackendCallType } from './calls-api';
import { CallSocketError, callsSocketClient } from './calls-socket';
import { liveKitGroupEngine } from './livekit-group-engine';
import type { IceServerEntry } from './webrtc-config';
import { MediaPermissionError, webRtcEngine } from './webrtc-engine';

interface RealCallContext {
  callId: string;
  conversationId: string;
  kind: CallKind;
  isGroup: boolean;
  isCaller: boolean;
  isAccepted: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  iceServers: IceServerEntry[];
  unsubscribers: (() => void)[];
}

let activeContext: RealCallContext | null = null;
let callAttemptSeq = 0;

function clearActiveContext(): void {
  if (!activeContext) return;
  for (const unsub of activeContext.unsubscribers) {
    unsub();
  }
  activeContext = null;
}

async function cleanupFailedAttempt(): Promise<void> {
  clearActiveContext();
  await webRtcEngine.dispose();
  await liveKitGroupEngine.disconnect();
  await callAudioSession.stopCallAudioSession();
}

function attachP2pSignalingListeners(ctx: RealCallContext): void {
  const signaling = {
    sendOffer: (callId: string, sdp: string) => callsSocketClient.sendOffer(callId, sdp),
    sendAnswer: (callId: string, sdp: string) => callsSocketClient.sendAnswer(callId, sdp),
    sendIceCandidate: (
      callId: string,
      candidate: Parameters<typeof callsSocketClient.sendIceCandidate>[1],
    ) => callsSocketClient.sendIceCandidate(callId, candidate),
  };

  if (ctx.isCaller) {
    const unsubAccepted = callsSocketClient.onCallAccepted((event) => {
      if (event.callId !== ctx.callId) return;
      ctx.isAccepted = true;
      webRtcEngine.startP2pPeerConnection({
        callId: ctx.callId,
        isCaller: true,
        iceServers: ctx.iceServers,
        signaling,
      });
      void webRtcEngine.createAndSendOffer();
      if (!ctx.micEnabled || ctx.cameraEnabled !== (ctx.kind === 'video')) {
        void callsSocketClient
          .sendMediaState(ctx.callId, ctx.micEnabled, ctx.cameraEnabled)
          .catch(() => {});
      }
    });

    const unsubResumed = callsSocketClient.onCallResumed((event) => {
      if (event.callId !== ctx.callId) return;
      // Only the caller restarts ICE after a resume to prevent glare.
      void webRtcEngine.createAndSendOffer({ iceRestart: true });
    });

    ctx.unsubscribers.push(unsubAccepted, unsubResumed);
  }

  // Both sides listen for offer & answer so either peer can upgrade voice -> video (renegotiation).
  const unsubOffer = callsSocketClient.onOffer((event) => {
    if (event.callId !== ctx.callId) return;
    void webRtcEngine.handleRemoteOffer(event.callId, event.sdp);
  });

  const unsubAnswer = callsSocketClient.onAnswer((event) => {
    if (event.callId !== ctx.callId) return;
    void webRtcEngine.handleRemoteAnswer(event.callId, event.sdp);
  });

  const unsubIce = callsSocketClient.onIceCandidate((event) => {
    if (event.callId !== ctx.callId) return;
    void webRtcEngine.addRemoteIceCandidate(event.callId, event.candidate);
  });

  ctx.unsubscribers.push(unsubOffer, unsubAnswer, unsubIce);
}

export const realCallAdapter: CallService = {
  async startCall(conversationId, kind, options): Promise<ActiveCall> {
    const attempt = ++callAttemptSeq;
    const isAborted = () => attempt !== callAttemptSeq;

    callRingtoneService.stop();
    clearActiveContext();
    await webRtcEngine.dispose();
    await liveKitGroupEngine.disconnect();
    await callAudioSession.startCallAudioSession(options?.speakerOn ?? true);

    if (isAborted()) {
      await cleanupFailedAttempt();
      throw new CallSocketError('invalid_state', 'Cuộc gọi đã được hủy.');
    }

    try {
      if (!callsSocketClient.isConnected()) {
        await callsSocketClient.connect();
      }
      if (isAborted()) {
        await cleanupFailedAttempt();
        throw new CallSocketError('invalid_state', 'Cuộc gọi đã được hủy.');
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

        if (isAborted()) {
          await cleanupFailedAttempt();
          throw new CallSocketError('invalid_state', 'Cuộc gọi đã được hủy.');
        }

        await liveKitGroupEngine.connect(creds.url, creds.token, kind);
        if (isAborted()) {
          await cleanupFailedAttempt();
          throw new CallSocketError('invalid_state', 'Cuộc gọi đã được hủy.');
        }

        activeContext = {
          callId: creds.callId,
          conversationId,
          kind,
          isGroup: true,
          isCaller: true,
          isAccepted: true,
          micEnabled: true,
          cameraEnabled: kind === 'video',
          iceServers: [],
          unsubscribers: [],
        };
        return { callId: creds.callId, conversationId, kind };
      }

      // 1:1 P2P caller sequence: fetch ICE servers + acquire local media in parallel -> emit call:invite
      const settings = useSettingsStore.getState().settings;
      const [iceServers, mediaResult] = await Promise.all([
        callsApi.getIceServers(),
        webRtcEngine.prepareLocalMedia(kind, settings, 'front'),
      ]);

      if (isAborted()) {
        await cleanupFailedAttempt();
        throw new CallSocketError('invalid_state', 'Cuộc gọi đã được hủy.');
      }

      if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
        throw new MediaPermissionError(
          mediaResult.deniedPermission ?? (kind === 'video' ? 'camera' : 'microphone'),
          mediaResult.canAskAgain ?? true,
          mediaResult.message,
        );
      }

      const { callId } = await callsSocketClient.invite(conversationId, toBackendCallType(kind));
      if (isAborted()) {
        await callsSocketClient.cancel(callId).catch(() => {});
        await cleanupFailedAttempt();
        throw new CallSocketError('invalid_state', 'Cuộc gọi đã được hủy.');
      }

      const ctx: RealCallContext = {
        callId,
        conversationId,
        kind,
        isGroup: false,
        isCaller: true,
        isAccepted: false,
        micEnabled: true,
        cameraEnabled: kind === 'video',
        iceServers,
        unsubscribers: [],
      };
      activeContext = ctx;
      attachP2pSignalingListeners(ctx);

      return { callId, conversationId, kind };
    } catch (error) {
      if (!isAborted()) {
        await cleanupFailedAttempt();
      }
      throw error;
    }
  },

  async acceptCall(callId, options): Promise<void> {
    const attempt = ++callAttemptSeq;
    const isAborted = () => attempt !== callAttemptSeq;

    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();

    const isGroup = Boolean(options?.isGroup);
    const kind: CallKind = options?.kind ?? 'video';
    const conversationId = options?.conversationId ?? '';

    await callAudioSession.startCallAudioSession(options?.speakerOn ?? true);
    if (isAborted()) {
      await cleanupFailedAttempt();
      throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
    }

    try {
      // Proactively refresh the JWT when waking from background/lock screen (>15 min)
      // so socket connect and ICE server fetches don't waste a round-trip on 401.
      await callTokenProvider.ensureFreshAccessToken();
      if (isAborted()) {
        await cleanupFailedAttempt();
        throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
      }

      if (isGroup) {
        if (!callsSocketClient.isConnected()) {
          await callsSocketClient.connect();
        }
        if (isAborted()) {
          await cleanupFailedAttempt();
          throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
        }

        clearActiveContext();
        await webRtcEngine.dispose();
        const creds = await callsSocketClient.joinGroupCall(conversationId);
        if (isAborted()) {
          await cleanupFailedAttempt();
          throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
        }

        await liveKitGroupEngine.connect(creds.url, creds.token, kind);
        if (isAborted()) {
          await cleanupFailedAttempt();
          throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
        }

        activeContext = {
          callId: creds.callId,
          conversationId,
          kind,
          isGroup: true,
          isCaller: false,
          isAccepted: true,
          micEnabled: true,
          cameraEnabled: kind === 'video',
          iceServers: [],
          unsubscribers: [],
        };
        return;
      }

      // 1:1 P2P callee sequence: connect socket, fetch ICE servers, and open media in parallel
      // to beat the 45s ring timer -> create RTCPeerConnection -> emit call:accept.
      clearActiveContext();
      const settings = useSettingsStore.getState().settings;
      const [, iceServers, mediaResult] = await Promise.all([
        callsSocketClient.isConnected() ? Promise.resolve() : callsSocketClient.connect(),
        callsApi.getIceServers(),
        webRtcEngine.prepareLocalMedia(kind, settings, 'front'),
      ]);

      if (isAborted()) {
        await cleanupFailedAttempt();
        throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
      }

      if (!mediaResult.ok && mediaResult.reason === 'permission-denied') {
        throw new MediaPermissionError(
          mediaResult.deniedPermission ?? (kind === 'video' ? 'camera' : 'microphone'),
          mediaResult.canAskAgain ?? true,
          mediaResult.message,
        );
      }

      const ctx: RealCallContext = {
        callId,
        conversationId,
        kind,
        isGroup: false,
        isCaller: false,
        isAccepted: true,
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

      try {
        await callsSocketClient.accept(callId);
      } catch (acceptError) {
        // If already accepted (invalid_state), stay in the call and wait for offer instead of retrying.
        if (acceptError instanceof CallSocketError && acceptError.code === 'invalid_state') {
          return;
        }
        throw acceptError;
      }
      if (isAborted()) {
        await callsSocketClient.hangup(callId).catch(() => {});
        await cleanupFailedAttempt();
        throw new CallSocketError('invalid_state', 'Cuộc gọi đã kết thúc.');
      }

      if (kind === 'voice') {
        await callsSocketClient.sendMediaState(callId, true, false).catch(() => {});
      }
    } catch (error) {
      if (!isAborted()) {
        await cleanupFailedAttempt();
      }
      throw error;
    }
  },

  async declineCall(callId, options): Promise<void> {
    callAttemptSeq += 1;
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();

    const isGroup = Boolean(options?.isGroup);
    clearActiveContext();
    await webRtcEngine.dispose();
    await callAudioSession.stopCallAudioSession();

    // Per backend rules, declining a group-call:started only silences locally; nothing is sent.
    if (!isGroup && callId) {
      if (!callsSocketClient.isConnected()) {
        await callsSocketClient.connect().catch(() => {});
      }
      if (callsSocketClient.isConnected()) {
        await callsSocketClient.reject(callId).catch(() => {});
      }
    }
  },

  async endCall(callId, summary?: CallEndSummaryPayload): Promise<void> {
    callAttemptSeq += 1;
    callRingtoneService.stop();
    void callNotificationsService.dismissIncomingCallNotification();

    const ctx = activeContext;
    const isGroup = Boolean(summary?.isGroup ?? ctx?.isGroup);
    const shouldCancelRinging = Boolean(ctx && !ctx.isGroup && ctx.isCaller && !ctx.isAccepted);

    clearActiveContext();
    await webRtcEngine.dispose();

    if (isGroup) {
      // Leaving a LiveKit group call only disconnects from LiveKit.
      await liveKitGroupEngine.disconnect();
      await callAudioSession.stopCallAudioSession();
      return;
    }

    await callAudioSession.stopCallAudioSession();

    const targetCallId = callId || ctx?.callId || '';
    if (targetCallId && callsSocketClient.isConnected()) {
      if (shouldCancelRinging) {
        await callsSocketClient.cancel(targetCallId).catch(() => {});
      } else {
        await callsSocketClient.hangup(targetCallId).catch(() => {});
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
      if (activeContext.isAccepted && callId && callsSocketClient.isConnected()) {
        await callsSocketClient
          .sendMediaState(callId, enabled, activeContext.cameraEnabled)
          .catch(() => {});
      }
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
      if (activeContext.isAccepted && callId && callsSocketClient.isConnected()) {
        await callsSocketClient
          .sendMediaState(callId, activeContext.micEnabled, enabled)
          .catch(() => {});
      }
    }
  },

  async switchCamera() {
    if (!activeContext?.isGroup) return null;
    const facing = await liveKitGroupEngine.switchCamera();
    if (!facing && activeContext) activeContext.cameraEnabled = false;
    return facing;
  },

  async toggleSpeaker(_callId, enabled): Promise<void> {
    await callAudioSession.setSpeakerOn(enabled);
  },

  async toggleHold(callId, onHold): Promise<void> {
    if (activeContext?.isGroup) {
      await liveKitGroupEngine.setHold(onHold);
      return;
    }

    if (activeContext && activeContext.isAccepted && callId && callsSocketClient.isConnected()) {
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
      if (activeContext.isAccepted && callId && callsSocketClient.isConnected()) {
        await callsSocketClient
          .sendMediaState(callId, activeContext.micEnabled, true)
          .catch(() => {});
      }
    }
  },

  async downgradeToVoice(callId): Promise<void> {
    if (activeContext?.isGroup) {
      activeContext.kind = 'voice';
      activeContext.cameraEnabled = false;
      await liveKitGroupEngine.setCameraEnabled(false);
      return;
    }

    await webRtcEngine.stopVideoCapture();
    if (activeContext) {
      activeContext.kind = 'voice';
      activeContext.cameraEnabled = false;
      if (activeContext.isAccepted && callId && callsSocketClient.isConnected()) {
        await callsSocketClient
          .sendMediaState(callId, activeContext.micEnabled, false)
          .catch(() => {});
      }
    }
  },

  async getCallHistory(): Promise<CallLog[]> {
    return callsApi.getCallHistory();
  },
};

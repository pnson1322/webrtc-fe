import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { env } from '@/config/env';
import { useAuth } from '@/features/auth/auth-provider';
import { callNotificationsService } from '@/services/call-notifications';
import { callRingtoneService } from '@/services/call-ringtone';
import { callTokenProvider } from '@/services/call-token-provider';
import {
  callsApi,
  fromBackendCallType,
  type BackendUserSummaryDto,
} from '@/services/calls-api';
import { CallSocketError, callsSocketClient } from '@/services/calls-socket';
import { liveKitGroupEngine } from '@/services/livekit-group-engine';
import { colors } from '@/theme';
import type { User } from '@/types';

import { useCallStore } from './store/call-store';

const AVATAR_PALETTE = [
  colors.sky,
  colors.lilac,
  colors.peach,
  colors.mint,
  colors.coralSoft,
] as const;

function colorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function mapSummaryToUser(summary: BackendUserSummaryDto): User {
  return {
    id: summary.id,
    username: summary.username,
    displayName: summary.displayName,
    avatarColor: colorForId(summary.id),
    isOnline: true,
  };
}

function isActiveDirectPhase(phase: string): boolean {
  return (
    phase === 'voice' ||
    phase === 'video' ||
    phase === 'screen-share' ||
    phase === 'reconnecting'
  );
}

/**
 * Global listener mounted while the user is authenticated.
 * Connects to the /calls Socket.IO namespace when a real JWT session exists
 * and routes incoming calls, call end events, media state updates, and reconnects.
 */
export function CallSessionBridge() {
  const { status, user } = useAuth();
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    if (status !== 'ready') {
      hasConnectedOnceRef.current = false;
      callsSocketClient.disconnect();
      return;
    }

    let cancelled = false;

    const unsubIncoming = callsSocketClient.onIncomingCall((event) => {
      const store = useCallStore.getState();
      if (store.phase !== 'idle' && store.phase !== 'ended') {
        return;
      }

      store.receiveIncomingCall({
        callId: event.callId,
        caller: mapSummaryToUser(event.caller),
        kind: fromBackendCallType(event.type),
        selfUser: user ?? undefined,
      });
      void callNotificationsService.presentIncomingCallNotificationIfBackgrounded({
        callId: event.callId,
        callerName: event.caller.displayName,
        kind: fromBackendCallType(event.type),
        isGroup: false,
      });
      router.push('/call/incoming');
    });

    const unsubGroupStarted = callsSocketClient.onGroupCallStarted((event) => {
      const store = useCallStore.getState();
      if (store.phase !== 'idle' && store.phase !== 'ended') {
        return;
      }

      store.receiveIncomingGroupCall({
        callId: event.callId,
        groupId: event.groupId,
        startedBy: mapSummaryToUser(event.startedBy),
        kind: fromBackendCallType(event.type),
        selfUser: user ?? undefined,
      });
      void callNotificationsService.presentIncomingCallNotificationIfBackgrounded({
        callId: event.callId,
        callerName: event.startedBy.displayName,
        kind: fromBackendCallType(event.type),
        isGroup: true,
      });
      router.push('/call/incoming');
    });

    const unsubAccepted = callsSocketClient.onCallAccepted((event) => {
      const nextPhase = useCallStore.getState().markOutgoingAccepted(event.callId);
      if (nextPhase) {
        callRingtoneService.stop();
      }
      if (nextPhase === 'video') router.replace('/call/video');
      else if (nextPhase === 'voice') router.replace('/call/voice');
      else if (nextPhase === 'group') router.replace('/call/group');
    });

    const unsubLiveKitParticipants = liveKitGroupEngine.onParticipantsChange((snapshots) => {
      const store = useCallStore.getState();
      if (store.isGroup && (store.phase === 'group' || store.phase === 'reconnecting')) {
        store.syncLiveKitParticipants(snapshots);
      }
    });

    const unsubLiveKitConnection = liveKitGroupEngine.onConnectionChange((connStatus) => {
      const store = useCallStore.getState();
      if (!store.isGroup) return;
      if (connStatus === 'reconnecting' && store.phase === 'group') {
        store.triggerReconnect();
        router.replace('/call/reconnecting');
      } else if (connStatus === 'connected' && store.phase === 'reconnecting') {
        void store.completeReconnect().then(() => {
          router.replace('/call/group');
        });
      }
    });

    const unsubCallEnded = callsSocketClient.onCallEnded((event) => {
      void useCallStore
        .getState()
        .handleRemoteCallEnded(event.callId, event.reason)
        .then((handled) => {
          if (handled) {
            router.replace('/call/ended');
          }
        });
    });

    const unsubGroupEnded = callsSocketClient.onGroupCallEnded((event) => {
      void useCallStore
        .getState()
        .handleRemoteCallEnded(event.callId, event.reason)
        .then((handled) => {
          if (handled) {
            router.replace('/call/ended');
          }
        });
    });

    const unsubMediaState = callsSocketClient.onMediaState((event) => {
      const store = useCallStore.getState();
      if (store.callId !== event.callId) return;
      store.setRemoteMediaState(event.audio, event.video);
      if (!store.isGroup && event.video && store.phase === 'voice') {
        store.promoteToVideoViewFromRemote();
        router.replace('/call/video');
      }
    });

    const unsubNotif = callNotificationsService.subscribeNotificationResponses((target) => {
      if (target.type === 'incoming-call' && useCallStore.getState().phase === 'incoming') {
        router.push('/call/incoming');
      } else if (target.type === 'call-reminder' && target.conversationId) {
        router.push({ pathname: '/chat/[id]', params: { id: target.conversationId } });
      }
    });

    const unsubSessionReplaced = callsSocketClient.onSessionReplaced(() => {
      void useCallStore
        .getState()
        .handleSessionReplaced()
        .then((handled) => {
          if (handled) {
            router.replace('/call/ended');
          }
        });
    });

    const unsubDisconnect = callsSocketClient.onDisconnect(() => {
      const store = useCallStore.getState();
      if (!store.isGroup && isActiveDirectPhase(store.phase) && store.phase !== 'reconnecting') {
        store.triggerReconnect();
        router.replace('/call/reconnecting');
      }
    });

    const unsubConnect = callsSocketClient.onConnect(() => {
      const wasReconnect = hasConnectedOnceRef.current;
      hasConnectedOnceRef.current = true;
      if (!wasReconnect) return;

      const store = useCallStore.getState();
      if (!store.isGroup && isActiveDirectPhase(store.phase) && store.callId) {
        void callsSocketClient
          .resume(store.callId)
          .then(() => {
            if (useCallStore.getState().phase === 'reconnecting') {
              void useCallStore.getState().completeReconnect().then(() => {
                const nextPhase = useCallStore.getState().phase;
                if (nextPhase === 'voice') router.replace('/call/voice');
                else if (nextPhase === 'video') router.replace('/call/video');
              });
            }
          })
          .catch((error: unknown) => {
            if (error instanceof CallSocketError && error.code === 'call_not_found') {
              void useCallStore
                .getState()
                .handleRemoteCallEnded(store.callId, 'connection_lost')
                .then((handled) => {
                  if (handled) router.replace('/call/ended');
                });
            }
          });
        return;
      }

      if (store.isGroup && store.phase === 'group' && store.conversationId) {
        void callsApi
          .getRunningGroupCall(store.conversationId)
          .then((running) => {
            if (!running) {
              void useCallStore
                .getState()
                .handleRemoteCallEnded(store.callId, 'ended')
                .then((handled) => {
                  if (handled) router.replace('/call/ended');
                });
            }
          })
          .catch(() => {
            // Keep LiveKit session running if the status check fails transiently.
          });
      }
    });

    void (async () => {
      if (!env.signalingUrl) return;
      const hasRealToken = await callTokenProvider.hasRealAccessToken();
      if (!cancelled && hasRealToken) {
        await callsSocketClient.connect();
      }
    })();

    return () => {
      cancelled = true;
      unsubIncoming();
      unsubGroupStarted();
      unsubAccepted();
      unsubLiveKitParticipants();
      unsubLiveKitConnection();
      unsubCallEnded();
      unsubGroupEnded();
      unsubMediaState();
      unsubNotif();
      unsubSessionReplaced();
      unsubDisconnect();
      unsubConnect();
      callsSocketClient.disconnect();
    };
  }, [status, user]);

  return null;
}

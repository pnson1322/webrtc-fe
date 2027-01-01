import { router, usePathname } from 'expo-router';
import Phone from 'lucide-react-native/icons/phone';
import PhoneOff from 'lucide-react-native/icons/phone-off';
import Video from 'lucide-react-native/icons/video';
import { useEffect, useRef } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { env } from '@/config/env';
import { useAuth } from '@/features/auth/auth-provider';
import { useChatStore } from '@/features/chat/use-chat-store';
import { callAudioSession } from '@/services/call-audio-session';
import { callNotificationsService } from '@/services/call-notifications';
import {
  attachCallPushForegroundHandlers,
  cancelIncomingCallNotification,
  flushPendingIncomingCallAction,
} from '@/services/call-push-handler';
import {
  clearActiveIncomingCall,
  isCallIdEndedSync,
  markCallIdEnded,
  setActiveIncomingCall,
  type ActiveIncomingCallRecord,
  type PendingIncomingCallAction,
} from '@/services/call-push-state';
import { callRingtoneService } from '@/services/call-ringtone';
import { callTokenProvider } from '@/services/call-token-provider';
import {
  callsApi,
  fromBackendCallType,
  type BackendUserSummaryDto,
} from '@/services/calls-api';
import { CallSocketError, callsSocketClient } from '@/services/calls-socket';
import { liveKitGroupEngine } from '@/services/livekit-group-engine';
import { syncPushDeviceWithBackend } from '@/services/push-device-service';
import { webRtcEngine } from '@/services/webrtc-engine';
import { colors, fontFamily, radius, spacing } from '@/theme';
import type { User } from '@/types';

import { CallAlertSetupPrompt } from './components/CallAlertSetupPrompt';
import { formatCallDuration } from './hooks/use-call-timer';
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
    avatarUrl: summary.avatarUrl ?? undefined,
    isOnline: true,
  };
}

function mapPushRecordToUser(record: ActiveIncomingCallRecord): User {
  const id = record.callerId || record.conversationId;
  return {
    id,
    username: record.callerUsername || id,
    displayName: record.callerDisplayName || record.title,
    avatarColor: colorForId(id),
    avatarUrl: record.callerAvatarUrl || undefined,
    isOnline: true,
  };
}

function hydrateIncomingStoreFromPush(
  record: ActiveIncomingCallRecord,
  selfUser?: User,
): void {
  const store = useCallStore.getState();
  if (store.callId === record.callId && isLiveCallPhase(store.phase)) {
    return;
  }

  const kind = fromBackendCallType(record.type);
  const caller = mapPushRecordToUser(record);

  if (record.isGroup) {
    const matchedConversation = useChatStore
      .getState()
      .conversations.find((c) => c.id === record.conversationId);
    updateChatActiveCall(record.conversationId, {
      callId: record.callId,
      kind,
      participantCount: 1,
      startedAt: new Date(record.receivedAtMs).toISOString(),
    });
    store.receiveIncomingGroupCall({
      callId: record.callId,
      groupId: record.conversationId,
      groupName: matchedConversation?.title || record.title,
      startedBy: caller,
      kind,
      selfUser,
    });
    return;
  }

  store.receiveIncomingCall({
    callId: record.callId,
    caller,
    kind,
    selfUser,
  });
}

function handlePendingPushAction(
  pending: PendingIncomingCallAction,
  selfUser?: User,
): void {
  if (isCallIdEndedSync(pending.call.callId)) return;

  const store = useCallStore.getState();
  if (
    store.callId &&
    store.callId !== pending.call.callId &&
    isLiveCallPhase(store.phase)
  ) {
    return;
  }

  const kind = fromBackendCallType(pending.call.type);
  hydrateIncomingStoreFromPush(pending.call, selfUser);

  if (pending.action === 'accept') {
    void useCallStore
      .getState()
      .acceptIncomingCall(kind)
      .then(() => {
        const next = useCallStore.getState();
        if (next.permissionState.visible || next.phase === 'incoming') {
          router.push('/call/incoming');
        } else if (next.phase === 'group') {
          router.replace('/call/group');
        } else if (next.phase === 'video') {
          router.replace('/call/video');
        } else if (next.phase === 'voice') {
          router.replace('/call/voice');
        }
      });
    return;
  }

  if (useCallStore.getState().phase === 'incoming') {
    router.push('/call/incoming');
  }
}

function isActiveDirectPhase(phase: string): boolean {
  return phase === 'voice' || phase === 'video' || phase === 'reconnecting';
}

function isLiveCallPhase(phase: string): boolean {
  return (
    phase === 'outgoing' ||
    phase === 'incoming' ||
    phase === 'voice' ||
    phase === 'video' ||
    phase === 'group' ||
    phase === 'reconnecting'
  );
}

function updateChatActiveCall(
  groupId: string,
  activeCall: {
    callId: string;
    kind: 'voice' | 'video';
    participantCount: number;
    startedAt: string;
  } | undefined,
): void {
  useChatStore.setState((state) => ({
    conversations: state.conversations.map((conversation) =>
      conversation.id === groupId ? { ...conversation, activeCall } : conversation,
    ),
  }));
}

function ActiveCallReturnBar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const phase = useCallStore((s) => s.phase);
  const title = useCallStore((s) => s.title);
  const kind = useCallStore((s) => s.kind);
  const durationSec = useCallStore((s) => s.durationSec);
  const outgoingStatus = useCallStore((s) => s.outgoingStatus);
  const connectedAtMs = useCallStore((s) => s.connectedAtMs);
  const endCurrentCall = useCallStore((s) => s.endCurrentCall);
  const cancelOutgoingCall = useCallStore((s) => s.cancelOutgoingCall);
  const declineIncomingCall = useCallStore((s) => s.declineIncomingCall);

  if (!isLiveCallPhase(phase) || pathname.startsWith('/call')) {
    return null;
  }

  const subtitle =
    phase === 'outgoing'
      ? outgoingStatus === 'connecting'
        ? 'Đang kết nối… · Chạm để mở'
        : 'Đang đổ chuông… · Chạm để mở'
      : phase === 'incoming'
        ? 'Cuộc gọi đến · Chạm để trả lời'
        : phase === 'reconnecting'
          ? `${formatCallDuration(durationSec)} · Đang kết nối lại…`
          : connectedAtMs !== null
            ? `${formatCallDuration(durationSec)} · Chạm để quay lại`
            : 'Đang kết nối… · Chạm để quay lại';

  const Icon = kind === 'video' ? Video : Phone;

  function handleReturn() {
    switch (phase) {
      case 'outgoing':
        router.push('/call/outgoing');
        break;
      case 'incoming':
        router.push('/call/incoming');
        break;
      case 'voice':
        router.push('/call/voice');
        break;
      case 'video':
        router.push('/call/video');
        break;
      case 'group':
        router.push('/call/group');
        break;
      case 'reconnecting':
        router.push('/call/reconnecting');
        break;
      default:
        break;
    }
  }

  function handleQuickEnd() {
    if (phase === 'outgoing') {
      void cancelOutgoingCall();
    } else if (phase === 'incoming') {
      void declineIncomingCall();
    } else {
      void endCurrentCall().then(() => {
        router.push('/call/ended');
      });
    }
  }

  return (
    <View
      pointerEvents="box-none"
      style={[styles.returnBarWrap, { top: Math.max(8, insets.top + 6) }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Quay lại cuộc gọi với ${title || 'người dùng'}`}
        onPress={handleReturn}
        style={({ pressed }) => [styles.returnBar, pressed && styles.pressed]}
      >
        <View style={styles.returnIcon}>
          <Icon size={16} color={colors.lime} />
        </View>
        <View style={styles.returnCopy}>
          <Text numberOfLines={1} style={styles.returnTitle}>
            {title || 'Cuộc gọi đang diễn ra'}
          </Text>
          <Text numberOfLines={1} style={styles.returnSub}>
            {subtitle}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kết thúc cuộc gọi nhanh"
          hitSlop={8}
          onPress={(event) => {
            event.stopPropagation();
            handleQuickEnd();
          }}
          style={({ pressed }) => [styles.quickEndBtn, pressed && styles.pressed]}
        >
          <PhoneOff size={16} color={colors.onLime} />
        </Pressable>
      </Pressable>
    </View>
  );
}

/**
 * Global coordinator mounted while the user is authenticated.
 * Owns the /calls Socket.IO connection, WebRTC/LiveKit lifecycle events,
 * centralized call timer/stats, AppState foreground recovery, and the
 * floating return-to-call bar when minimized.
 */
export function CallSessionBridge() {
  const { status, user } = useAuth();
  const hasConnectedOnceRef = useRef(false);
  const phase = useCallStore((s) => s.phase);
  const isGroup = useCallStore((s) => s.isGroup);
  const connectedAtMs = useCallStore((s) => s.connectedAtMs);

  // Centralized single timer for active calls.
  useEffect(() => {
    const isClockActive =
      connectedAtMs !== null &&
      (phase === 'voice' || phase === 'video' || phase === 'group' || phase === 'reconnecting');
    if (!isClockActive) return;

    useCallStore.getState().syncDurationFromClock();
    const timer = setInterval(() => {
      useCallStore.getState().syncDurationFromClock();
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [phase, connectedAtMs]);

  // Centralized WebRTC stats and stream change subscription.
  useEffect(() => {
    if (
      phase !== 'voice' &&
      phase !== 'video' &&
      phase !== 'group' &&
      phase !== 'reconnecting'
    ) {
      return;
    }

    const unsubStats = webRtcEngine.onStats((snapshot) => {
      useCallStore.getState().applyEngineStats(snapshot);
    });
    const unsubStream = webRtcEngine.onStreamChange(() => {
      useCallStore.getState().bumpStreamVersion();
    });
    return () => {
      unsubStats();
      unsubStream();
    };
  }, [phase]);

  // Backend gives a 20s resume window for dropped 1:1 calls.
  // Advance the progress indicator every 4s and terminate gracefully at 24s if still disconnected.
  useEffect(() => {
    if (phase !== 'reconnecting' || isGroup) return;

    const attemptTimer = setInterval(() => {
      useCallStore.getState().advanceReconnectAttempt();
    }, 4000);

    const expireTimer = setTimeout(() => {
      const store = useCallStore.getState();
      if (store.phase === 'reconnecting' && !store.isGroup) {
        void store.handleRemoteCallEnded(store.callId, 'connection_lost').then((handled) => {
          if (handled) router.replace('/call/ended');
        });
      }
    }, 24_000);

    return () => {
      clearInterval(attemptTimer);
      clearTimeout(expireTimer);
    };
  }, [phase, isGroup]);

  // Foreground recovery when returning from background or lock screen.
  useEffect(() => {
    if (status !== 'ready') return;

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;

      const store = useCallStore.getState();
      store.syncDurationFromClock();

      if (isLiveCallPhase(store.phase)) {
        void callAudioSession.reassertCurrentRoute();
      }

      if (Platform.OS === 'android') {
        void syncPushDeviceWithBackend();
      }

      void flushPendingIncomingCallAction().then((pending) => {
        if (pending) {
          handlePendingPushAction(pending, user ?? undefined);
        }
      });

      if (
        (env.signalingUrl || env.apiUrl) &&
        !callsSocketClient.isConnected() &&
        !callsSocketClient.wasSessionReplaced()
      ) {
        void callTokenProvider.hasRealAccessToken().then((hasRealToken) => {
          if (hasRealToken) {
            void callsSocketClient.connect().catch(() => {});
          }
        });
      }
    });

    return () => {
      subscription.remove();
    };
  }, [status, user]);

  // Global /calls socket, FCM push, WebRTC ICE, LiveKit, and notification bindings.
  useEffect(() => {
    if (status !== 'ready') {
      hasConnectedOnceRef.current = false;
      callsSocketClient.disconnect();
      return;
    }

    let cancelled = false;

    // Register / re-sync Firebase Installation ID every time app opens while signed in.
    void syncPushDeviceWithBackend();

    const unsubPushForeground = attachCallPushForegroundHandlers({
      isBusyWithOtherCall: (callId) => {
        const store = useCallStore.getState();
        return isLiveCallPhase(store.phase) && store.callId !== callId;
      },
      isAlreadyHandlingCall: (callId) => {
        const store = useCallStore.getState();
        return isLiveCallPhase(store.phase) && store.callId === callId;
      },
      onIncomingCall: (record) => {
        if (isCallIdEndedSync(record.callId)) return;
        const store = useCallStore.getState();
        if (isLiveCallPhase(store.phase)) return;
        hydrateIncomingStoreFromPush(record, user ?? undefined);
        router.push('/call/incoming');
      },
      onCallEnded: (callId, reason) => {
        void useCallStore
          .getState()
          .handleRemoteCallEnded(callId, reason)
          .then((handled) => {
            if (handled) {
              router.replace('/call/ended');
            }
          });
      },
      onPendingAction: (pending) => {
        handlePendingPushAction(pending, user ?? undefined);
      },
    });

    void flushPendingIncomingCallAction().then((pending) => {
      if (!cancelled && pending) {
        handlePendingPushAction(pending, user ?? undefined);
      }
    });

    const unsubIncoming = callsSocketClient.onIncomingCall((event) => {
      if (isCallIdEndedSync(event.callId)) return;
      const store = useCallStore.getState();
      // Ignore duplicate call:incoming when push already opened/accepted this same callId.
      if (store.callId === event.callId && isLiveCallPhase(store.phase)) {
        return;
      }
      if (store.phase !== 'idle' && store.phase !== 'ended') {
        return;
      }

      const kind = fromBackendCallType(event.type);
      void setActiveIncomingCall({
        callId: event.callId,
        isGroup: false,
        type: event.type,
        conversationId: event.caller.id,
        title: event.caller.displayName,
        avatarUrl: '',
        callerId: event.caller.id,
        callerUsername: event.caller.username,
        callerDisplayName: event.caller.displayName,
        callerAvatarUrl: '',
        receivedAtMs: Date.now(),
        notificationShown: false,
      });
      store.receiveIncomingCall({
        callId: event.callId,
        caller: mapSummaryToUser(event.caller),
        kind,
        selfUser: user ?? undefined,
      });
      void callNotificationsService.presentIncomingCallNotificationIfBackgrounded({
        callId: event.callId,
        callerName: event.caller.displayName,
        kind,
        isGroup: false,
      });
      router.push('/call/incoming');
    });

    const unsubGroupStarted = callsSocketClient.onGroupCallStarted((event) => {
      if (isCallIdEndedSync(event.callId)) return;
      const kind = fromBackendCallType(event.type);
      const matchedConversation = useChatStore
        .getState()
        .conversations.find((c) => c.id === event.groupId);

      // Update inbox active call banner immediately.
      updateChatActiveCall(event.groupId, {
        callId: event.callId,
        kind,
        participantCount: 1,
        startedAt: new Date().toISOString(),
      });

      const store = useCallStore.getState();
      if (store.callId === event.callId && isLiveCallPhase(store.phase)) {
        return;
      }
      if (store.phase !== 'idle' && store.phase !== 'ended') {
        return;
      }

      const groupTitle = matchedConversation?.title || event.startedBy.displayName;
      void setActiveIncomingCall({
        callId: event.callId,
        isGroup: true,
        type: event.type,
        conversationId: event.groupId,
        title: groupTitle,
        avatarUrl: matchedConversation?.avatarUrl || '',
        callerId: event.startedBy.id,
        callerUsername: event.startedBy.username,
        callerDisplayName: event.startedBy.displayName,
        callerAvatarUrl: event.startedBy.avatarUrl || '',
        receivedAtMs: Date.now(),
        notificationShown: false,
      });
      store.receiveIncomingGroupCall({
        callId: event.callId,
        groupId: event.groupId,
        groupName: matchedConversation?.title,
        startedBy: mapSummaryToUser(event.startedBy),
        kind,
        selfUser: user ?? undefined,
      });
      void callNotificationsService.presentIncomingCallNotificationIfBackgrounded({
        callId: event.callId,
        callerName: groupTitle,
        kind,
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

    const unsubIceState = webRtcEngine.onIceStateChange((iceState) => {
      const store = useCallStore.getState();
      if (store.isGroup || !isActiveDirectPhase(store.phase)) return;

      if (iceState === 'disconnected' || iceState === 'failed') {
        if (store.phase !== 'reconnecting') {
          store.triggerReconnect();
          router.replace('/call/reconnecting');
        }
        if (iceState === 'failed' && store.isCaller && callsSocketClient.isConnected()) {
          void webRtcEngine.restartIce();
        }
      } else if (
        (iceState === 'connected' || iceState === 'completed') &&
        store.phase === 'reconnecting' &&
        callsSocketClient.isConnected()
      ) {
        void store.completeReconnect().then(() => {
          const next = useCallStore.getState().phase;
          if (next === 'voice') router.replace('/call/voice');
          else if (next === 'video') router.replace('/call/video');
        });
      }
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
      void markCallIdEnded(event.callId);
      void cancelIncomingCallNotification(event.callId);
      void clearActiveIncomingCall(event.callId);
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
      void markCallIdEnded(event.callId);
      void cancelIncomingCallNotification(event.callId);
      void clearActiveIncomingCall(event.callId);
      updateChatActiveCall(event.groupId, undefined);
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
      if (store.isGroup) return;

      // Per backend push docs: when push is registered (Android), a callee whose socket drops
      // while ringing stays in the call and receives call:incoming again on reconnect.
      if (
        store.callId &&
        (store.phase === 'outgoing' || (store.phase === 'incoming' && Platform.OS !== 'android'))
      ) {
        void store.handleRemoteCallEnded(store.callId, 'connection_lost').then((handled) => {
          if (handled) router.replace('/call/ended');
        });
        return;
      }

      if (isActiveDirectPhase(store.phase) && store.phase !== 'reconnecting') {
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
              updateChatActiveCall(store.conversationId, undefined);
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
      if (!env.signalingUrl && !env.apiUrl) return;
      const hasRealToken = await callTokenProvider.hasRealAccessToken();
      if (!cancelled && hasRealToken) {
        await callsSocketClient.connect().catch(() => {});
      }
    })();

    return () => {
      cancelled = true;
      unsubPushForeground();
      unsubIncoming();
      unsubGroupStarted();
      unsubAccepted();
      unsubIceState();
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

  return (
    <>
      {status === 'ready' && Platform.OS === 'android' ? <CallAlertSetupPrompt /> : null}
      <ActiveCallReturnBar />
    </>
  );
}

const styles = StyleSheet.create({
  returnBarWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 1000,
    alignItems: 'center',
  },
  returnBar: {
    width: '100%',
    maxWidth: 480,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs + 2,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
  },
  returnIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.onLime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  returnCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  returnTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: fontFamily.bold,
    color: colors.onLime,
  },
  returnSub: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: fontFamily.semibold,
    color: 'rgba(18, 20, 10, 0.78)',
  },
  quickEndBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
});

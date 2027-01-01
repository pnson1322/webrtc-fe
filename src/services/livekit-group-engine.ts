import {
  Room,
  RoomEvent,
  Track,
  type LocalVideoTrack,
  type Participant,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import { Platform } from 'react-native';

import type { CallKind } from '@/types';

import { callAudioSession } from './call-audio-session';
import {
  MediaPermissionError,
  ensureNativeCameraPermission,
  ensureNativeMediaPermissions,
} from './webrtc-engine';

export interface LiveKitParticipantSnapshot {
  identity: string;
  name: string;
  isSelf: boolean;
  isSpeaking: boolean;
  micEnabled: boolean;
  cameraEnabled: boolean;
  videoStream: unknown;
}

export type LiveKitConnectionStatus = 'disconnected' | 'connected' | 'reconnecting';

type ParticipantsListener = (participants: LiveKitParticipantSnapshot[]) => void;
type ConnectionListener = (status: LiveKitConnectionStatus) => void;

type MediaStreamCtor = new (tracks?: unknown[]) => unknown;
let cachedNativeMediaStreamCtor: MediaStreamCtor | null | undefined;
const wrappedTrackStreamCache = new WeakMap<object, unknown>();

function getNativeMediaStreamCtor(): MediaStreamCtor | null {
  if (Platform.OS === 'web') return null;
  if (cachedNativeMediaStreamCtor !== undefined) return cachedNativeMediaStreamCtor;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@livekit/react-native-webrtc') as { MediaStream?: MediaStreamCtor };
    cachedNativeMediaStreamCtor = typeof mod?.MediaStream === 'function' ? mod.MediaStream : null;
  } catch {
    cachedNativeMediaStreamCtor = null;
  }
  return cachedNativeMediaStreamCtor;
}

function hasToUrl(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && typeof (value as { toURL?: unknown }).toURL === 'function');
}

function wrapVideoTrackAsStream(track: unknown): unknown {
  if (!track || typeof track !== 'object') return null;

  const trackRecord = track as {
    mediaStream?: unknown;
    mediaStreamTrack?: unknown;
  };

  if (trackRecord.mediaStream && (Platform.OS === 'web' || hasToUrl(trackRecord.mediaStream))) {
    return trackRecord.mediaStream;
  }

  const rawTrack = trackRecord.mediaStreamTrack;
  if (!rawTrack || typeof rawTrack !== 'object') return null;

  const cached = wrappedTrackStreamCache.get(rawTrack);
  if (cached) return cached;

  const StreamCtor =
    Platform.OS !== 'web'
      ? getNativeMediaStreamCtor()
      : ((globalThis as Record<string, unknown>).MediaStream as MediaStreamCtor | undefined) ?? null;

  if (typeof StreamCtor === 'function') {
    try {
      const stream = new StreamCtor([rawTrack]);
      wrappedTrackStreamCache.set(rawTrack, stream);
      return stream;
    } catch {
      // Fall through to lightweight stream wrapper on web.
    }
  }

  const fallback = {
    getTracks: () => [rawTrack],
    getAudioTracks: () => [],
    getVideoTracks: () => [rawTrack],
  };
  wrappedTrackStreamCache.set(rawTrack, fallback);
  return fallback;
}

function buildParticipantSnapshot(
  participant: Participant,
  isSelf: boolean,
  speakingIds: Set<string>,
): LiveKitParticipantSnapshot {
  const micPub = participant.getTrackPublication(Track.Source.Microphone);
  const camPub = participant.getTrackPublication(Track.Source.Camera);

  const micEnabled = Boolean(micPub && !micPub.isMuted);
  const cameraEnabled = Boolean(camPub && !camPub.isMuted && camPub.track);
  const videoStream = cameraEnabled ? wrapVideoTrackAsStream(camPub?.track) : null;

  return {
    identity: participant.identity,
    name: participant.name || (isSelf ? 'Bạn' : 'Thành viên'),
    isSelf,
    isSpeaking: speakingIds.has(participant.identity) || participant.isSpeaking,
    micEnabled,
    cameraEnabled,
    videoStream,
  };
}

class LiveKitGroupEngine {
  private room: Room | null = null;
  private speakingIds = new Set<string>();
  private remoteAudioElements = new Map<string, HTMLMediaElement>();
  private micEnabled = true;
  private cameraEnabled = true;
  private onHold = false;
  private facingMode: 'user' | 'environment' = 'user';

  private participantsListeners = new Set<ParticipantsListener>();
  private connectionListeners = new Set<ConnectionListener>();

  isConnected(): boolean {
    return this.room !== null;
  }

  onParticipantsChange(listener: ParticipantsListener): () => void {
    this.participantsListeners.add(listener);
    return () => {
      this.participantsListeners.delete(listener);
    };
  }

  onConnectionChange(listener: ConnectionListener): () => void {
    this.connectionListeners.add(listener);
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  /**
   * Connects to a LiveKit room immediately using the short-lived (60s) token
   * returned by group-call:start or group-call:join.
   * Per backend rules, adaptiveStream and dynacast are enabled, and only
   * microphone and camera tracks may be published (no screen share / data messages).
   */
  async connect(url: string, token: string, kind: CallKind): Promise<void> {
    await this.disconnect();
    callAudioSession.ensureNativeWebRtcGlobals();

    const permCheck = await ensureNativeMediaPermissions(kind);
    if (!permCheck.ok) {
      throw new MediaPermissionError(
        permCheck.deniedPermission,
        permCheck.canAskAgain,
        permCheck.message,
      );
    }

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });

    this.room = room;
    this.speakingIds.clear();
    this.micEnabled = true;
    this.cameraEnabled = kind === 'video';
    this.onHold = false;
    this.facingMode = 'user';

    this.bindRoomEvents(room);

    try {
      await room.connect(url, token);
      await room.localParticipant.setMicrophoneEnabled(true);
      await room.localParticipant.setCameraEnabled(kind === 'video');
      this.emitConnection('connected');
      this.emitParticipants();
    } catch (error) {
      await this.disconnect();
      throw error;
    }
  }

  /**
   * Leaving a group call only requires disconnecting from LiveKit.
   * There is no leave event on the /calls socket.
   */
  async disconnect(): Promise<void> {
    const active = this.room;
    this.room = null;
    this.speakingIds.clear();
    this.clearRemoteAudioElements();
    if (active) {
      active.removeAllListeners();
      await active.disconnect().catch(() => {});
    }
    this.emitConnection('disconnected');
  }

  async setMicEnabled(enabled: boolean): Promise<void> {
    this.micEnabled = enabled;
    if (!this.room) return;
    await this.room.localParticipant.setMicrophoneEnabled(enabled && !this.onHold);
    this.emitParticipants();
  }

  async setCameraEnabled(enabled: boolean): Promise<void> {
    if (enabled) {
      const camPerm = await ensureNativeCameraPermission();
      if (!camPerm.ok) {
        throw new MediaPermissionError(camPerm.deniedPermission, camPerm.canAskAgain, camPerm.message);
      }
    }
    this.cameraEnabled = enabled;
    if (!this.room) return;
    await this.room.localParticipant.setCameraEnabled(enabled && !this.onHold);
    this.emitParticipants();
  }

  /** Returns the facing that is live afterwards, or null when no camera could be opened. */
  async switchCamera(): Promise<'front' | 'back' | null> {
    const room = this.room;
    if (!room || !this.cameraEnabled) return null;

    const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track as
      | LocalVideoTrack
      | undefined;
    if (!track) return null;

    // restartTrack() captures a new track. The native _switchCamera() keeps the original camera.
    const previousFacing = this.facingMode;
    const nextFacing = previousFacing === 'user' ? 'environment' : 'user';
    for (const facingMode of [nextFacing, previousFacing] as const) {
      try {
        await track.restartTrack({ facingMode });
        if (this.room !== room) return null;
        const actual = track.mediaStreamTrack.getSettings().facingMode;
        this.facingMode = actual === 'user' || actual === 'environment' ? actual : facingMode;
        this.emitParticipants();
        return this.facingMode === 'user' ? 'front' : 'back';
      } catch {
        if (this.room !== room) return null;
        // Try to reopen the previous camera.
      }
    }

    await this.setCameraEnabled(false).catch(() => {});
    return null;
  }

  async setHold(onHold: boolean): Promise<void> {
    this.onHold = onHold;
    this.remoteAudioElements.forEach((el) => {
      el.muted = onHold;
    });
    this.applyRemoteHoldState();
    if (!this.room) return;
    await this.room.localParticipant.setMicrophoneEnabled(!onHold && this.micEnabled);
    await this.room.localParticipant.setCameraEnabled(!onHold && this.cameraEnabled);
    this.emitParticipants();
  }

  getParticipantsSnapshot(): LiveKitParticipantSnapshot[] {
    if (!this.room) return [];

    const remoteList: LiveKitParticipantSnapshot[] = [];
    this.room.remoteParticipants.forEach((participant: RemoteParticipant) => {
      remoteList.push(buildParticipantSnapshot(participant, false, this.speakingIds));
    });

    const localSnapshot = buildParticipantSnapshot(
      this.room.localParticipant,
      true,
      this.speakingIds,
    );

    return [...remoteList, localSnapshot];
  }

  private bindRoomEvents(room: Room): void {
    const syncParticipants = () => {
      if (this.room !== room) return;
      this.emitParticipants();
    };

    room.on(RoomEvent.ParticipantConnected, syncParticipants);
    room.on(RoomEvent.ParticipantDisconnected, syncParticipants);
    room.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, publication: RemoteTrackPublication) => {
        if (this.room !== room) return;
        this.attachRemoteWebAudioTrack(track, publication.trackSid);
        if (track.kind === Track.Kind.Audio) {
          this.applyRemoteHoldState();
          void callAudioSession.reassertCurrentRoute();
        }
        this.emitParticipants();
      },
    );
    room.on(
      RoomEvent.TrackUnsubscribed,
      (track: RemoteTrack, publication: RemoteTrackPublication) => {
        if (this.room !== room) return;
        this.detachRemoteWebAudioTrack(track, publication.trackSid);
        this.emitParticipants();
      },
    );
    room.on(RoomEvent.TrackMuted, syncParticipants);
    room.on(RoomEvent.TrackUnmuted, syncParticipants);
    room.on(RoomEvent.LocalTrackPublished, syncParticipants);
    room.on(RoomEvent.LocalTrackUnpublished, syncParticipants);

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
      if (this.room !== room) return;
      this.speakingIds = new Set(speakers.map((speaker) => speaker.identity));
      this.emitParticipants();
    });

    room.on(RoomEvent.Reconnecting, () => {
      if (this.room !== room) return;
      this.emitConnection('reconnecting');
    });

    room.on(RoomEvent.Reconnected, () => {
      if (this.room !== room) return;
      this.emitConnection('connected');
      this.emitParticipants();
    });

    room.on(RoomEvent.Disconnected, () => {
      if (this.room !== room) return;
      this.room = null;
      this.speakingIds.clear();
      this.clearRemoteAudioElements();
      this.emitConnection('disconnected');
    });
  }

  private attachRemoteWebAudioTrack(track: RemoteTrack, trackSid: string): void {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (track.kind !== Track.Kind.Audio) return;

    this.detachRemoteWebAudioTrack(track, trackSid);
    const el = track.attach();
    el.autoplay = true;
    el.muted = this.onHold;
    el.style.display = 'none';
    document.body?.appendChild(el);
    this.remoteAudioElements.set(trackSid, el);
    void el.play().catch(() => {});
  }

  private detachRemoteWebAudioTrack(track: RemoteTrack, trackSid: string): void {
    if (Platform.OS !== 'web') return;
    const existing = this.remoteAudioElements.get(trackSid);
    if (existing) {
      track.detach(existing);
      existing.remove();
      this.remoteAudioElements.delete(trackSid);
    }
  }

  private clearRemoteAudioElements(): void {
    this.remoteAudioElements.forEach((el) => {
      el.srcObject = null;
      el.remove();
    });
    this.remoteAudioElements.clear();
  }

  private applyRemoteHoldState(): void {
    this.room?.remoteParticipants.forEach((participant) => {
      participant.audioTrackPublications.forEach((pub) => {
        const rawTrack = pub.track?.mediaStreamTrack as
          | (MediaStreamTrack & { _setVolume?: (volume: number) => void })
          | undefined;
        if (rawTrack) {
          rawTrack.enabled = !this.onHold;
          rawTrack._setVolume?.(this.onHold ? 0 : 1.0);
        }
      });
    });
  }

  private emitParticipants(): void {
    const snapshot = this.getParticipantsSnapshot();
    for (const listener of this.participantsListeners) {
      listener(snapshot);
    }
  }

  private emitConnection(status: LiveKitConnectionStatus): void {
    for (const listener of this.connectionListeners) {
      listener(status);
    }
  }
}

export const liveKitGroupEngine = new LiveKitGroupEngine();

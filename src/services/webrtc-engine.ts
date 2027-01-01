import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { getCameraPermissionsAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { Platform } from 'react-native';

import type { AppSettings, CallKind } from '@/types';

import { callAudioSession } from './call-audio-session';
import type { IceCandidateJson } from './calls-socket';
import {
  buildMediaConstraints,
  buildRtcConfiguration,
  detectWebRtcCapabilities,
  getVideoProfileLabel,
  type IceServerEntry,
  type WebRtcCapabilities,
  type WebRtcStatsSnapshot,
} from './webrtc-config';

export class MediaPermissionError extends Error {
  constructor(
    public readonly deniedPermission: 'microphone' | 'camera',
    public readonly canAskAgain: boolean,
    message: string,
  ) {
    super(message);
    this.name = 'MediaPermissionError';
  }
}

export async function ensureNativeMediaPermissions(kind: CallKind): Promise<
  | { ok: true }
  | {
      ok: false;
      deniedPermission: 'microphone' | 'camera';
      canAskAgain: boolean;
      message: string;
    }
> {
  if (Platform.OS === 'web') return { ok: true };

  try {
    let micPerm = await getRecordingPermissionsAsync();
    if (!micPerm.granted && micPerm.canAskAgain) {
      micPerm = await requestRecordingPermissionsAsync();
    }
    if (!micPerm.granted) {
      return {
        ok: false,
        deniedPermission: 'microphone',
        canAskAgain: micPerm.canAskAgain,
        message: 'Ứng dụng cần quyền truy cập Micro để thực hiện cuộc gọi.',
      };
    }

    if (kind === 'video') {
      let camPerm = await getCameraPermissionsAsync();
      if (!camPerm.granted && camPerm.canAskAgain) {
        camPerm = await requestCameraPermissionsAsync();
      }
      if (!camPerm.granted) {
        return {
          ok: false,
          deniedPermission: 'camera',
          canAskAgain: camPerm.canAskAgain,
          message:
            'Ứng dụng cần quyền truy cập Camera để gọi video. Bạn có thể mở Cài đặt để bật quyền hoặc tiếp tục chỉ gọi thoại.',
        };
      }
    }
  } catch {
    // Proceed and let getUserMedia report concrete device errors if permission APIs fail.
  }

  return { ok: true };
}

export async function ensureNativeCameraPermission(): Promise<
  | { ok: true }
  | {
      ok: false;
      deniedPermission: 'camera';
      canAskAgain: boolean;
      message: string;
    }
> {
  if (Platform.OS === 'web') return { ok: true };

  try {
    let camPerm = await getCameraPermissionsAsync();
    if (!camPerm.granted && camPerm.canAskAgain) {
      camPerm = await requestCameraPermissionsAsync();
    }
    if (!camPerm.granted) {
      return {
        ok: false,
        deniedPermission: 'camera',
        canAskAgain: camPerm.canAskAgain,
        message:
          'Ứng dụng cần quyền truy cập Camera để bật video. Bạn có thể mở Cài đặt để bật quyền hoặc tiếp tục chỉ gọi thoại.',
      };
    }
  } catch {
    // Fall through to getUserMedia.
  }

  return { ok: true };
}

export interface SignalingMessage {
  type:
    | 'call:offer'
    | 'call:answer'
    | 'call:ice'
    | 'call:hangup'
    | 'call:media-state';
  callId: string;
  payload: unknown;
}

export interface SignalingTransport {
  connect(url: string, token?: string): Promise<void>;
  disconnect(): Promise<void>;
  send(message: SignalingMessage): Promise<void>;
  subscribe(listener: (message: SignalingMessage) => void): () => void;
}

export interface P2pSignalingCallbacks {
  sendOffer: (callId: string, sdp: string) => Promise<unknown>;
  sendAnswer: (callId: string, sdp: string) => Promise<unknown>;
  sendIceCandidate: (callId: string, candidate: IceCandidateJson) => Promise<unknown>;
}

export interface StartP2pPeerOptions {
  callId: string;
  isCaller: boolean;
  iceServers: IceServerEntry[];
  signaling: P2pSignalingCallbacks;
}

export type AcquireMediaResult =
  | { ok: true; mode: WebRtcCapabilities['mode'] }
  | {
      ok: false;
      reason: 'permission-denied' | 'unavailable';
      deniedPermission?: 'microphone' | 'camera';
      canAskAgain?: boolean;
      message: string;
    };

interface MinimalTrack {
  kind: string;
  enabled: boolean;
  stop: () => void;
  onended: (() => void) | null;
  getSettings?: () => { width?: number; height?: number; facingMode?: string };
  _setVolume?: (volume: number) => void;
}

interface MinimalMediaStream {
  getTracks: () => MinimalTrack[];
  getAudioTracks: () => MinimalTrack[];
  getVideoTracks: () => MinimalTrack[];
  toURL?: () => string;
}

interface MinimalSender {
  track: MinimalTrack | null;
  replaceTrack: (track: MinimalTrack | null) => Promise<void>;
}

interface MinimalSessionDescription {
  type?: string;
  sdp?: string;
}

interface MinimalIceCandidate {
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
  toJSON?: () => IceCandidateJson;
}

interface MinimalPeerConnection {
  ontrack: ((event: { streams?: MinimalMediaStream[]; track?: MinimalTrack }) => void) | null;
  onicecandidate: ((event: { candidate: MinimalIceCandidate | null }) => void) | null;
  oniceconnectionstatechange: (() => void) | null;
  iceConnectionState: string;
  signalingState?: string;
  addTrack: (track: MinimalTrack, stream: MinimalMediaStream) => MinimalSender;
  getSenders: () => MinimalSender[];
  createOffer: (options?: { iceRestart?: boolean }) => Promise<MinimalSessionDescription>;
  createAnswer: () => Promise<MinimalSessionDescription>;
  setLocalDescription: (desc?: unknown) => Promise<void>;
  setRemoteDescription: (desc: unknown) => Promise<void>;
  addIceCandidate: (candidate: unknown) => Promise<void>;
  restartIce?: () => void;
  getStats: () => Promise<Map<string, Record<string, unknown>>>;
  close: () => void;
}

interface MinimalAnalyser {
  fftSize: number;
  frequencyBinCount: number;
  getByteTimeDomainData: (array: Uint8Array) => void;
}

interface MinimalAudioContext {
  createMediaStreamSource: (stream: MinimalMediaStream) => {
    connect: (node: MinimalAnalyser) => void;
  };
  createAnalyser: () => MinimalAnalyser;
  close: () => Promise<void>;
}

interface MinimalAudioElement {
  srcObject: unknown;
  autoplay: boolean;
  muted: boolean;
  style?: { display: string };
  setAttribute?: (name: string, value: string) => void;
  play?: () => Promise<void>;
  remove?: () => void;
}

interface MediaDevicesLike {
  getUserMedia: (constraints: unknown) => Promise<MinimalMediaStream>;
  getDisplayMedia?: (constraints: unknown) => Promise<MinimalMediaStream>;
}

type RtcPeerCtor = new (config?: unknown) => MinimalPeerConnection;
type RtcSessionDescriptionCtor = new (init: { type: string; sdp: string }) => unknown;
type RtcIceCandidateCtor = new (init: IceCandidateJson) => unknown;

interface NativeWebRtcRuntime {
  RTCPeerConnection?: RtcPeerCtor;
  RTCSessionDescription?: RtcSessionDescriptionCtor;
  RTCIceCandidate?: RtcIceCandidateCtor;
  MediaStream?: new (tracks?: MinimalTrack[]) => MinimalMediaStream;
  mediaDevices?: MediaDevicesLike;
}

type StatsListener = (snapshot: WebRtcStatsSnapshot) => void;
type StreamListener = () => void;
type IceStateListener = (state: string) => void;

let cachedNativeRuntime: NativeWebRtcRuntime | null | undefined;

/**
 * Lazy-loads @livekit/react-native-webrtc on native platforms so Expo Go
 * (where the native module is absent) falls back cleanly to mock mode.
 */
function getNativeWebRtcRuntime(): NativeWebRtcRuntime | null {
  if (Platform.OS === 'web') return null;
  if (cachedNativeRuntime !== undefined) return cachedNativeRuntime;

  try {
    callAudioSession.ensureNativeWebRtcGlobals();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@livekit/react-native-webrtc') as NativeWebRtcRuntime;
    if (mod && typeof mod.RTCPeerConnection === 'function' && mod.mediaDevices) {
      cachedNativeRuntime = mod;
      return mod;
    }
  } catch {
    // Native WebRTC module is not available in Expo Go.
  }

  cachedNativeRuntime = null;
  return null;
}

function getPeerConnectionCtor(): RtcPeerCtor | null {
  if (Platform.OS !== 'web') {
    return getNativeWebRtcRuntime()?.RTCPeerConnection ?? null;
  }
  if (typeof globalThis === 'undefined') return null;
  const candidate = (globalThis as Record<string, unknown>).RTCPeerConnection;
  return typeof candidate === 'function' ? (candidate as RtcPeerCtor) : null;
}

function createSessionDescription(type: 'offer' | 'answer', sdp: string): unknown {
  if (Platform.OS !== 'web') {
    const Ctor = getNativeWebRtcRuntime()?.RTCSessionDescription;
    if (Ctor) return new Ctor({ type, sdp });
  }
  return { type, sdp };
}

function createIceCandidate(candidate: IceCandidateJson): unknown {
  if (Platform.OS !== 'web') {
    const Ctor = getNativeWebRtcRuntime()?.RTCIceCandidate;
    if (Ctor) return new Ctor(candidate);
  }
  return candidate;
}

function getPlatformMediaDevices(): MediaDevicesLike | null {
  if (Platform.OS !== 'web') {
    const nativeDevices = getNativeWebRtcRuntime()?.mediaDevices;
    if (!nativeDevices || typeof nativeDevices.getUserMedia !== 'function') return null;
    return {
      getUserMedia: nativeDevices.getUserMedia.bind(nativeDevices),
      getDisplayMedia:
        typeof nativeDevices.getDisplayMedia === 'function'
          ? nativeDevices.getDisplayMedia.bind(nativeDevices)
          : undefined,
    };
  }

  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as {
    mediaDevices?: {
      getUserMedia?: (constraints: unknown) => Promise<MinimalMediaStream>;
      getDisplayMedia?: (constraints: unknown) => Promise<MinimalMediaStream>;
    };
  };
  if (!nav.mediaDevices || typeof nav.mediaDevices.getUserMedia !== 'function') return null;
  return {
    getUserMedia: nav.mediaDevices.getUserMedia.bind(nav.mediaDevices),
    getDisplayMedia:
      typeof nav.mediaDevices.getDisplayMedia === 'function'
        ? nav.mediaDevices.getDisplayMedia.bind(nav.mediaDevices)
        : undefined,
  };
}

function serializeCandidate(candidate: MinimalIceCandidate): IceCandidateJson {
  if (typeof candidate.toJSON === 'function') {
    return candidate.toJSON();
  }
  return {
    candidate: candidate.candidate ?? '',
    sdpMid: candidate.sdpMid ?? null,
    sdpMLineIndex: candidate.sdpMLineIndex ?? null,
    usernameFragment: candidate.usernameFragment ?? null,
  };
}

class WebRtcEngine {
  private localStream: MinimalMediaStream | null = null;
  private remoteStream: MinimalMediaStream | null = null;

  // Real 1:1 P2P signaling peer state
  private peerPc: MinimalPeerConnection | null = null;
  private videoSender: MinimalSender | null = null;
  private makingOffer = false;
  private activeCallId: string | null = null;
  private isCaller = false;
  private signalingCallbacks: P2pSignalingCallbacks | null = null;
  private hasRemoteDescription = false;
  private pendingRemoteCandidates: IceCandidateJson[] = [];

  // Local loopback peer state (used only in demo/web-loopback mode)
  private senderPc: MinimalPeerConnection | null = null;
  private receiverPc: MinimalPeerConnection | null = null;
  private remoteAudioEl: MinimalAudioElement | null = null;

  private audioContext: MinimalAudioContext | null = null;
  private analyser: MinimalAnalyser | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private statsListeners = new Set<StatsListener>();
  private streamListeners = new Set<StreamListener>();
  private iceStateListeners = new Set<IceStateListener>();
  private currentQuality: AppSettings['videoQuality'] = 'hd';
  private activeKind: CallKind = 'voice';
  private activeTransport: 'p2p' | 'sfu' | 'relay' = 'p2p';
  private micOn = true;
  private cameraOn = false;
  private onHold = false;
  private mockPhaseTick = 0;
  private lastStatsAudioLevel = 0;

  getCapabilities(): WebRtcCapabilities {
    const base = detectWebRtcCapabilities();
    if (Platform.OS !== 'web') {
      const native = getNativeWebRtcRuntime();
      if (native) {
        return {
          hasNativeWebRtc: true,
          hasMediaDevices: Boolean(native.mediaDevices),
          hasDisplayMedia: Boolean(native.mediaDevices?.getDisplayMedia),
          mode: 'signaling',
        };
      }
    }
    return base;
  }

  getLocalStream(): unknown {
    return this.localStream;
  }

  getRemoteStream(): unknown {
    return this.remoteStream;
  }

  isP2pSignalingActive(): boolean {
    return Boolean(this.peerPc && this.activeCallId && this.signalingCallbacks);
  }

  onIceStateChange(listener: IceStateListener): () => void {
    this.iceStateListeners.add(listener);
    return () => {
      this.iceStateListeners.delete(listener);
    };
  }

  onStats(listener: StatsListener): () => void {
    this.statsListeners.add(listener);
    this.ensureStatsLoop();
    return () => {
      this.statsListeners.delete(listener);
      if (this.statsListeners.size === 0) {
        this.stopStatsLoop();
      }
    };
  }

  onStreamChange(listener: StreamListener): () => void {
    this.streamListeners.add(listener);
    return () => {
      this.streamListeners.delete(listener);
    };
  }

  setTransportKind(transport: 'p2p' | 'sfu' | 'relay'): void {
    this.activeTransport = transport;
  }

  /**
   * Acquires local microphone (and camera for video calls) without creating a loopback peer.
   * Used by real 1:1 P2P flows before sending call:invite or call:accept.
   */
  async prepareLocalMedia(
    kind: CallKind,
    settings: Pick<AppSettings, 'noiseSuppression' | 'videoQuality'>,
    facingMode: 'front' | 'back' = 'front',
  ): Promise<AcquireMediaResult> {
    this.activeKind = kind;
    this.currentQuality = settings.videoQuality;
    this.cameraOn = kind === 'video';
    this.micOn = true;
    this.onHold = false;

    const permCheck = await ensureNativeMediaPermissions(kind);
    if (!permCheck.ok) {
      return {
        ok: false,
        reason: 'permission-denied',
        deniedPermission: permCheck.deniedPermission,
        canAskAgain: permCheck.canAskAgain,
        message: permCheck.message,
      };
    }

    const mediaDevices = getPlatformMediaDevices();
    if (!mediaDevices) {
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Thiết bị chưa hỗ trợ truy cập Micro/Camera trong môi trường này.',
      };
    }

    try {
      const constraints = buildMediaConstraints(kind, settings, facingMode);
      const stream = await mediaDevices.getUserMedia(constraints);
      this.replaceLocalStream(stream);
      this.setupAudioAnalyser(stream);
      this.emitStreamChange();
      this.ensureStatsLoop();
      return { ok: true, mode: 'signaling' };
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        if (kind === 'video') {
          try {
            const audioOnlyConstraints = buildMediaConstraints('voice', settings, facingMode);
            const probeStream = await mediaDevices.getUserMedia(audioOnlyConstraints);
            for (const track of probeStream.getTracks()) {
              track.stop();
            }
            return {
              ok: false,
              reason: 'permission-denied',
              deniedPermission: 'camera',
              canAskAgain: Platform.OS === 'web',
              message:
                'Quyền truy cập Camera bị từ chối. Bạn có thể bật lại quyền hoặc tiếp tục chỉ gọi thoại.',
            };
          } catch {
            // Audio was also denied.
          }
        }
        return {
          ok: false,
          reason: 'permission-denied',
          deniedPermission: 'microphone',
          canAskAgain: Platform.OS === 'web',
          message: 'Quyền truy cập Micro bị từ chối. Vui lòng cấp quyền để thực hiện cuộc gọi.',
        };
      }
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Không thể truy cập Micro hoặc Camera trên thiết bị.',
      };
    }
  }

  /**
   * Creates a real 1:1 RTCPeerConnection using dynamic ICE servers from GET /api/calls/ice-servers.
   * Callee must call this BEFORE emitting call:accept.
   */
  startP2pPeerConnection(options: StartP2pPeerOptions): boolean {
    const PeerCtor = getPeerConnectionCtor();
    if (!PeerCtor) return false;

    this.closePeersOnly();

    this.activeCallId = options.callId;
    this.isCaller = options.isCaller;
    this.signalingCallbacks = options.signaling;
    this.hasRemoteDescription = false;
    this.pendingRemoteCandidates = [];

    const rtcConfig = buildRtcConfiguration(options.iceServers);
    const pc = new PeerCtor(rtcConfig);
    this.peerPc = pc;

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.activeCallId || !this.signalingCallbacks) return;
      const json = serializeCandidate(event.candidate);
      void this.signalingCallbacks.sendIceCandidate(this.activeCallId, json).catch(() => {});
    };

    pc.oniceconnectionstatechange = () => {
      if (this.peerPc !== pc) return;
      this.emitIceState(pc.iceConnectionState);
    };

    pc.ontrack = (event) => {
      const incoming = event.streams?.[0];
      if (incoming) {
        this.remoteStream = incoming;
        this.applyRemoteTrackHoldState(incoming);
        this.attachRemoteWebAudio(incoming);
        void callAudioSession.reassertCurrentRoute();
        this.emitStreamChange();
        return;
      }
      if (event.track) {
        const existingTracks = this.remoteStream?.getTracks() ?? [];
        const hasTrack = existingTracks.includes(event.track);
        this.remoteStream = this.combineTracks(
          hasTrack ? existingTracks : [...existingTracks, event.track],
        );
        this.applyRemoteTrackHoldState(this.remoteStream);
        this.attachRemoteWebAudio(this.remoteStream);
        void callAudioSession.reassertCurrentRoute();
        this.emitStreamChange();
      }
    };

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        const sender = pc.addTrack(track, this.localStream);
        if (track.kind === 'video') {
          this.videoSender = sender;
        }
      }
    }

    this.ensureStatsLoop();
    return true;
  }

  async createAndSendOffer(options?: { iceRestart?: boolean }): Promise<boolean> {
    if (!this.peerPc || !this.activeCallId || !this.signalingCallbacks) return false;
    this.makingOffer = true;
    try {
      if (options?.iceRestart) {
        this.peerPc.restartIce?.();
      }
      const offer = await this.peerPc.createOffer(
        options?.iceRestart ? { iceRestart: true } : undefined,
      );
      await this.peerPc.setLocalDescription(offer);
      if (offer.sdp) {
        await this.signalingCallbacks.sendOffer(this.activeCallId, offer.sdp);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      this.makingOffer = false;
    }
  }

  async handleRemoteOffer(callId: string, sdp: string): Promise<boolean> {
    if (!this.peerPc || !this.signalingCallbacks || this.activeCallId !== callId) {
      return false;
    }
    try {
      const offerCollision =
        this.makingOffer ||
        (Boolean(this.peerPc.signalingState) && this.peerPc.signalingState !== 'stable');
      if (offerCollision) {
        if (this.isCaller) {
          // Impolite peer ignores colliding offer to prevent glare.
          return false;
        }
        await this.peerPc.setLocalDescription({ type: 'rollback' }).catch(() => {});
      }

      await this.peerPc.setRemoteDescription(createSessionDescription('offer', sdp));
      this.hasRemoteDescription = true;
      await this.flushPendingIceCandidates();
      const answer = await this.peerPc.createAnswer();
      await this.peerPc.setLocalDescription(answer);
      if (answer.sdp) {
        await this.signalingCallbacks.sendAnswer(callId, answer.sdp);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async handleRemoteAnswer(callId: string, sdp: string): Promise<boolean> {
    if (!this.peerPc || this.activeCallId !== callId) {
      return false;
    }
    try {
      await this.peerPc.setRemoteDescription(createSessionDescription('answer', sdp));
      this.hasRemoteDescription = true;
      await this.flushPendingIceCandidates();
      return true;
    } catch {
      return false;
    }
  }

  async addRemoteIceCandidate(callId: string, candidate: IceCandidateJson): Promise<void> {
    if (!this.peerPc || this.activeCallId !== callId) return;
    if (!this.hasRemoteDescription) {
      this.pendingRemoteCandidates.push(candidate);
      return;
    }
    try {
      await this.peerPc.addIceCandidate(createIceCandidate(candidate));
    } catch {
      // Ignore stale or invalid ICE candidates.
    }
  }

  /**
   * Demo / loopback session starter used when running without a live signaling backend.
   */
  async startSession(
    kind: CallKind,
    settings: Pick<AppSettings, 'noiseSuppression' | 'videoQuality'>,
    facingMode: 'front' | 'back' = 'front',
  ): Promise<AcquireMediaResult> {
    this.activeKind = kind;
    this.currentQuality = settings.videoQuality;
    this.cameraOn = kind === 'video';
    this.micOn = true;
    this.onHold = false;

    const capabilities = this.getCapabilities();
    const mediaDevices = getPlatformMediaDevices();

    if (Platform.OS === 'web' && mediaDevices && capabilities.hasNativeWebRtc) {
      try {
        const constraints = buildMediaConstraints(kind, settings, facingMode);
        const stream = await mediaDevices.getUserMedia(constraints);
        this.replaceLocalStream(stream);
        this.setupAudioAnalyser(stream);
        await this.setupLoopbackPeer();
        this.emitStreamChange();
        this.ensureStatsLoop();
        return { ok: true, mode: 'web-loopback' };
      } catch (error) {
        const name = error instanceof Error ? error.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          return {
            ok: false,
            reason: 'permission-denied',
            message: 'Trình duyệt đang chặn quyền Micro hoặc Camera. Hãy cho phép rồi thử lại.',
          };
        }
        this.ensureStatsLoop();
        return { ok: true, mode: 'mock' };
      }
    }

    this.ensureStatsLoop();
    return { ok: true, mode: capabilities.mode === 'signaling' ? 'signaling' : 'mock' };
  }

  async setMicEnabled(enabled: boolean): Promise<void> {
    this.micOn = enabled;
    const stream = this.localStream;
    if (stream) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = enabled && !this.onHold;
      }
    }
  }

  async setCameraEnabled(
    enabled: boolean,
    settings: Pick<AppSettings, 'noiseSuppression' | 'videoQuality'>,
    facingMode: 'front' | 'back' = 'front',
  ): Promise<AcquireMediaResult> {
    this.cameraOn = enabled;
    const mediaDevices = getPlatformMediaDevices();

    if (mediaDevices) {
      const existingVideo = this.localStream?.getVideoTracks() ?? [];
      if (enabled && existingVideo.length === 0) {
        const camPerm = await ensureNativeCameraPermission();
        if (!camPerm.ok) {
          this.cameraOn = false;
          return {
            ok: false,
            reason: 'permission-denied',
            deniedPermission: 'camera',
            canAskAgain: camPerm.canAskAgain,
            message: camPerm.message,
          };
        }

        try {
          const videoConstraints = buildMediaConstraints('video', settings, facingMode);
          const camStream = await mediaDevices.getUserMedia({
            audio: false,
            video: videoConstraints.video,
          });
          const newTrack = camStream.getVideoTracks()[0];
          if (newTrack) {
            if (this.localStream) {
              this.localStream = this.combineTracks([
                ...this.localStream.getAudioTracks(),
                newTrack,
              ]);
            } else {
              this.localStream = camStream;
            }
            await this.rebindVideoTrack(newTrack);
            this.emitStreamChange();
          }
          return { ok: true, mode: this.isP2pSignalingActive() ? 'signaling' : 'web-loopback' };
        } catch (error) {
          const name = error instanceof Error ? error.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            this.cameraOn = false;
            return {
              ok: false,
              reason: 'permission-denied',
              deniedPermission: 'camera',
              canAskAgain: Platform.OS === 'web',
              message:
                'Quyền truy cập Camera bị từ chối. Bạn có thể mở Cài đặt để bật quyền hoặc tiếp tục chỉ gọi thoại.',
            };
          }
          if (this.isP2pSignalingActive()) {
            // Do not tell the peer the camera is on when it could not be opened.
            this.cameraOn = false;
            return {
              ok: false,
              reason: 'unavailable',
              message: 'Không thể mở Camera trên thiết bị.',
            };
          }
          return { ok: true, mode: 'mock' };
        }
      }

      for (const track of existingVideo) {
        track.enabled = enabled && !this.onHold;
      }
      this.emitStreamChange();
      return { ok: true, mode: this.isP2pSignalingActive() ? 'signaling' : 'web-loopback' };
    }

    return { ok: true, mode: 'mock' };
  }

  /**
   * Fully stops the local video track and clears the sender so the hardware
   * camera indicator turns off when downgrading to a voice-only call.
   */
  async stopVideoCapture(): Promise<void> {
    this.cameraOn = false;
    this.activeKind = 'voice';
    const videoTracks = this.localStream?.getVideoTracks() ?? [];
    if (videoTracks.length > 0) {
      for (const track of videoTracks) {
        track.stop();
      }
      const audioTracks = this.localStream?.getAudioTracks() ?? [];
      this.localStream = audioTracks.length > 0 ? this.combineTracks(audioTracks) : null;
    }

    const targetPc = this.peerPc ?? this.senderPc;
    const sender =
      this.videoSender ?? targetPc?.getSenders().find((s) => s.track?.kind === 'video') ?? null;
    if (sender) {
      await sender.replaceTrack(null).catch(() => {});
    }
    this.emitStreamChange();
  }

  /**
   * Flips between the front and back cameras by capturing a new track and swapping it into the
   * sender. The native `_switchCamera()` helper cannot be used: applyConstraints() in
   * @livekit/react-native-webrtc 150 always keeps the facingMode the track was captured with.
   *
   * Returns the facing that is live afterwards, or null when no camera could be opened.
   */
  async switchCamera(
    settings: Pick<AppSettings, 'noiseSuppression' | 'videoQuality'>,
    nextFacing: 'front' | 'back',
  ): Promise<'front' | 'back' | null> {
    const mediaDevices = getPlatformMediaDevices();
    if (!mediaDevices || !this.localStream) return nextFacing;
    if (!this.cameraOn) return null;

    const pc = this.peerPc ?? this.senderPc;
    const sender =
      this.videoSender ?? pc?.getSenders().find((s) => s.track?.kind === 'video') ?? null;
    this.videoSender = sender;

    // Most phones cannot open both cameras at once, so release the old one first.
    const oldTracks = this.localStream.getVideoTracks();
    const audioOnlyStream = this.combineTracks(this.localStream.getAudioTracks());
    this.localStream = audioOnlyStream;
    await sender?.replaceTrack(null).catch(() => {});
    for (const track of oldTracks) {
      track.stop();
    }

    // False once the call ended or the camera was turned off while we were waiting.
    const isCurrent = () => this.localStream === audioOnlyStream && this.cameraOn;
    const previousFacing = nextFacing === 'front' ? 'back' : 'front';

    for (const facing of [nextFacing, previousFacing] as const) {
      if (!isCurrent()) return null;
      try {
        const stream = await mediaDevices.getUserMedia({
          audio: false,
          video: buildMediaConstraints('video', settings, facing).video,
        });
        const track = stream.getVideoTracks()[0];
        if (!track) continue;
        if (!isCurrent()) {
          track.stop();
          return null;
        }

        track.enabled = !this.onHold;
        this.localStream = this.combineTracks([...audioOnlyStream.getAudioTracks(), track]);
        await this.rebindVideoTrack(track);
        this.emitStreamChange();

        // Devices with a single camera silently fall back to the one they have.
        const actual = track.getSettings?.().facingMode;
        if (actual === 'environment') return 'back';
        if (actual === 'user') return 'front';
        return facing;
      } catch {
        // Try to reopen the previous camera.
      }
    }

    if (isCurrent()) {
      this.cameraOn = false;
      this.emitStreamChange();
    }
    return null;
  }

  async setHold(onHold: boolean): Promise<void> {
    this.onHold = onHold;
    if (this.remoteAudioEl) {
      this.remoteAudioEl.muted = onHold;
    }
    this.applyRemoteTrackHoldState(this.remoteStream);
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !onHold && this.micOn;
      }
      for (const track of this.localStream.getVideoTracks()) {
        track.enabled = !onHold && this.cameraOn;
      }
    }
    this.emitStreamChange();
  }

  /**
   * Performs ICE restart.
   * Per backend rules, in P2P signaling mode ONLY the caller sends a new offer with iceRestart: true.
   */
  async restartIce(): Promise<boolean> {
    if (this.peerPc && this.activeCallId && this.signalingCallbacks) {
      if (!this.isCaller) {
        return true;
      }
      return this.createAndSendOffer({ iceRestart: true });
    }

    if (this.senderPc && this.receiverPc) {
      try {
        this.senderPc.restartIce?.();
        const offer = await this.senderPc.createOffer({ iceRestart: true });
        await this.senderPc.setLocalDescription(offer);
        await this.receiverPc.setRemoteDescription(offer);
        const answer = await this.receiverPc.createAnswer();
        await this.receiverPc.setLocalDescription(answer);
        await this.senderPc.setRemoteDescription(answer);
        return true;
      } catch {
        return false;
      }
    }

    return true;
  }

  async dispose(): Promise<void> {
    this.stopStatsLoop();
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    this.remoteStream = null;
    this.lastStatsAudioLevel = 0;
    this.attachRemoteWebAudio(null);
    this.closePeersOnly();
    if (this.audioContext) {
      await this.audioContext.close().catch(() => {});
      this.audioContext = null;
      this.analyser = null;
    }
    this.emitStreamChange();
  }

  private closePeersOnly(): void {
    this.peerPc?.close();
    this.peerPc = null;
    this.videoSender = null;
    this.makingOffer = false;
    this.activeCallId = null;
    this.isCaller = false;
    this.signalingCallbacks = null;
    this.hasRemoteDescription = false;
    this.pendingRemoteCandidates = [];

    this.senderPc?.close();
    this.receiverPc?.close();
    this.senderPc = null;
    this.receiverPc = null;
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (!this.peerPc || this.pendingRemoteCandidates.length === 0) return;
    const queued = [...this.pendingRemoteCandidates];
    this.pendingRemoteCandidates = [];
    for (const candidate of queued) {
      try {
        await this.peerPc.addIceCandidate(createIceCandidate(candidate));
      } catch {
        // Ignore invalid queued candidates.
      }
    }
  }

  private replaceLocalStream(stream: MinimalMediaStream): void {
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
    }
    this.localStream = stream;
  }

  private combineTracks(tracks: MinimalTrack[]): MinimalMediaStream {
    const NativeMediaStream =
      Platform.OS !== 'web' ? getNativeWebRtcRuntime()?.MediaStream : undefined;
    const WebMediaStream = (globalThis as Record<string, unknown>).MediaStream as
      | (new (tracks?: MinimalTrack[]) => MinimalMediaStream)
      | undefined;
    const MediaStreamCtor = NativeMediaStream ?? WebMediaStream;

    if (typeof MediaStreamCtor === 'function') {
      return new MediaStreamCtor(tracks);
    }
    return {
      getTracks: () => tracks,
      getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
      getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
    };
  }

  private async setupLoopbackPeer(): Promise<void> {
    const PeerCtor = getPeerConnectionCtor();
    if (!PeerCtor || !this.localStream) return;

    this.closePeersOnly();

    const rtcConfig = buildRtcConfiguration();
    const sender = new PeerCtor(rtcConfig);
    const receiver = new PeerCtor(rtcConfig);
    this.senderPc = sender;
    this.receiverPc = receiver;

    sender.onicecandidate = (event) => {
      if (event.candidate) {
        void receiver.addIceCandidate(event.candidate).catch(() => {});
      }
    };
    receiver.onicecandidate = (event) => {
      if (event.candidate) {
        void sender.addIceCandidate(event.candidate).catch(() => {});
      }
    };
    receiver.ontrack = (event) => {
      const incoming = event.streams?.[0];
      if (incoming) {
        this.remoteStream = incoming;
        this.attachRemoteWebAudio(incoming);
        this.emitStreamChange();
      }
    };

    for (const track of this.localStream.getTracks()) {
      sender.addTrack(track, this.localStream);
    }

    const offer = await sender.createOffer();
    await sender.setLocalDescription(offer);
    await receiver.setRemoteDescription(offer);
    const answer = await receiver.createAnswer();
    await receiver.setLocalDescription(answer);
    await sender.setRemoteDescription(answer);
  }

  private async rebindVideoTrack(nextTrack: MinimalTrack): Promise<void> {
    const targetPc = this.peerPc ?? this.senderPc;
    if (!targetPc || !this.localStream) return;

    const videoSender =
      this.videoSender ?? targetPc.getSenders().find((s) => s.track?.kind === 'video') ?? null;
    if (videoSender) {
      this.videoSender = videoSender;
      await videoSender.replaceTrack(nextTrack).catch(() => {});
      return;
    }

    const sender = targetPc.addTrack(nextTrack, this.localStream);
    this.videoSender = sender;
    if (this.peerPc) {
      await this.createAndSendOffer();
    } else {
      await this.restartIce();
    }
  }

  private setupAudioAnalyser(stream: MinimalMediaStream): void {
    if (Platform.OS !== 'web' || typeof globalThis === 'undefined') return;
    const AudioCtx =
      (
        globalThis as unknown as {
          AudioContext?: new () => MinimalAudioContext;
          webkitAudioContext?: new () => MinimalAudioContext;
        }
      ).AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: new () => MinimalAudioContext })
        .webkitAudioContext;

    if (!AudioCtx || stream.getAudioTracks().length === 0) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.audioContext = ctx;
      this.analyser = analyser;
    } catch {
      this.audioContext = null;
      this.analyser = null;
    }
  }

  private readAudioLevel(): number {
    if (this.onHold) return 0;
    if (this.analyser) {
      if (!this.micOn) return 0;
      const buffer = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.getByteTimeDomainData(buffer);
      let peak = 0;
      for (const sample of buffer) {
        const normalized = Math.abs(sample - 128) / 128;
        if (normalized > peak) peak = normalized;
      }
      return Math.min(1, peak * 2.4);
    }
    if (this.peerPc || this.senderPc) {
      return this.micOn ? this.lastStatsAudioLevel : 0;
    }
    if (!this.micOn) return 0;
    this.mockPhaseTick += 1;
    const wave = 0.48 + 0.36 * Math.sin(this.mockPhaseTick * 0.9);
    return Math.max(0.15, Math.min(0.95, wave));
  }

  private applyRemoteTrackHoldState(stream: MinimalMediaStream | null): void {
    if (!stream) return;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !this.onHold;
      track._setVolume?.(this.onHold ? 0 : 1.0);
    }
  }

  private async collectStatsSnapshot(): Promise<WebRtcStatsSnapshot> {
    const audioLevel = this.readAudioLevel();
    let latencyMs = 46;
    let packetLossPct = 0;
    let transport: 'p2p' | 'sfu' | 'relay' = this.activeTransport;
    let resolution =
      this.activeKind === 'voice' ? 'Opus 48kHz' : getVideoProfileLabel(this.currentQuality);

    const statsPc = this.peerPc ?? this.senderPc;
    if (statsPc && typeof statsPc.getStats === 'function') {
      try {
        const report = await statsPc.getStats();
        let selectedLocalCandidateId: string | null = null;
        let selectedRemoteCandidateId: string | null = null;
        let detectedAudioLevel = 0;
        const candidateTypes = new Map<string, string>();

        report.forEach((stat) => {
          if (
            typeof stat.audioLevel === 'number' &&
            ((stat.type === 'media-source' && stat.kind === 'audio' && this.micOn && !this.onHold) ||
              (stat.type === 'inbound-rtp' && stat.kind === 'audio' && !this.onHold))
          ) {
            if (stat.audioLevel > detectedAudioLevel) {
              detectedAudioLevel = stat.audioLevel;
            }
          }
          if (
            (stat.type === 'local-candidate' || stat.type === 'remote-candidate') &&
            typeof stat.id === 'string' &&
            typeof stat.candidateType === 'string'
          ) {
            candidateTypes.set(stat.id, stat.candidateType);
          }
          if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
            const rtt =
              typeof stat.currentRoundTripTime === 'number' ? stat.currentRoundTripTime : 0;
            if (rtt > 0) latencyMs = Math.max(8, Math.round(rtt * 1000));
            if (typeof stat.localCandidateId === 'string') {
              selectedLocalCandidateId = stat.localCandidateId;
            }
            if (typeof stat.remoteCandidateId === 'string') {
              selectedRemoteCandidateId = stat.remoteCandidateId;
            }
          }
          if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
            const width = typeof stat.frameWidth === 'number' ? stat.frameWidth : 0;
            const height = typeof stat.frameHeight === 'number' ? stat.frameHeight : 0;
            if (width > 0 && height > 0) {
              resolution = height >= 720 ? `HD ${height}p` : `${width}x${height}`;
            }
          }
          if (stat.type === 'remote-inbound-rtp') {
            const lost = typeof stat.packetsLost === 'number' ? stat.packetsLost : 0;
            if (lost > 0) {
              packetLossPct = Math.min(100, Math.round(lost));
            }
          }
        });

        this.lastStatsAudioLevel = Math.min(1, detectedAudioLevel * 3.2);

        if (this.activeTransport !== 'sfu' && (selectedLocalCandidateId || selectedRemoteCandidateId)) {
          const localType = selectedLocalCandidateId
            ? candidateTypes.get(selectedLocalCandidateId)
            : undefined;
          const remoteType = selectedRemoteCandidateId
            ? candidateTypes.get(selectedRemoteCandidateId)
            : undefined;
          transport = localType === 'relay' || remoteType === 'relay' ? 'relay' : 'p2p';
        }
      } catch {
        // Fallback to default snapshot values.
      }
    }

    return {
      resolution,
      transport,
      latencyMs,
      packetLossPct,
      audioLevel,
    };
  }

  private ensureStatsLoop(): void {
    if (this.statsTimer || this.statsListeners.size === 0) return;
    this.statsTimer = setInterval(() => {
      void this.collectStatsSnapshot().then((snapshot) => {
        for (const listener of this.statsListeners) {
          listener(snapshot);
        }
      });
    }, 800);
  }

  private stopStatsLoop(): void {
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private attachRemoteWebAudio(stream: MinimalMediaStream | null): void {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    if (!stream) {
      if (this.remoteAudioEl) {
        this.remoteAudioEl.srcObject = null;
        this.remoteAudioEl.remove?.();
        this.remoteAudioEl = null;
      }
      return;
    }

    if (!this.remoteAudioEl) {
      const el = document.createElement('audio') as unknown as MinimalAudioElement;
      el.autoplay = true;
      el.setAttribute?.('playsinline', 'true');
      if (el.style) el.style.display = 'none';
      document.body?.appendChild(el as unknown as Node);
      this.remoteAudioEl = el;
    }

    this.remoteAudioEl.muted = this.onHold;
    this.remoteAudioEl.srcObject = stream;
    void this.remoteAudioEl.play?.().catch(() => {});
  }

  private emitStreamChange(): void {
    for (const listener of this.streamListeners) {
      listener();
    }
  }

  private emitIceState(state: string): void {
    for (const listener of this.iceStateListeners) {
      listener(state);
    }
  }
}

export const webRtcEngine = new WebRtcEngine();

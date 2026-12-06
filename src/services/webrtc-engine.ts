import { Platform } from 'react-native';

import type { AppSettings, CallKind } from '@/types';

import {
  buildMediaConstraints,
  buildRtcConfiguration,
  detectWebRtcCapabilities,
  getVideoProfileLabel,
  type WebRtcCapabilities,
  type WebRtcStatsSnapshot,
} from './webrtc-config';

export interface SignalingMessage {
  type:
    | 'call:offer'
    | 'call:answer'
    | 'call:ice'
    | 'call:hangup'
    | 'call:media-state'
    | 'call:screen-share';
  callId: string;
  payload: unknown;
}

export interface SignalingTransport {
  connect(url: string, token?: string): Promise<void>;
  disconnect(): Promise<void>;
  send(message: SignalingMessage): Promise<void>;
  subscribe(listener: (message: SignalingMessage) => void): () => void;
}

export type AcquireMediaResult =
  | { ok: true; mode: WebRtcCapabilities['mode'] }
  | { ok: false; reason: 'permission-denied' | 'unavailable'; message: string };

interface MinimalTrack {
  kind: string;
  enabled: boolean;
  stop: () => void;
  onended: (() => void) | null;
  getSettings?: () => { width?: number; height?: number };
}

interface MinimalMediaStream {
  getTracks: () => MinimalTrack[];
  getAudioTracks: () => MinimalTrack[];
  getVideoTracks: () => MinimalTrack[];
}

interface MinimalSender {
  track: MinimalTrack | null;
  replaceTrack: (track: MinimalTrack | null) => Promise<void>;
}

interface MinimalPeerConnection {
  ontrack: ((event: { streams: MinimalMediaStream[] }) => void) | null;
  onicecandidate: ((event: { candidate: unknown }) => void) | null;
  oniceconnectionstatechange: (() => void) | null;
  iceConnectionState: string;
  addTrack: (track: MinimalTrack, stream: MinimalMediaStream) => MinimalSender;
  getSenders: () => MinimalSender[];
  createOffer: (options?: { iceRestart?: boolean }) => Promise<unknown>;
  createAnswer: () => Promise<unknown>;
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
  createMediaStreamSource: (stream: MinimalMediaStream) => { connect: (node: MinimalAnalyser) => void };
  createAnalyser: () => MinimalAnalyser;
  close: () => Promise<void>;
}

type RtcPeerCtor = new (config?: unknown) => MinimalPeerConnection;

type StatsListener = (snapshot: WebRtcStatsSnapshot) => void;
type StreamListener = () => void;

function getPeerConnectionCtor(): RtcPeerCtor | null {
  if (typeof globalThis === 'undefined') return null;
  const candidate = (globalThis as Record<string, unknown>).RTCPeerConnection;
  return typeof candidate === 'function' ? (candidate as RtcPeerCtor) : null;
}

function getWebMediaDevices():
  | {
      getUserMedia: (constraints: unknown) => Promise<MinimalMediaStream>;
      getDisplayMedia?: (constraints: unknown) => Promise<MinimalMediaStream>;
    }
  | null {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return null;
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

class WebRtcEngine {
  private localStream: MinimalMediaStream | null = null;
  private remoteStream: MinimalMediaStream | null = null;
  private displayStream: MinimalMediaStream | null = null;
  private senderPc: MinimalPeerConnection | null = null;
  private receiverPc: MinimalPeerConnection | null = null;
  private audioContext: MinimalAudioContext | null = null;
  private analyser: MinimalAnalyser | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private statsListeners = new Set<StatsListener>();
  private streamListeners = new Set<StreamListener>();
  private screenShareEndedCallback: (() => void) | null = null;
  private currentQuality: AppSettings['videoQuality'] = 'hd';
  private activeKind: CallKind = 'voice';
  private activeTransport: 'p2p' | 'sfu' | 'relay' = 'p2p';
  private micOn = true;
  private cameraOn = false;
  private onHold = false;
  private mockPhaseTick = 0;

  getCapabilities(): WebRtcCapabilities {
    return detectWebRtcCapabilities();
  }

  getLocalStream(): unknown {
    return this.localStream;
  }

  getRemoteStream(): unknown {
    return this.remoteStream;
  }

  getDisplayStream(): unknown {
    return this.displayStream;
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

  setTransportKind(transport: 'p2p' | 'sfu' | 'relay') {
    this.activeTransport = transport;
  }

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
    const mediaDevices = getWebMediaDevices();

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
            message: 'Trình duyệt đã từ chối quyền truy cập micro hoặc camera.',
          };
        }
        // Fallback to mock media when running in headless or device-less environments.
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
    const mediaDevices = getWebMediaDevices();

    if (Platform.OS === 'web' && mediaDevices) {
      const existingVideo = this.localStream?.getVideoTracks() ?? [];
      if (enabled && existingVideo.length === 0) {
        try {
          const videoConstraints = buildMediaConstraints('video', settings, facingMode);
          const camStream = await mediaDevices.getUserMedia({
            audio: false,
            video: videoConstraints.video,
          });
          const newTrack = camStream.getVideoTracks()[0];
          if (newTrack) {
            if (this.localStream) {
              const combined = this.combineTracks([
                ...this.localStream.getAudioTracks(),
                newTrack,
              ]);
              this.localStream = combined;
            } else {
              this.localStream = camStream;
            }
            await this.rebindLoopbackVideoTrack(newTrack);
            this.emitStreamChange();
          }
          return { ok: true, mode: 'web-loopback' };
        } catch (error) {
          const name = error instanceof Error ? error.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            this.cameraOn = false;
            return {
              ok: false,
              reason: 'permission-denied',
              message: 'Quyền sử dụng camera đã bị từ chối.',
            };
          }
          return { ok: true, mode: 'mock' };
        }
      }

      for (const track of existingVideo) {
        track.enabled = enabled && !this.onHold;
      }
      this.emitStreamChange();
      return { ok: true, mode: 'web-loopback' };
    }

    return { ok: true, mode: 'mock' };
  }

  async switchCamera(
    settings: Pick<AppSettings, 'noiseSuppression' | 'videoQuality'>,
    nextFacing: 'front' | 'back',
  ): Promise<void> {
    if (Platform.OS !== 'web') return;
    const mediaDevices = getWebMediaDevices();
    if (!mediaDevices || !this.cameraOn) return;

    try {
      const constraints = buildMediaConstraints('video', settings, nextFacing);
      const nextStream = await mediaDevices.getUserMedia({
        audio: false,
        video: constraints.video,
      });
      const nextTrack = nextStream.getVideoTracks()[0];
      if (!nextTrack) return;

      for (const oldTrack of this.localStream?.getVideoTracks() ?? []) {
        oldTrack.stop();
      }
      const audioTracks = this.localStream?.getAudioTracks() ?? [];
      this.localStream = this.combineTracks([...audioTracks, nextTrack]);
      await this.rebindLoopbackVideoTrack(nextTrack);
      this.emitStreamChange();
    } catch {
      // Ignore camera flip failures on single-camera devices.
    }
  }

  async setHold(onHold: boolean): Promise<void> {
    this.onHold = onHold;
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

  async startScreenShare(onEnded?: () => void): Promise<boolean> {
    this.screenShareEndedCallback = onEnded ?? null;
    const mediaDevices = getWebMediaDevices();

    if (Platform.OS === 'web' && mediaDevices?.getDisplayMedia) {
      try {
        const display = await mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 24 } },
          audio: false,
        });
        this.stopDisplayStreamOnly();
        this.displayStream = display;
        const displayTrack = display.getVideoTracks()[0];
        if (displayTrack) {
          displayTrack.onended = () => {
            void this.stopScreenShare();
            this.screenShareEndedCallback?.();
          };
          await this.rebindLoopbackVideoTrack(displayTrack);
        }
        this.emitStreamChange();
        return true;
      } catch {
        return false;
      }
    }

    return true;
  }

  async stopScreenShare(): Promise<void> {
    this.stopDisplayStreamOnly();
    const cameraTrack = this.localStream?.getVideoTracks()[0] ?? null;
    if (cameraTrack) {
      cameraTrack.enabled = this.cameraOn && !this.onHold;
      await this.rebindLoopbackVideoTrack(cameraTrack);
    }
    this.emitStreamChange();
  }

  async restartIce(): Promise<boolean> {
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
    this.screenShareEndedCallback = null;
    this.stopDisplayStreamOnly();
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    this.remoteStream = null;
    this.senderPc?.close();
    this.receiverPc?.close();
    this.senderPc = null;
    this.receiverPc = null;
    if (this.audioContext) {
      await this.audioContext.close().catch(() => {});
      this.audioContext = null;
      this.analyser = null;
    }
    this.emitStreamChange();
  }

  private replaceLocalStream(stream: MinimalMediaStream) {
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
    }
    this.localStream = stream;
  }

  private stopDisplayStreamOnly() {
    if (this.displayStream) {
      for (const track of this.displayStream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.displayStream = null;
    }
  }

  private combineTracks(tracks: MinimalTrack[]): MinimalMediaStream {
    const MediaStreamCtor = (globalThis as Record<string, unknown>).MediaStream as
      | (new (tracks?: MinimalTrack[]) => MinimalMediaStream)
      | undefined;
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

    this.senderPc?.close();
    this.receiverPc?.close();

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

  private async rebindLoopbackVideoTrack(nextTrack: MinimalTrack): Promise<void> {
    if (!this.senderPc || !this.localStream) return;
    const videoSender = this.senderPc.getSenders().find((s) => s.track?.kind === 'video');
    if (videoSender) {
      await videoSender.replaceTrack(nextTrack).catch(() => {});
      return;
    }
    this.senderPc.addTrack(nextTrack, this.localStream);
    await this.restartIce();
  }

  private setupAudioAnalyser(stream: MinimalMediaStream) {
    if (Platform.OS !== 'web' || typeof globalThis === 'undefined') return;
    const AudioCtx = (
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
    if (!this.micOn || this.onHold) return 0;
    if (this.analyser) {
      const buffer = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.getByteTimeDomainData(buffer);
      let peak = 0;
      for (const sample of buffer) {
        const normalized = Math.abs(sample - 128) / 128;
        if (normalized > peak) peak = normalized;
      }
      return Math.min(1, peak * 2.4);
    }
    this.mockPhaseTick += 1;
    const wave = 0.48 + 0.36 * Math.sin(this.mockPhaseTick * 0.9);
    return Math.max(0.15, Math.min(0.95, wave));
  }

  private async collectStatsSnapshot(): Promise<WebRtcStatsSnapshot> {
    const audioLevel = this.readAudioLevel();
    let latencyMs = 46;
    let packetLossPct = 0;
    let resolution =
      this.activeKind === 'voice' ? 'Opus 48kHz' : getVideoProfileLabel(this.currentQuality);

    if (this.senderPc && typeof this.senderPc.getStats === 'function') {
      try {
        const report = await this.senderPc.getStats();
        report.forEach((stat) => {
          if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
            const rtt = typeof stat.currentRoundTripTime === 'number' ? stat.currentRoundTripTime : 0;
            if (rtt > 0) latencyMs = Math.max(8, Math.round(rtt * 1000));
          }
          if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
            const width = typeof stat.frameWidth === 'number' ? stat.frameWidth : 0;
            const height = typeof stat.frameHeight === 'number' ? stat.frameHeight : 0;
            if (width > 0 && height > 0) {
              resolution = height >= 720 ? `HD ${height}p` : `${width}×${height}`;
            }
          }
          if (stat.type === 'remote-inbound-rtp') {
            const lost = typeof stat.packetsLost === 'number' ? stat.packetsLost : 0;
            if (lost > 0) {
              packetLossPct = Math.min(100, Math.round(lost));
            }
          }
        });
      } catch {
        // Fallback to default snapshot values.
      }
    }

    return {
      resolution,
      transport: this.activeTransport,
      latencyMs,
      packetLossPct,
      audioLevel,
    };
  }

  private ensureStatsLoop() {
    if (this.statsTimer || this.statsListeners.size === 0) return;
    this.statsTimer = setInterval(() => {
      void this.collectStatsSnapshot().then((snapshot) => {
        for (const listener of this.statsListeners) {
          listener(snapshot);
        }
      });
    }, 800);
  }

  private stopStatsLoop() {
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private emitStreamChange() {
    for (const listener of this.streamListeners) {
      listener();
    }
  }
}

export const webRtcEngine = new WebRtcEngine();

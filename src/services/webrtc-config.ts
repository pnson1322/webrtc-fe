import { env } from '@/config/env';
import type { AppSettings, CallKind } from '@/types';

export type VideoQualityPreset = AppSettings['videoQuality'];

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RtcConfigSnapshot {
  iceServers: IceServerEntry[];
  iceCandidatePoolSize: number;
  bundlePolicy: 'max-bundle';
  rtcpMuxPolicy: 'require';
}

export interface WebRtcCapabilities {
  hasNativeWebRtc: boolean;
  hasMediaDevices: boolean;
  hasDisplayMedia: boolean;
  mode: 'web-loopback' | 'signaling' | 'mock';
}

export interface WebRtcStatsSnapshot {
  resolution: string;
  transport: 'p2p' | 'sfu' | 'relay';
  latencyMs: number;
  packetLossPct: number;
  audioLevel: number;
}

export interface MediaConstraintsConfig {
  audio:
    | boolean
    | {
        echoCancellation: boolean;
        noiseSuppression: boolean;
        autoGainControl: boolean;
      };
  video:
    | boolean
    | {
        facingMode: 'user' | 'environment';
        width: { ideal: number };
        height: { ideal: number };
        frameRate: { ideal: number; max: number };
      };
}

const DEFAULT_STUN_SERVERS: IceServerEntry[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const VIDEO_PROFILES: Record<
  VideoQualityPreset,
  { width: number; height: number; frameRate: number; label: string }
> = {
  saver: { width: 640, height: 360, frameRate: 15, label: 'SD 360p' },
  auto: { width: 960, height: 540, frameRate: 24, label: 'HD 540p' },
  hd: { width: 1280, height: 720, frameRate: 30, label: 'HD 720p' },
};

export function getVideoProfileLabel(quality: VideoQualityPreset): string {
  return VIDEO_PROFILES[quality].label;
}

export function buildRtcConfiguration(dynamicIceServers?: IceServerEntry[]): RtcConfigSnapshot {
  if (dynamicIceServers) {
    return {
      iceServers: dynamicIceServers,
      iceCandidatePoolSize: 4,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    };
  }

  const iceServers: IceServerEntry[] = [...DEFAULT_STUN_SERVERS];
  if (env.turnUrl) {
    iceServers.push({ urls: env.turnUrl });
  }
  return {
    iceServers,
    iceCandidatePoolSize: 4,
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
  };
}

export function buildMediaConstraints(
  kind: CallKind,
  settings: Pick<AppSettings, 'noiseSuppression' | 'videoQuality'>,
  facingMode: 'front' | 'back' = 'front',
): MediaConstraintsConfig {
  const audio = {
    echoCancellation: true,
    noiseSuppression: settings.noiseSuppression,
    autoGainControl: true,
  };

  if (kind === 'voice') {
    return { audio, video: false };
  }

  const profile = VIDEO_PROFILES[settings.videoQuality] ?? VIDEO_PROFILES.auto;
  return {
    audio,
    video: {
      facingMode: facingMode === 'front' ? 'user' : 'environment',
      width: { ideal: profile.width },
      height: { ideal: profile.height },
      frameRate: { ideal: profile.frameRate, max: 30 },
    },
  };
}

export function detectWebRtcCapabilities(): WebRtcCapabilities {
  const hasGlobalRtc = typeof globalThis !== 'undefined' && 'RTCPeerConnection' in globalThis;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const mediaDevices = nav && 'mediaDevices' in nav ? nav.mediaDevices : undefined;
  const hasMediaDevices = Boolean(
    mediaDevices && typeof mediaDevices.getUserMedia === 'function',
  );
  const hasDisplayMedia = Boolean(
    mediaDevices && typeof mediaDevices.getDisplayMedia === 'function',
  );

  if (hasGlobalRtc && env.signalingUrl) {
    return {
      hasNativeWebRtc: true,
      hasMediaDevices,
      hasDisplayMedia,
      mode: 'signaling',
    };
  }

  if (hasGlobalRtc && hasMediaDevices) {
    return {
      hasNativeWebRtc: true,
      hasMediaDevices,
      hasDisplayMedia,
      mode: 'web-loopback',
    };
  }

  return {
    hasNativeWebRtc: false,
    hasMediaDevices,
    hasDisplayMedia,
    mode: 'mock',
  };
}

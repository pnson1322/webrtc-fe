import type {
  DevicePermission,
  DevicePermissions,
  DevicePermissionState,
} from './device-permissions.types';

function state(permission: PermissionState | NotificationPermission): DevicePermissionState {
  return permission === 'granted' || permission === 'denied' ? permission : 'undetermined';
}

async function readMedia(name: 'camera' | 'microphone'): Promise<DevicePermissionState> {
  try {
    return state((await navigator.permissions.query({ name })).state);
  } catch {
    return 'undetermined';
  }
}

export async function readDevicePermissions(): Promise<DevicePermissions> {
  const [camera, microphone] = await Promise.all([readMedia('camera'), readMedia('microphone')]);
  return {
    camera,
    microphone,
    notifications:
      typeof Notification === 'undefined' ? 'undetermined' : state(Notification.permission),
  };
}

export async function askDevicePermission(
  permission: DevicePermission,
): Promise<DevicePermissionState> {
  if (permission === 'notifications') {
    if (typeof Notification === 'undefined')
      throw new Error('Thử bật thông báo trên một trình duyệt khác.');
    return state(await Notification.requestPermission());
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Hãy mở bằng trình duyệt hỗ trợ camera và micrô trên HTTPS hoặc localhost.');
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      permission === 'camera' ? { video: true } : { audio: true },
    );
    stream.getTracks().forEach((track) => track.stop());
    return 'granted';
  } catch (error) {
    if (
      error instanceof DOMException &&
      ['NotAllowedError', 'NotFoundError', 'NotReadableError'].includes(error.name)
    ) {
      return 'denied';
    }
    throw error;
  }
}

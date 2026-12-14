import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { getCameraPermissionsAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { Platform } from 'react-native';

import type {
  DevicePermission,
  DevicePermissions,
  DevicePermissionState,
} from './device-permissions.types';

function state(permission: { granted: boolean; status: string }): DevicePermissionState {
  if (permission.granted) return 'granted';
  return permission.status === 'denied' ? 'denied' : 'undetermined';
}

export async function readDevicePermissions(): Promise<DevicePermissions> {
  const [camera, microphone, notifications] = await Promise.all([
    getCameraPermissionsAsync(),
    getRecordingPermissionsAsync(),
    import('expo-notifications').then(({ getPermissionsAsync }) => getPermissionsAsync()),
  ]);
  return {
    camera: state(camera),
    microphone: state(microphone),
    notifications: state(notifications),
  };
}

export async function askDevicePermission(
  permission: DevicePermission,
): Promise<DevicePermissionState> {
  if (permission === 'camera') return state(await requestCameraPermissionsAsync());
  if (permission === 'microphone') return state(await requestRecordingPermissionsAsync());

  const { AndroidImportance, requestPermissionsAsync, setNotificationChannelAsync } =
    await import('expo-notifications');
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync('default', {
      name: 'Thông báo',
      importance: AndroidImportance.DEFAULT,
    });
  }
  return state(await requestPermissionsAsync());
}

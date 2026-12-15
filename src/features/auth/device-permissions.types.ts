export type DevicePermission = 'camera' | 'microphone' | 'notifications';
export type DevicePermissionState = 'granted' | 'denied' | 'undetermined';
export type DevicePermissions = Record<DevicePermission, DevicePermissionState>;

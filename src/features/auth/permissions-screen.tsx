import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, fontFamily, radius, spacing, touchTarget, typography } from '@/theme';

import { AuthError, AuthFooter, AuthHeading, AuthPage } from './auth-form';
import { AuthProgress } from './auth-navigation';
import { useAuth } from './auth-provider';
import { askDevicePermission, readDevicePermissions } from './device-permissions';
import type { DevicePermission, DevicePermissions } from './device-permissions.types';
import { useAuthAction } from './use-auth-action';

const check = require('@/assets/auth/permission-check.svg');
const permissions = [
  {
    key: 'camera',
    title: 'Camera',
    description: 'Để bạn bè thấy bạn khi gọi video',
    icon: require('@/assets/auth/permission-video.svg'),
    color: colors.sky,
  },
  {
    key: 'microphone',
    title: 'Microphone',
    description: 'Để nói chuyện và gửi ghi âm',
    icon: require('@/assets/auth/permission-mic.svg'),
    color: colors.peach,
  },
  {
    key: 'notifications',
    title: 'Thông báo',
    description: 'Để báo tin nhắn và cuộc gọi đến',
    icon: require('@/assets/auth/permission-bell.svg'),
    color: colors.lilac,
  },
] as const;

export function PermissionsScreen() {
  const { isApiMode, completePermissions } = useAuth();
  const action = useAuthAction();
  const [statuses, setStatuses] = useState<DevicePermissions>({
    camera: isApiMode ? 'undetermined' : 'granted',
    microphone: 'undetermined',
    notifications: 'undetermined',
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (isApiMode)
        void readDevicePermissions()
          .then((current) => {
            if (active) setStatuses(current);
          })
          .catch(() => {
            // The controls can still request an individual permission.
          });
      return () => {
        active = false;
      };
    }, [isApiMode]),
  );

  const showDenied = (permission: 'camera' | 'microphone') =>
    router.push({ pathname: '/permission-denied', params: { permission } });

  function allow(permission: DevicePermission) {
    void action.run(async () => {
      const next = isApiMode ? await askDevicePermission(permission) : 'granted';
      setStatuses((current) => ({ ...current, [permission]: next }));
      if (next === 'denied' && permission !== 'notifications') showDenied(permission);
    });
  }

  function start() {
    void action.run(async () => {
      if (isApiMode) {
        const current = await readDevicePermissions();
        const camera =
          current.camera === 'undetermined' ? await askDevicePermission('camera') : current.camera;
        if (camera === 'denied') {
          setStatuses({ ...current, camera });
          showDenied('camera');
          return;
        }
        const microphone =
          current.microphone === 'undetermined'
            ? await askDevicePermission('microphone')
            : current.microphone;
        setStatuses({ ...current, camera, microphone });
        if (microphone === 'denied') {
          showDenied('microphone');
          return;
        }
      }
      await completePermissions();
    });
  }

  return (
    <AuthPage bottom={30}>
      <AuthProgress step={3} />
      <AuthHeading
        title={
          <>
            Sẵn sàng{'\n'}để <Text style={styles.accent}>gọi ngay.</Text>
          </>
        }
        description="Ứng dụng cần 3 quyền sau để gọi thoại, gọi video và báo cuộc gọi đến khi màn hình đang khoá."
      />
      <View style={styles.cards}>
        {permissions.map(({ key, title, description, icon, color }) => {
          const allowed = statuses[key] === 'granted';
          return (
            <View key={key} style={[styles.card, allowed && styles.granted]}>
              <View style={[styles.iconTile, { backgroundColor: color }]} aria-hidden>
                <Image source={icon} style={styles.icon} />
              </View>
              <View style={styles.copy}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.description}>{description}</Text>
              </View>
              {allowed ? (
                <View
                  accessible
                  accessibilityLabel={`${title} đã được cho phép`}
                  style={styles.check}
                >
                  <Image source={check} style={styles.checkIcon} />
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Cho phép ${title}`}
                  accessibilityHint={
                    !isApiMode && key !== 'notifications'
                      ? 'Nhấn giữ để mô phỏng từ chối quyền.'
                      : undefined
                  }
                  disabled={action.busy}
                  onPress={() => allow(key)}
                  onLongPress={
                    !isApiMode && key !== 'notifications' ? () => showDenied(key) : undefined
                  }
                  style={styles.target}
                >
                  <View style={styles.allow}>
                    <Text style={styles.allowText}>Cho phép</Text>
                  </View>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
      <Text style={styles.note}>
        Bạn có thể đổi lại các quyền này bất cứ lúc nào trong Cài đặt của điện thoại.
      </Text>
      <AuthError message={action.error} />
      <AuthFooter>
        <Button label="Bắt đầu sử dụng" loading={action.busy} onPress={start} />
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  accent: { color: colors.lime },
  cards: { gap: 10 },
  card: {
    minHeight: 80,
    borderRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  granted: { borderColor: colors.lime + '7A' },
  iconTile: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  icon: { width: 22, height: 22 },
  copy: { flex: 1 },
  title: { ...typography.button, color: colors.text },
  description: { ...typography.label, color: colors.textMuted, fontFamily: fontFamily.regular },
  check: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkIcon: { width: 16, height: 16 },
  target: { minHeight: touchTarget, justifyContent: 'center' },
  allow: {
    minHeight: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  allowText: { ...typography.label, fontFamily: fontFamily.bold, color: colors.onLime },
  note: { ...typography.label, fontFamily: fontFamily.regular, color: colors.textMuted },
});

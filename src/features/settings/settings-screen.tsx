import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, SegmentedControl, Toggle } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { useAuthAction } from '@/features/auth/use-auth-action';
import {
  getAndroidCallAlertStatus,
  openAndroidBatteryOptimizationSettings,
  openAndroidFullScreenIntentSettings,
  openAndroidNotificationSettings,
  openAndroidPowerManagerSettings,
  openXiaomiPermissionSettings,
  type AndroidCallAlertStatus,
} from '@/services/call-push-handler';
import { contactService } from '@/services/contact';
import { colors, fontFamily, spacing, typography } from '@/theme';
import type { AppSettings } from '@/types';

import { FormError, LinkRow, RowCard, SectionLabel, SettingsPage } from './settings-layout';
import { useSettingsStore } from './settings-store';

const logoutIcon = require('@/assets/settings/logout.svg');

type ToggleKey = Exclude<keyof AppSettings, 'videoQuality'>;

const sections: {
  title: string;
  rows: { key: ToggleKey; title: string; description: string }[];
}[] = [
  {
    title: 'Thông báo',
    rows: [
      {
        key: 'notifyMessages',
        title: 'Tin nhắn mới',
        description: 'Âm báo và rung khi có tin nhắn',
      },
      {
        key: 'notifyCalls',
        title: 'Cuộc gọi đến',
        description: 'Hiện toàn màn hình kể cả khi máy khoá',
      },
      {
        key: 'showPreview',
        title: 'Xem trước nội dung',
        description: 'Hiện nội dung tin nhắn trên màn hình khoá',
      },
    ],
  },
  {
    title: 'Quyền riêng tư',
    rows: [
      {
        key: 'allowDiscovery',
        title: 'Cho phép tìm tôi',
        description: 'Người khác tìm thấy bạn qua email hoặc số điện thoại',
      },
      {
        key: 'showOnline',
        title: 'Hiện trạng thái online',
        description: 'Tắt thì bạn cũng không thấy trạng thái người khác',
      },
      {
        key: 'readReceipts',
        title: 'Thông báo đã xem',
        description: 'Cho người gửi biết bạn đã đọc tin',
      },
    ],
  },
  {
    title: 'Cuộc gọi',
    rows: [
      {
        key: 'noiseSuppression',
        title: 'Khử tiếng ồn',
        description: 'Lọc tiếng ồn nền trong cuộc gọi',
      },
      {
        key: 'hdOnWifiOnly',
        title: 'Chỉ dùng HD khi có Wi-Fi',
        description: 'Tiết kiệm dữ liệu di động',
      },
    ],
  },
];

const videoQualities = [
  { value: 'saver', label: 'Tiết kiệm' },
  { value: 'auto', label: 'Tự động' },
  { value: 'hd', label: 'HD' },
] as const;

const qualityHints: Record<AppSettings['videoQuality'], string> = {
  saver: 'Giảm độ phân giải để dùng ít dữ liệu hơn.',
  auto: 'Tự động điều chỉnh theo tốc độ mạng (khuyên dùng).',
  hd: 'Ưu tiên hình ảnh rõ nét, dùng nhiều dữ liệu hơn.',
};

export function SettingsScreen() {
  const { logout } = useAuth();
  const { busy, error, run } = useAuthAction();
  const settings = useSettingsStore((state) => state.settings);
  const setSetting = useSettingsStore((state) => state.setSetting);
  const [blockedCount, setBlockedCount] = useState<number>();
  const [androidCallStatus, setAndroidCallStatus] = useState<AndroidCallAlertStatus | null>(null);

  const refreshAndroidCallStatus = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    const status = await getAndroidCallAlertStatus();
    setAndroidCallStatus(status);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      contactService.countBlocked().then(
        (count) => {
          if (active) setBlockedCount(count);
        },
        () => {
          // The row still opens the list, which reports the error and offers a retry.
          if (active) setBlockedCount(undefined);
        },
      );
      if (Platform.OS === 'android') {
        void getAndroidCallAlertStatus().then((status) => {
          if (active) setAndroidCallStatus(status);
        });
      }
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshAndroidCallStatus();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [refreshAndroidCallStatus]);

  return (
    <SettingsPage title="Cài đặt" backTo="/me">
      {sections.map((section) => (
        <View key={section.title}>
          <SectionLabel>{section.title}</SectionLabel>
          <RowCard>
            {section.rows.map((row, index) => (
              <View key={row.key} style={[styles.row, index > 0 && styles.divider]}>
                <View style={styles.copy}>
                  <Text style={styles.title}>{row.title}</Text>
                  <Text style={styles.description}>{row.description}</Text>
                </View>
                <Toggle
                  label={row.title}
                  value={settings[row.key]}
                  onValueChange={(value) => setSetting(row.key, value)}
                />
              </View>
            ))}
          </RowCard>
        </View>
      ))}

      <SectionLabel>Chất lượng video</SectionLabel>
      <Card style={styles.quality}>
        <SegmentedControl
          variant="lime"
          label="Chất lượng video"
          value={settings.videoQuality}
          options={videoQualities}
          onChange={(value) => setSetting('videoQuality', value)}
        />
        <Text style={styles.description}>{qualityHints[settings.videoQuality]}</Text>
      </Card>

      {Platform.OS === 'android' && androidCallStatus ? (
        <View>
          <SectionLabel>Đổ chuông nền (Android)</SectionLabel>
          <RowCard>
            <LinkRow
              first
              strong
              label="Thông báo"
              value={androidCallStatus.notificationsEnabled ? 'Đã bật' : 'Chưa bật'}
              onPress={() => void openAndroidNotificationSettings()}
            />
            {androidCallStatus.fullScreenIntentSupported ? (
              <LinkRow
                strong
                label="Hiện toàn màn hình khi khóa"
                value={androidCallStatus.fullScreenIntentEnabled ? 'Đã bật' : 'Chưa bật'}
                onPress={() => void openAndroidFullScreenIntentSettings()}
              />
            ) : null}
            <LinkRow
              strong
              label="Tối ưu pin"
              value={androidCallStatus.batteryOptimizationEnabled ? 'Nên tắt' : 'Không giới hạn'}
              onPress={() => void openAndroidBatteryOptimizationSettings()}
            />
            {androidCallStatus.powerManagerActivityAvailable ? (
              <LinkRow
                strong
                label="Tự khởi chạy / tiết kiệm pin hãng"
                value={androidCallStatus.manufacturer || 'Mở cài đặt'}
                onPress={() => void openAndroidPowerManagerSettings(androidCallStatus.manufacturer)}
              />
            ) : null}
            {androidCallStatus.isXiaomi ? (
              <LinkRow
                strong
                label="Hiện trên màn hình khoá / cửa sổ bật lên"
                value="Mở cài đặt"
                onPress={() => void openXiaomiPermissionSettings()}
              />
            ) : null}
          </RowCard>
          <Text style={styles.androidHint}>
            Để đổ chuông ổn định khi tắt màn hình hoặc đóng ứng dụng, hãy bật quyền toàn màn hình và
            tắt tối ưu pin cho ứng dụng.
            {androidCallStatus.needsAutostartPermission
              ? ` Máy ${androidCallStatus.manufacturer} còn chặn ứng dụng đã đóng nhận cuộc gọi cho tới khi bạn cho phép tự khởi chạy.`
              : ''}
          </Text>
        </View>
      ) : null}

      <SectionLabel>Tài khoản</SectionLabel>
      <RowCard>
        <LinkRow
          first
          strong
          label="Người đã chặn"
          value={blockedCount?.toString()}
          onPress={() => router.push('/settings/blocked')}
        />
        <Pressable
          accessibilityRole="button"
          aria-busy={busy}
          disabled={busy}
          onPress={() => void run(logout)}
          style={({ pressed }) => [
            styles.logout,
            styles.divider,
            (pressed || busy) && styles.pressed,
          ]}
        >
          {busy ? (
            <ActivityIndicator size={18} color={colors.coralSoft} />
          ) : (
            <Image source={logoutIcon} style={styles.logoutIcon} />
          )}
          <Text style={styles.logoutLabel}>Đăng xuất</Text>
        </Pressable>
      </RowCard>
      <FormError message={error} />
      <Text style={styles.version}>
        {Constants.expoConfig?.name} · Phiên bản {Constants.expoConfig?.version}
      </Text>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 9,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  copy: { flex: 1, gap: 2 },
  title: { ...typography.bodyStrong, lineHeight: 20, color: colors.text },
  description: { ...typography.caption, lineHeight: 17, color: colors.textMuted },
  quality: { padding: 14, gap: 10 },
  androidHint: {
    ...typography.caption,
    lineHeight: 17,
    color: colors.textMuted,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  logout: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoutIcon: { width: 18, height: 18 },
  logoutLabel: { ...typography.bodyStrong, fontFamily: fontFamily.bold, color: colors.coralSoft },
  pressed: { opacity: 0.65 },
  version: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});

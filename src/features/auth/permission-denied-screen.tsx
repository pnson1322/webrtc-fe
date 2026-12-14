import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { colors, fontFamily, radius, spacing, typography } from '@/theme';

import { AuthError, AuthFooter, AuthHeading, AuthPage } from './auth-form';
import { AuthBackButton } from './auth-navigation';
import { useAuth } from './auth-provider';
import { useAuthAction } from './use-auth-action';

const videoOff = require('@/assets/auth/denied-video.svg');
const chat = require('@/assets/auth/denied-chat.svg');
const steps = ['Mở Cài đặt của điện thoại', 'Chọn WebRTC', 'Bật Camera và Micro'];

export function PermissionDeniedScreen() {
  const { permission } = useLocalSearchParams<{ permission?: string }>();
  const { isApiMode, completePermissions } = useAuth();
  const action = useAuthAction();
  const settings = useAuthAction();
  const [guidance, setGuidance] = useState('');
  const microphone = permission === 'microphone';

  function openSettings() {
    action.clearError();
    if (!isApiMode) {
      setGuidance('Luồng demo. Quay lại để thử cấp quyền hoặc chọn Để sau.');
      return;
    }
    if (Platform.OS === 'web') {
      setGuidance(
        'Mở cài đặt quyền của trang bên cạnh thanh địa chỉ, cho phép Camera và Micro, rồi quay lại.',
      );
      return;
    }
    void settings.run(() => Linking.openSettings());
  }

  const busy = action.busy || settings.busy;

  return (
    <AuthPage bottom={34}>
      <AuthBackButton href="/permissions" disabled={busy} />
      <View style={styles.halo} aria-hidden>
        <View style={styles.emblem}>
          <Image source={videoOff} style={styles.videoOff} />
        </View>
      </View>
      <AuthHeading
        title={microphone ? 'Không thể truy cập micrô' : 'Không thể truy cập camera'}
        titleStyle={styles.title}
        centered
        description={
          microphone
            ? 'WebRTC cần quyền Micro để bạn nói chuyện trong cuộc gọi.'
            : 'Bạn đã từ chối quyền Camera và Micro. Không có quyền này, bạn chưa thể gọi thoại hay gọi video.'
        }
      />
      <View style={styles.guide}>
        <Card style={styles.card}>
          <Text style={styles.guideTitle}>Bật lại trong Cài đặt</Text>
          {steps.map((step, index) => (
            <View key={step} style={styles.step}>
              <View style={styles.stepNumber}>
                <Text style={styles.number}>{index + 1}</Text>
              </View>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </Card>
        <View style={styles.chat}>
          <Image source={chat} style={styles.chatIcon} aria-hidden />
          <Text style={styles.chatText}>Bạn vẫn nhắn tin bình thường trong lúc này.</Text>
        </View>
        {guidance ? (
          <Text style={styles.chatText} aria-live="polite">
            {guidance}
          </Text>
        ) : null}
        <AuthError message={settings.error || action.error} />
      </View>
      <AuthFooter>
        <Button label="Mở Cài đặt" onPress={openSettings} loading={settings.busy} disabled={busy} />
        <Button
          label="Để sau"
          variant="secondary"
          loading={action.busy}
          disabled={busy}
          onPress={() => {
            setGuidance('');
            settings.clearError();
            void action.run(completePermissions);
          }}
        />
      </AuthFooter>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  halo: {
    alignSelf: 'center',
    width: 112,
    height: 112,
    borderRadius: radius.pill,
    backgroundColor: colors.coral + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  emblem: {
    width: 84,
    height: 84,
    borderRadius: radius.pill,
    backgroundColor: colors.coral + '2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoOff: { width: 38, height: 38 },
  title: { fontSize: 26, lineHeight: 34 },
  guide: { gap: spacing.sm },
  card: { gap: spacing.md },
  guideTitle: { ...typography.bodyStrong, color: colors.text, fontFamily: fontFamily.bold },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
  },
  number: { ...typography.label, color: colors.onLime, fontFamily: fontFamily.bold },
  stepText: { ...typography.bodySmall, flex: 1, color: colors.textSoft },
  chat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  chatIcon: { width: 16, height: 16 },
  chatText: {
    ...typography.label,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
    flexShrink: 1,
  },
});

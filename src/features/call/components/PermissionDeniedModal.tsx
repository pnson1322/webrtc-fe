import MicOff from 'lucide-react-native/icons/mic-off';
import VideoOff from 'lucide-react-native/icons/video-off';
import { useState } from 'react';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme';

interface PermissionDeniedModalProps {
  visible: boolean;
  permission?: 'microphone' | 'camera';
  canAskAgain?: boolean;
  reason?: string;
  allowContinueVoice?: boolean;
  onRetry: () => void;
  onContinueVoice?: () => void;
  onCancel?: () => void;
}

export function PermissionDeniedModal({
  visible,
  permission = 'camera',
  canAskAgain = true,
  reason,
  allowContinueVoice = false,
  onRetry,
  onContinueVoice,
  onCancel,
}: PermissionDeniedModalProps) {
  const [webHint, setWebHint] = useState(false);

  const isMic = permission === 'microphone';
  const Icon = isMic ? MicOff : VideoOff;
  const title = isMic ? 'Cần quyền truy cập Micro' : 'Cần quyền truy cập Camera';
  const defaultDesc = isMic
    ? 'Ứng dụng cần quyền Micro để bạn nói chuyện trong cuộc gọi. Vui lòng bật quyền rồi thử lại.'
    : 'Ứng dụng cần quyền Camera để thực hiện cuộc gọi video. Bạn có thể cấp lại quyền hoặc tiếp tục chỉ gọi thoại.';

  function handleOpenSettings() {
    if (Platform.OS === 'web') {
      setWebHint(true);
      return;
    }
    void Linking.openSettings().catch(() => {});
  }

  function handleDismiss() {
    setWebHint(false);
    if (allowContinueVoice && onContinueVoice) {
      onContinueVoice();
      return;
    }
    if (onCancel) {
      onCancel();
      return;
    }
    onContinueVoice?.();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleDismiss}>
      <View style={styles.backdrop}>
        <Card style={styles.card}>
          <View style={styles.iconWrap}>
            <Icon size={26} color={colors.coral} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.desc}>{reason || defaultDesc}</Text>
          {webHint ? (
            <Text style={styles.hint}>
              Mở biểu tượng cài đặt trang web cạnh thanh địa chỉ, cho phép{' '}
              {isMic ? 'Micro' : 'Camera'}, rồi bấm &quot;Thử lại&quot;.
            </Text>
          ) : null}
          <View style={styles.actions}>
            {canAskAgain ? (
              <Button label="Thử cấp quyền lại" onPress={() => { setWebHint(false); onRetry(); }} />
            ) : (
              <Button label="Mở Cài đặt" onPress={handleOpenSettings} />
            )}
            {canAskAgain ? (
              <Button label="Mở Cài đặt" variant="secondary" onPress={handleOpenSettings} />
            ) : (
              <Button label="Thử lại" variant="secondary" onPress={() => { setWebHint(false); onRetry(); }} />
            )}
            {allowContinueVoice && onContinueVoice ? (
              <Button
                label="Tiếp tục chỉ gọi thoại"
                variant="ghost"
                onPress={() => { setWebHint(false); onContinueVoice(); }}
              />
            ) : onCancel ? (
              <Button
                label="Đóng"
                variant="ghost"
                onPress={() => { setWebHint(false); onCancel(); }}
              />
            ) : null}
          </View>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 106, 85, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.heading,
    color: colors.text,
    textAlign: 'center',
  },
  desc: {
    ...typography.bodySmall,
    color: colors.textMuted,
    textAlign: 'center',
  },
  hint: {
    ...typography.caption,
    color: colors.lime,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});

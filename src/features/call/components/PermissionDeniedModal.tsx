import VideoOff from 'lucide-react-native/icons/video-off';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/theme';

interface PermissionDeniedModalProps {
  visible: boolean;
  reason?: string;
  onRetry: () => void;
  onContinueVoice: () => void;
}

export function PermissionDeniedModal({
  visible,
  reason,
  onRetry,
  onContinueVoice,
}: PermissionDeniedModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onContinueVoice}>
      <View style={styles.backdrop}>
        <Card style={styles.card}>
          <View style={styles.iconWrap}>
            <VideoOff size={26} color={colors.coral} />
          </View>
          <Text style={styles.title}>Quyền camera bị từ chối</Text>
          <Text style={styles.desc}>
            {reason ||
              'Ứng dụng cần quyền truy cập camera để thực hiện cuộc gọi video. Bạn có thể cấp lại quyền hoặc tiếp tục gọi thoại.'}
          </Text>
          <View style={styles.actions}>
            <Button label="Thử cấp quyền lại" onPress={onRetry} />
            <Button
              label="Tiếp tục chỉ gọi thoại"
              variant="secondary"
              onPress={onContinueVoice}
            />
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
  actions: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});

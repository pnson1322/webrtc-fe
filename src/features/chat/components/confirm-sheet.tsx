import { Modal, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { colors, spacing, typography } from '@/theme';

interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Cross-platform confirmation dialog. Alert.alert does nothing on web. */
export function ConfirmSheet({
  visible,
  title,
  description,
  confirmLabel,
  destructive = true,
  onCancel,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Card style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
          <View style={styles.actions}>
            <Button
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              onPress={onConfirm}
            />
            <Button label="Huỷ" variant="secondary" onPress={onCancel} />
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
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { ...typography.heading, color: colors.text },
  description: { ...typography.bodySmall, color: colors.textMuted },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
});

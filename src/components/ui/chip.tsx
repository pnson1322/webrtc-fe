import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

interface ChipProps {
  label: string;
}

export function Chip({ label }: ChipProps) {
  return (
    <View style={styles.chip}>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

interface BadgeProps {
  count: number;
  color?: 'coral' | 'lime';
}

export function Badge({ count, color = 'coral' }: BadgeProps) {
  return (
    <View
      accessible
      accessibilityLabel={`${count}`}
      style={[styles.badge, { backgroundColor: colors[color] }]}
    >
      <Text style={styles.count}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  label: { ...typography.label, color: colors.textSoft },
  badge: {
    minWidth: 22,
    minHeight: 22,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  count: { ...typography.label, color: colors.onLime },
});

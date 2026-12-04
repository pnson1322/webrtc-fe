import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.illustration} importantForAccessibility="no-hide-descendants" aria-hidden>
        <Icon size={42} color={colors.lime} />
        <View style={[styles.dot, styles.skyDot]} />
        <View style={[styles.dot, styles.lilacDot]} />
      </View>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.description}>{description}</Text>
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.xl, paddingVertical: spacing.xxl },
  illustration: {
    width: 120,
    height: 120,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { position: 'absolute', borderRadius: radius.pill },
  skyDot: { width: 10, height: 10, right: 8, top: 8, backgroundColor: colors.sky },
  lilacDot: { width: 7, height: 7, left: 6, bottom: 17, backgroundColor: colors.lilac },
  copy: { gap: spacing.sm },
  title: { ...typography.heading, color: colors.text, textAlign: 'center' },
  description: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});

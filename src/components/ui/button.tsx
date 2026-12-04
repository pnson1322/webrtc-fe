import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, type PressableProps } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: ReactNode;
}

const foreground: Record<ButtonVariant, string> = {
  primary: colors.onLime,
  secondary: colors.text,
  danger: colors.onLime,
  ghost: colors.lime,
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  icon,
  style,
  ...props
}: ButtonProps) {
  const unavailable = loading || disabled;
  const color = foreground[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...props}
      aria-disabled={Boolean(unavailable)}
      aria-busy={loading}
      disabled={unavailable}
      style={(state) => [
        styles.base,
        styles[variant],
        (state.pressed || unavailable) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {loading ? <ActivityIndicator color={color} /> : icon}
      <Text style={[typography.button, styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  primary: { backgroundColor: colors.lime, borderColor: colors.lime },
  secondary: { backgroundColor: colors.surface, borderColor: colors.border },
  danger: { backgroundColor: colors.coral, borderColor: colors.coral },
  ghost: { borderColor: 'transparent' },
  dimmed: { opacity: 0.65 },
  label: { flexShrink: 1, textAlign: 'center' },
});

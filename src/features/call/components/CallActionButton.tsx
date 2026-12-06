import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius } from '@/theme';

type ActionVariant = 'default' | 'active' | 'muted' | 'danger';
type ActionSize = 54 | 58 | 62 | 74;

interface CallActionButtonProps {
  icon: LucideIcon;
  label?: string;
  accessibilityLabel: string;
  variant?: ActionVariant;
  size?: ActionSize;
  iconSize?: number;
  disabled?: boolean;
  onPress?: () => void;
}

export function CallActionButton({
  icon: Icon,
  label,
  accessibilityLabel,
  variant = 'default',
  size = 54,
  iconSize = 22,
  disabled = false,
  onPress,
}: CallActionButtonProps) {
  const iconColor =
    variant === 'active' || variant === 'danger'
      ? colors.onLime
      : variant === 'muted'
        ? colors.coralSoft
        : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.wrapper,
        label ? styles.withLabel : undefined,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <View
        style={[
          styles.circle,
          styles[variant],
          {
            width: size,
            height: size,
            borderRadius: radius.pill,
          },
        ]}
      >
        <Icon size={iconSize} color={iconColor} />
      </View>
      {label ? (
        <Text numberOfLines={1} style={styles.label}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  withLabel: {
    flex: 1,
    gap: 7,
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  default: {
    backgroundColor: colors.surface2,
  },
  active: {
    backgroundColor: colors.lime,
  },
  muted: {
    backgroundColor: 'rgba(255, 106, 85, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 138, 120, 0.35)',
  },
  danger: {
    backgroundColor: colors.coral,
  },
  dimmed: {
    opacity: 0.72,
  },
  label: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: fontFamily.regular,
    color: colors.textSoft,
    textAlign: 'center',
  },
});

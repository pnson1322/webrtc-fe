import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { colors, radius, touchTarget } from '@/theme';

interface IconButtonProps extends Omit<PressableProps, 'children' | 'accessibilityLabel'> {
  icon: LucideIcon;
  label: string;
  variant?: 'surface' | 'lime' | 'coral';
}

export function IconButton({
  icon: Icon,
  label,
  variant = 'surface',
  disabled,
  style,
  ...props
}: IconButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      style={(state) => [
        styles.base,
        styles[variant],
        (state.pressed || disabled) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      <Icon size={20} color={variant === 'surface' ? colors.text : colors.onLime} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  surface: { backgroundColor: colors.surface },
  lime: { backgroundColor: colors.lime },
  coral: { backgroundColor: colors.coral },
  dimmed: { opacity: 0.65 },
});

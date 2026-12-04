import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, touchTarget } from '@/theme';

interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ label, value, onValueChange, disabled }: ToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      aria-disabled={disabled}
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      style={[styles.target, disabled && styles.disabled]}
    >
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.knob, value && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: touchTarget, justifyContent: 'center' },
  track: {
    width: 50,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    padding: 4,
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.lime, alignItems: 'flex-end' },
  knob: { width: 22, height: 22, borderRadius: radius.pill, backgroundColor: colors.textMuted },
  knobOn: { backgroundColor: colors.onLime },
  disabled: { opacity: 0.65 },
});

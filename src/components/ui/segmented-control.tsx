import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius, spacing, touchTarget, typography } from '@/theme';

interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label?: string;
  disabled?: boolean;
  /** lime highlights the selection inside a card. */
  variant?: 'surface' | 'lime';
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  variant = 'surface',
}: SegmentedControlProps<T>) {
  const lime = variant === 'lime';
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[styles.track, lime && styles.limeTrack, disabled && styles.disabled]}
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            accessibilityRole="tab"
            aria-selected={selected}
            aria-disabled={disabled}
            disabled={disabled}
            key={option.value}
            onPress={() => onChange(option.value)}
            hitSlop={lime ? 4 : undefined}
            style={[
              styles.segment,
              lime && styles.limeSegment,
              selected && (lime ? styles.limeSelected : styles.selected),
            ]}
          >
            <Text
              style={[
                styles.label,
                lime && styles.limeLabel,
                selected && (lime ? styles.limeSelectedLabel : styles.selectedLabel),
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    padding: spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: touchTarget,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  selected: { backgroundColor: colors.surface2 },
  label: { ...typography.link, color: colors.textMuted, textAlign: 'center' },
  selectedLabel: { color: colors.text },
  limeTrack: { backgroundColor: colors.bg },
  limeSegment: { minHeight: 38 },
  limeSelected: { backgroundColor: colors.lime },
  limeLabel: { ...typography.label, fontFamily: fontFamily.bold },
  limeSelectedLabel: { color: colors.onLime },
  disabled: { opacity: 0.65 },
});

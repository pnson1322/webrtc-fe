import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fontFamily, radius, spacing } from '@/theme';

export function OtpInput({
  label,
  value,
  onChange,
  disabled,
  onSubmit,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  onSubmit?: () => void;
  compact?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, 5);
  return (
    <View style={styles.field}>
      <View style={styles.digits} aria-hidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: 6 }, (_, index) => (
          <View
            key={index}
            style={[
              styles.cell,
              compact && styles.compact,
              focused && active === index && styles.active,
            ]}
          >
            <Text style={[styles.digit, compact && styles.smallDigit]}>{value[index]}</Text>
          </View>
        ))}
      </View>
      <TextInput
        accessibilityLabel={label}
        autoComplete="one-time-code"
        inputMode="numeric"
        caretHidden
        editable={!disabled}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { position: 'relative' },
  digits: { flexDirection: 'row', gap: spacing.sm },
  cell: {
    minWidth: 0,
    height: 60,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  compact: { height: 52 },
  active: { borderWidth: 2, borderColor: colors.lime },
  digit: { fontFamily: fontFamily.extraBold, fontSize: 25, color: colors.text },
  smallDigit: { fontSize: 20 },
  input: { ...StyleSheet.absoluteFill, opacity: 0 },
});

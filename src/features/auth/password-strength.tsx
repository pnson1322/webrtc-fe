import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

export function passwordChecks(value: string) {
  return [
    { label: 'Ít nhất 8 ký tự', met: value.length >= 8 },
    { label: 'Có chữ hoa và chữ thường', met: /[a-z]/.test(value) && /[A-Z]/.test(value) },
    { label: 'Có số hoặc ký tự đặc biệt', met: /[^a-zA-Z\s]/.test(value) },
  ];
}

export function PasswordStrength({ value, compact = false }: { value: string; compact?: boolean }) {
  const score = passwordChecks(value).filter((rule) => rule.met).length;
  const label = score === 3 ? 'Mạnh' : score === 2 ? 'Trung bình' : 'Yếu';
  const color = score === 3 ? colors.lime : score === 2 ? colors.peach : colors.coralSoft;
  const bars = score === 3 ? 4 : Math.max(1, score);
  return (
    <View style={compact ? styles.compact : styles.block}>
      <View aria-hidden style={[styles.bars, compact && styles.compactBars]}>
        {[1, 2, 3, 4].map((bar) => (
          <View
            key={bar}
            style={[styles.bar, value.length > 0 && bar <= bars && { backgroundColor: color }]}
          />
        ))}
      </View>
      <Text style={[styles.label, { color: value.length > 0 ? color : colors.textMuted }]}>
        {value.length === 0
          ? 'Ít nhất 8 ký tự'
          : compact || score === 3
            ? label
            : `${label} – nên thêm chữ hoa hoặc ký tự đặc biệt`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.xs },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', gap: 4 },
  compactBars: { flex: 1 },
  bar: { flex: 1, height: 4, backgroundColor: colors.border, borderRadius: radius.pill },
  label: { ...typography.caption },
});

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius } from '@/theme';

interface SignalQualityPillProps {
  label: string;
  tone?: 'good' | 'weak';
  onPress?: () => void;
}

export function SignalQualityPill({
  label,
  tone = 'good',
  onPress,
}: SignalQualityPillProps) {
  const barColor = tone === 'good' ? colors.lime : colors.coralSoft;

  const content = (
    <View style={styles.pill}>
      <View style={styles.bars}>
        <View style={[styles.bar, { height: 5, backgroundColor: barColor }]} />
        <View style={[styles.bar, { height: 8, backgroundColor: barColor }]} />
        <View
          style={[
            styles.bar,
            {
              height: 12,
              backgroundColor: tone === 'good' ? barColor : colors.border,
            },
          ]}
        />
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.pressed}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  pill: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  bar: {
    width: 3,
    borderRadius: 1,
  },
  label: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: fontFamily.semibold,
    color: colors.textSoft,
  },
  pressed: {
    opacity: 0.72,
  },
});

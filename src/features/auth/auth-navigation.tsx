import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, touchTarget, typography } from '@/theme';

const back = require('@/assets/auth/back.svg');

export function AuthBackButton({ href, disabled }: { href: Href; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quay lại"
      disabled={disabled}
      onPress={() => router.dismissTo(href)}
      style={styles.back}
    >
      <Image source={back} style={styles.backIcon} aria-hidden />
    </Pressable>
  );
}

export function AuthProgress({ step, inline = false }: { step: 1 | 2 | 3; inline?: boolean }) {
  return (
    <View
      role="progressbar"
      aria-label={`Bước ${step} trên 3`}
      aria-valuemin={0}
      aria-valuemax={3}
      aria-valuenow={step}
      style={[styles.progress, inline && styles.inline]}
    >
      <View style={styles.tracks} aria-hidden>
        {[1, 2, 3].map((segment) => (
          <View key={segment} style={[styles.track, segment <= step && styles.active]} />
        ))}
      </View>
      <Text style={styles.step}>{step}/3</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  backIcon: { width: 20, height: 20 },
  progress: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inline: { flex: 1 },
  tracks: { flex: 1, flexDirection: 'row', gap: 6 },
  track: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.border },
  active: { backgroundColor: colors.lime },
  step: { ...typography.label, color: colors.textMuted },
});

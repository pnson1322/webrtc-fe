import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/theme';

const BASE_HEIGHTS = [18, 30, 14, 36, 22, 40, 16, 28, 34] as const;

function WaveBar({ baseHeight, level, index }: { baseHeight: number; level: number; index: number }) {
  const height = useSharedValue(baseHeight);

  useEffect(() => {
    const waveBoost = ((index % 3) + 1) * 0.14;
    const target =
      level <= 0.02
        ? 6
        : Math.max(8, Math.min(40, Math.round(baseHeight * (0.45 + level * (0.65 + waveBoost)))));
    height.value = withTiming(target, {
      duration: 240,
      easing: Easing.out(Easing.quad),
    });
  }, [baseHeight, height, index, level]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: height.value,
  }));

  return <Animated.View style={[styles.bar, animatedStyle]} />;
}

export function VoiceActivityWave({ level, muted = false }: { level: number; muted?: boolean }) {
  const effectiveLevel = muted ? 0 : level;
  return (
    <View accessible accessibilityLabel="Sóng âm thanh cuộc gọi" style={styles.row}>
      {BASE_HEIGHTS.map((baseHeight, index) => (
        <WaveBar key={index} baseHeight={baseHeight} level={effectiveLevel} index={index} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  bar: {
    width: 5,
    borderRadius: 3,
    backgroundColor: colors.lime,
  },
});

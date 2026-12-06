import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { radius } from '@/theme';

import { CallAvatar } from './CallAvatar';

interface CallAvatarRingsProps {
  variant: 'outgoing' | 'incoming';
  name: string;
  color: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}

function PulseRing({
  size,
  borderColor,
  backgroundColor,
  delayMs,
}: {
  size: number;
  borderColor: string;
  backgroundColor: string;
  delayMs: number;
}) {
  const scale = useSharedValue(0.95);
  const opacity = useSharedValue(0.85);

  useEffect(() => {
    scale.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1.04, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.95, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(0.35, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.9, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [delayMs, opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          borderColor,
          backgroundColor,
        },
        animatedStyle,
      ]}
    />
  );
}

export function CallAvatarRings({
  variant,
  name,
  color,
  onPress,
  accessibilityLabel,
}: CallAvatarRingsProps) {
  const isOutgoing = variant === 'outgoing';
  const containerSize = isOutgoing ? 260 : 198;

  const content = (
    <View style={[styles.container, { width: containerSize, height: containerSize }]}>
      {isOutgoing ? (
        <>
          <PulseRing
            size={260}
            borderColor="rgba(200, 245, 66, 0.20)"
            backgroundColor="rgba(200, 245, 66, 0.03)"
            delayMs={0}
          />
          <PulseRing
            size={206}
            borderColor="rgba(200, 245, 66, 0.34)"
            backgroundColor="rgba(200, 245, 66, 0.05)"
            delayMs={240}
          />
          <PulseRing
            size={162}
            borderColor="rgba(200, 245, 66, 0.50)"
            backgroundColor="rgba(200, 245, 66, 0.08)"
            delayMs={480}
          />
          <CallAvatar name={name} color={color} size={136} />
        </>
      ) : (
        <>
          <PulseRing
            size={198}
            borderColor="rgba(255, 184, 107, 0.25)"
            backgroundColor="rgba(255, 184, 107, 0.05)"
            delayMs={0}
          />
          <PulseRing
            size={170}
            borderColor="rgba(255, 184, 107, 0.48)"
            backgroundColor="rgba(255, 184, 107, 0.09)"
            delayMs={320}
          />
          <CallAvatar name={name} color={color} size={150} />
        </>
      )}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? name}
        onPress={onPress}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
  },
});

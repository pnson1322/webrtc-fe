import { memo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { colors } from '@/theme';

import { CallVideoSurface } from './CallVideoSurface';

interface DraggableSelfViewProps {
  stream: unknown;
  streamVersion: number;
  cameraEnabled: boolean;
  cameraFacing: 'front' | 'back';
  userName: string;
  avatarColor: string;
  topOffset: number;
}

const PIP_WIDTH = 108;
const PIP_HEIGHT = 156;
const EDGE_MARGIN = 16;

export const DraggableSelfView = memo(function DraggableSelfView({
  stream,
  streamVersion,
  cameraEnabled,
  cameraFacing,
  userName,
  avatarColor,
  topOffset,
}: DraggableSelfViewProps) {
  const { width, height } = useWindowDimensions();
  const maxX = 0;
  const minX = -(width - PIP_WIDTH - EDGE_MARGIN * 2);
  const maxY = Math.max(0, height - PIP_HEIGHT - topOffset - 120);
  const minY = 0;

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = translateX.value;
      startY.value = translateY.value;
    })
    .onUpdate((event) => {
      const nextX = Math.min(maxX, Math.max(minX, startX.value + event.translationX));
      const nextY = Math.min(maxY, Math.max(minY, startY.value + event.translationY));
      translateX.value = nextX;
      translateY.value = nextY;
    })
    .onEnd(() => {
      const snapLeft = translateX.value < minX / 2 ? minX : maxX;
      translateX.value = withSpring(snapLeft, { damping: 18, stiffness: 180 });
      translateY.value = withSpring(
        Math.min(maxY, Math.max(minY, translateY.value)),
        { damping: 18, stiffness: 180 },
      );
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible
        accessibilityLabel="Khung hình của bạn, có thể kéo đổi vị trí"
        style={[styles.pip, { top: topOffset, right: EDGE_MARGIN }, animatedStyle]}
      >
        <CallVideoSurface
          stream={stream}
          streamVersion={streamVersion}
          videoEnabled={cameraEnabled}
          name={userName}
          avatarColor={avatarColor}
          avatarSize={48}
          shortLabel="B"
          caption="Bạn"
          backgroundColor="#2A2142"
          mirror={cameraFacing === 'front'}
          zOrder={1}
          muted
        />
      </Animated.View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  pip: {
    position: 'absolute',
    width: PIP_WIDTH,
    height: PIP_HEIGHT,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.lime,
    overflow: 'hidden',
    backgroundColor: '#2A2142',
    zIndex: 10,
  },
});

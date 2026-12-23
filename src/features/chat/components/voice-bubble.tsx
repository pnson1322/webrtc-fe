import Pause from 'lucide-react-native/icons/pause';
import Play from 'lucide-react-native/icons/play';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius, spacing, typography } from '@/theme';

const BAR_HEIGHTS = [8, 14, 20, 11, 24, 16, 9, 18, 23, 12, 20, 15, 10, 22, 17, 12, 19, 14];

interface VoiceBubbleProps {
  durationSec: number;
  isMine: boolean;
}

/**
 * Voice message player. Playback is simulated: the real player needs the
 * downloaded media URL from the chat service.
 */
export function VoiceBubble({ durationSec, isMine }: VoiceBubbleProps) {
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setElapsed((previous) => {
        if (previous + 1 >= durationSec) {
          setPlaying(false);
          return 0;
        }
        return previous + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, durationSec]);

  const progress = durationSec > 0 ? elapsed / durationSec : 0;

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Tạm dừng tin nhắn thoại' : 'Phát tin nhắn thoại'}
        onPress={() => setPlaying((previous) => !previous)}
        style={[styles.play, isMine && styles.playMine]}
      >
        {playing ? (
          <Pause size={16} color={isMine ? colors.text : colors.onLime} />
        ) : (
          <Play size={16} color={isMine ? colors.text : colors.onLime} />
        )}
      </Pressable>
      <View style={styles.wave}>
        {BAR_HEIGHTS.map((height, index) => (
          <View
            key={index}
            style={[
              styles.bar,
              { height },
              { backgroundColor: isMine ? colors.text : colors.lime },
              index / BAR_HEIGHTS.length <= progress && styles.played,
            ]}
          />
        ))}
      </View>
      <Text style={[styles.time, isMine && styles.timeMine]}>
        {Math.floor((durationSec - elapsed) / 60)}:
        {String(Math.max(0, durationSec - elapsed) % 60).padStart(2, '0')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 190 },
  play: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lime,
  },
  playMine: { backgroundColor: colors.surface2 },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 26 },
  bar: { width: 3, borderRadius: 2, opacity: 0.45 },
  played: { opacity: 1 },
  time: { ...typography.caption, fontFamily: fontFamily.medium, color: colors.textSoft },
  timeMine: { color: colors.textSoft },
});

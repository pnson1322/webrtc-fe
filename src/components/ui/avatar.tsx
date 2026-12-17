import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius, typography } from '@/theme';

const sizes = { sm: 36, md: 44, lg: 52, xl: 100 } as const;

interface AvatarProps {
  name: string;
  color: string;
  size?: keyof typeof sizes;
  online?: boolean;
  imageUrl?: string;
  /** Background behind the avatar, used as the ring around the online dot. */
  ringColor?: string;
}

export function Avatar({
  name,
  color,
  size = 'md',
  online = false,
  imageUrl,
  ringColor = colors.bg,
}: AvatarProps) {
  const words = name.trim().split(/\s+/u);
  const initials =
    (words.length > 1 ? [words[0], words[words.length - 1]] : words)
      .map((word) => Array.from(word)[0] ?? '')
      .join('')
      .toLocaleUpperCase('vi') || '?';
  const diameter = sizes[size];

  return (
    <View
      accessible
      accessibilityLabel={online ? `${name}, đang online` : name}
      style={[styles.avatar, { width: diameter, height: diameter, backgroundColor: color }]}
    >
      {imageUrl ? (
        <Image source={imageUrl} style={styles.image} />
      ) : (
        <Text style={[styles.initials, size === 'xl' && styles.initialsLarge]}>{initials}</Text>
      )}
      {online && (
        <View
          style={[styles.online, size === 'xl' && styles.onlineLarge, { borderColor: ringColor }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  initials: { ...typography.bodyStrong, fontFamily: fontFamily.extraBold, color: colors.onLime },
  initialsLarge: { fontSize: 34, lineHeight: 42 },
  image: { width: '100%', height: '100%', borderRadius: radius.pill },
  online: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
    borderWidth: 2,
  },
  onlineLarge: { width: 28, height: 28, borderWidth: 4 },
});

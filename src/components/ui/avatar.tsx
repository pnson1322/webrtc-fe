import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, typography } from '@/theme';

const sizes = { sm: 36, md: 44, lg: 52, xl: 100 } as const;

interface AvatarProps {
  name: string;
  color: string;
  size?: keyof typeof sizes;
  online?: boolean;
}

export function Avatar({ name, color, size = 'md', online = false }: AvatarProps) {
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
      <Text style={[size === 'xl' ? typography.display : typography.bodyStrong, styles.initials]}>
        {initials}
      </Text>
      {online && <View style={styles.online} />}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  initials: { color: colors.onLime },
  online: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: radius.pill,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.bg,
  },
});

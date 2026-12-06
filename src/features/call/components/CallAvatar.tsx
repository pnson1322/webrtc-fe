import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { colors, fontFamily, radius } from '@/theme';

interface CallAvatarProps {
  name: string;
  color: string;
  size: 36 | 48 | 64 | 100 | 130 | 136 | 150;
  shortLabel?: string;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/u);
  return (
    (words.length > 1 ? [words[0], words[words.length - 1]] : words)
      .map((word) => Array.from(word)[0] ?? '')
      .join('')
      .toLocaleUpperCase('vi') || '?'
  );
}

const FONT_SIZE_BY_DIAMETER: Record<48 | 64 | 130 | 136 | 150, number> = {
  48: 16,
  64: 22,
  130: 44,
  136: 44,
  150: 50,
};

export function CallAvatar({ name, color, size, shortLabel }: CallAvatarProps) {
  if (size === 36) {
    return <Avatar name={name} color={color} size="sm" />;
  }
  if (size === 100) {
    return <Avatar name={name} color={color} size="xl" />;
  }

  const label = shortLabel ?? getInitials(name);
  const fontSize = FONT_SIZE_BY_DIAMETER[size];

  return (
    <View
      accessible
      accessibilityLabel={name}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: radius.pill,
          backgroundColor: color,
        },
      ]}
    >
      <Text style={[styles.text, { fontSize }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: fontFamily.extraBold,
    color: colors.onLime,
  },
});

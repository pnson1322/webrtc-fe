import ChevronDown from 'lucide-react-native/icons/chevron-down';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui';
import { colors, fontFamily, spacing } from '@/theme';

interface CallTopBarProps {
  onMinimize: () => void;
  title?: string;
  subtitle?: string;
  subtitleTone?: 'lime' | 'coralSoft' | 'muted';
  onPressInfo?: () => void;
  infoSurface?: 'glass' | 'plain';
  buttonSurface?: 'surface' | 'glass';
  rightSlot?: ReactNode;
}

export function CallTopBar({
  onMinimize,
  title,
  subtitle,
  subtitleTone = 'lime',
  onPressInfo,
  infoSurface = 'glass',
  buttonSurface = 'glass',
  rightSlot,
}: CallTopBarProps) {
  const subtitleColor =
    subtitleTone === 'coralSoft'
      ? colors.coralSoft
      : subtitleTone === 'muted'
        ? colors.textMuted
        : colors.lime;

  const infoContent =
    title || subtitle ? (
      <View style={[styles.infoBox, infoSurface === 'glass' && styles.glass]}>
        {title ? (
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text numberOfLines={1} style={[styles.subtitle, { color: subtitleColor }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    ) : (
      <View style={styles.spacer} />
    );

  return (
    <View style={styles.row}>
      <IconButton
        icon={ChevronDown}
        label="Thu nhỏ cuộc gọi"
        onPress={onMinimize}
        style={buttonSurface === 'glass' ? styles.glassButton : undefined}
      />

      {onPressInfo && (title || subtitle) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title ?? 'Thông tin cuộc gọi'}
          onPress={onPressInfo}
          style={({ pressed }) => [styles.infoPressable, pressed && styles.pressed]}
        >
          {infoContent}
        </Pressable>
      ) : (
        <View style={styles.infoPressable}>{infoContent}</View>
      )}

      {rightSlot}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  glassButton: {
    backgroundColor: 'rgba(7, 8, 11, 0.55)',
  },
  infoPressable: {
    flex: 1,
    minWidth: 0,
  },
  infoBox: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    justifyContent: 'center',
  },
  glass: {
    backgroundColor: 'rgba(7, 8, 11, 0.55)',
  },
  spacer: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fontFamily.semibold,
    marginTop: spacing.xs / 2,
  },
  pressed: {
    opacity: 0.75,
  },
});

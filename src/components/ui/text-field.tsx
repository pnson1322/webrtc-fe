import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import { useId, useState, type ComponentRef, type Ref } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radius, spacing, typography } from '@/theme';

import { IconButton } from './icon-button';

interface TextFieldProps extends TextInputProps {
  label: string;
  helperText?: string;
  error?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({
  label,
  helperText,
  error,
  secureTextEntry,
  onFocus,
  onBlur,
  style,
  editable,
  ref,
  ...inputProps
}: TextFieldProps) {
  const labelId = useId();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.field}>
      <Text nativeID={labelId} style={styles.label}>
        {label}
      </Text>
      <View
        style={[
          styles.frame,
          focused && styles.focused,
          Boolean(error) && styles.invalid,
          editable === false && styles.disabled,
        ]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityLabelledBy={labelId}
          aria-invalid={Boolean(error)}
          autoCapitalize={secureTextEntry ? 'none' : undefined}
          autoCorrect={secureTextEntry ? false : undefined}
          spellCheck={secureTextEntry ? false : undefined}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.lime}
          {...inputProps}
          editable={editable}
          secureTextEntry={secureTextEntry && !visible}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, style]}
        />
        {secureTextEntry && (
          <IconButton
            icon={visible ? EyeOff : Eye}
            label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            disabled={editable === false}
            onPress={() => setVisible((previous) => !previous)}
            style={styles.visibility}
          />
        )}
      </View>
      {(error || helperText) && (
        <Text
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          style={[styles.helper, Boolean(error) && styles.error]}
        >
          {error || helperText}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { ...typography.label, color: colors.textMuted },
  frame: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  focused: { borderColor: colors.lime },
  invalid: { borderColor: colors.coral },
  disabled: { opacity: 0.65 },
  input: {
    ...typography.body,
    color: colors.text,
    flex: 1,
    minHeight: 50,
    minWidth: 0,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    ...Platform.select({ web: { outlineWidth: 0 } }),
  },
  visibility: { marginRight: spacing.xs, backgroundColor: 'transparent' },
  helper: { ...typography.caption, color: colors.textMuted },
  error: { color: colors.coralSoft },
});

import * as ImagePicker from 'expo-image-picker';
import Image from 'lucide-react-native/icons/image';
import Mic from 'lucide-react-native/icons/mic';
import Plus from 'lucide-react-native/icons/plus';
import Send from 'lucide-react-native/icons/send';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fontFamily, radius, spacing, touchTarget, typography } from '@/theme';

import { formatDuration } from '../format';
import { useVoiceRecorder } from '../use-voice-recorder';

export interface ComposerSend {
  type: 'text' | 'image' | 'voice';
  text?: string;
  mediaUrl?: string;
  durationSec?: number;
}

interface ChatComposerProps {
  onSend: (payload: ComposerSend) => Promise<void>;
  onAttachPress?: () => void;
  isSending?: boolean;
  /** Hides image/voice controls when only text messages are supported. */
  hideMediaControls?: boolean;
  /**
   * Set when the backend cannot store this kind of message. The control stays
   * visible but explains itself instead of pretending the message was sent.
   */
  mediaDisabledReason?: string;
}

export function ChatComposer({
  onSend,
  onAttachPress,
  isSending,
  hideMediaControls = false,
  mediaDisabledReason,
}: ChatComposerProps) {
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const recorder = useVoiceRecorder();
  const canSendText = draft.trim().length > 0 && !isSending;

  async function handleSendText() {
    if (!canSendText) return;
    const text = draft.trim();
    setDraft('');
    await onSend({ type: 'text', text });
  }

  async function handlePickImage() {
    if (mediaDisabledReason) {
      setNotice(mediaDisabledReason);
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setNotice('Cần quyền truy cập thư viện ảnh để gửi ảnh.');
      return;
    }
    setNotice(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled) return;
    await onSend({ type: 'image', mediaUrl: result.assets[0].uri });
  }

  async function handleMic() {
    if (mediaDisabledReason) {
      setNotice(mediaDisabledReason);
      return;
    }
    if (recorder.isRecording) {
      const { uri, durationSec } = await recorder.stop();
      await onSend({ type: 'voice', mediaUrl: uri, durationSec });
      return;
    }
    const started = await recorder.start();
    if (!started) setNotice('Hãy cho phép micrô để gửi tin nhắn thoại.');
  }

  async function handleCancelRecording() {
    await recorder.cancel();
  }

  if (recorder.isRecording) {
    return (
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Huỷ ghi âm"
          onPress={() => void handleCancelRecording()}
          style={styles.round}
        >
          <Trash2 size={20} color={colors.coralSoft} />
        </Pressable>
        <View style={styles.recording}>
          <View style={styles.recordingDot} />
          <Text style={styles.recordingLabel}>
            Đang ghi âm · {formatDuration(recorder.durationMillis / 1000)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Gửi tin nhắn thoại"
          onPress={() => void handleMic()}
          style={[styles.round, styles.send]}
        >
          <Send size={18} color={colors.onLime} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {notice && (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      )}
      <View style={styles.bar}>
        {!hideMediaControls && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đính kèm"
            onPress={onAttachPress ?? (() => void handlePickImage())}
            style={styles.round}
          >
            <Plus size={22} color={colors.text} />
          </Pressable>
        )}
        <View style={styles.input}>
          <TextInput
            accessibilityLabel="Nhập tin nhắn"
            placeholder="Nhắn tin…"
            placeholderTextColor={colors.textMuted}
            value={draft}
            onChangeText={setDraft}
            multiline
            maxLength={2000}
            onSubmitEditing={() => void handleSendText()}
            submitBehavior="submit"
            style={styles.textInput}
          />
          {!hideMediaControls && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Gửi ảnh"
              onPress={() => void handlePickImage()}
              hitSlop={8}
            >
              <Image size={20} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            canSendText || hideMediaControls ? 'Gửi tin nhắn' : 'Ghi tin nhắn thoại'
          }
          accessibilityState={{ disabled: isSending || (hideMediaControls && !canSendText) }}
          disabled={isSending || (hideMediaControls && !canSendText)}
          onPress={() =>
            void (canSendText ? handleSendText() : hideMediaControls ? undefined : handleMic())
          }
          style={[
            styles.round,
            styles.send,
            hideMediaControls && !canSendText && styles.sendDisabled,
          ]}
        >
          {canSendText || hideMediaControls ? (
            <Send
              size={18}
              color={hideMediaControls && !canSendText ? colors.textMuted : colors.onLime}
            />
          ) : (
            <Mic size={20} color={colors.onLime} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  notice: { ...typography.caption, color: colors.coralSoft, paddingHorizontal: spacing.lg },
  round: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  send: { backgroundColor: colors.lime },
  sendDisabled: { backgroundColor: colors.surface },
  input: {
    flex: 1,
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: Platform.OS === 'web' ? 10 : 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  textInput: {
    ...typography.body,
    flex: 1,
    minWidth: 0,
    maxHeight: 120,
    color: colors.text,
    paddingVertical: 8,
    ...Platform.select({ web: { outlineWidth: 0 } }),
  },
  recording: {
    flex: 1,
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.coral,
  },
  recordingLabel: { ...typography.bodySmall, fontFamily: fontFamily.medium, color: colors.text },
});

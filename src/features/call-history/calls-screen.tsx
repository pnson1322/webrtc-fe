import { router } from 'expo-router';
import Phone from 'lucide-react-native/icons/phone';
import PhoneIncoming from 'lucide-react-native/icons/phone-incoming';
import PhoneOutgoing from 'lucide-react-native/icons/phone-outgoing';
import Users from 'lucide-react-native/icons/users';
import Video from 'lucide-react-native/icons/video';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Button,
  Card,
  Chip,
  Header,
  ListRow,
  ScreenContainer,
} from '@/components/ui';
import { formatCallDuration } from '@/features/call/hooks/use-call-timer';
import { useCallStore } from '@/features/call/store/call-store';
import { lanAnh, thuHa } from '@/mocks';
import { colors, spacing, typography } from '@/theme';

export function CallsScreen() {
  const callHistory = useCallStore((s) => s.callHistory);
  const refreshCallHistory = useCallStore((s) => s.refreshCallHistory);
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const simulateIncomingCall = useCallStore((s) => s.simulateIncomingCall);
  const startGroupCall = useCallStore((s) => s.startGroupCall);

  useEffect(() => {
    void refreshCallHistory();
  }, [refreshCallHistory]);

  async function handleStartOutgoing() {
    await startOutgoingCall({
      conversationId: 'lan-anh',
      peer: { ...lanAnh, avatarColor: colors.sky },
      kind: 'voice',
    });
    router.push('/call/outgoing');
  }

  function handleSimulateIncoming() {
    simulateIncomingCall({
      conversationId: 'thu-ha',
      peer: { ...thuHa, avatarColor: colors.peach },
      kind: 'video',
    });
    router.push('/call/incoming');
  }

  async function handleStartGroup() {
    await startGroupCall({
      conversationId: 'du-an-q4',
      title: 'Nhóm Dự án Q4',
    });
    router.push('/call/group');
  }

  return (
    <ScreenContainer scroll contentStyle={styles.content}>
      <Header title="Cuộc gọi" right={<Chip label="WebRTC" />} />

      <View style={styles.quickActions}>
        <Button
          label="Cuộc gọi đi"
          icon={<PhoneOutgoing size={18} color={colors.onLime} />}
          onPress={() => void handleStartOutgoing()}
        />
        <View style={styles.quickRow}>
          <Button
            label="Cuộc gọi đến"
            variant="secondary"
            icon={<PhoneIncoming size={18} color={colors.text} />}
            onPress={handleSimulateIncoming}
            style={styles.halfBtn}
          />
          <Button
            label="Cuộc gọi nhóm"
            variant="secondary"
            icon={<Users size={18} color={colors.text} />}
            onPress={() => void handleStartGroup()}
            style={styles.halfBtn}
          />
        </View>
      </View>

      <Text style={styles.sectionTitle}>Lịch sử gần đây</Text>

      <Card>
        {callHistory.map((call, index) => {
          const Icon = call.kind === 'video' ? Video : Phone;
          const title = 'groupId' in call.peer ? call.peer.title : call.peer.displayName;
          const avatarColor = 'groupId' in call.peer ? colors.mint : call.peer.avatarColor;
          const directionLabel = call.direction === 'incoming' ? 'Cuộc gọi đến' : 'Cuộc gọi đi';
          const durationLabel =
            call.durationSec > 0 ? ` · ${formatCallDuration(call.durationSec)}` : ' · Nhỡ';
          const qualityLabel = call.quality
            ? ` · ${call.quality.transport.toUpperCase()}`
            : '';

          return (
            <ListRow
              key={call.id}
              title={title}
              subtitle={`${directionLabel}${durationLabel}${qualityLabel}`}
              leading={<Avatar name={title} color={avatarColor} size="md" />}
              divider={index < callHistory.length - 1}
              onPress={() => {
                if ('groupId' in call.peer) {
                  void handleStartGroup();
                } else {
                  void startOutgoingCall({
                    conversationId: call.peer.id,
                    peer: call.peer,
                    kind: call.kind,
                  }).then(() => router.push('/call/outgoing'));
                }
              }}
            >
              <Icon color={colors.lime} size={20} />
            </ListRow>
          );
        })}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  quickActions: {
    gap: spacing.sm,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  halfBtn: {
    flex: 1,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.textMuted,
  },
});

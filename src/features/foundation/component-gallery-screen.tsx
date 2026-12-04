import { router } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Inbox from 'lucide-react-native/icons/inbox';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Phone from 'lucide-react-native/icons/phone';
import Plus from 'lucide-react-native/icons/plus';
import Video from 'lucide-react-native/icons/video';
import { useState, type PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Header,
  IconButton,
  ListRow,
  ScreenContainer,
  SegmentedControl,
  TextField,
  Toggle,
} from '@/components/ui';
import { colors, spacing, typography } from '@/theme';

const options = [
  { value: 'voice', label: 'Thoại' },
  { value: 'video', label: 'Video' },
] as const;

function Section({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function ComponentGalleryScreen() {
  const [toggle, setToggle] = useState(true);
  const [segment, setSegment] = useState<'voice' | 'video'>('voice');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('email-sai');

  return (
    <ScreenContainer scroll contentStyle={styles.screen}>
      <Header
        title="Component dùng chung"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        right={<IconButton icon={Plus} label="Thêm mẫu" onPress={() => setToggle(true)} />}
      />
      <Section title="Button">
        <Button
          label="Primary"
          icon={<MessageCircle color={colors.onLime} size={18} />}
          onPress={() => setToggle(true)}
        />
        <Button label="Secondary" variant="secondary" onPress={() => setToggle(false)} />
        <Button label="Danger" variant="danger" onPress={() => setEmail('')} />
        <Button label="Ghost" variant="ghost" onPress={() => setEmail('email-sai')} />
        <Button label="Loading" loading />
        <Button label="Disabled" disabled />
      </Section>
      <Section title="TextField">
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          inputMode="email"
          error={email && !email.includes('@') ? 'Email chưa hợp lệ.' : undefined}
        />
        <TextField
          label="Mật khẩu"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          helperText="Ít nhất 8 ký tự"
        />
      </Section>
      <Section title="Avatar">
        <View style={styles.row}>
          <Avatar size="sm" name="Lan Anh" color={colors.lilac} online />
          <Avatar size="md" name="Minh Khoa" color={colors.sky} />
          <Avatar size="lg" name="Thu Hà" color={colors.peach} online />
          <Avatar size="xl" name="Nguyễn Văn A" color={colors.lime} />
        </View>
      </Section>
      <Section title="IconButton">
        <View style={styles.row}>
          <IconButton icon={MessageCircle} label="Tin nhắn" onPress={() => setToggle(true)} />
          <IconButton
            icon={Video}
            label="Video"
            variant="lime"
            onPress={() => setSegment('video')}
          />
          <IconButton
            icon={Phone}
            label="Cuộc gọi"
            variant="coral"
            onPress={() => setSegment('voice')}
          />
        </View>
      </Section>
      <Section title="Card, ListRow, Toggle">
        <Card>
          <ListRow
            title="Lan Anh"
            subtitle="Đang online"
            divider
            leading={<Avatar name="Lan Anh" color={colors.lilac} online />}
          >
            <ChevronRight color={colors.textMuted} size={18} />
          </ListRow>
          <ListRow title="Thông báo">
            <Toggle label="Thông báo" value={toggle} onValueChange={setToggle} />
          </ListRow>
        </Card>
      </Section>
      <Section title="SegmentedControl">
        <SegmentedControl
          label="Loại cuộc gọi"
          options={options}
          value={segment}
          onChange={setSegment}
        />
      </Section>
      <Section title="Chip, Badge">
        <View style={styles.row}>
          <Chip label="Đang gọi" />
          <Badge count={2} />
          <Badge count={9} color="lime" />
        </View>
      </Section>
      <Section title="EmptyState">
        <EmptyState
          icon={Inbox}
          title="Chưa có cuộc trò chuyện"
          description="Tạo cuộc trò chuyện đầu tiên với bạn bè."
          action={
            <Button
              label="Đặt lại mẫu"
              variant="secondary"
              onPress={() => {
                setEmail('');
                setPassword('');
              }}
            />
          }
        />
      </Section>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.xxl,
  },
  section: { gap: spacing.md },
  heading: { ...typography.heading, color: colors.text },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', flexWrap: 'wrap' },
});

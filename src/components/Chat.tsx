import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import { useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

export function Chat() {
  const { t } = useT();
  const { current, thinking, send } = useChat();
  const scroll = useRef<ScrollViewInstance>(null);
  const messages = current?.messages ?? [];

  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: true });
  }, [messages.length, thinking]);

  if (messages.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.prompt}>{t.chat.prompt}</Text>
        <View style={styles.chips}>
          {t.chat.suggestions.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              onPress={() => send(s)}
              style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
            >
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scroll}
      style={styles.scroll}
      contentContainerStyle={styles.thread}
      showsVerticalScrollIndicator={false}
    >
      {messages.map((m) =>
        m.from === 'me' ? (
          <View key={m.id} style={styles.mine}>
            <Text style={styles.mineText}>{m.text}</Text>
          </View>
        ) : (
          <View key={m.id} style={styles.theirs}>
            <Image source={require('../../assets/images/logo-small.svg')} style={styles.avatar} />
            <Text style={[styles.theirsText, m.failed && styles.failed]}>{m.text}</Text>
          </View>
        ),
      )}
      {thinking && (
        <View style={styles.theirs} accessibilityLabel={t.chat.workingLabel}>
          <Image source={require('../../assets/images/logo-small.svg')} style={styles.avatar} />
          <Text style={styles.thinking}>{t.chat.working}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  empty: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 39,
    paddingBottom: 28,
  },
  prompt: {
    ...font(28, 'medium', 34),
    color: colors.black,
    textAlign: 'center',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
  },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  chipPressed: {
    backgroundColor: '#F2F2F2',
  },
  chipText: {
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  scroll: {
    flex: 1,
  },
  thread: {
    paddingHorizontal: 29,
    paddingTop: 24,
    paddingBottom: 20,
    gap: 16,
  },
  mine: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    backgroundColor: colors.black,
    borderRadius: 20,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  mineText: {
    ...font(14, 'regular', 19),
    color: colors.white,
  },
  theirs: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    maxWidth: '90%',
  },
  avatar: {
    width: 20,
    height: 20,
    marginTop: 1,
  },
  theirsText: {
    ...font(14, 'light', 21),
    color: colors.black,
    flexShrink: 1,
  },
  failed: {
    color: colors.caption,
  },
  thinking: {
    ...font(14, 'light', 21),
    color: colors.caption,
  },
});

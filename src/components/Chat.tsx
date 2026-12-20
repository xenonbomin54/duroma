import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Linking, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import { ActionCard } from '@/components/ActionCard';
import { useChromeInsets } from '@/components/Chrome';
import { Pill, ui } from '@/components/kit';
import { useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

export function Chat() {
  const { t } = useT();
  const { current, thinking, send, decide } = useChat();
  const { services, connect } = useWorkspace();
  const scroll = useRef<ScrollViewInstance>(null);
  const chrome = useChromeInsets();
  const messages = current?.messages ?? [];

  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: true });
  }, [messages.length, thinking]);

  if (messages.length === 0) {
    return (
      <View style={[styles.empty, { paddingTop: chrome.top, paddingBottom: chrome.bottom + 28 }]}>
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
      contentContainerStyle={[styles.thread, { paddingTop: chrome.top + 24, paddingBottom: chrome.bottom + 20 }]}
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
            <View style={styles.theirsBody}>
              <Text style={[styles.theirsText, m.failed && styles.failed]}>{m.text}</Text>

              {m.connect?.map((c) => {
                const service = services.find((s) => s.id === c.service);
                if (!service) return null;
                return (
                  <View key={c.service} style={[ui.box, styles.connect]}>
                    <View style={styles.connectText}>
                      <Text style={ui.strong}>{t.chat.connectTitle(service.name)}</Text>
                      {c.reason ? <Text style={ui.small}>{c.reason}</Text> : null}
                    </View>
                    <Pill
                      on={service.connected}
                      role="button"
                      label={service.connected ? t.chat.connectDone : t.chat.connectAction}
                      accessibilityLabel={t.chat.connectTitle(service.name)}
                      onPress={() => {
                        // Errors show in the Connections tab; here the card just stays as it is.
                        if (!service.connected) connect(service.id).catch(() => {});
                      }}
                    />
                  </View>
                );
              })}

              {m.actions?.map((a) => (
                <ActionCard key={a.id} action={a} onDecide={(approve) => decide(m.id, a.id, approve)} />
              ))}

              {m.sources && m.sources.length > 0 && (
                <View style={styles.sources}>
                  <Text style={ui.small}>{t.chat.sources}</Text>
                  {m.sources.map((src, i) => (
                    <Pressable
                      key={src.url}
                      accessibilityRole="link"
                      onPress={() => Linking.openURL(src.url)}
                      hitSlop={4}
                    >
                      <Text style={styles.sourceText} numberOfLines={1}>
                        {i + 1}. {src.title}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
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
  theirsBody: {
    flexShrink: 1,
    gap: 10,
  },
  theirsText: {
    ...font(14, 'light', 21),
    color: colors.black,
  },
  connect: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 10,
    gap: 10,
  },
  connectText: {
    flex: 1,
    gap: 3,
  },
  sources: {
    gap: 4,
  },
  sourceText: {
    ...font(12, 'regular', 16),
    color: colors.black,
    textDecorationLine: 'underline',
  },
  failed: {
    color: colors.caption,
  },
  thinking: {
    ...font(14, 'light', 21),
    color: colors.caption,
  },
});

import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Modal, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { ActionCard } from '@/components/ActionCard';
import { useChromeInsets } from '@/components/Chrome';
import { Pill, ui } from '@/components/kit';
import { LaunchCard } from '@/components/LaunchCard';
import { Markdown } from '@/components/Markdown';
import { NaverConnect } from '@/components/NaverConnect';
import { SecureAsk } from '@/components/SecureAsk';
import { preview, useAutomation } from '@/lib/automation';
import { isNote, noteLine, useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

export function Chat() {
  const { t } = useT();
  const { loaded, current, thinking, live, send, decide, connectFor, connectedFor } = useChat();
  // The chat card whose Naver Mail form is open.
  const [naverForm, setNaverForm] = useState<string | null>(null);
  const { services, apps } = useWorkspace();
  const { briefing, open: openAuto } = useAutomation();
  const scroll = useRef<ScrollViewInstance>(null);
  const chrome = useChromeInsets();
  const messages = current?.messages ?? [];
  // A picture opened full screen.
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: true });
  }, [messages.length, thinking, live?.text, live?.tool]);

  // While the account's history loads, show nothing rather than a blank new chat that then jumps.
  if (!loaded) return null;

  if (messages.length === 0) {
    // Suggestions follow what is connected, so each one works.
    const caps = t.dashboard.caps;
    const has = (ids: string[]) => services.some((x) => x.connected && ids.includes(x.id));
    const firstApp = apps?.connected[0]?.name;
    const suggestions = [
      has(['gmail', 'naver']) ? caps.mail.prompt : null,
      has(['calendar']) ? caps.schedule.prompt : null,
      firstApp ? caps.apps.prompt(firstApp) : null,
      caps.research.prompt,
      caps.browser.prompt,
    ]
      .filter((x): x is string => !!x)
      .slice(0, 4);
    // Today's briefing, until it has been read.
    const fresh = briefing && !briefing.opened ? briefing : null;
    return (
      <View style={[styles.empty, { paddingTop: chrome.top, paddingBottom: chrome.bottom + 28 }]}>
        {fresh ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => openAuto(fresh.id)}
            style={({ pressed }) => [ui.box, styles.brief, pressed && styles.chipPressed]}
          >
            <Text style={styles.briefLabel}>{t.automation.arrived}</Text>
            <Text style={styles.briefText} numberOfLines={2}>
              {preview(fresh.text, 120)}
            </Text>
            <Text style={styles.briefOpen}>{t.automation.open} →</Text>
          </Pressable>
        ) : null}
        <Text style={styles.prompt}>{t.chat.prompt}</Text>
        <View style={styles.chips}>
          {suggestions.map((s) => (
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
      scrollEnabled={!chrome.swiping}
    >
      {messages.map((m) =>
        isNote(m) ? (
          // Sent by the app after an approval or a connection; the agent carries on from it.
          <Text key={m.id} style={styles.note}>
            {noteLine(m)}
          </Text>
        ) : m.from === 'me' ? (
          <View key={m.id} style={styles.mineGroup}>
            {m.images?.length ? (
              <View style={styles.photos}>
                {m.images.map((img, i) => (
                  <Pressable
                    key={img.path ?? i}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={t.chat.openImage}
                    disabled={!img.uri}
                    onPress={() => setViewing(img.uri)}
                  >
                    <Image
                      source={img.uri ? { uri: img.uri } : undefined}
                      style={m.images!.length === 1 ? styles.photoSingle : styles.photo}
                      contentFit="cover"
                      transition={150}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}
            {m.text ? (
              <View style={styles.mine}>
                <Text style={styles.mineText}>{m.text}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View key={m.id} style={styles.theirs}>
            <Image source={require('../../assets/images/logo-small.svg')} style={styles.avatar} />
            <View style={styles.theirsBody}>
              {m.failed ? (
                <Text style={[styles.theirsText, styles.failed]}>{m.text}</Text>
              ) : (
                <Markdown text={m.text} style={styles.theirsText} />
              )}

              {m.connect?.map((c) => {
                // app:<toolkit> is one of the other apps (through Composio); the rest are listed services.
                const slug = c.service.startsWith('app:') ? c.service.slice(4) : null;
                const service = slug
                  ? { id: slug, name: c.name ?? slug, connected: !!apps?.connected.some((x) => x.slug === slug) }
                  : services.find((s) => s.id === c.service);
                if (!service) return null;
                const formKey = `${m.id}:${c.service}`;
                if (c.service === 'naver' && naverForm === formKey && !service.connected) {
                  return (
                    <NaverConnect
                      key={c.service}
                      onCancel={() => setNaverForm(null)}
                      onLogin={() => {
                        setNaverForm(null);
                        send(t.connections.naver.loginPrompt);
                      }}
                      onDone={() => {
                        setNaverForm(null);
                        connectedFor(service.name);
                      }}
                    />
                  );
                }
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
                        // Once it is connected the agent carries on with the request by itself.
                        if (service.connected) return;
                        if (c.service === 'naver') setNaverForm(formKey);
                        else connectFor(c.service, service.name).catch(() => {});
                      }}
                    />
                  </View>
                );
              })}

              {m.actions?.map((a) =>
                a.kind === 'open_app' ? (
                  <LaunchCard key={a.id} launch={a} />
                ) : (
                  <ActionCard key={a.id} action={a} onDecide={(approve) => decide(m.id, a.id, approve)} />
                ),
              )}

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
        <View style={styles.theirs} accessibilityLabel={live?.text ? undefined : t.chat.workingLabel}>
          <SpinningLogo />
          <View style={styles.theirsBody}>
            {live?.text ? (
              <Markdown text={live.text} style={styles.theirsText} trailing={<Text style={styles.cursor}> ▍</Text>} />
            ) : (
              <Text style={styles.thinking} numberOfLines={1}>
                {live?.tool ? t.chat.tool(live.tool, live.query) : t.chat.working}
              </Text>
            )}
            {live?.ask ? <SecureAsk key={live.ask.id} ask={live.ask} /> : null}
          </View>
        </View>
      )}
      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.chat.closeImage} style={styles.viewer} onPress={() => setViewing(null)}>
          {viewing ? <Image source={{ uri: viewing }} style={styles.viewerImage} contentFit="contain" /> : null}
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

// The avatar turns while the agent thinks or writes: one eased turn after another.
function SpinningLogo() {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={[styles.avatar, { transform: [{ rotate }] }]}>
      <Image source={require('../../assets/images/logo-small.svg')} style={styles.avatarImage} />
    </Animated.View>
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
  brief: {
    alignSelf: 'stretch',
    padding: 16,
    gap: 6,
    marginBottom: 'auto',
    marginTop: 24,
  },
  briefLabel: {
    ...font(14, 'medium', 17),
    color: colors.black,
  },
  briefText: {
    ...font(14, 'light', 20),
    color: colors.black,
  },
  briefOpen: {
    ...font(13, 'medium', 16),
    color: colors.black,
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
  mineGroup: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
    maxWidth: '80%',
    gap: 6,
  },
  photos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  photo: {
    width: 104,
    height: 104,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.black,
    backgroundColor: '#F2F2F2',
  },
  photoSingle: {
    width: 200,
    height: 200,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.black,
    backgroundColor: '#F2F2F2',
  },
  viewer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  viewerImage: {
    width: '100%',
    height: '100%',
  },
  mine: {
    maxWidth: '100%',
    backgroundColor: colors.black,
    borderRadius: 20,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  note: {
    ...font(12, 'regular', 16),
    color: colors.caption,
    alignSelf: 'flex-end',
    maxWidth: '80%',
    textAlign: 'right',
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
  avatarImage: {
    width: 20,
    height: 20,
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
    flexShrink: 1,
  },
  cursor: {
    color: colors.caption,
  },
});

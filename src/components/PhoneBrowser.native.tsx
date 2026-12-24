import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Pill, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { phoneBrowser } from '@/lib/phoneBrowser';
import { colors, font } from '@/theme/type';

const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0];

// The agent's browser on the phone, over the whole app while it works. The user watches, can touch
// the page at any time, signs in there themselves, and approves purchases in the bar at the bottom.
export function PhoneBrowser() {
  const state = useSyncExternalStore(phoneBrowser.subscribe, phoneBrowser.getState);
  return state.startUrl ? <Open startUrl={state.startUrl} /> : null;
}

function Open({ startUrl }: { startUrl: string }) {
  const { t } = useT();
  const s = t.chat.phoneBrowser;
  const insets = useSafeAreaInsets();
  const { url, action, prompt } = useSyncExternalStore(phoneBrowser.subscribe, phoneBrowser.getState);
  const web = useRef<WebView<object>>(null);

  useEffect(() => {
    phoneBrowser.attach({ inject: (js) => web.current?.injectJavaScript(js) });
    return () => phoneBrowser.attach(null);
  }, []);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[StyleSheet.absoluteFill, styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text style={ui.strong} numberOfLines={1}>
            {hostOf(url)}
          </Text>
          <Text style={ui.small} numberOfLines={1}>
            {prompt ? s.yourTurn : s.status[action ?? 'idle']}
          </Text>
        </View>
        {!prompt && <ActivityIndicator color={colors.black} />}
        <Pressable accessibilityRole="button" onPress={() => phoneBrowser.close()} hitSlop={12}>
          <Text style={styles.close}>{s.close}</Text>
        </Pressable>
      </View>

      <WebView<object>
        ref={web}
        source={{ uri: startUrl }}
        style={styles.web}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(r) => phoneBrowser.allows(r.url, r.isTopFrame !== false)}
        onLoadStart={(e) => phoneBrowser.loadStarted(e.nativeEvent.url)}
        onLoadEnd={(e) => phoneBrowser.loadEnded(e.nativeEvent.url)}
        onNavigationStateChange={(e) => phoneBrowser.moved(e.url)}
        onMessage={(e) => phoneBrowser.message(e.nativeEvent.data)}
        setSupportMultipleWindows={false}
        sharedCookiesEnabled
        allowsBackForwardNavigationGestures
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        allowFileAccess={false}
      />

      {prompt ? (
        <View style={[styles.bar, { paddingBottom: Math.max(16, insets.bottom) }]}>
          <Text style={ui.strong}>{prompt.kind === 'confirm' ? s.approveTitle(hostOf(url)) : s.handoffTitle}</Text>
          <Text style={styles.summary}>{prompt.summary}</Text>
          {prompt.kind === 'handoff' ? <Text style={ui.small}>{s.handoffNote}</Text> : null}
          <View style={styles.buttons}>
            <Pressable accessibilityRole="button" onPress={() => phoneBrowser.answer(false)} hitSlop={8}>
              <Text style={styles.cancel}>{t.chat.secure.cancel}</Text>
            </Pressable>
            <Pill on role="button" label={prompt.kind === 'confirm' ? t.chat.secure.approve : t.chat.secure.finished} onPress={() => phoneBrowser.answer(true)} />
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.white,
    zIndex: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.black,
  },
  titles: {
    flex: 1,
    gap: 2,
  },
  close: {
    ...font(14, 'medium', 18),
    color: colors.black,
  },
  web: {
    flex: 1,
  },
  bar: {
    paddingHorizontal: 22,
    paddingTop: 16,
    gap: 8,
    borderTopWidth: 1.5,
    borderTopColor: colors.black,
    backgroundColor: colors.white,
  },
  summary: {
    ...font(14, 'regular', 20),
    color: colors.black,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 18,
  },
  cancel: {
    ...font(13, 'regular', 16),
    color: colors.caption,
  },
});

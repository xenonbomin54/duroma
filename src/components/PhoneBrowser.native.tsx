import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { BrowserChip, BrowserFrame, useBrowser } from '@/components/BrowserFrame';
import { ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { phoneBrowser } from '@/lib/ownBrowser';
import { colors } from '@/theme/type';

// The app's own browser on phones, over the whole screen. The agent works in it while the user
// watches; put aside, it goes on out of sight and a small button brings it back.
export function PhoneBrowser() {
  const { startUrl } = useBrowser();
  return startUrl ? <Open startUrl={startUrl} /> : null;
}

function Open({ startUrl }: { startUrl: string }) {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { visible } = useBrowser();
  const web = useRef<WebView<object>>(null);
  // A crashed page process (out of memory) needs a new WebView, back at the last page.
  const [life, setLife] = useState({ n: 0, url: startUrl });

  useEffect(() => {
    phoneBrowser.attach({ inject: (js) => web.current?.injectJavaScript(js) });
    return () => phoneBrowser.attach(null);
  }, []);

  // Android's back button goes back to the chat; the page stays.
  useEffect(() => {
    if (!visible) {
      Keyboard.dismiss();
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (phoneBrowser.show(false), true));
    return () => sub.remove();
  }, [visible]);

  const revive = () => setLife((l) => ({ n: l.n + 1, url: phoneBrowser.getState().url || startUrl }));

  return (
    <>
      <View
        pointerEvents={visible ? 'auto' : 'none'}
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
        // Out of sight, not unmounted or hidden: the page keeps running.
        style={[StyleSheet.absoluteFill, styles.screen, { paddingTop: insets.top }, !visible && { transform: [{ translateX: width * 2 }] }]}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
          <BrowserFrame bottom={Math.max(16, insets.bottom)}>
            <WebView<object>
              key={life.n}
              ref={web}
              source={{ uri: life.url }}
              style={styles.fill}
              originWhitelist={['*']}
              onShouldStartLoadWithRequest={(r) => phoneBrowser.allows(r.url, r.isTopFrame !== false)}
              onLoadStart={(e) => phoneBrowser.loadStarted(e.nativeEvent.url)}
              onLoadEnd={(e) => phoneBrowser.loadEnded(e.nativeEvent.url)}
              onNavigationStateChange={(e) => phoneBrowser.moved(e.url)}
              onError={() => phoneBrowser.loadFailed()}
              renderError={() => (
                <View style={[StyleSheet.absoluteFill, styles.error]}>
                  <Text style={ui.strong}>{t.chat.phoneBrowser.loadError}</Text>
                  <Pressable accessibilityRole="button" onPress={() => web.current?.reload()} hitSlop={10} style={[ui.pill, ui.pillOn]}>
                    <Text style={[ui.pillText, ui.pillTextOn]}>{t.chat.phoneBrowser.reload}</Text>
                  </Pressable>
                </View>
              )}
              onContentProcessDidTerminate={revive}
              onRenderProcessGone={revive}
              onMessage={(e) => phoneBrowser.message(e.nativeEvent.data)}
              setSupportMultipleWindows={false}
              sharedCookiesEnabled
              allowsBackForwardNavigationGestures
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction
              allowFileAccess={false}
            />
          </BrowserFrame>
        </KeyboardAvoidingView>
      </View>
      {visible ? null : <BrowserChip top={Math.max(39, insets.top)} />}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.white, zIndex: 10 },
  fill: { flex: 1 },
  error: { alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.white },
});

import { createElement, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { BrowserChip, BrowserFrame, useBrowser } from '@/components/BrowserFrame';
import { ownBrowser, phoneBrowser } from '@/lib/ownBrowser';
import { colors } from '@/theme/type';

// The app's own browser in the desktop app (desktop/), beside the chat: an Electron <webview>. In
// an ordinary web page there is none, since a page can't drive other sites; there the agent uses
// its cloud browser.
export function PhoneBrowser() {
  const { startUrl } = useBrowser();
  return ownBrowser === 'desktop' && startUrl ? <Open startUrl={startUrl} /> : null;
}

type Webview = HTMLElement & { executeJavaScript(js: string, userGesture?: boolean): Promise<unknown> };
type NavEvent = Event & { url: string; isMainFrame: boolean; isInPlace: boolean; errorCode: number };

function Open({ startUrl }: { startUrl: string }) {
  const { visible } = useBrowser();
  const ref = useRef<Webview>(null);
  // Only where it starts: after that the page moves by itself.
  const first = useRef(startUrl);

  useEffect(() => {
    const view = ref.current!;
    // Throws until the first page is there.
    const evaluate = async (js: string) => view.executeJavaScript(js, true);
    phoneBrowser.attach({ evaluate, inject: (js) => void evaluate(js).catch(() => {}) });
    const on: Record<string, (e: NavEvent) => void> = {
      'did-start-navigation': (e) => (e.isMainFrame && !e.isInPlace ? phoneBrowser.loadStarted(e.url) : undefined),
      'did-navigate': (e) => phoneBrowser.moved(e.url),
      'did-navigate-in-page': (e) => (e.isMainFrame ? phoneBrowser.moved(e.url) : undefined),
      'did-stop-loading': () => phoneBrowser.loadEnded(phoneBrowser.getState().url),
      // -3: stopped on purpose (another page was opened, or a download).
      'did-fail-load': (e) => (e.isMainFrame && e.errorCode !== -3 ? phoneBrowser.loadFailed() : undefined),
    };
    const entries = Object.entries(on) as [string, EventListener][];
    entries.forEach(([name, f]) => view.addEventListener(name, f));
    return () => {
      entries.forEach(([name, f]) => view.removeEventListener(name, f));
      phoneBrowser.attach(null);
    };
  }, []);

  return (
    <>
      <View style={[styles.panel, !visible && styles.aside]}>
        <BrowserFrame>
          {createElement('webview', { ref, src: first.current, partition: 'persist:agent', allowpopups: 'true', style: { flex: 1, display: 'flex', width: '100%', height: '100%' } })}
        </BrowserFrame>
      </View>
      {visible ? null : <BrowserChip top={14} align="flex-end" />}
    </>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: '50%',
    height: '100%',
    borderLeftWidth: 1,
    borderLeftColor: '#E3E3E3',
    backgroundColor: colors.white,
  },
  // Out of sight at its size, so the page keeps running as it was.
  aside: { position: 'absolute', left: '200%' },
});

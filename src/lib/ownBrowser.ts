import { NativeModules, Platform } from 'react-native';
import { PhoneBrowserDriver } from '@/lib/phoneBrowser';

// Whether this app has its own browser for the agent: phones do, and so does the desktop app
// (desktop/), which announces itself on window. In an ordinary web page there is none.
type Desktop = { clearBrowser: () => Promise<void> };
const desktop = Platform.OS === 'web' && typeof window !== 'undefined' ? (window as unknown as { duromaDesktop?: Desktop }).duromaDesktop : undefined;

export const ownBrowser: 'phone' | 'desktop' | null = Platform.OS !== 'web' ? 'phone' : desktop ? 'desktop' : null;
export const phoneBrowser = new PhoneBrowserDriver(ownBrowser === 'desktop');

// Signing out of duroma: close the page and forget the sites' sign-ins, so the next user of this
// device doesn't get them. On iOS a WebView's sign-ins can't be cleared from here.
export async function forgetBrowser() {
  phoneBrowser.forget();
  if (desktop) await desktop.clearBrowser().catch(() => {});
  else if (Platform.OS === 'android') NativeModules.Networking?.clearCookies?.(() => {});
}

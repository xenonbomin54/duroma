import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { ConnectionLimitError, googleConnectUrl } from '@/lib/agent';

// `limit`: the free plan's connections are all in use.
export type GoogleResult = 'connected' | 'cancelled' | 'scopes' | 'error' | 'limit';
const results: GoogleResult[] = ['connected', 'cancelled', 'scopes', 'error', 'limit'];
export const asGoogleResult = (v: unknown): GoogleResult | null => (results.includes(v as GoogleResult) ? (v as GoogleResult) : null);

// Where Google's consent page sends the user back. The Worker only accepts its ALLOWED_ORIGINS
// (web) and duroma:// (the built app; Expo Go's exp:// links are refused).
const returnUrl = () => (Platform.OS === 'web' ? `${window.location.origin}/oauth-done` : Linking.createURL('oauth-done'));

// Opens Google's consent page. On the web the whole page goes there and comes back to /oauth-done,
// which returns `null` here (the page is leaving). On a phone it opens in an auth sheet.
export async function connectGoogle(): Promise<GoogleResult | null> {
  let url: string;
  try {
    url = await googleConnectUrl(returnUrl());
  } catch (e) {
    if (e instanceof ConnectionLimitError) return 'limit';
    throw e;
  }
  if (Platform.OS === 'web') {
    window.location.assign(url);
    return null;
  }
  const res = await WebBrowser.openAuthSessionAsync(url, returnUrl());
  if (res.type !== 'success') return 'cancelled';
  return asGoogleResult(Linking.parse(res.url).queryParams?.google) ?? 'error';
}

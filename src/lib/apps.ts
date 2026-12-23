import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { appConnectUrl, ConnectionLimitError, UnsupportedAppError } from '@/lib/agent';

// Connecting one of the other apps (Slack, Notion, …) through Composio, the same way as Google:
// the connect page comes back through the agent Worker to /oauth-done with ?app=<toolkit>&result=…

// `limit`: the free plan's connections are all in use. `unsupported`: the app can't be connected here.
export type AppResult = 'connected' | 'cancelled' | 'error' | 'limit' | 'unsupported';
const results: AppResult[] = ['connected', 'cancelled', 'error', 'limit', 'unsupported'];
export const asAppResult = (v: unknown): AppResult | null => (results.includes(v as AppResult) ? (v as AppResult) : null);

// The Worker only accepts its ALLOWED_ORIGINS (web) and duroma:// (the built app; not Expo Go's exp://).
const returnUrl = () => (Platform.OS === 'web' ? `${window.location.origin}/oauth-done` : Linking.createURL('oauth-done'));

// On the web the page leaves for the connect page (returns null); on a phone it opens in an auth sheet.
export async function connectApp(toolkit: string): Promise<AppResult | null> {
  let url: string;
  try {
    url = await appConnectUrl(toolkit, returnUrl());
  } catch (e) {
    if (e instanceof ConnectionLimitError) return 'limit';
    if (e instanceof UnsupportedAppError) return 'unsupported';
    throw e;
  }
  if (Platform.OS === 'web') {
    window.location.assign(url);
    return null;
  }
  const res = await WebBrowser.openAuthSessionAsync(url, returnUrl());
  if (res.type !== 'success') return 'cancelled';
  return asAppResult(Linking.parse(res.url).queryParams?.result) ?? 'error';
}

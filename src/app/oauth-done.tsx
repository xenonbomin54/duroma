import { Redirect, useLocalSearchParams } from 'expo-router';
import { asAppResult } from '@/lib/apps';
import { clearResume, pendingResume } from '@/lib/chat';
import { asGoogleResult } from '@/lib/google';

// Connect pages return here (through the agent Worker): Google with ?google=connected|cancelled|…,
// other apps with ?app=<toolkit>&result=connected|cancelled|error. On the web the whole page went
// away: a connect started from a chat card goes back to that chat (where the agent carries on);
// otherwise, and whenever it didn't work, to the Connections tab with the result.
export default function OAuthDone() {
  const { google, app, result } = useLocalSearchParams<{ google?: string; app?: string; result?: string }>();
  const appResult = app ? (asAppResult(result) ?? 'error') : null;
  const googleResult = app ? null : (asGoogleResult(google) ?? 'error');
  const connected = (appResult ?? googleResult) === 'connected';
  if (connected && pendingResume()) return <Redirect href={{ pathname: '/home', params: { tab: 'home' } }} />;
  clearResume();
  if (app) return <Redirect href={{ pathname: '/home', params: { tab: 'connect', app, result: appResult! } }} />;
  return <Redirect href={{ pathname: '/home', params: { tab: 'connect', google: googleResult! } }} />;
}

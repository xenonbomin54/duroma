import { Redirect, useLocalSearchParams } from 'expo-router';
import { asGoogleResult } from '@/lib/google';

// Google's consent page returns here (through the agent Worker) with ?google=connected|cancelled|…
// On the web the whole page went to Google, so send it back to the Connections tab with the result.
export default function OAuthDone() {
  const { google } = useLocalSearchParams<{ google?: string }>();
  const result = asGoogleResult(google) ?? 'error';
  return <Redirect href={{ pathname: '/home', params: { tab: 'connect', google: result } }} />;
}

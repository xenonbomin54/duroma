import { Asset } from 'expo-asset';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PhoneBrowser } from '@/components/PhoneBrowser';
import { AuthProvider } from '@/lib/auth';
import { AutomationProvider } from '@/lib/automation';
import { ChatProvider } from '@/lib/chat';
import { LocaleProvider } from '@/lib/i18n';
import { ProfileProvider } from '@/lib/profile';
import { WorkspaceProvider } from '@/lib/workspace';
import { fontFiles } from '@/theme/type';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = 'input:focus, textarea:focus { outline: none; }';
  document.head.appendChild(style);

  // Korean glyphs come from Pretendard (see theme/type.ts). One family with real weights, and only
  // for Hangul, so the browser downloads a weight only when Korean text in it is on screen.
  const hangul = 'U+1100-11FF, U+3130-318F, U+A960-A97F, U+AC00-D7AF, U+D7B0-D7FF';
  const faces = { 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold' } as const;
  const fonts = document.createElement('style');
  fonts.textContent = Object.entries(faces)
    .map(([w, name]) => {
      const uri = Asset.fromModule(fontFiles[`Pretendard-${name}`]).uri;
      return `@font-face { font-family: Pretendard; font-weight: ${w}; font-display: swap; src: url("${uri}") format("opentype"); unicode-range: ${hangul}; }`;
    })
    .join('\n');
  document.head.appendChild(fonts);
}

export default function RootLayout() {
  // On iOS and Android, wait for the Korean fonts so text does not jump from a fallback face;
  // on an error, go on with the fallback. The web loads them through the @font-face rules above.
  const [fontsLoaded, fontError] = useFonts(Platform.OS === 'web' ? {} : fontFiles);
  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <AuthProvider>
          <ProfileProvider>
            <WorkspaceProvider>
              <ChatProvider>
                <AutomationProvider>
                  <StatusBar style="dark" />
                  {/* The browser covers the app on phones and sits beside it in the desktop app. */}
                  <View style={{ flex: 1, flexDirection: 'row', overflow: 'hidden' }}>
                    <View style={{ flex: 1 }}>
                      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FFFFFF' } }} />
                    </View>
                    <PhoneBrowser />
                  </View>
                </AutomationProvider>
              </ChatProvider>
            </WorkspaceProvider>
          </ProfileProvider>
        </AuthProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

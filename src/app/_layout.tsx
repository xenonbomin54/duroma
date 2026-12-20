import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth';
import { ChatProvider } from '@/lib/chat';
import { LocaleProvider } from '@/lib/i18n';
import { ProfileProvider } from '@/lib/profile';
import { WorkspaceProvider } from '@/lib/workspace';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = 'input:focus, textarea:focus { outline: none; }';
  document.head.appendChild(style);
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <AuthProvider>
          <ProfileProvider>
            <WorkspaceProvider>
              <ChatProvider>
                <StatusBar style="dark" />
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FFFFFF' } }} />
              </ChatProvider>
            </WorkspaceProvider>
          </ProfileProvider>
        </AuthProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

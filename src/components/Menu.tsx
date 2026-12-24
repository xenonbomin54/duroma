import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { ui } from '@/components/kit';
import { useAuth } from '@/lib/auth';
import { useChat } from '@/lib/chat';
import { languageNames, useT } from '@/lib/i18n';
import { ownBrowser, phoneBrowser } from '@/lib/ownBrowser';
import { colors, font } from '@/theme/type';

type Tab = 'home' | 'dashboard' | 'history' | 'connect' | 'profile';

// The header's menu: a small card under the hamburger icon. Tapping outside closes it.
export function Menu({ top, onClose, onTab }: { top: number; onClose: () => void; onTab: (tab: Tab) => void }) {
  const { t, lang } = useT();
  const { startNew } = useChat();
  const { demo, signOut } = useAuth();
  const m = t.menu;

  const items: { label: string; detail?: string; onPress: () => void; danger?: boolean }[] = [
    { label: m.newChat, onPress: () => (startNew(), onTab('home')) },
    { label: m.history, onPress: () => onTab('history') },
    { label: m.usage, onPress: () => onTab('profile') },
    { label: m.connections, onPress: () => onTab('connect') },
    ...(ownBrowser ? [{ label: m.browser, onPress: () => phoneBrowser.open(lang) }] : []),
    { label: m.language, detail: languageNames[lang], onPress: () => router.push('/language') },
  ];
  if (!demo) {
    items.push({
      label: t.profile.signOut,
      danger: true,
      onPress: async () => {
        await signOut();
        router.replace('/welcome');
      },
    });
  }

  return (
    <>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={m.close} onPress={onClose} />
      <View style={[ui.box, styles.card, { top }]} accessibilityRole="menu">
        {items.map((item, i) => (
          <Pressable
            key={item.label}
            accessibilityRole="menuitem"
            onPress={() => {
              onClose();
              item.onPress();
            }}
            style={({ pressed }) => [styles.item, i > 0 && styles.line, pressed && ui.pressed]}
          >
            <Text style={[styles.label, item.danger && styles.danger]}>{item.label}</Text>
            {item.detail ? <Text style={ui.small}>{item.detail}</Text> : null}
          </Pressable>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    right: 24,
    width: 210,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  item: {
    height: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  line: {
    borderTopWidth: 1,
    borderTopColor: '#E3E3E3',
  },
  label: {
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  danger: {
    color: colors.error,
  },
});

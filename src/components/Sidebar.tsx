import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@/lib/auth';
import { timeAgo, useChat } from '@/lib/chat';
import { languageNames, useT } from '@/lib/i18n';
import { ownBrowser, phoneBrowser } from '@/lib/ownBrowser';
import { colors, font } from '@/theme/type';

export type SidebarTab = { key: 'home' | 'dashboard' | 'history' | 'connect' | 'profile'; active: number; inactive: number };

const RECENT = 20;
export const SIDEBAR_WIDTH = 272;

// The PC web layout's left column: new chat, the tabs, recent chats, and the account.
export function Sidebar({
  tabs,
  tab,
  onTab,
  badge,
}: {
  tabs: readonly SidebarTab[];
  tab: SidebarTab['key'];
  onTab: (k: SidebarTab['key']) => void;
  // A tab with something new (unread briefings on the dashboard).
  badge?: SidebarTab['key'] | null;
}) {
  const { t, lang } = useT();
  const { conversations, current, open, startNew, loaded } = useChat();
  const { demo, signOut } = useAuth();
  const recent = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, RECENT);

  return (
    <View style={styles.side} accessibilityRole="navigation">
      <Pressable accessibilityRole="button" accessibilityLabel={t.menu.newChat} onPress={() => (startNew(), onTab('home'))} style={styles.brand}>
        <Image source={require('../../assets/images/logo-small.svg')} style={styles.logo} />
        <Text style={styles.wordmark}>duroma</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => (startNew(), onTab('home'))}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.newChat, (pressed || hovered) && { opacity: 0.85 }]}
      >
        <Text style={styles.newChatText}>+ {t.menu.newChat}</Text>
      </Pressable>

      <View style={styles.nav}>
        {tabs.map((item) => {
          const on = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onTab(item.key)}
              style={({ hovered }: { hovered?: boolean }) => [styles.navItem, on ? styles.navOn : hovered && styles.hover]}
            >
              <Image source={on ? item.active : item.inactive} style={styles.navIcon} />
              <Text style={[styles.navLabel, on && styles.bold]}>{t.tabs[item.key]}</Text>
              {badge === item.key && !on ? <View style={styles.badge} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.heading}>{t.recent.open}</Text>
      <ScrollView style={styles.recent} showsVerticalScrollIndicator={false}>
        {!loaded ? (
          <Text style={styles.muted}>{t.dashboard.loading}</Text>
        ) : recent.length === 0 ? (
          <Text style={styles.muted}>{t.recent.empty}</Text>
        ) : (
          recent.map((c) => {
            const on = tab === 'home' && current?.id === c.id;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => (open(c.id), onTab('home'))}
                style={({ hovered }: { hovered?: boolean }) => [styles.chat, on ? styles.navOn : hovered && styles.hover]}
              >
                <Text style={[styles.chatTitle, on && styles.bold]} numberOfLines={1}>
                  {c.title}
                </Text>
                <Text style={styles.time}>{timeAgo(c.updatedAt, t)}</Text>
              </Pressable>
            );
          })
        )}
        {conversations.length > RECENT ? (
          <Pressable accessibilityRole="button" onPress={() => onTab('history')} style={styles.chat}>
            <Text style={styles.muted}>{t.recent.all}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={styles.foot}>
        {ownBrowser ? (
          <Pressable accessibilityRole="button" onPress={() => phoneBrowser.open(lang)} style={styles.footItem}>
            <Text style={styles.footText}>{t.menu.browser}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => router.push('/language')} style={styles.footItem}>
          <Text style={styles.footText}>{t.menu.language}</Text>
          <Text style={styles.time}>{languageNames[lang]}</Text>
        </Pressable>
        {!demo ? (
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              await signOut();
              router.replace('/welcome');
            }}
            style={styles.footItem}
          >
            <Text style={[styles.footText, { color: colors.error }]}>{t.profile.signOut}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  side: {
    width: SIDEBAR_WIDTH,
    height: '100%',
    borderRightWidth: 1,
    borderRightColor: '#E3E3E3',
    paddingTop: 22,
    paddingHorizontal: 14,
    paddingBottom: 14,
    backgroundColor: '#FAFAFA',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    marginBottom: 20,
  },
  logo: { width: 28, height: 28 },
  wordmark: {
    ...font(19, 'bold', 24),
    color: colors.black,
  },
  newChat: {
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  newChatText: {
    ...font(14, 'semibold', 17),
    color: colors.white,
  },
  nav: { gap: 2, marginBottom: 20 },
  navItem: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  navOn: { backgroundColor: '#EDEDED' },
  hover: { backgroundColor: '#F2F2F2' },
  navIcon: { width: 22, height: 22 },
  navLabel: {
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  bold: { ...font(14, 'semibold', 17) },
  badge: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.black,
    marginLeft: 'auto',
  },
  heading: {
    ...font(12, 'medium', 15),
    color: colors.caption,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  recent: { flex: 1 },
  chat: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  chatTitle: {
    flex: 1,
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  time: {
    ...font(12, 'regular', 15),
    color: colors.caption,
  },
  muted: {
    ...font(13, 'regular', 16),
    color: colors.caption,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  foot: {
    borderTopWidth: 1,
    borderTopColor: '#E3E3E3',
    paddingTop: 8,
    gap: 2,
  },
  footItem: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  footText: {
    ...font(14, 'regular', 17),
    color: colors.black,
  },
});

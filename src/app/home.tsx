import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chat } from '@/components/Chat';
import { Connections } from '@/components/Connections';
import { Dashboard } from '@/components/Dashboard';
import { History } from '@/components/History';
import { Profile } from '@/components/Profile';
import { useAuth } from '@/lib/auth';
import { useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

const tabs = [
  {
    key: 'home',
    active: require('../../assets/icons/tab-home-active.svg'),
    inactive: require('../../assets/icons/tab-home-inactive.svg'),
  },
  {
    key: 'dashboard',
    active: require('../../assets/icons/tab-dashboard-active.svg'),
    inactive: require('../../assets/icons/tab-dashboard-inactive.svg'),
  },
  {
    key: 'history',
    active: require('../../assets/icons/tab-history-active.svg'),
    inactive: require('../../assets/icons/tab-history-inactive.svg'),
  },
  {
    key: 'connect',
    active: require('../../assets/icons/tab-connect-active.svg'),
    inactive: require('../../assets/icons/tab-connect-inactive.svg'),
  },
  {
    key: 'profile',
    active: require('../../assets/icons/tab-profile-active.svg'),
    inactive: require('../../assets/icons/tab-profile-inactive.svg'),
  },
] as const;

type TabKey = (typeof tabs)[number]['key'];

export default function Home() {
  const insets = useSafeAreaInsets();
  const { t } = useT();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<TabKey>(() => tabs.find((x) => x.key === params.tab)?.key ?? 'home');
  const [message, setMessage] = useState('');
  const { send, thinking } = useChat();
  const { ready, session, demo } = useAuth();

  const submit = () => {
    if (!message.trim() || thinking) return;
    send(message);
    setMessage('');
  };


  // With accounts on, home needs a signed-in user (e.g. after signing out or a session expiring).
  if (!demo && ready && !session) return <Redirect href="/welcome" />;
  return (
    <View style={styles.screen}>
      <View style={styles.column}>
        <View style={[styles.header, { marginTop: Math.max(39, insets.top) }]}>
          <Image source={require('../../assets/images/logo-small.svg')} style={styles.headerIcon} />
          <Pressable accessibilityRole="button" accessibilityLabel={t.common.menu} hitSlop={8}>
            <Image source={require('../../assets/icons/menu.svg')} style={styles.headerIcon} />
          </Pressable>
        </View>

        <View style={styles.body}>
          {tab === 'home' && <Chat />}
          {tab === 'dashboard' && <Dashboard />}
          {tab === 'history' && <History onOpen={() => setTab('home')} />}
          {tab === 'connect' && <Connections />}
          {tab === 'profile' && <Profile />}
        </View>

        {tab === 'home' && (
          <View style={styles.composer}>
            <View style={styles.field}>
              <Pressable accessibilityRole="button" accessibilityLabel={t.chat.attach} hitSlop={10} style={styles.plus}>
                <Image source={require('../../assets/icons/plus.svg')} style={styles.plusIcon} />
              </Pressable>
              <TextInput
                value={message}
                onChangeText={setMessage}
                style={styles.input}
                returnKeyType="send"
                onSubmitEditing={submit}
                accessibilityLabel={t.chat.message}
                placeholder={t.chat.placeholder}
                placeholderTextColor={colors.placeholder}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.chat.send}
              onPress={submit}
              disabled={thinking}
              style={({ pressed }) => [styles.send, (pressed || thinking) && { opacity: 0.85 }]}
            >
              <Image source={require('../../assets/icons/send.svg')} style={styles.sendIcon} />
            </Pressable>
          </View>
        )}
      </View>

      <View style={[styles.tabBar, { paddingBottom: Math.max(29, insets.bottom) }]}>
        <View style={styles.tabRow}>
          {tabs.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={t.tabs[item.key]}
              accessibilityState={{ selected: tab === item.key }}
              onPress={() => setTab(item.key)}
              hitSlop={12}
            >
              <Image source={tab === item.key ? item.active : item.inactive} style={styles.tabIcon} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 402,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 29,
    paddingRight: 24,
  },
  headerIcon: {
    width: 30,
    height: 30,
  },
  body: {
    flex: 1,
  },
  composer: {
    flexDirection: 'row',
    alignSelf: 'center',
    width: 324,
    marginBottom: 38,
  },
  field: {
    width: 284,
    height: 40,
    borderWidth: 2,
    borderColor: colors.black,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  plus: {
    position: 'absolute',
    left: 14,
    top: 11,
    zIndex: 1,
  },
  plusIcon: {
    width: 13,
    height: 13,
  },
  input: {
    ...font(14, 'regular', 17),
    height: '100%',
    paddingLeft: 36,
    paddingRight: 10,
    color: colors.black,
  },
  send: {
    width: 40,
    height: 40,
    backgroundColor: colors.black,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendIcon: {
    width: 20,
    height: 20,
  },
  tabBar: {
    backgroundColor: colors.white,
    paddingTop: 14,
    boxShadow: '0px 0px 25px 0px rgba(0, 0, 0, 0.25)',
  },
  tabRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 402,
    alignSelf: 'center',
    paddingHorizontal: 24,
  },
  tabIcon: {
    width: 30,
    height: 30,
  },
});

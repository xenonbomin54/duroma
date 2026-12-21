import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chat } from '@/components/Chat';
import { ChromeInsets, EdgeBlur } from '@/components/Chrome';
import { Menu } from '@/components/Menu';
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
  const [tab, setTabState] = useState<TabKey>(() => tabs.find((x) => x.key === params.tab)?.key ?? 'home');
  // The content slides with a horizontal swipe; past the threshold it moves to the next or previous tab.
  const slide = useRef(new Animated.Value(0)).current;
  const [swiping, setSwiping] = useState(false);
  const tabRef = useRef(tab);
  const setTab = (key: TabKey) => {
    tabRef.current = key;
    setTabState(key);
  };
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // Mostly sideways moves count; once one does, the lists stop scrolling until the finger lifts.
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderGrant: () => setSwiping(true),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => slide.setValue(g.dx * 0.35),
        onPanResponderRelease: (_, g) => {
          setSwiping(false);
          const index = tabs.findIndex((x) => x.key === tabRef.current);
          const step = g.dx < -45 || g.vx < -0.3 ? 1 : g.dx > 45 || g.vx > 0.3 ? -1 : 0;
          const next = tabs[index + step];
          if (step !== 0 && next) {
            setMenuOpen(false);
            setTab(next.key);
            // The new tab comes in from the side the finger moved away from.
            slide.setValue(step * 48);
          }
          Animated.spring(slide, { toValue: 0, useNativeDriver: false, bounciness: 0, speed: 18 }).start();
        },
        onPanResponderTerminate: () => {
          setSwiping(false);
          Animated.spring(slide, { toValue: 0, useNativeDriver: false }).start();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [message, setMessage] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const { send, thinking } = useChat();
  const { ready, session, demo } = useAuth();

  const submit = () => {
    if (!message.trim() || thinking) return;
    send(message);
    setMessage('');
  };


  // With accounts on, home needs a signed-in user (e.g. after signing out or a session expiring).
  if (!demo && ready && !session) return <Redirect href="/welcome" />;

  // Content scrolls under the header and the composer; only the tab bar is solid.
  const headerTop = Math.max(39, insets.top);
  const solidTop = headerTop + HEADER + HEADER_PAD;
  const chrome = { top: solidTop, bottom: tab === 'home' ? COMPOSER + COMPOSER_GAP : 0, swiping };
  return (
    <View style={styles.screen}>
      <View style={styles.column}>
        <ChromeInsets.Provider value={chrome}>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: slide }] }]} {...swipe.panHandlers}>
            {tab === 'home' && <Chat />}
            {tab === 'dashboard' && <Dashboard />}
            {tab === 'history' && <History onOpen={() => setTab('home')} />}
            {tab === 'connect' && <Connections />}
            {tab === 'profile' && <Profile />}
          </Animated.View>
        </ChromeInsets.Provider>

        {/* A solid white band behind the logo and menu, then blur fading out below it. */}
        <View pointerEvents="none" style={[styles.headerBand, { height: solidTop }]} />
        <EdgeBlur edge="top" offset={solidTop} height={24} />
        <EdgeBlur edge="bottom" height={chrome.bottom + 36} />

        <View style={[styles.header, { top: headerTop }]}>
          <Image source={require('../../assets/images/logo-small.svg')} style={styles.headerIcon} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.menu}
            accessibilityState={{ expanded: menuOpen }}
            onPress={() => setMenuOpen((v) => !v)}
            hitSlop={8}
          >
            <Image source={require('../../assets/icons/menu.svg')} style={styles.headerIcon} />
          </Pressable>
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

        {menuOpen && <Menu top={headerTop + HEADER + 8} onClose={() => setMenuOpen(false)} onTab={(k) => setTab(k)} />}
      </View>

      <View style={[styles.tabBar, { paddingBottom: insets.bottom > 0 ? Math.max(14, insets.bottom - 14) : 14 }]}>
        <View style={styles.tabRow}>
          {tabs.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={t.tabs[item.key]}
              accessibilityState={{ selected: tab === item.key }}
              onPress={() => {
                setMenuOpen(false);
                setTab(item.key);
              }}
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

// Sizes of the floating chrome.
const HEADER = 30;
const HEADER_PAD = 12;
const COMPOSER = 52;
const COMPOSER_GAP = 22;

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
  headerBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
  },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 29,
    paddingRight: 24,
  },
  headerIcon: {
    width: 30,
    height: 30,
  },
  composer: {
    position: 'absolute',
    bottom: COMPOSER_GAP,
    left: 22,
    right: 22,
    flexDirection: 'row',
  },
  field: {
    flex: 1,
    height: COMPOSER,
    borderWidth: 2,
    borderColor: colors.black,
    borderTopLeftRadius: COMPOSER / 2,
    borderBottomLeftRadius: COMPOSER / 2,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  plus: {
    position: 'absolute',
    left: 18,
    top: (COMPOSER - 4 - 15) / 2,
    zIndex: 1,
  },
  plusIcon: {
    width: 15,
    height: 15,
  },
  input: {
    ...font(16, 'regular', 20),
    height: '100%',
    paddingLeft: 44,
    paddingRight: 12,
    color: colors.black,
  },
  send: {
    width: COMPOSER,
    height: COMPOSER,
    backgroundColor: colors.black,
    borderTopRightRadius: COMPOSER / 2,
    borderBottomRightRadius: COMPOSER / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendIcon: {
    width: 22,
    height: 22,
  },
  tabBar: {
    backgroundColor: colors.white,
    paddingTop: 12,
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

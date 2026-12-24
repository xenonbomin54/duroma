import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chat } from '@/components/Chat';
import { ChromeInsets, EdgeBlur } from '@/components/Chrome';
import { Menu } from '@/components/Menu';
import { Recent } from '@/components/Recent';
import { Sidebar } from '@/components/Sidebar';
import { Connections } from '@/components/Connections';
import { Dashboard } from '@/components/Dashboard';
import { History } from '@/components/History';
import { Profile } from '@/components/Profile';
import { checkAge } from '@/lib/age';
import { useAuth } from '@/lib/auth';
import { useAutomation } from '@/lib/automation';
import { useChat } from '@/lib/chat';
import { ChatImage, MAX_ATTACH, pickImages } from '@/lib/images';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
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
  // PC web: a sidebar instead of the header and tab bar, and wider content.
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= WIDE;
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
  const [recentOpen, setRecentOpen] = useState(false);
  const { send, thinking } = useChat();
  // Unread briefings and drafts: a dot on the dashboard tab.
  const { unread } = useAutomation();
  const { ready, session, demo } = useAuth();
  const { profile } = useProfile();

  // Pictures picked for the next message, shown above the composer until it is sent.
  const [attached, setAttached] = useState<ChatImage[]>([]);
  const [picking, setPicking] = useState(false);
  const attach = async () => {
    if (picking || attached.length >= MAX_ATTACH) return;
    setPicking(true);
    try {
      const more = await pickImages(MAX_ATTACH - attached.length);
      setAttached((list) => [...list, ...more].slice(0, MAX_ATTACH));
    } catch (e) {
      console.warn('photos not picked', e);
    } finally {
      setPicking(false);
    }
  };

  const submit = () => {
    if ((!message.trim() && attached.length === 0) || thinking) return;
    send(message, attached);
    setMessage('');
    setAttached([]);
  };


  // With accounts on, home needs a signed-in user (e.g. after signing out or a session expiring).
  if (!demo && ready && !session) return <Redirect href="/welcome" />;
  // An account made before the age was checked, or one that skipped it. The account's copy may be a moment behind.
  if (session && checkAge(session.user.user_metadata?.birthday) !== 'ok' && checkAge(profile.birthday) !== 'ok') {
    return <Redirect href="/onboarding/birthday" />;
  }

  // Content scrolls under the header and the composer; only the tab bar is solid.
  const headerTop = Math.max(39, insets.top);
  const solidTop = wide ? 8 : headerTop + HEADER + HEADER_PAD;
  const tray = attached.length > 0 ? TRAY : 0;
  const chrome = { top: solidTop, bottom: tab === 'home' ? COMPOSER + COMPOSER_GAP + tray : 0, swiping };
  const goTab = (key: TabKey) => {
    setMenuOpen(false);
    setRecentOpen(false);
    setTab(key);
  };
  return (
    <View style={[styles.screen, wide && styles.wideScreen]}>
      {wide && <Sidebar tabs={tabs} tab={tab} onTab={goTab} badge={unread > 0 ? 'dashboard' : null} />}
      <View style={styles.main}>
      <View style={[styles.column, wide && { maxWidth: tab === 'home' ? 800 : 960 }]}>
        <ChromeInsets.Provider value={chrome}>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: slide }] }]} {...(wide ? {} : swipe.panHandlers)}>
            {tab === 'home' && <Chat />}
            {tab === 'dashboard' && <Dashboard onOpen={() => setTab('home')} onConnect={() => setTab('connect')} />}
            {tab === 'history' && <History onOpen={() => setTab('home')} />}
            {tab === 'connect' && <Connections onOpen={() => setTab('home')} />}
            {tab === 'profile' && <Profile />}
          </Animated.View>
        </ChromeInsets.Provider>

        {/* A solid white band behind the logo and menu, then blur fading out below it. */}
        {!wide && <View pointerEvents="none" style={[styles.headerBand, { height: solidTop }]} />}
        {!wide && <EdgeBlur edge="top" offset={solidTop} height={24} />}
        <EdgeBlur edge="bottom" height={chrome.bottom + 36} />

        {!wide && (
        <View style={[styles.header, { top: headerTop }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.recent.open}
            accessibilityState={{ expanded: recentOpen }}
            onPress={() => {
              setMenuOpen(false);
              setRecentOpen((v) => !v);
            }}
            hitSlop={8}
          >
            <Image source={require('../../assets/images/logo-small.svg')} style={styles.headerIcon} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.menu}
            accessibilityState={{ expanded: menuOpen }}
            onPress={() => {
              setRecentOpen(false);
              setMenuOpen((v) => !v);
            }}
            hitSlop={8}
          >
            <Image source={require('../../assets/icons/menu.svg')} style={styles.headerIcon} />
          </Pressable>
        </View>
        )}

        {tab === 'home' && attached.length > 0 && (
          <View style={styles.tray}>
            {attached.map((img, i) => (
              <View key={`${i}-${img.uri.length}`} style={styles.thumb}>
                <Image source={{ uri: img.uri }} style={styles.thumbImage} contentFit="cover" />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.chat.removeImage}
                  onPress={() => setAttached((list) => list.filter((_, j) => j !== i))}
                  hitSlop={8}
                  style={styles.remove}
                >
                  <View style={[styles.removeBar, { transform: [{ rotate: '45deg' }] }]} />
                  <View style={[styles.removeBar, { transform: [{ rotate: '-45deg' }] }]} />
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {tab === 'home' && (
          <View style={styles.composer}>
            <View style={styles.field}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.chat.attach}
                accessibilityState={{ disabled: picking || attached.length >= MAX_ATTACH }}
                onPress={attach}
                hitSlop={10}
                style={[styles.plus, (picking || attached.length >= MAX_ATTACH) && { opacity: 0.35 }]}
              >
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

        {recentOpen && (
          <Recent top={headerTop + HEADER + 8} onClose={() => setRecentOpen(false)} onHome={() => setTab('home')} onAll={() => setTab('history')} />
        )}
        {menuOpen && <Menu top={headerTop + HEADER + 8} onClose={() => setMenuOpen(false)} onTab={(k) => setTab(k)} />}
      </View>
      </View>

      {!wide && (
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
                setRecentOpen(false);
                setTab(item.key);
              }}
              hitSlop={12}
            >
              <Image source={tab === item.key ? item.active : item.inactive} style={styles.tabIcon} />
              {item.key === 'dashboard' && unread > 0 && tab !== 'dashboard' ? <View style={styles.badge} /> : null}
            </Pressable>
          ))}
        </View>
      </View>
      )}
    </View>
  );
}

// Windows at least this wide (web) get the PC layout.
const WIDE = 1024;
// Sizes of the floating chrome.
const HEADER = 30;
const HEADER_PAD = 12;
const COMPOSER = 52;
const COMPOSER_GAP = 22;
// Attached pictures above the composer: thumbnail size and the room they take.
const THUMB = 56;
const TRAY = THUMB + 12;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  wideScreen: {
    flexDirection: 'row',
  },
  main: {
    flex: 1,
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
  tray: {
    position: 'absolute',
    bottom: COMPOSER_GAP + COMPOSER + 10,
    left: 22,
    right: 22,
    flexDirection: 'row',
    gap: 10,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
  },
  thumbImage: {
    width: THUMB,
    height: THUMB,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.black,
    backgroundColor: '#F2F2F2',
  },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBar: {
    position: 'absolute',
    width: 10,
    height: 1.5,
    backgroundColor: colors.white,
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
  badge: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.black,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
});

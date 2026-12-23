import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Pill, Section, TabScreen, ui } from '@/components/kit';
import { NaverConnect } from '@/components/NaverConnect';
import { SavedLogins } from '@/components/SavedLogins';
import { AppToolkit, fetchAppCatalog } from '@/lib/agent';
import { asAppResult } from '@/lib/apps';
import { useChat } from '@/lib/chat';
import { asGoogleResult } from '@/lib/google';
import { useT } from '@/lib/i18n';
import { appServices, googleServices, Service, useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

type Notice = { text: string; error: boolean } | null;

export function Connections({ onOpen }: { onOpen: () => void }) {
  const { sendNew } = useChat();
  const { t } = useT();
  const { services, google, naver, apps, connectionCount, connectionLimit, connect, disconnect, connectApp, disconnectApp, refreshConnections } =
    useWorkspace();
  const params = useLocalSearchParams<{ google?: string; app?: string; result?: string }>();
  const [busy, setBusy] = useState<string | null>(null);
  // The Naver Mail form is open.
  const [naverForm, setNaverForm] = useState(false);

  // Coming back from a connect page on the web: ?google=connected or ?app=slack&result=connected
  const limitNotice = { text: t.connections.limitReached(connectionLimit), error: true };
  const appNotice = (name: string, result: string | null): Notice => {
    const r = asAppResult(result);
    if (r === 'limit') return limitNotice;
    return r ? { text: t.connections.appResult[r](name), error: r !== 'connected' } : null;
  };
  const [notice, setNotice] = useState<Notice>(() => {
    if (params.app) return appNotice(params.app, params.result ?? 'error');
    const g = asGoogleResult(params.google);
    if (g === 'limit') return limitNotice;
    return g ? { text: t.connections.result[g], error: g !== 'connected' } : null;
  });

  // The app catalog: most used first, or what the user searched for.
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState<AppToolkit[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    refreshConnections();
  }, [refreshConnections]);

  useEffect(() => {
    if (!apps?.available) return;
    let stale = false;
    setLoading(true);
    const timer = setTimeout(
      async () => {
        const found = await fetchAppCatalog(query.trim());
        if (stale) return;
        setCatalog(found?.items ?? []);
        setNext(found?.next ?? null);
        setLoading(false);
      },
      query ? 300 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, apps?.available]);

  const showMore = async () => {
    if (!next || loading) return;
    setLoading(true);
    const found = await fetchAppCatalog(query.trim(), next);
    setCatalog((list) => [...list, ...(found?.items ?? []).filter((x) => !list.some((y) => y.slug === x.slug))]);
    setNext(found?.next ?? null);
    setLoading(false);
  };

  const run = async (key: string, job: () => Promise<Notice | void>) => {
    if (busy) return;
    setBusy(key);
    setNotice(null);
    try {
      const n = await job();
      if (n) setNotice(n);
    } catch {
      setNotice({ text: t.connections.result.failed, error: true });
    } finally {
      setBusy(null);
    }
  };

  const pressService = (s: Service) =>
    run(s.id, async () => {
      if (s.connected) return disconnect(s.id);
      if (s.id === 'naver' && naver?.available) {
        if (connectionLimit !== null && connectionCount >= connectionLimit) return limitNotice;
        setNaverForm((open) => !open);
        return;
      }
      const result = await connect(s.id);
      if (!result) return;
      if (result === 'limit') return limitNotice;
      if (appServices[s.id] && apps?.available) return appNotice(s.name, result);
      const text = t.connections.result[result as keyof typeof t.connections.result] ?? t.connections.result.error;
      return { text, error: result !== 'connected' };
    });

  const pressApp = (app: AppToolkit, isConnected: boolean) =>
    run(`app:${app.slug}`, async () => {
      if (isConnected) return disconnectApp(app.slug);
      const result = await connectApp(app.slug);
      return result ? appNotice(app.name, result) : undefined;
    });

  const isGoogle = (s: Service) => !!google?.available && googleServices.includes(s.id);
  const isApp = (s: Service) => !!apps?.available && !!appServices[s.id];

  const badge = (name: string, on: boolean, logo?: string | null) =>
    logo ? (
      <View style={[styles.badge, styles.logoBadge]}>
        <Image source={{ uri: logo }} style={styles.logo} contentFit="contain" />
      </View>
    ) : (
      <View style={[styles.badge, on && styles.badgeOn]}>
        <Text style={[styles.initial, on && styles.initialOn]}>{name[0]}</Text>
      </View>
    );

  const serviceRow = (s: Service) => (
    <View key={s.id} style={styles.list}>
      <View style={[ui.box, styles.row]}>
        {badge(s.name, s.connected, apps?.connected.find((a) => a.slug === appServices[s.id])?.logo)}
        <View style={styles.text}>
          <Text style={ui.strong}>{s.name}</Text>
          <Text style={ui.small} numberOfLines={1}>
            {isGoogle(s) && s.connected && google?.email
              ? google.email
              : s.id === 'naver' && s.connected && (naver?.email || naver?.mode === 'login')
                ? (naver.email ?? t.connections.naver.loginConnected)
                : t.connections.details[s.id]}
          </Text>
        </View>
        <Pill
          on={s.connected}
          role={isGoogle(s) || isApp(s) || s.id === 'naver' ? 'button' : 'switch'}
          label={busy === s.id ? t.connections.working : s.connected ? t.connections.connected : t.connections.connect}
          accessibilityLabel={s.name}
          onPress={() => pressService(s)}
        />
      </View>
      {s.id === 'naver' && naverForm && !s.connected ? (
        <NaverConnect
          onCancel={() => setNaverForm(false)}
          onLogin={() => {
            setNaverForm(false);
            sendNew(t.connections.naver.loginPrompt);
            onOpen();
          }}
          onDone={(email) => {
            setNaverForm(false);
            setNotice({ text: t.connections.naver.done(email), error: false });
          }}
        />
      ) : null}
    </View>
  );

  const appRow = (app: AppToolkit, isConnected: boolean) => (
    <View key={app.slug} style={[ui.box, styles.row]}>
      {badge(app.name, isConnected, app.logo)}
      <View style={styles.text}>
        <Text style={ui.strong} numberOfLines={1}>
          {app.name}
        </Text>
        {app.description ? (
          <Text style={ui.small} numberOfLines={1}>
            {app.description}
          </Text>
        ) : null}
      </View>
      <Pill
        on={isConnected}
        role="button"
        label={busy === `app:${app.slug}` ? t.connections.working : isConnected ? t.connections.connected : t.connections.connect}
        accessibilityLabel={app.name}
        onPress={() => pressApp(app, isConnected)}
      />
    </View>
  );

  // Apps in the fixed list above are not repeated below.
  const listed = new Set(Object.values(appServices));
  const otherConnected = (apps?.connected ?? []).filter((a) => !listed.has(a.slug));
  const connectedSlugs = new Set((apps?.connected ?? []).map((a) => a.slug));
  const browse = catalog.filter((a) => !listed.has(a.slug) && !connectedSlugs.has(a.slug));

  const connected = services.filter((s) => s.connected);
  const available = services.filter((s) => !s.connected);
  const total = services.length + otherConnected.length;

  return (
    <TabScreen title={t.connections.title} caption={t.connections.caption(connected.length + otherConnected.length, total)}>
      {notice && <Text style={[styles.notice, notice.error && styles.noticeError]}>{notice.text}</Text>}
      {connectionLimit !== null && (
        <Text style={[ui.small, connectionCount >= connectionLimit && styles.full]}>{t.connections.plan(connectionCount, connectionLimit)}</Text>
      )}
      {google?.available && <Text style={ui.small}>{t.connections.googleNote}</Text>}
      {connected.length + otherConnected.length > 0 && (
        <>
          <Section>{t.connections.connected}</Section>
          <View style={styles.list}>
            {connected.map(serviceRow)}
            {otherConnected.map((a) => appRow(a, true))}
          </View>
        </>
      )}
      {available.length > 0 && (
        <>
          <Section>{t.connections.available}</Section>
          <View style={styles.list}>{available.map(serviceRow)}</View>
        </>
      )}
      <SavedLogins />
      {apps?.available && (
        <>
          <Section>{t.connections.moreApps}</Section>
          <View style={[ui.box, styles.search]}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.connections.searchApps}
              placeholderTextColor={colors.placeholder}
              accessibilityLabel={t.connections.searchApps}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={styles.searchInput}
            />
          </View>
          <View style={styles.list}>
            {browse.map((a) => appRow(a, false))}
            {!loading && browse.length === 0 ? <Text style={ui.small}>{t.connections.noApps}</Text> : null}
            {next ? (
              <Pressable accessibilityRole="button" onPress={showMore} style={styles.more} hitSlop={8}>
                <Text style={styles.moreText}>{loading ? t.connections.working : t.connections.moreResults}</Text>
              </Pressable>
            ) : null}
          </View>
        </>
      )}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  notice: {
    ...font(13, 'medium', 18),
    color: colors.black,
  },
  noticeError: {
    color: colors.error,
  },
  // All of the free plan's connections are in use.
  full: {
    color: colors.black,
  },
  row: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 12,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeOn: {
    backgroundColor: colors.black,
  },
  logoBadge: {
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  logo: {
    width: 22,
    height: 22,
  },
  initial: {
    ...font(16, 'medium', 19),
    color: colors.black,
  },
  initialOn: {
    color: colors.white,
  },
  text: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
    gap: 3,
  },
  search: {
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  searchInput: {
    ...font(14, 'regular', 18),
    color: colors.black,
    height: '100%',
  },
  more: {
    alignSelf: 'center',
    paddingVertical: 6,
  },
  moreText: {
    ...font(13, 'medium', 16),
    color: colors.black,
    textDecorationLine: 'underline',
  },
});

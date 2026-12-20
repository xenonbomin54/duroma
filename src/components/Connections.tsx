import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pill, Section, TabScreen, ui } from '@/components/kit';
import { asGoogleResult, GoogleResult } from '@/lib/google';
import { useT } from '@/lib/i18n';
import { googleServices, Service, useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

export function Connections() {
  const { t } = useT();
  const { services, google, connect, disconnect, refreshConnections } = useWorkspace();
  const params = useLocalSearchParams<{ google?: string }>();
  // Coming back from Google's consent page on the web: /home?tab=connect&google=connected
  const [result, setResult] = useState<GoogleResult | 'failed' | null>(() => asGoogleResult(params.google));
  const [busy, setBusy] = useState<string | null>(null);
  const connected = services.filter((s) => s.connected);
  const available = services.filter((s) => !s.connected);

  useEffect(() => {
    refreshConnections();
  }, [refreshConnections]);

  const press = async (s: Service) => {
    if (busy) return;
    setBusy(s.id);
    setResult(null);
    try {
      if (s.connected) await disconnect(s.id);
      else setResult(await connect(s.id));
    } catch {
      setResult('failed');
    } finally {
      setBusy(null);
    }
  };

  const isGoogle = (s: Service) => !!google?.available && googleServices.includes(s.id);

  const row = (s: Service) => (
    <View key={s.id} style={[ui.box, styles.row]}>
      <View style={[styles.badge, s.connected && styles.badgeOn]}>
        <Text style={[styles.initial, s.connected && styles.initialOn]}>{s.name[0]}</Text>
      </View>
      <View style={styles.text}>
        <Text style={ui.strong}>{s.name}</Text>
        <Text style={ui.small} numberOfLines={1}>
          {isGoogle(s) && s.connected && google?.email ? google.email : t.connections.details[s.id]}
        </Text>
      </View>
      <Pill
        on={s.connected}
        role={isGoogle(s) ? 'button' : 'switch'}
        label={busy === s.id ? t.connections.working : s.connected ? t.connections.connected : t.connections.connect}
        accessibilityLabel={s.name}
        onPress={() => press(s)}
      />
    </View>
  );

  const notice = result && result !== 'connected' ? t.connections.result[result] : result === 'connected' ? t.connections.result.connected : null;

  return (
    <TabScreen
      title={t.connections.title}
      caption={t.connections.caption(connected.length, services.length)}
    >
      {notice && <Text style={[styles.notice, result !== 'connected' && styles.noticeError]}>{notice}</Text>}
      {google?.available && <Text style={ui.small}>{t.connections.googleNote}</Text>}
      {connected.length > 0 && (
        <>
          <Section>{t.connections.connected}</Section>
          <View style={styles.list}>{connected.map(row)}</View>
        </>
      )}
      {available.length > 0 && (
        <>
          <Section>{t.connections.available}</Section>
          <View style={styles.list}>{available.map(row)}</View>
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
});

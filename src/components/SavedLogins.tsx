import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pill, Section, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { deleteSession, fetchSessions } from '@/lib/agent';
import { useT } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type Login = { id: string; site: string; username: string };

// Website logins the agent's browser may use. Only the site and user name are read here; the
// password is encrypted by the agent server and can't be read by the app.
export function SavedLogins() {
  const { t } = useT();
  const s = t.connections.logins;
  const [logins, setLogins] = useState<Login[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sessions, setSessions] = useState<{ site: string; savedAt: string }[] | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('site_logins').select('id,site,username').order('site');
    // The table is missing until its migration runs: show nothing.
    setLogins(error ? null : (data as Login[]));
  }, []);

  useEffect(() => {
    load();
    fetchSessions().then(setSessions);
  }, [load]);

  const signOut = async (site: string) => {
    if (busy) return;
    setBusy(`s:${site}`);
    const ok = await deleteSession(site);
    setBusy(null);
    if (ok) setSessions((old) => old?.filter((x) => x.site !== site) ?? null);
  };

  const remove = async (id: string) => {
    if (!supabase || busy) return;
    setBusy(id);
    const { error } = await supabase.from('site_logins').delete().eq('id', id);
    setBusy(null);
    if (!error) setLogins((old) => old?.filter((l) => l.id !== id) ?? null);
  };

  const sessionList =
    sessions && sessions.length > 0 ? (
      <>
        <Section>{s.sessions}</Section>
        <Text style={ui.small}>{s.sessionsNote}</Text>
        <View style={styles.list}>
          {sessions.map((x) => (
            <View key={x.site} style={[ui.box, styles.row]}>
              <View style={styles.text}>
                <Text style={ui.strong} numberOfLines={1}>
                  {x.site}
                </Text>
              </View>
              <Pill
                on={false}
                role="button"
                label={busy === `s:${x.site}` ? t.connections.working : s.remove}
                accessibilityLabel={`${s.remove} ${x.site}`}
                onPress={() => signOut(x.site)}
              />
            </View>
          ))}
        </View>
      </>
    ) : null;

  if (!logins) return sessionList;
  return (
    <>
      {sessionList}
      <Section>{s.title}</Section>
      <Text style={ui.small}>{s.note}</Text>
      <View style={styles.list}>
        {logins.length === 0 ? <Text style={ui.small}>{s.empty}</Text> : null}
        {logins.map((l) => (
          <View key={l.id} style={[ui.box, styles.row]}>
            <View style={styles.text}>
              <Text style={ui.strong} numberOfLines={1}>
                {l.site}
              </Text>
              <Text style={ui.small} numberOfLines={1}>
                {l.username}
              </Text>
            </View>
            <Pill on={false} role="button" label={busy === l.id ? t.connections.working : s.remove} accessibilityLabel={`${s.remove} ${l.site}`} onPress={() => remove(l.id)} />
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
    marginTop: 10,
  },
  row: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});

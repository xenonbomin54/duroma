import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Pill, Section, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import {
  AutomationState,
  deleteAutomationItem,
  fetchAutomation,
  markAutomationOpened,
  runAutomationNow,
  saveAutomation,
} from '@/lib/agent';
import { timeAgo, useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { colors } from '@/theme/type';

const SHOWN = 5;
const zone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'Asia/Seoul';
  }
};

// The daily briefing (00:00 UTC) and reply drafts for new mail, made by the agent on its own.
// Each result opens as a conversation with its draft cards.
export function Automation({ onOpen }: { onOpen: () => void }) {
  const { t, lang } = useT();
  const s = t.automation;
  const { openFromAgent } = useChat();
  const [state, setState] = useState<AutomationState | null>(null);
  const [running, setRunning] = useState<'briefing' | 'drafts' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchAutomation().then(setState);
  }, []);

  if (!state) return null;
  const { settings, items, plan } = state;
  // 00:00 UTC in the user's own clock.
  const now = new Date();
  const briefingAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toLocaleTimeString(
    lang === 'ko' ? 'ko-KR' : 'en-US',
    { hour: 'numeric', minute: '2-digit' },
  );

  const toggle = async (key: 'briefing' | 'drafts') => {
    const next = !settings[key];
    setState({ ...state, settings: { ...settings, [key]: next } });
    const saved = await saveAutomation({ [key]: next, lang, timeZone: zone() });
    setState((old) => (old ? { ...old, settings: saved ?? { ...old.settings, [key]: !next } } : old));
  };

  const runNow = async (kind: 'briefing' | 'drafts') => {
    if (running) return;
    setRunning(kind);
    setNotice(null);
    // The briefing is written in the language and time zone in use now.
    await saveAutomation({ lang, timeZone: zone() });
    const { result, items: list } = await runAutomationNow(kind);
    setRunning(null);
    if (list) setState((old) => (old ? { ...old, items: list } : old));
    if (result !== 'ok') setNotice(result === 'limit' ? s.limit : result === 'empty' ? s.nothing : result === 'busy' ? s.busy : s.failed);
  };

  const open = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    if (!item.opened) {
      markAutomationOpened(id);
      setState({ ...state, items: items.map((i) => (i.id === id ? { ...i, opened: true } : i)) });
    }
    openFromAgent(item.id, item.title, item);
    onOpen();
  };

  const remove = async (id: string) => {
    if (await deleteAutomationItem(id)) setState((old) => (old ? { ...old, items: old.items.filter((i) => i.id !== id) } : old));
  };

  const rows = [
    { key: 'briefing' as const, name: s.briefing, note: s.briefingNote(briefingAt) },
    { key: 'drafts' as const, name: s.drafts, note: plan.unlimited ? s.draftsPaid : s.draftsFree(plan.freeDraftsPerDay) },
  ];

  return (
    <>
      <Section>{s.title}</Section>
      <View style={styles.list}>
        {rows.map((r) => (
          <View key={r.key} style={[ui.box, styles.setting]}>
            <View style={styles.text}>
              <Text style={ui.strong}>{r.name}</Text>
              <Text style={ui.small}>{r.note}</Text>
              <Pressable accessibilityRole="button" onPress={() => runNow(r.key)} disabled={!!running} hitSlop={6}>
                <Text style={styles.link}>{running === r.key ? s.running : s.runNow}</Text>
              </Pressable>
            </View>
            <Pill on={settings[r.key]} label={settings[r.key] ? s.on : s.off} accessibilityLabel={r.name} onPress={() => toggle(r.key)} />
          </View>
        ))}
        {!plan.unlimited ? <Text style={ui.small}>{s.freeNote}</Text> : null}
        {notice ? <Text style={ui.small}>{notice}</Text> : null}
        {items.length === 0 ? (
          <Text style={ui.small}>{s.empty}</Text>
        ) : (
          items.slice(0, SHOWN).map((i) => (
            <View key={i.id} style={[ui.box, styles.row]}>
              <Pressable accessibilityRole="button" onPress={() => open(i.id)} style={styles.open}>
                <View style={[styles.dot, !i.opened && styles.dotNew]} />
                <View style={styles.text}>
                  <Text style={ui.strong} numberOfLines={1}>
                    {i.title}
                  </Text>
                  <Text style={ui.small} numberOfLines={1}>
                    {[timeAgo(i.createdAt, t), i.actions.length > 0 ? s.drafted(i.actions.length) : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`${s.remove} ${i.title}`} onPress={() => remove(i.id)} hitSlop={8}>
                <Text style={ui.small}>{s.remove}</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
    marginTop: 10,
  },
  setting: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 12,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  open: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  link: {
    marginTop: 4,
    fontSize: 13,
    textDecorationLine: 'underline',
    color: colors.black,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.black,
  },
  dotNew: {
    backgroundColor: colors.black,
  },
});

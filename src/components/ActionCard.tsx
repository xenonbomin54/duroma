import { Image } from 'expo-image';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Pill, ui } from '@/components/kit';
import type { PendingAction } from '@/lib/agent';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

// "2026-12-21T10:00" in the event's own time zone, shown as written: Mon 21 Dec, 10:00 – 11:00
function when(start: string, end: string, lang: string) {
  const d = (s: string) => new Date(s.slice(0, 16) + ':00');
  const a = d(start);
  const b = d(end);
  const date = a.toLocaleDateString(lang, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = (x: Date) => x.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hour12: false });
  const sameDay = start.slice(0, 10) === end.slice(0, 10);
  return sameDay ? `${date}, ${time(a)} – ${time(b)}` : `${date} ${time(a)} – ${b.toLocaleDateString(lang, { month: 'short', day: 'numeric' })} ${time(b)}`;
}

// An email or event the agent prepared. Nothing happens until the user taps the button.
export function ActionCard({ action, onDecide }: { action: Exclude<PendingAction, { kind: 'open_app' }>; onDecide: (approve: boolean) => Promise<void> }) {
  const { t, lang } = useT();
  const [busy, setBusy] = useState(false);
  const status = action.status ?? 'pending';
  const open = status === 'pending' || status === 'failed';
  const c = t.chat.action;
  const kind = action.kind;
  const title =
    kind === 'send_email' ? c.emailTitle : kind === 'create_doc' ? c.docTitle : kind === 'app_action' ? c.appTitle(action.toolkitName) : c.eventTitle;
  const approveLabel = kind === 'send_email' ? c.send : kind === 'create_doc' ? c.save : kind === 'app_action' ? c.run : c.add;
  const doneLabel = kind === 'send_email' ? c.sent : kind === 'create_doc' ? c.saved : kind === 'app_action' ? c.ran : c.added;

  const decide = async (approve: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await onDecide(approve);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[ui.box, styles.card]}>
      <View style={styles.head}>
        {action.kind === 'app_action' && action.logo ? <Image source={{ uri: action.logo }} style={styles.logo} /> : null}
        <Text style={ui.small}>{title}</Text>
      </View>
      {action.kind === 'app_action' ? (
        <>
          <Text style={ui.strong}>{action.title}</Text>
          {Object.entries(action.arguments)
            .slice(0, 8)
            .map(([key, value]) => (
              <Text key={key} style={styles.field} numberOfLines={3}>
                {key}: {typeof value === 'string' ? value : JSON.stringify(value)}
              </Text>
            ))}
        </>
      ) : action.kind === 'send_email' ? (
        <>
          <Text style={styles.field}>
            {c.to} {action.to.join(', ')}
            {action.cc.length ? `\n${c.cc} ${action.cc.join(', ')}` : ''}
          </Text>
          <Text style={ui.strong}>{action.subject || c.noSubject}</Text>
          <Text style={styles.body} numberOfLines={8}>
            {action.body}
          </Text>
        </>
      ) : action.kind === 'create_doc' ? (
        <>
          <Text style={ui.strong}>{action.title}</Text>
          <Text style={styles.body} numberOfLines={8}>
            {action.content}
          </Text>
        </>
      ) : (
        <>
          <Text style={ui.strong}>{action.title}</Text>
          <Text style={styles.field}>{when(action.start, action.end, lang)}</Text>
          {action.location ? <Text style={styles.field}>{action.location}</Text> : null}
          {action.attendees.length ? (
            <Text style={styles.field}>
              {c.guests} {action.attendees.join(', ')}
            </Text>
          ) : null}
        </>
      )}

      {status === 'failed' && <Text style={styles.error}>{action.kind === 'app_action' ? c.appFailed : c.failed}</Text>}
      {open ? (
        <View style={styles.buttons}>
          <Pressable accessibilityRole="button" onPress={() => decide(false)} hitSlop={8} disabled={busy}>
            <Text style={styles.cancel}>{c.cancel}</Text>
          </Pressable>
          <Pill
            on
            role="button"
            label={busy ? c.working : approveLabel}
            onPress={() => decide(true)}
          />
        </View>
      ) : (
        <View style={styles.doneRow}>
          <Text style={styles.done}>{status === 'done' ? doneLabel : c.cancelled}</Text>
          {status === 'done' && action.link ? (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(action.link!)} hitSlop={8}>
              <Text style={styles.open}>{c.open}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 6,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logo: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  field: {
    ...font(12, 'regular', 16),
    color: colors.caption,
  },
  body: {
    ...font(13, 'light', 19),
    color: colors.black,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
    marginTop: 6,
  },
  cancel: {
    ...font(13, 'regular', 16),
    color: colors.caption,
  },
  doneRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  open: {
    ...font(12, 'medium', 16),
    color: colors.black,
    textDecorationLine: 'underline',
    marginTop: 4,
  },
  done: {
    ...font(12, 'medium', 16),
    color: colors.black,
    marginTop: 4,
  },
  error: {
    ...font(12, 'medium', 16),
    color: colors.error,
  },
});

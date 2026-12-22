import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Pill, Section, ui } from '@/components/kit';
import { Text } from '@/components/Text';
import { preview, useAutomation } from '@/lib/automation';
import { timeAgo } from '@/lib/chat';
import { Lang, useT } from '@/lib/i18n';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

const HOURS = [6, 7, 8, 9, 10, 12, 18, 21];
const SHOWN = 5;

export const hourLabel = (hour: number, lang: Lang) => {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  return d.toLocaleTimeString(lang === 'ko' ? 'ko-KR' : 'en-US', { hour: 'numeric' });
};

// Whether anything the briefing reads is connected (mail, calendar, or an app).
export function useBriefingReady() {
  const { services, apps } = useWorkspace();
  return services.some((s) => s.connected && ['gmail', 'calendar', 'naver'].includes(s.id)) || (apps?.connected.length ?? 0) > 0;
}

// The dashboard's top card: the newest briefing to read, when it comes, and getting one now.
export function BriefingCard({ onOpen, onConnect }: { onOpen: () => void; onConnect: () => void }) {
  const { t, lang } = useT();
  const s = t.automation;
  const { state, hour, briefing, running, notice, set, runNow, open } = useAutomation();
  const ready = useBriefingReady();
  const [picking, setPicking] = useState(false);
  if (!state) return null;
  const on = state.settings.briefing;
  const time = hourLabel(hour, lang);
  const noticeText = notice === 'limit' ? s.limit : notice === 'empty' ? s.nothing : notice === 'busy' ? s.busy : notice === 'failed' ? s.failed : null;
  const read = (id: string) => {
    open(id);
    onOpen();
  };

  return (
    <View style={[ui.box, styles.card]}>
      <View style={styles.head}>
        <Text style={styles.title}>{s.today}</Text>
        {on ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.pickTime}
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking((v) => !v)}
            hitSlop={8}
          >
            <Text style={styles.when}>
              {s.every(time)} {picking ? '▴' : '▾'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {picking && on ? (
        <View style={styles.hours}>
          {HOURS.map((h) => (
            <Pill
              key={h}
              role="button"
              on={h === hour}
              label={hourLabel(h, lang)}
              onPress={() => {
                set({ hour: h });
                setPicking(false);
              }}
            />
          ))}
          <Pressable accessibilityRole="button" onPress={() => (set({ briefing: false }), setPicking(false))} hitSlop={6} style={styles.offLink}>
            <Text style={styles.subtle}>{s.turnOff}</Text>
          </Pressable>
        </View>
      ) : null}

      {briefing ? (
        <Pressable accessibilityRole="button" onPress={() => read(briefing.id)} style={({ pressed }) => [styles.latest, pressed && ui.pressed]}>
          <View style={styles.latestHead}>
            {!briefing.opened ? <View style={styles.dot} /> : null}
            <Text style={ui.strong} numberOfLines={1}>
              {briefing.title}
            </Text>
            <Text style={ui.small}>{timeAgo(briefing.createdAt, t)}</Text>
          </View>
          <Text style={styles.preview} numberOfLines={3}>
            {preview(briefing.text, 220)}
          </Text>
          <Text style={styles.link}>
            {s.open}
            {briefing.actions.length > 0 ? ` · ${s.drafted(briefing.actions.length)}` : ''} →
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.note}>{!ready ? s.needsConnect : on ? s.firstAt(time) : s.offNote}</Text>
      )}

      <View style={styles.actions}>
        {!ready ? (
          <Pill role="button" on label={s.goConnect} onPress={onConnect} />
        ) : !on ? (
          <Pill role="button" on label={s.turnOn} onPress={() => set({ briefing: true })} />
        ) : null}
        {ready ? (
          <Pressable accessibilityRole="button" onPress={() => runNow('briefing')} disabled={!!running} hitSlop={6}>
            <Text style={[styles.subtle, running === 'briefing' && { color: colors.black }]}>
              {running === 'briefing' ? s.running : briefing ? s.again : s.runNow}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {noticeText ? <Text style={[ui.small, styles.notice]}>{noticeText}</Text> : null}
    </View>
  );
}

// Everything else the agent did on its own (reply drafts, earlier briefings), with the drafts switch.
export function AutoResults({ onOpen }: { onOpen: () => void }) {
  const { t } = useT();
  const s = t.automation;
  const { state, briefing, set, open, remove } = useAutomation();
  const ready = useBriefingReady();
  if (!state || !ready) return null;
  const { settings, plan } = state;
  const rest = state.items.filter((i) => i.id !== briefing?.id).slice(0, SHOWN);

  return (
    <>
      <Section>{s.results}</Section>
      <View style={styles.list}>
        <View style={[ui.box, styles.setting]}>
          <View style={styles.text}>
            <Text style={ui.strong}>{s.draftsShort}</Text>
            <Text style={ui.small}>{plan.unlimited ? s.draftsPaid : s.draftsFree(plan.freeDraftsPerDay)}</Text>
          </View>
          <Pill on={settings.drafts} label={settings.drafts ? s.on : s.off} accessibilityLabel={s.draftsShort} onPress={() => set({ drafts: !settings.drafts })} />
        </View>
        {rest.map((i) => (
          <View key={i.id} style={[ui.box, styles.row]}>
            <Pressable accessibilityRole="button" onPress={() => (open(i.id), onOpen())} style={styles.open}>
              <View style={[styles.dot, i.opened && styles.dotRead]} />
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
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 24,
    padding: 16,
    gap: 12,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    ...font(16, 'medium', 19),
    color: colors.black,
  },
  when: {
    ...font(13, 'regular', 16),
    color: colors.black,
  },
  hours: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  offLink: {
    marginLeft: 4,
  },
  latest: {
    gap: 6,
  },
  latestHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  preview: {
    ...font(14, 'light', 20),
    color: colors.black,
  },
  link: {
    ...font(13, 'medium', 16),
    color: colors.black,
    marginTop: 2,
  },
  note: {
    ...font(14, 'light', 20),
    color: colors.black,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  subtle: {
    ...font(13, 'regular', 16),
    color: colors.caption,
    textDecorationLine: 'underline',
  },
  notice: {
    marginTop: -4,
  },
  list: {
    gap: 10,
  },
  setting: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  row: {
    minHeight: 60,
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
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.black,
  },
  dotRead: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.caption,
  },
});

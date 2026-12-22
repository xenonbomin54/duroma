import { useEffect, useMemo, useState } from 'react';
import { AutoResults, BriefingCard } from '@/components/Automation';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { divider, Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { timeAgo, useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { useAutomation } from '@/lib/automation';
import { useProfile } from '@/lib/profile';
import { appServices, googleServices, useWorkspace } from '@/lib/workspace';
import { colors, font, weight } from '@/theme/type';

const CHART_HEIGHT = 110;
const DAYS = 7;
const RECENT = 5;

const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const clock = (ts: number) => {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function Dashboard({ onOpen, onConnect }: { onOpen: () => void; onConnect: () => void }) {
  const { t } = useT();
  const d = t.dashboard;
  const { profile } = useProfile();
  const { services, apps, usage, refreshUsage } = useWorkspace();
  const { conversations, loaded, open, sendNew } = useChat();
  const { refresh } = useAutomation();
  const [selected, setSelected] = useState(DAYS - 1);

  // Fresh search count and results whenever the dashboard opens.
  useEffect(() => {
    refreshUsage();
    refresh();
  }, [refreshUsage, refresh]);

  // Everything below comes from the account's conversations: a "task" is an answer from the agent
  // (error notices don't count), a search is an answer that came with web sources.
  const { tasksDone, searches, week, recent } = useMemo(() => {
    const answers = conversations.flatMap((c) =>
      c.messages.filter((m) => m.from === 'agent' && !m.failed).map((m) => ({ ...m, title: c.title, conversation: c.id })),
    );
    const today = startOfDay(Date.now());
    const days = Array.from({ length: DAYS }, (_, i) => {
      const start = today - (DAYS - 1 - i) * 24 * 60 * 60 * 1000;
      // Index into t.dashboard.days, which starts on Monday.
      return { start, weekday: (new Date(start).getDay() + 6) % 7, count: 0 };
    });
    for (const a of answers) {
      const day = days.find((x) => x.start === startOfDay(a.at));
      if (day) day.count++;
    }
    // One line per conversation: its latest answer.
    const latest = new Map<string, (typeof answers)[number]>();
    for (const a of answers) if ((latest.get(a.conversation)?.at ?? 0) < a.at) latest.set(a.conversation, a);
    return {
      tasksDone: answers.length,
      searches: answers.filter((a) => (a.sources?.length ?? 0) > 0).length,
      week: days,
      recent: [...latest.values()].sort((a, b) => b.at - a.at).slice(0, RECENT),
    };
  }, [conversations]);

  // The Google account counts once, like on the Connections tab.
  const on = services.filter((x) => x.connected);
  const linkedCount = (on.some((x) => googleServices.includes(x.id)) ? 1 : 0) + on.filter((x) => !googleServices.includes(x.id)).length +
    (apps?.connected.filter((a) => !Object.values(appServices).includes(a.slug)).length ?? 0);
  const max = Math.max(1, ...week.map((x) => x.count));
  const total = week.reduce((sum, x) => sum + x.count, 0);
  const stats = [
    { label: d.tasksDone, value: loaded ? String(tasksDone) : '–', go: undefined },
    { label: d.searches, value: loaded ? String(searches) : '–', go: undefined },
    { label: d.connectedApps, value: String(linkedCount), go: onConnect },
  ];

  // What the agent can do with what is connected now; trying one starts a chat with an example.
  const named = (ids: string[]) => services.filter((x) => x.connected && ids.includes(x.id)).map((x) => x.name);
  const mail = named(['gmail', 'naver']);
  const calendar = named(['calendar']);
  const appNames = (apps?.connected ?? []).map((a) => a.name);
  const caps = [
    { key: 'research', name: d.caps.research.name, note: usage ? d.searchesToday(usage.searches.used, usage.searches.limit) : t.agents.research.task, ready: true, prompt: d.caps.research.prompt },
    { key: 'mail', name: d.caps.mail.name, note: mail.length ? d.on(mail.join(' · ')) : d.caps.mail.off, ready: mail.length > 0, prompt: d.caps.mail.prompt },
    { key: 'schedule', name: d.caps.schedule.name, note: calendar.length ? d.on(calendar.join(' · ')) : d.caps.schedule.off, ready: calendar.length > 0, prompt: d.caps.schedule.prompt },
    { key: 'browser', name: d.caps.browser.name, note: d.caps.browser.note, ready: true, prompt: d.caps.browser.prompt },
    {
      key: 'apps',
      name: d.caps.apps.name,
      note: appNames.length ? d.on(appNames.slice(0, 3).join(' · ')) : d.caps.apps.off,
      ready: appNames.length > 0,
      prompt: d.caps.apps.prompt(appNames[0] ?? ''),
    },
  ];
  const tryIt = (prompt: string) => {
    sendNew(prompt);
    onOpen();
  };

  return (
    <TabScreen title={d.title} caption={d.greeting(profile.nickname)}>
      <BriefingCard onOpen={onOpen} onConnect={onConnect} />

      <Section>{d.can}</Section>
      <Group>
        {caps.map((c) => (
          <View key={c.key} style={styles.cap}>
            <View style={[styles.dot, c.ready ? styles.dotOn : styles.dotOff]} />
            <View style={styles.capText}>
              <Text style={ui.strong}>{c.name}</Text>
              <Text style={ui.small} numberOfLines={2}>
                {c.note}
              </Text>
            </View>
            <Pill
              role="button"
              on={!c.ready}
              label={c.ready ? d.tryIt : d.connect}
              accessibilityLabel={`${c.ready ? d.tryIt : d.connect}: ${c.name}`}
              onPress={() => (c.ready ? tryIt(c.prompt) : onConnect())}
            />
          </View>
        ))}
      </Group>

      <AutoResults onOpen={onOpen} />

      <View style={styles.statRow}>
        {stats.map((x) => (
          <Pressable key={x.label} disabled={!x.go} onPress={x.go} accessibilityRole={x.go ? 'button' : undefined} style={[ui.box, styles.stat]}>
            <Text style={styles.statValue}>{x.value}</Text>
            <Text style={ui.small}>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={[ui.box, styles.card]}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{d.week}</Text>
          <Text style={ui.small}>{d.tasks(total)}</Text>
        </View>
        <View style={styles.chart}>
          {week.map(({ count: tasks, weekday }, i) => {
            const day = d.days[weekday];
            const active = i === selected;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${day}: ${d.tasks(tasks)}`}
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(i)}
                onHoverIn={() => setSelected(i)}
                style={styles.barSlot}
              >
                <Text style={[styles.barValue, !active && styles.hidden]}>{tasks}</Text>
                <View
                  style={[
                    styles.bar,
                    // An empty day keeps a thin baseline so the axis still reads.
                    { height: Math.max(2, (tasks / max) * CHART_HEIGHT) },
                    active ? styles.barActive : styles.barIdle,
                  ]}
                />
                <Text style={[styles.dayLabel, active && styles.dayActive]}>{day}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Section>{d.recent}</Section>
      {!loaded ? (
        <Text style={ui.small}>{d.loading}</Text>
      ) : recent.length === 0 ? (
        <Text style={ui.small}>{d.noActivity}</Text>
      ) : (
        <Group>
          {recent.map((a) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              onPress={() => (open(a.conversation), onOpen())}
              style={({ pressed }) => [styles.activityRow, pressed && ui.pressed]}
            >
              <Text style={styles.time}>{startOfDay(a.at) === startOfDay(Date.now()) ? clock(a.at) : timeAgo(a.at, t)}</Text>
              <View style={styles.activityText}>
                <Text style={ui.body} numberOfLines={1}>
                  {a.title}
                </Text>
                <Text style={ui.small}>{a.sources?.length ? d.searched(a.sources.length) : d.answered}</Text>
              </View>
              <Text style={ui.small}>›</Text>
            </Pressable>
          ))}
        </Group>
      )}
    </TabScreen>
  );
}

const idle = divider;

const styles = StyleSheet.create({
  statRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 28,
  },
  stat: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 4,
  },
  statValue: {
    ...font(24, 'medium', 29),
    color: colors.black,
  },
  card: {
    marginTop: 12,
    padding: 16,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  cardTitle: {
    ...font(16, 'regular', 19),
    color: colors.black,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    marginTop: 12,
  },
  barSlot: {
    flex: 1,
    alignItems: 'center',
  },
  barValue: {
    ...font(12, 'medium', 14),
    color: colors.black,
    marginBottom: 4,
  },
  hidden: {
    opacity: 0,
  },
  bar: {
    width: 18,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barActive: {
    backgroundColor: colors.black,
  },
  barIdle: {
    backgroundColor: idle,
  },
  dayLabel: {
    ...font(12, 'regular', 14),
    color: colors.caption,
    marginTop: 8,
  },
  dayActive: {
    color: colors.black,
    ...weight('medium'),
  },
  cap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.black,
  },
  dotOn: {
    backgroundColor: colors.black,
  },
  dotOff: {
    backgroundColor: colors.white,
  },
  capText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
    gap: 3,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  time: {
    ...font(12, 'regular', 17),
    color: colors.caption,
    width: 52,
  },
  activityText: {
    flex: 1,
    gap: 3,
  },
});

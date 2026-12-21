import { useEffect, useMemo, useState } from 'react';
import { Automation } from '@/components/Automation';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { divider, Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { timeAgo, useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
import { useWorkspace } from '@/lib/workspace';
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

export function Dashboard({ onOpen }: { onOpen: () => void }) {
  const { t } = useT();
  const { profile } = useProfile();
  const { agents, toggleAgent, usage, refreshUsage, available: isAvailable, google } = useWorkspace();

  // Fresh search count whenever the dashboard opens.
  useEffect(() => {
    refreshUsage();
  }, [refreshUsage]);
  const { conversations, loaded } = useChat();
  const [selected, setSelected] = useState(DAYS - 1);

  // Everything below comes from the account's conversations: a "task" is an answer from the agent
  // (error notices don't count), a search is an answer that came with web sources.
  const { tasksDone, searches, week, recent } = useMemo(() => {
    const answers = conversations.flatMap((c) =>
      c.messages.filter((m) => m.from === 'agent' && !m.failed).map((m) => ({ ...m, title: c.title })),
    );
    const today = startOfDay(Date.now());
    const days = Array.from({ length: DAYS }, (_, i) => {
      const start = today - (DAYS - 1 - i) * 24 * 60 * 60 * 1000;
      // Index into t.dashboard.days, which starts on Monday.
      return { start, weekday: (new Date(start).getDay() + 6) % 7, count: 0 };
    });
    for (const a of answers) {
      const day = days.find((d) => d.start === startOfDay(a.at));
      if (day) day.count++;
    }
    return {
      tasksDone: answers.length,
      searches: answers.filter((a) => (a.sources?.length ?? 0) > 0).length,
      week: days,
      recent: [...answers].sort((a, b) => b.at - a.at).slice(0, RECENT),
    };
  }, [conversations]);

  const max = Math.max(1, ...week.map((d) => d.count));
  const total = week.reduce((sum, d) => sum + d.count, 0);
  const activeCount = agents.filter((a) => a.running && isAvailable(a.id)).length;
  const stats = [
    { label: t.dashboard.tasksDone, value: loaded ? String(tasksDone) : '–' },
    { label: t.dashboard.searches, value: loaded ? String(searches) : '–' },
    { label: t.dashboard.activeAgents, value: String(activeCount) },
  ];

  return (
    <TabScreen title={t.dashboard.title} caption={t.dashboard.greeting(profile.nickname)}>
      <View style={styles.statRow}>
        {stats.map((s) => (
          <View key={s.label} style={[ui.box, styles.stat]}>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={ui.small}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={[ui.box, styles.card]}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{t.dashboard.week}</Text>
          <Text style={ui.small}>{t.dashboard.tasks(total)}</Text>
        </View>
        <View style={styles.chart}>
          {week.map(({ count: tasks, weekday }, i) => {
            const day = t.dashboard.days[weekday];
            const active = i === selected;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${day}: ${t.dashboard.tasks(tasks)}`}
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

      <Automation onOpen={onOpen} />

      <Section>{t.dashboard.agents}</Section>
      <View style={styles.list}>
        {agents.map((a) => {
          const available = isAvailable(a.id);
          const on = available && a.running;
          let detail = t.agents[a.id].task;
          if (available && !a.running) detail = a.id === 'research' ? t.dashboard.researchPaused : t.dashboard.paused;
          else if (available && a.id !== 'research' && !google?.connected) detail = t.dashboard.needsGoogle;
          else if (a.id === 'research' && usage) detail = t.dashboard.searchesToday(usage.searches.used, usage.searches.limit);
          return (
            <View key={a.id} style={[ui.box, styles.agent, !available && styles.agentSoon]}>
              <View style={[styles.dot, on ? styles.dotOn : styles.dotOff]} />
              <View style={styles.agentText}>
                <Text style={ui.strong}>{t.agents[a.id].name}</Text>
                <Text style={ui.small} numberOfLines={1}>
                  {detail}
                </Text>
              </View>
              {available ? (
                <Pill
                  on={a.running}
                  label={a.running ? t.dashboard.running : t.dashboard.paused}
                  accessibilityLabel={t.agents[a.id].name}
                  onPress={() => toggleAgent(a.id)}
                />
              ) : (
                <Text style={styles.soon}>{t.dashboard.soon}</Text>
              )}
            </View>
          );
        })}
      </View>

      <Section>{t.dashboard.recent}</Section>
      {!loaded ? (
        <Text style={ui.small}>{t.dashboard.loading}</Text>
      ) : recent.length === 0 ? (
        <Text style={ui.small}>{t.dashboard.noActivity}</Text>
      ) : (
        <Group>
          {recent.map((a) => (
            <View key={a.id} style={styles.activityRow}>
              <Text style={styles.time}>{startOfDay(a.at) === startOfDay(Date.now()) ? clock(a.at) : timeAgo(a.at, t)}</Text>
              <View style={styles.activityText}>
                <Text style={ui.body} numberOfLines={1}>
                  {a.title}
                </Text>
                <Text style={ui.small}>
                  {a.sources?.length ? t.dashboard.searched(a.sources.length) : t.dashboard.answered}
                </Text>
              </View>
            </View>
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
    marginTop: 24,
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
  list: {
    gap: 10,
  },
  agent: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 12,
  },
  agentSoon: {
    borderColor: divider,
  },
  soon: {
    ...font(12, 'regular', 14),
    color: colors.caption,
    paddingHorizontal: 4,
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
  agentText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 10,
    gap: 3,
  },
  activityRow: {
    flexDirection: 'row',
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

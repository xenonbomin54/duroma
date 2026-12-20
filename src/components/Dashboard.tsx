import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { divider, Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { useT } from '@/lib/i18n';
import { useProfile } from '@/lib/profile';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

// Sample data until the agent backend exists.
const tasksDone = 128;
const hoursSaved = 14.5;
// Monday to Sunday
const week = [12, 18, 9, 22, 16, 6, 11];
const TODAY = 6;
const CHART_HEIGHT = 110;

// Times for the entries in t.dashboard.activity, newest first.
const activityTimes = ['10:42', '10:15', '09:30', '09:00'];

export function Dashboard() {
  const { t } = useT();
  const { profile } = useProfile();
  const { agents, toggleAgent } = useWorkspace();
  const [selected, setSelected] = useState(TODAY);

  const max = Math.max(...week);
  const total = week.reduce((sum, n) => sum + n, 0);
  const activeCount = agents.filter((a) => a.running).length;
  const stats = [
    { label: t.dashboard.tasksDone, value: String(tasksDone) },
    { label: t.dashboard.hoursSaved, value: String(hoursSaved) },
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
          {week.map((tasks, i) => {
            const day = t.dashboard.days[i];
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
                    { height: (tasks / max) * CHART_HEIGHT },
                    active ? styles.barActive : styles.barIdle,
                  ]}
                />
                <Text style={[styles.dayLabel, active && styles.dayActive]}>{day}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Section>{t.dashboard.agents}</Section>
      <View style={styles.list}>
        {agents.map((a) => (
          <View key={a.id} style={[ui.box, styles.agent]}>
            <View style={[styles.dot, a.running ? styles.dotOn : styles.dotOff]} />
            <View style={styles.agentText}>
              <Text style={ui.strong}>{t.agents[a.id].name}</Text>
              <Text style={ui.small} numberOfLines={1}>
                {a.running ? t.agents[a.id].task : t.dashboard.paused}
              </Text>
            </View>
            <Pill
              on={a.running}
              label={a.running ? t.dashboard.running : t.dashboard.paused}
              accessibilityLabel={t.agents[a.id].name}
              onPress={() => toggleAgent(a.id)}
            />
          </View>
        ))}
      </View>

      <Section>{t.dashboard.recent}</Section>
      <Group>
        {t.dashboard.activity.map((text, i) => (
          <View key={activityTimes[i]} style={styles.activityRow}>
            <Text style={styles.time}>{activityTimes[i]}</Text>
            <Text style={[ui.body, styles.activityText]}>{text}</Text>
          </View>
        ))}
      </Group>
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
    fontWeight: '500',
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
    width: 38,
  },
  activityText: {
    flex: 1,
  },
});

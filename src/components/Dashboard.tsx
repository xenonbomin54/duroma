import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { divider, Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { useProfile } from '@/lib/profile';
import { useWorkspace } from '@/lib/workspace';
import { colors, font } from '@/theme/type';

// Sample data until the agent backend exists.
const stats = [
  { label: 'Tasks done', value: '128' },
  { label: 'Hours saved', value: '14.5' },
  { label: 'Active agents', value: '3' },
];

const week = [
  { day: 'M', tasks: 12 },
  { day: 'T', tasks: 18 },
  { day: 'W', tasks: 9 },
  { day: 'T', tasks: 22 },
  { day: 'F', tasks: 16 },
  { day: 'S', tasks: 6 },
  { day: 'S', tasks: 11 },
];
const TODAY = 6;
const CHART_HEIGHT = 110;

const activity = [
  { time: '10:42', text: 'Email Assistant sent 2 replies' },
  { time: '10:15', text: 'Research Agent saved a summary' },
  { time: '09:30', text: 'Code Reviewer left 4 comments' },
  { time: '09:00', text: 'Schedule Planner updated your day' },
];

export function Dashboard() {
  const { profile } = useProfile();
  const { agents, toggleAgent } = useWorkspace();
  const [selected, setSelected] = useState(TODAY);

  const max = Math.max(...week.map((d) => d.tasks));
  const total = week.reduce((sum, d) => sum + d.tasks, 0);
  const activeCount = agents.filter((a) => a.running).length;

  return (
    <TabScreen title="Dashboard" caption={`Good to see you, ${profile.nickname}`}>
      <View style={styles.statRow}>
        {stats.map((s) => (
          <View key={s.label} style={[ui.box, styles.stat]}>
            <Text style={styles.statValue}>{s.label === 'Active agents' ? String(activeCount) : s.value}</Text>
            <Text style={ui.small}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={[ui.box, styles.card]}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>This week</Text>
          <Text style={ui.small}>{total} tasks</Text>
        </View>
        <View style={styles.chart}>
          {week.map((d, i) => {
            const active = i === selected;
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${d.day}: ${d.tasks} tasks`}
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(i)}
                onHoverIn={() => setSelected(i)}
                style={styles.barSlot}
              >
                <Text style={[styles.barValue, !active && styles.hidden]}>{d.tasks}</Text>
                <View
                  style={[
                    styles.bar,
                    { height: (d.tasks / max) * CHART_HEIGHT },
                    active ? styles.barActive : styles.barIdle,
                  ]}
                />
                <Text style={[styles.dayLabel, active && styles.dayActive]}>{d.day}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Section>Agents</Section>
      <View style={styles.list}>
        {agents.map((a) => (
          <View key={a.id} style={[ui.box, styles.agent]}>
            <View style={[styles.dot, a.running ? styles.dotOn : styles.dotOff]} />
            <View style={styles.agentText}>
              <Text style={ui.strong}>{a.name}</Text>
              <Text style={ui.small} numberOfLines={1}>
                {a.running ? a.task : 'Paused'}
              </Text>
            </View>
            <Pill
              on={a.running}
              label={a.running ? 'Running' : 'Paused'}
              accessibilityLabel={a.name}
              onPress={() => toggleAgent(a.id)}
            />
          </View>
        ))}
      </View>

      <Section>Recent activity</Section>
      <Group>
        {activity.map((item) => (
          <View key={item.time} style={styles.activityRow}>
            <Text style={styles.time}>{item.time}</Text>
            <Text style={[ui.body, styles.activityText]}>{item.text}</Text>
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

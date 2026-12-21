import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Group, Pill, Section, TabScreen, ui } from '@/components/kit';
import { Conversation, timeAgo, useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

const DAY = 24 * 60 * 60 * 1000;

export function History({ onOpen }: { onOpen: () => void }) {
  const { t } = useT();
  const { conversations, open, startNew } = useChat();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const matches = conversations.filter(
    (c) => c.messages.length > 0 && (!q || c.title.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q))),
  );
  const now = Date.now();
  const groups: [string, Conversation[]][] = (
    [
      [t.history.today, matches.filter((c) => now - c.updatedAt < DAY)],
      [t.history.earlier, matches.filter((c) => now - c.updatedAt >= DAY)],
    ] as [string, Conversation[]][]
  ).filter(([, list]) => list.length > 0);

  return (
    <TabScreen
      title={t.history.title}
      caption={t.history.count(matches.length)}
      action={
        <Pill
          on
          role="button"
          label={t.history.newChat}
          onPress={() => {
            startNew();
            onOpen();
          }}
        />
      }
    >
      <View style={[ui.box, styles.search]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t.history.search}
          placeholderTextColor={colors.placeholder}
          style={styles.searchInput}
          returnKeyType="search"
        />
      </View>

      {groups.length === 0 && <Text style={[ui.small, styles.none]}>{t.history.none}</Text>}

      {groups.map(([label, list]) => (
        <View key={label}>
          <Section>{label}</Section>
          <Group>
            {list.map((c) => {
              const last = c.messages[c.messages.length - 1];
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  onPress={() => {
                    open(c.id);
                    onOpen();
                  }}
                  style={({ pressed }) => [styles.row, pressed && ui.pressed]}
                >
                  <View style={styles.rowText}>
                    <Text style={ui.strong} numberOfLines={1}>
                      {c.title}
                    </Text>
                    <Text style={ui.small} numberOfLines={1}>
                      {last.text}
                    </Text>
                  </View>
                  <Text style={ui.small}>{timeAgo(c.updatedAt, t)}</Text>
                </Pressable>
              );
            })}
          </Group>
        </View>
      ))}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  search: {
    height: 40,
    marginTop: 24,
    justifyContent: 'center',
  },
  searchInput: {
    ...font(14, 'light', 17),
    height: '100%',
    paddingHorizontal: 15,
    color: colors.black,
  },
  none: {
    marginTop: 28,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
});

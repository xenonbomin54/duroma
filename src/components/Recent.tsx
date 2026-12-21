import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { ui } from '@/components/kit';
import { timeAgo, useChat } from '@/lib/chat';
import { useT } from '@/lib/i18n';
import { colors, font } from '@/theme/type';

const SHOWN = 6;

// Recent conversations: a small card under the logo. Tapping one opens it; tapping outside closes.
export function Recent({ top, onClose, onHome, onAll }: { top: number; onClose: () => void; onHome: () => void; onAll: () => void }) {
  const { t } = useT();
  const { conversations, current, open, startNew, loaded } = useChat();
  const r = t.recent;
  const list = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, SHOWN);
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };

  return (
    <>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={r.close} onPress={onClose} />
      <View style={[ui.box, styles.card, { top }]} accessibilityRole="menu">
        <Pressable
          accessibilityRole="menuitem"
          onPress={go(() => (startNew(), onHome()))}
          style={({ pressed }) => [styles.item, pressed && ui.pressed]}
        >
          <Text style={styles.strong}>{t.menu.newChat}</Text>
        </Pressable>
        {!loaded ? (
          <Text style={[ui.small, styles.note]}>{t.dashboard.loading}</Text>
        ) : list.length === 0 ? (
          <Text style={[ui.small, styles.note]}>{r.empty}</Text>
        ) : (
          list.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: current?.id === c.id }}
              onPress={go(() => (open(c.id), onHome()))}
              style={({ pressed }) => [styles.item, styles.line, pressed && ui.pressed]}
            >
              <Text style={[styles.title, current?.id === c.id && styles.strong]} numberOfLines={1}>
                {c.title}
              </Text>
              <Text style={ui.small}>{timeAgo(c.updatedAt, t)}</Text>
            </Pressable>
          ))
        )}
        {conversations.length > SHOWN ? (
          <Pressable accessibilityRole="menuitem" onPress={go(onAll)} style={({ pressed }) => [styles.item, styles.line, pressed && ui.pressed]}>
            <Text style={ui.small}>{r.all}</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 24,
    width: 260,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  item: {
    height: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  line: {
    borderTopWidth: 1,
    borderTopColor: '#E3E3E3',
  },
  title: {
    flex: 1,
    ...font(14, 'regular', 17),
    color: colors.black,
  },
  strong: {
    ...font(14, 'semibold', 17),
    color: colors.black,
  },
  note: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E3E3E3',
  },
});

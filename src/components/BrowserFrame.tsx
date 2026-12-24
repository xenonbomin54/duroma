import { ReactNode, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Pill, ui } from '@/components/kit';
import { Text, TextInput } from '@/components/Text';
import { useT } from '@/lib/i18n';
import { phoneBrowser } from '@/lib/ownBrowser';
import { colors, font } from '@/theme/type';

export const useBrowser = () => useSyncExternalStore(phoneBrowser.subscribe, phoneBrowser.getState, phoneBrowser.getState);
export const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0];

// Everything around the page, the same on phones and in the desktop app: the address (the user can
// type one while the agent isn't working), what the agent is doing, and the bar where the user
// takes a step or approves one.
export function BrowserFrame({ children, bottom = 16 }: { children: ReactNode; bottom?: number }) {
  const { t, lang } = useT();
  const s = t.chat.phoneBrowser;
  const { url, action, prompt, working } = useBrowser();
  const [typed, setTyped] = useState<string | null>(null);

  return (
    <>
      <View style={styles.header}>
        <Icon label={s.back} glyph="‹" onPress={() => phoneBrowser.back()} disabled={working && !prompt} />
        <TextInput
          value={typed ?? hostOf(url)}
          onFocus={() => setTyped(url)}
          onBlur={() => setTyped(null)}
          onChangeText={setTyped}
          onSubmitEditing={() => {
            if (typed) phoneBrowser.go(typed, lang);
            setTyped(null);
          }}
          editable={!working}
          selectTextOnFocus
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="web-search"
          returnKeyType="go"
          accessibilityLabel={s.address}
          style={[styles.address, working && styles.addressBusy]}
        />
        <Icon label={s.reload} glyph="↻" onPress={() => phoneBrowser.reload()} disabled={working && !prompt} />
        <Pressable accessibilityRole="button" onPress={() => phoneBrowser.show(false)} hitSlop={8}>
          <Text style={styles.action}>{s.toChat}</Text>
        </Pressable>
        <Icon label={s.close} glyph="✕" onPress={() => phoneBrowser.close()} />
      </View>
      {working && !prompt ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.white} />
          <Text style={styles.statusText} numberOfLines={1}>
            {s.status[action ?? 'idle']}
          </Text>
        </View>
      ) : null}

      <View style={styles.page}>{children}</View>

      {prompt ? (
        <View style={[styles.bar, { paddingBottom: bottom }]} accessibilityLiveRegion="polite">
          <Text style={ui.strong}>{prompt.kind === 'confirm' ? s.approveTitle(hostOf(url)) : s.handoffTitle}</Text>
          <Text style={styles.summary}>{prompt.summary}</Text>
          {prompt.kind === 'handoff' ? <Text style={ui.small}>{s.handoffNote}</Text> : null}
          <View style={styles.buttons}>
            <Pressable accessibilityRole="button" onPress={() => phoneBrowser.answer(false)} hitSlop={8}>
              <Text style={styles.cancel}>{t.chat.secure.cancel}</Text>
            </Pressable>
            <Pill on role="button" label={prompt.kind === 'confirm' ? t.chat.secure.approve : t.chat.secure.finished} onPress={() => phoneBrowser.answer(true)} />
          </View>
        </View>
      ) : null}
    </>
  );
}

// The browser put aside: brings it back.
export function BrowserChip({ top, align = 'center' }: { top: number; align?: 'center' | 'flex-end' }) {
  const { t } = useT();
  const { url, working } = useBrowser();
  return (
    <View style={[styles.chipRow, { top, alignItems: align }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.chat.phoneBrowser.show} onPress={() => phoneBrowser.show(true)} style={styles.chip}>
        {working ? <ActivityIndicator size="small" color={colors.white} /> : null}
        <Text style={styles.chipText} numberOfLines={1}>
          {hostOf(url)}
        </Text>
      </Pressable>
    </View>
  );
}

function Icon({ glyph, label, onPress, disabled }: { glyph: string; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} hitSlop={8} style={[styles.icon, disabled && styles.off]}>
      <Text style={styles.glyph}>{glyph}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#E3E3E3',
    backgroundColor: colors.white,
  },
  icon: { width: 24, height: 34, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  glyph: { ...font(24, 'regular', 28), color: colors.black },
  address: {
    ...font(14, 'regular', 18),
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 0,
    textAlign: 'center',
    backgroundColor: '#F2F2F2',
    color: colors.black,
  },
  addressBusy: { color: colors.caption },
  action: { ...font(14, 'medium', 18), color: colors.black },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    height: 34,
    backgroundColor: colors.black,
  },
  statusText: { ...font(13, 'regular', 16), color: colors.white, flex: 1 },
  page: { flex: 1, overflow: 'hidden' },
  bar: {
    paddingHorizontal: 22,
    paddingTop: 16,
    gap: 8,
    borderTopWidth: 1.5,
    borderTopColor: colors.black,
    backgroundColor: colors.white,
  },
  summary: { ...font(14, 'regular', 20), color: colors.black },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 18 },
  cancel: { ...font(13, 'regular', 16), color: colors.caption },
  chipRow: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 20, zIndex: 9, pointerEvents: 'box-none' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 220,
    height: 32,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.black,
  },
  chipText: { ...font(13, 'medium', 16), color: colors.white, flexShrink: 1 },
});

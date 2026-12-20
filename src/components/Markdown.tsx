import { Fragment, ReactNode } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, TextStyle, View } from 'react-native';
import { colors, font } from '@/theme/type';

// A small Markdown renderer for agent replies: headings, lists, quotes, code, rules and inline
// bold / italic / strike / code / links. It is forgiving on purpose: replies arrive while they are
// still being written, so an unclosed ``` or ** must render sensibly too.

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'rule' }
  | { kind: 'list'; ordered: boolean; items: { depth: number; marker: string; text: string }[] };

const LIST_ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = line.match(/^\s*(```|~~~)/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
      i++; // closing fence (or the end, while it is still being written)
      blocks.push({ kind: 'code', text: body.join('\n') });
      continue;
    }
    const heading = line.match(/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: 'rule' });
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''));
      blocks.push({ kind: 'quote', text: body.join('\n') });
      continue;
    }
    const first = line.match(LIST_ITEM);
    if (first) {
      const ordered = /\d/.test(first[2]);
      const items: { depth: number; marker: string; text: string }[] = [];
      while (i < lines.length) {
        const m = lines[i].match(LIST_ITEM);
        if (m) {
          items.push({ depth: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), marker: m[2], text: m[3] });
          i++;
        } else if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length > 0) {
          // An indented line continues the item above.
          items[items.length - 1].text += `\n${lines[i].trim()}`;
          i++;
        } else break;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    const body: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(```|~~~|#{1,6}\s|>)/.test(lines[i]) &&
      !LIST_ITEM.test(lines[i])
    ) {
      body.push(lines[i++].trim());
    }
    blocks.push({ kind: 'paragraph', text: body.join('\n') });
  }
  return blocks;
}

// Inline marks, earliest match first. Underscore emphasis needs a non-word character around it,
// so snake_case names stay as they are.
const INLINE =
  /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\*(?!\s)([^*\n]+?)\*|(?<![\w])_(?!\s)([^_\n]+?)_(?![\w])|\[([^\]\n]+)\]\(\s*<?([^)\s>]+)>?\s*\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"’”])/;

const safeLink = (url: string) => /^(https?:|mailto:)/i.test(url);

function inline(text: string, key = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    const k = `${key}.${n++}`;
    if (m[2] !== undefined) {
      out.push(
        <Text key={k} style={styles.code}>
          {m[2].trim()}
        </Text>,
      );
    } else if (m[3] !== undefined || m[4] !== undefined) {
      out.push(
        <Text key={k} style={styles.bold}>
          {inline(m[3] ?? m[4], k)}
        </Text>,
      );
    } else if (m[5] !== undefined) {
      out.push(
        <Text key={k} style={styles.strike}>
          {inline(m[5], k)}
        </Text>,
      );
    } else if (m[6] !== undefined || m[7] !== undefined) {
      out.push(
        <Text key={k} style={styles.italic}>
          {inline(m[6] ?? m[7], k)}
        </Text>,
      );
    } else {
      const label = m[8] ?? m[10];
      const url = m[9] ?? m[10];
      out.push(
        safeLink(url) ? (
          <Text key={k} style={styles.link} accessibilityRole="link" onPress={() => Linking.openURL(url)}>
            {m[8] !== undefined ? inline(label, k) : label}
          </Text>
        ) : (
          <Fragment key={k}>{inline(label, k)}</Fragment>
        ),
      );
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

const headingSize = (level: number) => (level <= 1 ? 18 : level === 2 ? 16 : 15);

export function Markdown({ text, style, trailing }: { text: string; style: TextStyle; trailing?: ReactNode }) {
  const blocks = parseBlocks(text);
  const last = blocks.length - 1;
  // `trailing` (a typing cursor) goes at the end of the last block that is text.
  const tail = (i: number) => (i === last ? trailing : null);
  return (
    <View style={styles.root}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'heading':
            return (
              <Text key={i} accessibilityRole="header" style={[style, styles.heading, font(headingSize(b.level), 'medium', headingSize(b.level) + 6)]}>
                {inline(b.text, `${i}`)}
                {tail(i)}
              </Text>
            );
          case 'paragraph':
            return (
              <Text key={i} style={style}>
                {inline(b.text, `${i}`)}
                {tail(i)}
              </Text>
            );
          case 'quote':
            return (
              <View key={i} style={styles.quote}>
                <Text style={[style, styles.quoteText]}>
                  {inline(b.text, `${i}`)}
                  {tail(i)}
                </Text>
              </View>
            );
          case 'code':
            return (
              <View key={i} style={styles.codeBlock}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Text style={styles.codeBlockText} selectable>
                    {b.text}
                    {tail(i)}
                  </Text>
                </ScrollView>
              </View>
            );
          case 'rule':
            return <View key={i} style={styles.rule} />;
          case 'list':
            return (
              <View key={i} style={styles.list}>
                {b.items.map((item, j) => (
                  <View key={j} style={[styles.item, { paddingLeft: item.depth * 16 }]}>
                    <Text style={[style, styles.marker]}>{b.ordered ? item.marker.replace(')', '.') : '•'}</Text>
                    <Text style={[style, styles.itemText]}>
                      {inline(item.text, `${i}.${j}`)}
                      {j === b.items.length - 1 ? tail(i) : null}
                    </Text>
                  </View>
                ))}
              </View>
            );
        }
      })}
      {last < 0 && trailing ? <Text style={style}>{trailing}</Text> : null}
    </View>
  );
}

const mono = Platform.select({ web: 'ui-monospace, Menlo, Consolas, monospace', ios: 'Menlo', default: 'monospace' });

const styles = StyleSheet.create({
  root: {
    gap: 8,
  },
  heading: {
    color: colors.black,
    marginTop: 4,
  },
  bold: {
    fontWeight: '600',
  },
  italic: {
    fontStyle: 'italic',
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  link: {
    textDecorationLine: 'underline',
  },
  code: {
    fontFamily: mono,
    fontSize: 13,
    backgroundColor: '#F2F2F2',
  },
  codeBlock: {
    borderWidth: 1.5,
    borderColor: colors.black,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F7F7F7',
  },
  codeBlockText: {
    fontFamily: mono,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.black,
  },
  quote: {
    borderLeftWidth: 2,
    borderLeftColor: colors.black,
    paddingLeft: 10,
  },
  quoteText: {
    color: colors.caption,
  },
  rule: {
    height: 1.5,
    backgroundColor: colors.black,
    opacity: 0.15,
    marginVertical: 2,
  },
  list: {
    gap: 4,
  },
  item: {
    flexDirection: 'row',
    gap: 8,
  },
  marker: {
    minWidth: 14,
  },
  itemText: {
    flex: 1,
  },
});

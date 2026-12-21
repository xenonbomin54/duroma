// Keeps replies in the user's own writing system. The NIM model sometimes slips single words of
// Chinese, Japanese, Thai and so on into a Korean (or English) answer. Before a reply goes out it is
// checked: one with letters from other scripts is rewritten by the model, and anything still left
// is removed. Code (``` blocks and `inline`) is left alone.
// Allowed everywhere: Hangul, Latin, Greek (math) and the shared characters (digits, punctuation,
// emoji). A conversation that asks for another language (a translation, a Japanese phrase) is
// exempt, see `wantsOtherScripts`.

const FOREIGN = /[^\p{Script=Hangul}\p{Script=Latin}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]/u;
const FOREIGN_ALL = /[^\p{Script=Hangul}\p{Script=Latin}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]+/gu;
const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g;

// Full-width punctuation Chinese and Japanese use, as it is written in Korean or English.
const PUNCT: Record<string, string> = {
  '。': '.',
  '、': ',',
  '，': ',',
  '：': ':',
  '；': ';',
  '！': '!',
  '？': '?',
  '（': '(',
  '）': ')',
  '「': '“',
  '」': '”',
  '『': '“',
  '』': '”',
};
const PUNCT_RE = new RegExp(`[${Object.keys(PUNCT).join('')}]`, 'g');

// Runs `fn` on the parts of `text` outside code.
const outsideCode = (text: string, fn: (part: string) => string) =>
  text
    .split(CODE)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join('');

export const hasForeign = (text: string) => FOREIGN.test(text.replace(CODE, ''));

// The last resort: drops the letters and tidies the gaps they leave.
export function stripForeign(text: string) {
  return outsideCode(text, (part) =>
    part
      // A full stop or comma written this way has no space after it; the Korean one needs it.
      .replace(PUNCT_RE, (c, i: number, all: string) => PUNCT[c] + (/[.,!?:;]/.test(PUNCT[c]) && /\S/.test(all[i + 1] ?? '') ? ' ' : ''))
      .replace(FOREIGN_ALL, '')
      .replace(/\(\s*\)/g, '')
      // Only gaps inside a line: leading spaces indent Markdown lists.
      .replace(/(\S)[ \t]{2,}(?=\S)/g, '$1 ')
      .replace(/ +([,.!?:;)])/g, '$1')
      // Real line ends and starts only: a part may end or begin next to inline code.
      .replace(/[ \t]+(?=\n)/g, '')
      // A single space left where a line's first word was (list indents are two or more).
      .replace(/(?<=\n) (?=\S)/g, ''),
  ).replace(/^ (?=\S)/, '');
}

// The user wrote in another script or asked for a language, so its letters belong in the answer.
const LANGUAGE_WORDS =
  /번역|외국어|일본어|일어|중국어|한자|한문|태국어|베트남어|러시아어|아랍어|힌디어|히브리어|그리스어|translat|japanese|chinese|mandarin|cantonese|kanji|hanja|hiragana|katakana|thai|vietnamese|russian|arabic|hindi|hebrew/i;
export function wantsOtherScripts(userTexts: string[]) {
  return userTexts.some((t) => FOREIGN.test(t) || LANGUAGE_WORDS.test(t));
}

export const REWRITE_PROMPT = [
  'You fix replies written by an assistant. The reply below mixes in words from other writing systems (Chinese characters, Japanese, Thai, Cyrillic or others) by mistake.',
  'Rewrite it so it uses only Korean (Hangul) if the reply is mainly Korean, or only English if it is mainly English. Translate each foreign word into that language; never just delete meaning.',
  'English is still fine for code, product names, URLs and technical terms. Keep everything else exactly as it is: meaning, Markdown, lists, line breaks, numbers, links, code blocks.',
  'Output only the corrected reply, with no preamble or comments.',
].join(' ');

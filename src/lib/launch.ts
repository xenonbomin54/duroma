import { AppState, Linking, Platform, Share } from 'react-native';
import { APPS, type Launch, launchLinks, type Platform as Phone, toLaunch } from '../../worker/src/launch';

// Opens other apps on this phone for the agent (what and how: worker/src/launch.ts).
export const launcher: Phone | null = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;

export const appName = (l: Launch, lang: 'en' | 'ko') => (Object.hasOwn(APPS, l.app) ? APPS[l.app][lang] : l.app);

// What it opens there, for the card.
export const launchDetail = (l: Launch) => (l.action === 'message' ? l.text : l.action === 'call' ? l.to : l.query) ?? '';

// Android opens an installed app by its package name. Only apps this one is allowed to see are found.
function openPackage(id: string): boolean {
  try {
    intents().openApplication(id);
    return true;
  } catch {
    return false;
  }
}

// Hands a text to one app. Settles when the user comes back from it; false: it couldn't be opened.
async function sendTo(id: string, receiver: string, text: string): Promise<boolean> {
  try {
    await intents().startActivityAsync('android.intent.action.SEND', {
      packageName: id,
      className: receiver,
      type: 'text/plain',
      category: 'android.intent.category.DEFAULT',
      extra: { 'android.intent.extra.TEXT': text },
    });
    return true;
  } catch {
    return false;
  }
}

// Android only, so it's loaded when it's needed.
const intents = () => require('expo-intent-launcher') as typeof import('expo-intent-launcher');

// Tries the links in order. False: nothing could be opened.
export async function openLaunch(saved: Launch): Promise<boolean> {
  // Saved chats are checked again; elsewhere than on a phone only web pages can be opened.
  const l = toLaunch({ ...saved }, launcher ?? (saved.app === 'apple_maps' ? 'ios' : 'android'), saved.id);
  if (typeof l === 'string') return false;
  const { android, receiver } = APPS[l.app];
  if (l.app === 'share' || (l.app === 'kakaotalk' && l.action === 'message')) {
    if (launcher === 'android' && android && receiver && (await sendTo(android, receiver, l.text ?? ''))) return true;
    try {
      await Share.share({ message: l.text ?? '' });
      return true;
    } catch (e) {
      // Closing the sheet in a browser counts as an error there.
      return (e as Error)?.name === 'AbortError';
    }
  }
  if (launcher === 'android' && l.action === 'open' && android && openPackage(android)) return true;
  const links = launchLinks(l, launcher ?? 'android').filter((url) => launcher || /^(https|tel|sms|mailto):/.test(url));
  for (const url of links) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // Not installed, or no such link: the next one.
    }
  }
  return false;
}

// When the answer is there. Only one app at a time, and not when the user has already left duroma.
export function openAfterAnswer(launches: Launch[]) {
  if (launcher && launches.length === 1 && AppState.currentState === 'active') void openLaunch(launches[0]);
}

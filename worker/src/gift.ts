// Easter egg: tell duroma the magic words and get a week of Pro, once per account.

export const GIFT_MS = 7 * 24 * 60 * 60 * 1000;
const MAGIC = '김보민존잘';

// A short message with the words in it, whatever the spaces and punctuation ("김보민 존잘!!").
export const saysMagicWords = (text: string) => text.length <= 60 && text.normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '').includes(MAGIC);

export function giftReply(lang: 'en' | 'ko', timeZone: string, gift: { until: number; fresh: boolean } | 'already_pro') {
  const ko = lang === 'ko';
  if (gift === 'already_pro') {
    return ko ? '역시 보는 눈이 있으시네요 😎 근데 이미 Pro를 쓰고 있어서 드릴 게 없어요!' : 'You have a good eye 😎 But you already have Pro, so there is nothing left to give!';
  }
  const day = new Intl.DateTimeFormat(ko ? 'ko-KR' : 'en-US', { timeZone, month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(gift.until);
  if (gift.fresh) {
    return ko
      ? `🎉 **이스터에그 발견!**\n\n보는 눈이 있으시네요 😎 **Pro 일주일 이용권**을 드렸어요. ${day}까지 마음껏 쓰세요!`
      : `🎉 **You found the easter egg!**\n\nYou have a good eye 😎 Here is **one week of Pro**. Enjoy it until ${day}!`;
  }
  if (gift.until > Date.now()) {
    return ko ? `맞는 말은 여러 번 들어도 좋네요 😎 Pro 이용권은 이미 받으셨고, ${day}까지 쓸 수 있어요.` : `Always nice to hear 😎 You already have the Pro pass, good until ${day}.`;
  }
  return ko ? '맞는 말이지만 이용권은 계정당 한 번만 드려요 😅' : 'True, but the pass is only given once per account 😅';
}

import type { LaraAct } from '@/features/home/chat/acts'

/** さそいの言葉。小さい子も読めるように、やさしい字で（さそいとして伝わることは、chips.test.ts で確かめている） */
const PLAY: [LaraAct, string][] = [
  ['inside', 'お店にもどろう'], ['outside', '外であそぼう'], ['ball', 'ボールであそぼう'], ['sky', '星を見よう'], ['fish', 'つりしよう'],
  ['hide', 'かくれんぼしよう'], ['treasure', 'たからものさがそう'], ['farm', 'はたけに行こう'], ['lookout', '見はらし台に行こう'], ['isle', '小島に行こう'], ['sweets', 'おかし作ろう'], ['castle', 'すなのお城作ろう'], ['stars', '星つなぎしよう'], ['tunes', '音あそびしよう'], ['kites', 'たこあげしよう'], ['rolls', 'ころころしよう'], ['latte', 'お絵かきしよう'], ['clothes', 'おようふく作ろう'], ['friend', 'LuRuをよぼう'], ['dance', 'おどろう'],
]
export const playChip = (a: LaraAct) => PLAY.find(([x]) => x === a)?.[1]

/** すぐ送れる言葉: 時間のあいさつ → いまいっしょにできること（3 つまで）→ なんでもない話 */
export function clubChips(hour: number, can: readonly LaraAct[]): string[] {
  const greet = hour < 4 ? 'おやすみ' : hour < 11 ? 'おはよう' : hour < 18 ? 'こんにちは' : hour < 22 ? 'こんばんは' : 'おやすみ'
  return [greet, ...PLAY.filter(([a]) => can.includes(a)).slice(0, 3).map(([, s]) => s), 'なにしてたの？', 'すきなおやつは？', 'おなかすいた']
}

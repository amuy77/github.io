import type { Say } from '../types'
import { LURU_SHOP } from './voiceShop'
import { LURU_TALK } from './voiceTalk'
import { LURU_WORLD } from './voiceWorld'

/**
 * LuRu が主役のときのセリフ集（宮崎弁）。LaRa Club で、いちばんの友だちに LuRu を選んだ人のお店で使う。
 * key は LaRa のセリフ集（features/home/shop3d/voiceLines.ts）と同じ。選び方も同じ（laraVoice.ts の setVoiceSpeaker）。
 *
 * - お店は「ララのお店」のまま。LuRu は、るすばんをしている（お店の人のまねはするけど、うまくはない）
 * - 自分のことは「おれ」、LaRa のことは「ララ」、お客さんは {you}（呼び名）。「おまえ」と言わない
 * - 声が大きくて、よく動く。いばる → しっぱいする → 立ち直る。いたずらは、自分に返ってくる。プリンとかけっこが好き
 * - あぶない遊びにさそわない。子どもに、何かをかくすようにたのまない。見た目やできないことを、わらわない
 * - 宮崎弁は docs/miyazaki-ben.md（宮崎市の言い方）。全部の文に「っちゃ」を付けない。「〜しね」の形は使わない
 * - 1 つの吹き出しは 22 文字まで・1 回に 3 つまで。{n} は数、{you} は呼び名
 * - お客さんに言わない場面（data.*・worried・family.*・お店側の花壇とテラス）と、LaRa の着せ替え（outfit.*）は、無い
 *
 * セリフを足すだけなら、3 つのファイルのどれかに 1 行足せばよい。場面を足したら、characters/luru/voice.test.ts の一覧も見る
 */
export const LURU_VOICE_LINES: Record<string, Say[]> = { ...LURU_SHOP, ...LURU_TALK, ...LURU_WORLD }
/** ひとつずつのひとこと（釣れた魚・買ったもの…）。セリフ集といっしょに、選んだ人だけが読みこむ */
export { LURU_ITEM_LINES } from './voiceItems'

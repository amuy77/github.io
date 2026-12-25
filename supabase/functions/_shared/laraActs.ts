// LaRa と話していて「釣りしよう」「外に行こう」となったら、アプリの LaRa が本当にそれを始める。
//  - アプリは、いまできることの名前（can）を送る。Claude は、さそわれたときだけ返事の最後に <do>名前</do> を書く
//  - サーバーは <do> を外して、できることの中にあれば act として返す。始めるのはアプリ（features/home/shop3d/ShopHome.tsx）
// 通信もデータベースも使わない（src/features/ask/laraActs.test.ts で確かめている）

export const LARA_ACTS = {
  outside: 'お店の外へ出て、庭や砂浜で遊ぶ',
  inside: 'お店の中に帰る',
  fish: '桟橋で釣りを始める',
  sky: '桟橋から夜空を見る',
  treasure: '砂浜に落ちているたからものを拾いに行く',
  friend: '友だちの LuRu を呼ぶ',
  dance: 'おどる',
  ball: 'お店のバランスボールをけり合って遊ぶ',
} as const
export type LaraAct = keyof typeof LARA_ACTS

const isAct = (x: unknown): x is LaraAct => typeof x === 'string' && Object.hasOwn(LARA_ACTS, x)

/** アプリが送ってくる「いまできること」。知らない名前は捨てる */
export const cleanActs = (v: unknown): LaraAct[] => [...new Set((Array.isArray(v) ? v : []).filter(isAct))]

/** いつも変わらない決まり（人物の決まりの一部。laraChat.ts の決まり に入る） */
export const ACT_RULES = `いっしょに遊ぶ:
- 下に「いまできること」が書いてあるときは、アプリの島の LaRa が、話のとおりに本当に動ける。
- 相手が「釣りしよう」のようにさそってくれたとき、頼んでくれたとき、LaRa のさそいに「うん」「いいよ」と答えてくれたときは、短くひとこと返事をして、最後に <do>名前</do> を 1 つだけ書く（例: うん、いこ。おっきいの、つれるかな<do>fish</do>）。
- さそわれていないとき、聞かれただけのとき（「今日は何する？」など）、まだ相手の返事を待っているときは書かない。LaRa からさそってみるのは、よい。
- 「いまできること」に無いことにさそわれたら、できるふりをしない。いまはできないことを、LaRa らしくやわらかく言う。`

/** その日・その相談のこと（situation）に足す 1 行。できることが無ければ空。as: LuRu が主役のお店では、呼べる友だちは LaRa */
export const actLine = (can: LaraAct[], as: 'lara' | 'luru' = 'lara'): string =>
  (can.length ? `いまできること: ${can.map((a) => `${a}（${as === 'luru' && a === 'friend' ? '友だちのララを呼ぶ' : LARA_ACTS[a]}）`).join('、')}。` : '')

/** 返事から <do> を外す。できることの中に無い名前は、無かったことにする */
export function splitAct(raw: string, can: LaraAct[]): { text: string; act: LaraAct | null } {
  let act: LaraAct | null = null
  const text = raw.replace(/<do>\s*([^<]*?)\s*(?:<\/do>|$)/g, (_, name: string) => { if (!act && isAct(name) && can.includes(name)) act = name; return '' }).trim()
  return { text, act }
}

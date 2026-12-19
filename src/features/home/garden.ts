/**
 * 花壇が育つ。花壇のマスは 12（6 列 × 手前の花・奥の野菜）で、マスごとに 4 つの段階がある:
 * 0 土だけ・1 芽・2 つぼみ（野菜は若い葉）・3 花（野菜は大きな葉と実）。
 * 育つ順は、スマホの画面に見えやすい右の列から左へ。列ごとに 手前の花 → 奥の野菜。
 * - お店側: 植えた日（GARDEN_PLANTED）からの「記録した日」の数で育つ。記録した日はかならずどこかが育つ
 *   （芽がつぼみになる日と、それが咲いてとなりに次の芽が出る日が、かわりばんこ）。2 日でひとつ咲いて、22 日でいっぱい
 * - LaRa Club（お客さん）: スタンプ 1 個でひとつ咲いて、となりに次の芽が出る。12 個でいっぱい
 * どちらも増えるだけの数なので、花壇は減らない（休んでも枯れない）。絵は shop3d/shopScene.ts（setCounts の garden）
 */
export const GARDEN_PLOTS = 12
export const GARDEN_FULL = 3
/**
 * お店側の花壇を植えた日。この日からの記録した日を数える
 * （端末ごとに覚えるのではなく日付で決めるので、2 人のスマホで同じ花壇になる）
 */
export const GARDEN_PLANTED = '2026-12-20'
/** はじめから植えてある分（ひとつ咲いていて、となりに芽がひとつ） */
const SHOP_START = 3

const whole = (n: number) => Math.max(0, Math.floor(n) || 0)
const plots = (stage: (i: number) => number) => Array.from({ length: GARDEN_PLOTS }, (_, i) => Math.max(0, Math.min(GARDEN_FULL, stage(i))))

/** お店側: 植えた日からの記録した日の数 → 12 マスの段階（育つ順） */
export function shopGarden(activeDays: number): number[] {
  const p = SHOP_START + whole(activeDays)
  return plots((i) => p - 2 * i)
}

/** LaRa Club: スタンプの数 → 12 マスの段階（育つ順） */
export function clubGarden(stamps: number): number[] {
  const n = whole(stamps)
  return plots((i) => (i < n ? GARDEN_FULL : i === n ? 1 : 0))
}

/** i 番目に育つマスの場所: 列（0 = 左 〜 5 = 右）と、手前の花か（false = 奥の野菜） */
export function gardenPlotAt(i: number): { col: number; flower: boolean } {
  return { col: 5 - (i >> 1), flower: i % 2 === 0 }
}

/** 花壇のいまの様子: まだ何も咲いていない / 育っている途中 / ぜんぶ咲いた */
export type GardenLook = 'bare' | 'growing' | 'full'
export function gardenLook(stages: number[]): GardenLook {
  if (stages.length >= GARDEN_PLOTS && stages.every((s) => s >= GARDEN_FULL)) return 'full'
  return stages.some((s) => s >= GARDEN_FULL) ? 'growing' : 'bare'
}

/**
 * 前に見たとき（from）から今（to）までに、何が育ったか。LaRa が教えてくれるひとことを選ぶのに使う:
 * ぜんぶ咲いた / 花が咲いた / 野菜が育ちきった / 芽やつぼみが育った。育っていなければ null
 */
export type GardenNews = 'full' | 'flower' | 'veg' | 'grow'
export function gardenNews(from: number[], to: number[]): GardenNews | null {
  const rose = to.map((s, i) => s > (from[i] ?? 0))
  if (!rose.some(Boolean)) return null
  if (gardenLook(to) === 'full') return 'full'
  const done = to.map((s, i) => rose[i] && s >= GARDEN_FULL)
  if (done.some((d, i) => d && gardenPlotAt(i).flower)) return 'flower'
  return done.some(Boolean) ? 'veg' : 'grow'
}

/** 前に見たときの花壇（育ったことに LaRa が気づけるよう、この端末に覚えておく）。まだ見たことがなければ null */
export function readGardenSeen(key: string): number[] | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return Array.isArray(v) && v.every((n) => typeof n === 'number') ? (v as number[]) : null
  } catch { return null }
}
export function writeGardenSeen(key: string, stages: number[]) {
  try { localStorage.setItem(key, JSON.stringify(stages)) } catch { /* 覚えられなくても、花壇は出せる */ }
}

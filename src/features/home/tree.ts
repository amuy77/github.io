/**
 * LaRa の木（みんなの来店で育つ木）。お客さん全員のスタンプの合計で、お店の前の 1 本の木が、少しずつ大きくなる。
 * どの人の島にも、同じ木が立つ（docs/lara-village.md で決めた）:
 * - 種（まだだれも来ていない）→ 芽 → 葉 → 花 → 実 → 鳥が来る。段と段の間も、来てくれた分だけ、背がのびる
 * - 段が上がるたびに、みんなに同じ贈りものが届く: 木の名札・木のベンチ・ブランコ・実のかご・鳥の巣箱
 * - だれがたくさん来たかは出さない（順位にしない）。合計の数も、画面には出さない（LaRa のことばと、木の姿だけ）
 * - 木は枯れない・小さくならない（休んでも、スタンプを取り消しても。サーバーの数え方 = 20261229000000_club_tree.sql）
 * 絵は shop3d/treePieces.ts、置き場所は shop3d/outside.ts（TREE）、見せ方は useTree.ts
 */
export const TREE_STAGES = ['seed', 'sprout', 'leaf', 'flower', 'fruit', 'bird'] as const
export type TreeStage = (typeof TREE_STAGES)[number]
/**
 * みんなのスタンプの合計がこの数になると、ひとつ上の姿になる（芽・葉・花・実・鳥）。
 * 芽は、いちばんはじめのお客さんの 1 個で出る。1 日 10 人くらいなら、葉は 2 週間・花は 1 か月・実は 3 か月・鳥は半年くらい。
 * お店の混みぐあいを見て、ここだけ変えればよい（サーバーは数えるだけで、段は決めない）
 */
export const TREE_AT = [1, 100, 300, 700, 1500] as const
/** その姿になったときに、みんなに届く贈りもの */
export const TREE_GIFTS: Record<Exclude<TreeStage, 'seed'>, string> = { sprout: '木の名札', leaf: '木のベンチ', flower: 'ブランコ', fruit: '実のかご', bird: '鳥の巣箱' }

const whole = (n: number) => Math.max(0, Math.floor(n) || 0)

/** みんなの来店の合計 → 木の段（0 種 〜 5 鳥） */
export function treeLevel(visits: number): number {
  const n = whole(visits)
  return TREE_AT.filter((a) => n >= a).length
}
export const treeStage = (visits: number): TreeStage => TREE_STAGES[treeLevel(visits)]
/** 今の段の中で、どこまで育ったか（0 = なったばかり 〜 1 = もうすぐ次）。いちばん上の段は、いつも 1 */
export function treeProgress(visits: number): number {
  const n = whole(visits), l = treeLevel(n)
  if (l === 0) return 0
  if (l >= TREE_AT.length) return 1
  return (n - TREE_AT[l - 1]) / (TREE_AT[l] - TREE_AT[l - 1])
}
/** 前に見たとき（from）から今（to）までに、上がった段（低い順）。上がっていなければ空 */
export function treeNews(from: number, to: number): Exclude<TreeStage, 'seed'>[] {
  return TREE_STAGES.slice(treeLevel(from) + 1, treeLevel(to) + 1) as Exclude<TreeStage, 'seed'>[]
}

/** 前に見たときの、みんなの来店の合計（育ったことに LaRa が気づけるよう、この端末に覚えておく）。まだ見たことがなければ null */
export function readTreeSeen(key: string): number | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return null
    const n = Number(raw)
    return Number.isFinite(n) ? whole(n) : null
  } catch { return null }
}
export function writeTreeSeen(key: string, n: number) {
  try { localStorage.setItem(key, String(whole(n))) } catch { /* 覚えられなくても、木は出せる */ }
}

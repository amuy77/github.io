/**
 * テラスの家具が増える。お店の右どなりのテラス（ウッドデッキ）は、はじめはテーブルと椅子 2 脚だけ。
 * 使いつづけると、ひとつずつ家具が届く（届く順は TERRACE_ITEMS）:
 * ランタン → 大きな鉢植え → ベンチ（LaRa がウクレレをひく）→ 2 つ目のテーブル → ハンモック（LaRa が昼寝をする）
 * - お店側: 花壇と同じ「植えた日からの記録した日」の数で届く（SHOP_TERRACE_AT）。花壇がいっぱい（22 日）になったあとも、楽しみが続く
 * - LaRa Club（お客さん）: 来店スタンプの数で届く（CLUB_TERRACE_AT）
 * どちらも増えるだけの数なので、家具は減らない（休んでも片づけられない）。
 * 置き場所は shop3d/outside.ts、絵は shop3d/shopScene.ts（setCounts の terrace）、見せ方は useTerrace.ts
 */
export const TERRACE_ITEMS = ['lantern', 'plant', 'bench', 'table', 'hammock'] as const
export type TerraceItem = (typeof TERRACE_ITEMS)[number]

/** お店側: 記録した日がこの数になると、ひとつ届く */
export const SHOP_TERRACE_AT = [5, 12, 24, 36, 50] as const
/** LaRa Club: 来店スタンプがこの数になると、ひとつ届く */
export const CLUB_TERRACE_AT = [2, 5, 8, 14, 18] as const

const whole = (n: number) => Math.max(0, Math.floor(n) || 0)
const reached = (n: number, at: readonly number[]) => at.filter((a) => whole(n) >= a).length

/** お店側: 植えた日からの記録した日の数 → 届いている家具の数（0〜5） */
export const shopTerrace = (activeDays: number) => reached(activeDays, SHOP_TERRACE_AT)
/** LaRa Club: スタンプの数 → 届いている家具の数（0〜5） */
export const clubTerrace = (stamps: number) => reached(stamps, CLUB_TERRACE_AT)

/** 前に見たとき（from 個）から今（to 個）までに届いた家具（届いた順）。増えていなければ空 */
export function terraceNews(from: number, to: number): TerraceItem[] {
  const a = Math.min(TERRACE_ITEMS.length, whole(from)), b = Math.min(TERRACE_ITEMS.length, whole(to))
  return b > a ? TERRACE_ITEMS.slice(a, b) : []
}

/** 前に見たときの家具の数（届いたことに LaRa が気づけるよう、この端末に覚えておく）。まだ見たことがなければ null */
export function readTerraceSeen(key: string): number | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return null
    const n = Number(raw)
    return Number.isFinite(n) ? Math.min(TERRACE_ITEMS.length, whole(n)) : null
  } catch { return null }
}
export function writeTerraceSeen(key: string, n: number) {
  try { localStorage.setItem(key, String(Math.min(TERRACE_ITEMS.length, whole(n)))) } catch { /* 覚えられなくても、テラスは出せる */ }
}

/** 届いた家具を見せるまでの、いまの状況（useTerrace.ts が 1 秒ごとに見る） */
export interface TerraceMoment {
  /** LaRa とカメラがいるところ（お店の中 / 出入りの途中 / 外） */
  area: 'inside' | 'going-out' | 'outside' | 'going-in'
  /** 届いた家具の置き場所が、画面の真ん中あたりに見えている */
  inView: boolean
  /** LaRa の手があいている（吹き出しが出ていない・話しかけられていない・寝ていない） */
  quiet: boolean
  /** 外で、家具のそばまで歩いてもらっているところ（もう頼んだ） */
  led: boolean
  /** LaRa が、歩き終えて立ち止まっている */
  arrived: boolean
  /** LaRa が、家具のそば（案内した先）にいる */
  near: boolean
  /** 「テラスに何か届いたよ」を言っていい（今日まだ言っていない・開いてから少したった） */
  canHint: boolean
}
/**
 * 届いた家具を、いつ・どう見せるか（決まりだけ。動かすのは useTerrace.ts）:
 * - お店の中: 見えていれば見せる（パソコンの横長の画面）。見えていなければ、1 日 1 回「届いたよ」と教える
 * - 外: たまたま画面に入っていても、先に LaRa に家具のそばまで歩いてもらう（'lead'）。着いたら見せる。
 *   途中で別の場所へ呼ばれて、家具が見えない所に着いたら、もう一度歩いてもらう（'again'）
 * - 出入りの途中と、LaRa の手があいていない間は、待つ（見せるときは、LaRa のひとことと一緒に）
 */
export function terraceStep(m: TerraceMoment): 'show' | 'hint' | 'lead' | 'again' | 'wait' {
  if (m.area === 'inside') return m.inView ? (m.quiet ? 'show' : 'wait') : m.quiet && m.canHint ? 'hint' : 'wait'
  if (m.area !== 'outside') return 'wait'
  if (!m.led) return 'lead'
  if (!m.arrived) return 'wait'
  if (m.near || m.inView) return m.quiet ? 'show' : 'wait'
  return 'again'
}

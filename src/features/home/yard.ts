/**
 * 原っぱ（島の東）に、自分で物を置く。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - 原っぱのマス（shop3d/outside.ts の YARD。10 × 14）の、**好きな場所**に置ける。まわす・動かす・しまうも、いつでも
 * - 置く物は、カタログ（shells.ts）で買うか、来店ガチャ（gacha.ts）から。**1 回手に入れたら、many こまで置ける**（同じ物を何度も買わなくていい）。
 *   ハイビスカスのなえ（STARTER）は、はじめからみんな持っている
 * - 大きさは 1 × 1 か 2 × 2。道（walk）のほかは、LaRa がよけて歩く。さくで全部囲んでも大丈夫（中には入れなくなるだけ。outside.ts の grid）
 * - LaRa は、置いた物のところへ、ときどき遊びに来る（use）
 * 置き方はこの端末に覚える（LaRa Club はサーバーにも。play/playBook.ts の yard がマスごとに合わせる）。
 * 3D は shop3d/yardPieces.ts と shopScene.ts（setYard）、画面は YardUI.tsx
 */
import { ITEMS, itemById, type ShopItem } from './shells'
import { YARD } from './shop3d/outside'

/** 向き（0 = 手前を向く。1 つふえると、右へ 90° まわる） */
export type YardTurn = 0 | 1 | 2 | 3
/** LaRa がそこですること: 座る（sit。seat の高さ）/ しゃがんで見る / 立って眺める */
export type YardUse = { do: 'sit'; seat: number } | { do: 'crouch' } | { do: 'look' }
export interface YardSpec {
  /** 大きさ（1 = 1 × 1、2 = 2 × 2） */
  w: 1 | 2
  /** いくつまで置けるか */
  many: number
  /** 上を歩ける（飛び石・道） */
  walk?: true
  use?: YardUse
}
/** はじめから、みんな持っているもの */
export const STARTER = 'yard-hibiscus'
export const YARD_SPECS: Readonly<Record<string, YardSpec>> = {
  'yard-hibiscus': { w: 1, many: 12, use: { do: 'crouch' } },
  'yard-himawari': { w: 1, many: 12, use: { do: 'look' } },
  'yard-fence': { w: 1, many: 40 },
  'yard-stone': { w: 1, many: 30, walk: true },
  'yard-brick': { w: 1, many: 40, walk: true },
  'yard-hyuganatsu': { w: 1, many: 6, use: { do: 'look' } },
  'yard-palm': { w: 1, many: 6, use: { do: 'look' } },
  'yard-bench': { w: 1, many: 4, use: { do: 'sit', seat: 0.38 } },
  'yard-lantern': { w: 1, many: 8, use: { do: 'crouch' } },
  'yard-pond': { w: 2, many: 2, use: { do: 'crouch' } },
  'yard-picnic': { w: 2, many: 2, use: { do: 'look' } },
  'yard-tent': { w: 2, many: 1, use: { do: 'look' } },
  'yard-windmill': { w: 2, many: 1, use: { do: 'look' } },
  'yard-fountain': { w: 2, many: 1, use: { do: 'look' } },
  'yard-moonlamp': { w: 1, many: 4, use: { do: 'look' } },
  'yard-kinoko': { w: 1, many: 4, use: { do: 'sit', seat: 0.34 } },
  'yard-kakashi': { w: 1, many: 1, use: { do: 'look' } },
}

/** 置いてある物。c・r は左奥のマス（YARD の列と行） */
export interface YardPiece { c: number; r: number; id: string; turn: YardTurn }
export interface YardState {
  /** "列,行"（左奥のマス）→ [品の id, 向き] */
  put: Record<string, [string, YardTurn]>
}
type Owned = Readonly<Record<string, string>>

const keyOf = (c: number, r: number) => `${c},${r}`
export const pieceKey = (p: { c: number; r: number }) => keyOf(p.c, p.r)
/** 持っているか（はじめからのものも） */
export const hasYard = (id: string, owned: Owned) => id === STARTER || !!owned[id]
/** 持っている、原っぱのもの（カタログの順） */
export const ownedYardItems = (owned: Owned): ShopItem[] => ITEMS.filter((i) => i.kind === 'yard' && hasYard(i.id, owned))

export function readYard(key: string): YardState {
  const put: YardState['put'] = {}
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}') as { put?: unknown }
    if (v.put && typeof v.put === 'object') for (const [k, p] of Object.entries(v.put)) {
      if (/^\d+,\d+$/.test(k) && Array.isArray(p) && typeof p[0] === 'string') put[k] = [p[0], ([0, 1, 2, 3].includes(p[1]) ? p[1] : 0) as YardTurn]
    }
  } catch { /* こわれていたら、空の原っぱ */ }
  return { put }
}
export function writeYard(key: string, y: YardState) {
  try { localStorage.setItem(key, JSON.stringify(y)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-yard'))
}

/** その物が使うマス */
const cellsOf = (c: number, r: number, w: number) => Array.from({ length: w * w }, (_, i) => keyOf(c + (i % w), r + Math.floor(i / w)))
const inside = (c: number, r: number, w: number) => c >= 0 && r >= 0 && c + w <= YARD.cols && r + w <= YARD.rows

/**
 * いま実際に見せる物: 持っていない・知らない品、原っぱからはみ出す・重なる・置ける数より多いものは外す
 * （2 台で別々に置いて重なっても、覚えた中身が古くても、いつも正しく出る。奥の左から順に数えるので、どの端末でも同じ）
 */
export function yardShown(y: YardState, owned: Owned): YardPiece[] {
  const used = new Set<string>(), count: Record<string, number> = {}, out: YardPiece[] = []
  const all = Object.entries(y.put).map(([k, [id, turn]]) => { const [c, r] = k.split(',').map(Number); return { c, r, id, turn } }).sort((a, b) => a.r - b.r || a.c - b.c)
  for (const p of all) {
    const s = itemById(p.id)?.kind === 'yard' ? YARD_SPECS[p.id] : undefined
    if (!s || !hasYard(p.id, owned) || !inside(p.c, p.r, s.w) || (count[p.id] ?? 0) >= s.many) continue
    const cells = cellsOf(p.c, p.r, s.w)
    if (cells.some((k) => used.has(k))) continue
    cells.forEach((k) => used.add(k)); count[p.id] = (count[p.id] ?? 0) + 1; out.push(p)
  }
  return out
}
const pack = (list: readonly YardPiece[]): YardState => ({ put: Object.fromEntries(list.map((p) => [pieceKey(p), [p.id, p.turn]])) })
/** そのマスに置いてある物（2 × 2 の物は、どのマスでも） */
export const pieceAt = (list: readonly YardPiece[], c: number, r: number): YardPiece | undefined =>
  list.find((p) => { const w = YARD_SPECS[p.id].w; return c >= p.c && r >= p.r && c < p.c + w && r < p.r + w })
/** あといくつ置けるか */
export const leftOf = (list: readonly YardPiece[], id: string) => Math.max(0, (YARD_SPECS[id]?.many ?? 0) - list.filter((p) => p.id === id).length)

/** 押したマスに置くときの、左奥のマス。2 × 2 の物は、押したマスが入る置き方のうち、空いているものを選ぶ。置けなければ null（except: 動かしている物は、無いものとして数える） */
export function fitAt(list: readonly YardPiece[], id: string, c: number, r: number, except?: YardPiece): [number, number] | null {
  const s = YARD_SPECS[id]
  if (!s) return null
  const rest = list.filter((p) => p !== except), used = new Set(rest.flatMap((p) => cellsOf(p.c, p.r, YARD_SPECS[p.id].w)))
  const from = s.w === 1 ? [[0, 0]] : [[0, 0], [-1, 0], [0, -1], [-1, -1]]
  for (const [dc, dr] of from) if (inside(c + dc, r + dr, s.w) && cellsOf(c + dc, r + dr, s.w).every((k) => !used.has(k))) return [c + dc, r + dr]
  return null
}
export type YardNo = 'full' | 'room'
/** 置く。置けないときは、わけ（full = もう置ける数だけ置いた / room = 場所が空いていない） */
export function putAt(list: readonly YardPiece[], id: string, c: number, r: number, turn: YardTurn): { list: YardPiece[]; piece: YardPiece } | YardNo {
  if (leftOf(list, id) <= 0) return 'full'
  const at = fitAt(list, id, c, r)
  if (!at) return 'room'
  const piece = { c: at[0], r: at[1], id, turn }
  return { list: [...list, piece], piece }
}
/** 動かす。空いていなければ null */
export function moveTo(list: readonly YardPiece[], from: YardPiece, c: number, r: number): { list: YardPiece[]; piece: YardPiece } | null {
  const at = fitAt(list, from.id, c, r, from)
  if (!at) return null
  const piece = { ...from, c: at[0], r: at[1] }
  return { list: list.map((p) => (p === from ? piece : p)), piece }
}
export const turnPiece = (p: YardPiece): YardPiece => ({ ...p, turn: ((p.turn + 1) % 4) as YardTurn })
export const packYard = pack

/** 買ったばかりの物を置く場所: 原っぱのまん中に近い、空いているところ（置けなければ null） */
export function autoYard(list: readonly YardPiece[], id: string): { list: YardPiece[]; piece: YardPiece } | null {
  const s = YARD_SPECS[id]
  if (!s || leftOf(list, id) <= 0) return null
  const mid = (YARD.cols - s.w) / 2, low = (YARD.rows - s.w) / 2
  const spots = Array.from({ length: YARD.cols * YARD.rows }, (_, i) => [i % YARD.cols, Math.floor(i / YARD.cols)] as [number, number])
    .sort((a, b) => Math.hypot(a[0] - mid, a[1] - low) - Math.hypot(b[0] - mid, b[1] - low) || a[1] - b[1] || a[0] - b[0])
  for (const [c, r] of spots) {
    const at = fitAt(list, id, c, r)
    if (at && at[0] === c && at[1] === r) { const piece: YardPiece = { c, r, id, turn: 0 }; return { list: [...list, piece], piece } }
  }
  return null
}

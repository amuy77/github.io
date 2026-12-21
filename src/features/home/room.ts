/**
 * 模様替え（お店の中）。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - カタログ（shells.ts）で買った**家具**と**かべ飾り**を、お店の中の決まった**置き場所**（SLOTS）のどこに置くかを自分で選ぶ。
 *   置き場所より品のほうが多いので、「どれを、どこに」を選ぶのが楽しみ。置いていないものは、しまってあるだけ（無くならない）
 * - **かべ紙・ゆか・ラグ**は、持っているものから 1 つ選ぶ（null = いつもの）
 * - LaRa は、置いた家具を使う（FURN_USE: ビーズクッションで本を読む・レコードで踊る・水槽を眺める など）
 * 置き方はこの端末に覚える（サーバーには送らない）。持ちものは shells.ts の ShellBook.owned。
 * 3D は shop3d/shopScene.ts（setRoom）、通り道の点は shop3d/shopLayout.ts、画面は RoomUI.tsx
 */
import type { ResidentActivity } from './shop3d/shopLayout'
import { ITEMS, itemById, type RoomKind, type ShopItem } from './shells'

/**
 * 床の置き場所。at は家具の足元（x, z）、ry は家具の向き（0 = 手前を向く）、
 * node は LaRa がその家具を使うときに立つ点（shopLayout の NODES。家具のななめ前・横: 使っているところが横顔で見える）
 */
export interface FloorSlot { id: string; kind: 'furn'; name: string; at: [number, number]; ry: number; node: string }
/** かべの置き場所。at は飾りのまん中（x, y, z）。back = 奥のかべ（手前を向く）、left = 左のかべ（右を向く） */
export interface WallSlot { id: string; kind: 'art'; name: string; wall: 'back' | 'left'; at: [number, number, number] }
export type RoomSlot = FloorSlot | WallSlot

export const FLOOR_SLOTS: readonly FloorSlot[] = [
  { id: 'nook', kind: 'furn', name: '棚の下', at: [-2.6, 1.8], ry: Math.PI / 4, node: 'sNook' },
  { id: 'cornerL', kind: 'furn', name: '入口の左', at: [-2.3, 4.55], ry: 0.5, node: 'sCornerL' },
  { id: 'front', kind: 'furn', name: '入口のまん中', at: [-0.3, 4.7], ry: 0.15, node: 'sFront' },
  { id: 'frontR', kind: 'furn', name: '入口の右', at: [0.95, 4.6], ry: 0, node: 'sFrontR' },
  { id: 'mid', kind: 'furn', name: 'お店のまん中', at: [2.7, 0.2], ry: 0.3, node: 'sMid' },
  { id: 'right', kind: 'furn', name: '右のはし', at: [3.8, 1.7], ry: 0.4, node: 'sRight' },
]
export const WALL_SLOTS: readonly WallSlot[] = [
  { id: 'wallBack', kind: 'art', name: '奥のかべ', wall: 'back', at: [1.5, 1.82, -2.57] },
  { id: 'wallLeft', kind: 'art', name: '左のかべ', wall: 'left', at: [-3.17, 1.85, 2.74] },
]
export const SLOTS: readonly RoomSlot[] = [...FLOOR_SLOTS, ...WALL_SLOTS]
export const slotById = (id: string): RoomSlot | undefined => SLOTS.find((s) => s.id === id)

/**
 * LaRa が使う家具: act = そのときの行動（shopLayout の SPOTS に仕草がある）、seat = 座る高さ（家具の上に乗る）、
 * look = 家具のほうを向く（無ければ、こっちを向く）
 */
export const FURN_USE: Readonly<Record<string, { act: ResidentActivity; seat?: number; look?: boolean }>> = {
  plant: { act: 'tend', look: true },
  cushion: { act: 'cushion', seat: 0.2 },
  plush: { act: 'plush', look: true },
  record: { act: 'record' },
  aquarium: { act: 'aquarium', look: true },
  stove: { act: 'stove', look: true },
  telescope: { act: 'telescope', look: true },
}

// ---------- 置き方（端末に覚える） ----------
export interface RoomState {
  /** かべ紙・ゆか・ラグ（null = いつもの） */
  wall: string | null
  floor: string | null
  rug: string | null
  /** 置き場所 → 置いてあるもの */
  spots: Record<string, string>
}
const EMPTY: RoomState = { wall: null, floor: null, rug: null, spots: {} }
type Owned = Readonly<Record<string, string>>
export type StyleKind = 'wall' | 'floor' | 'rug'

const kindOf = (id: string): RoomKind | null => { const k = itemById(id)?.kind; return k === 'furn' || k === 'art' || k === 'wall' || k === 'floor' || k === 'rug' ? k : null }

export function readRoom(key: string): RoomState {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<RoomState>
    const str = (x: unknown) => (typeof x === 'string' ? x : null)
    const spots: Record<string, string> = {}
    if (v.spots && typeof v.spots === 'object') for (const [k, id] of Object.entries(v.spots)) if (typeof id === 'string') spots[k] = id
    return { wall: str(v.wall), floor: str(v.floor), rug: str(v.rug), spots }
  } catch { return { ...EMPTY, spots: {} } }
}
export function writeRoom(key: string, r: RoomState) {
  try { localStorage.setItem(key, JSON.stringify(r)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-room'))
}

/**
 * いま実際に見せる置き方: 持っていないもの・知らない品や場所・場所に合わないもの・二重に置かれたものは外す
 * （覚えた中身が古くても、こわれていても、お店はいつも正しく出る）
 */
export function roomShown(r: RoomState, owned: Owned): RoomState {
  const style = (k: StyleKind) => { const id = r[k]; return id && owned[id] && kindOf(id) === k ? id : null }
  const spots: Record<string, string> = {}, used = new Set<string>()
  for (const s of SLOTS) {
    const id = r.spots[s.id]
    if (!id || used.has(id) || !owned[id] || kindOf(id) !== s.kind) continue
    spots[s.id] = id; used.add(id)
  }
  return { wall: style('wall'), floor: style('floor'), rug: style('rug'), spots }
}
/** その品が置いてある場所（置いていなければ null） */
export const slotOf = (r: RoomState, itemId: string): RoomSlot | null => SLOTS.find((s) => r.spots[s.id] === itemId) ?? null
/**
 * 置き場所に置く（itemId = null で、しまう）。ほかの場所に置いてあった品は、そこから動かす。
 * 持っていない品・場所に合わない品（床にかべ飾り など）は、何もしない
 */
export function placeAt(r: RoomState, slotId: string, itemId: string | null, owned: Owned): RoomState {
  const slot = slotById(slotId)
  if (!slot) return r
  const spots = { ...r.spots }
  if (itemId === null) { delete spots[slotId]; return { ...r, spots } }
  if (!owned[itemId] || kindOf(itemId) !== slot.kind) return r
  for (const k of Object.keys(spots)) if (spots[k] === itemId) delete spots[k]
  spots[slotId] = itemId
  return { ...r, spots }
}
/** 買ったばかりの家具・かべ飾りを、空いている最初の場所に置く。もう置いてある・空きが無いときは null */
export function autoPlace(r: RoomState, itemId: string, owned: Owned): { room: RoomState; slot: RoomSlot } | null {
  const kind = kindOf(itemId), shown = roomShown(r, owned)
  if ((kind !== 'furn' && kind !== 'art') || !owned[itemId] || slotOf(shown, itemId)) return null
  const slot = SLOTS.find((s) => s.kind === kind && !shown.spots[s.id])
  return slot ? { room: placeAt(shown, slot.id, itemId, owned), slot } : null
}
/** かべ紙・ゆか・ラグを替える（null = いつもの）。持っていないものには替えない */
export function setStyle(r: RoomState, kind: StyleKind, id: string | null, owned: Owned): RoomState {
  if (id !== null && (!owned[id] || kindOf(id) !== kind)) return r
  return { ...r, [kind]: id }
}
/** 持っている、お店の中のもの（カタログの順） */
export const ownedRoomItems = (owned: Owned, kind?: RoomKind): ShopItem[] => ITEMS.filter((i) => owned[i.id] && kindOf(i.id) !== null && (!kind || i.kind === kind))
/** その置き場所に置けるもの（持っているものの中で） */
export const itemsFor = (slot: RoomSlot, owned: Owned): ShopItem[] => ownedRoomItems(owned, slot.kind)

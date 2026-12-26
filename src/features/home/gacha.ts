/**
 * 来店ガチャ。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - **お店に来た日に 1 回**回せる（LaRa Club はスタンプの数、お店側は記録をつけた日の数）。使わなかった分は、ずっと残る
 * - 出てくるのは**アプリの中のものだけ**（ITEMS の gacha の品）。お金でも貝がらでも回せない・ハズレは無い
 * - まだ持っていないものが先に出る。くじらしく、**たまにかぶる**（DUP_CHANCE）。ただし、はじめの DUP_FROM 回と、続けてはかぶらない。
 *   最近出たもの（RECENT）とも、かぶりにくい（同じものばかり続くと、さみしいので）。かぶったら貝がら（DUP_SHELLS）になる
 * - 何が出るかは、会員番号（seed）と何回目かで決まる: 開き直しても、もう 1 台のスマホで回しても、同じ回は同じもの
 * この端末に覚える（LaRa Club はサーバーにも。play/playBook.ts の gacha）。画面は GachaUI.tsx、3D は shop3d/gachaPieces.ts
 */
import { ITEMS, itemById, type ShopItem } from './shells'

/** お客さんに見せる名前（変えるときは、ここだけ） */
export const GACHA_NAME = 'ガチャ'
/** かぶる確かさ（5 回に 1 回） */
export const DUP_CHANCE = 0.2
/** はじめの何回は、かぶらないか */
export const DUP_FROM = 3
/** 最近出たものを、いくつ覚えておくか（かぶるときは、これをよけて選ぶ） */
export const RECENT = 6
/** かぶったときの貝がら */
export const DUP_SHELLS = 20

/** ガチャから出てくるもの（図鑑に並ぶ順） */
export const GACHA_ITEMS: readonly ShopItem[] = ITEMS.filter((i) => i.gacha)

export interface GachaBook {
  /** これまでに回した回数 */
  n: number
  /** さいごの 1 回は、かぶりだった（続けてかぶらないように） */
  dup: boolean
  /** 最近出たもの（新しい順に RECENT 個まで） */
  recent: string[]
}
export const EMPTY_GACHA: GachaBook = { n: 0, dup: false, recent: [] }

export function readGacha(key: string): GachaBook {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<GachaBook>
    return { n: Math.max(0, Math.floor(Number(v.n)) || 0), dup: v.dup === true, recent: Array.isArray(v.recent) ? v.recent.filter((x) => typeof x === 'string').slice(0, RECENT) : [] }
  } catch { return { ...EMPTY_GACHA } }
}
export function writeGacha(key: string, b: GachaBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-gacha'))
}

/** あと何回まわせるか（total: 来た日の数。取り消しで減っても、マイナスにはしない） */
export const turnsLeft = (total: number, b: GachaBook) => Math.max(0, Math.floor(total) - b.n)

/** 文字から 0 以上 1 未満の数（同じ文字なら、いつも同じ） */
function roll(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

export interface Pull { item: ShopItem; dup: boolean; book: GachaBook }
/** 1 回まわす（数えるだけ。持ちものと貝がらに足すのは useGacha） */
export function pull(seed: string, b: GachaBook, owned: Readonly<Record<string, string>>): Pull {
  const have = GACHA_ITEMS.filter((i) => owned[i.id]), rest = GACHA_ITEMS.filter((i) => !owned[i.id])
  const dup = !rest.length || (have.length > 0 && b.n >= DUP_FROM && !b.dup && roll(`${seed}/${b.n}/dup`) < DUP_CHANCE)
  // かぶるときは、最近出たものをよける（持っているものが少ないうちは、古い方の 2 つから）
  const near = b.recent.slice(0, Math.max(0, have.length - 2)), from = dup ? have.filter((i) => !near.includes(i.id)) : rest
  const item = from[Math.floor(roll(`${seed}/${b.n}/item`) * from.length)]
  return { item, dup, book: { n: b.n + 1, dup, recent: [item.id, ...b.recent].slice(0, RECENT) } }
}

/** あつまった数 */
export const gachaCount = (owned: Readonly<Record<string, string>>) => ({ got: GACHA_ITEMS.filter((i) => owned[i.id]).length, all: GACHA_ITEMS.length })

/**
 * 1 回まわす動きの時刻（秒）: レバーを 2 回にわけて回す → カプセルが落ちる → 手前へ浮かんでくる → ぱかっと開く → 中身を見せる。
 * 3D（gachaPieces.ts）と、音・画面（useGacha.ts）が同じ時計で動く
 */
export const GACHA_T = { crank: 0, crank2: 0.5, drop: 1.0, rise: 1.5, open: 2.3, show: 2.65 }
/** カプセルの色（中身の種類ごと。開ける前のお楽しみ） */
export const capsuleColor = (i: ShopItem): number => (i.kind === 'wear' ? 0xf08a6b : i.kind === 'song' ? 0x4fa3b8 : i.kind === 'decor' ? 0x9fd4c7 : i.kind === 'yard' ? 0x8fbf6a : 0xe9b04f)

// ---------- つけているもの・LaRa のうた ----------
/** だれが身につけるか */
export const WEARS: Readonly<Record<string, 'lara' | 'luru'>> = { 'wear-ribbon': 'lara', 'wear-pochette': 'lara', 'wear-kazaguruma': 'luru' }
/** うた（音は sound/engine.ts の songs。同じ id） */
export const isSong = (id: string) => itemById(id)?.kind === 'song'

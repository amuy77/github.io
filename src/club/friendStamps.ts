import type { BuddyId } from './buddy'
import banzai from './stamps/banzai.png'
import bow from './stamps/bow.png'
import luruBanzai from './stamps/luru-banzai.png'
import luruBow from './stamps/luru-bow.png'
import luruGrin from './stamps/luru-grin.png'
import luruPromise from './stamps/luru-promise.png'
import luruTear from './stamps/luru-tear.png'
import luruWow from './stamps/luru-wow.png'
import promise from './stamps/promise.png'
import smile from './stamps/smile.png'
import tear from './stamps/tear.png'
import wow from './stamps/wow.png'

/**
 * 伝言に 1 つ付けられる、絵のスタンプ（LaRa と LuRu のオリジナル。docs/friend-messages.md）。
 * 言葉と同じで、サーバーが覚えるのは番号だけ。絵そのものは、受け取った側のアプリが持っているものを出す
 * （知らない番号は、出さない）。番号は、一度使ったら変えない。
 */
export type FriendStamp = { id: string; who: BuddyId; name: string; src: string }

export const FRIEND_STAMPS: FriendStamp[] = [
  { id: 'smile', who: 'lara', name: 'にこにこ', src: smile },
  { id: 'tear', who: 'lara', name: 'なみだ', src: tear },
  { id: 'bow', who: 'lara', name: 'ぺこり', src: bow },
  { id: 'wow', who: 'lara', name: 'びっくり', src: wow },
  { id: 'banzai', who: 'lara', name: 'ばんざい', src: banzai },
  { id: 'promise', who: 'lara', name: 'ゆびきり', src: promise },
  { id: 'luru_grin', who: 'luru', name: 'にやり', src: luruGrin },
  { id: 'luru_tear', who: 'luru', name: 'なみだ', src: luruTear },
  { id: 'luru_bow', who: 'luru', name: 'ぺこり', src: luruBow },
  { id: 'luru_wow', who: 'luru', name: 'びっくり', src: luruWow },
  { id: 'luru_banzai', who: 'luru', name: 'ばんざい', src: luruBanzai },
  { id: 'luru_promise', who: 'luru', name: 'ゆびきり', src: luruPromise },
]

const WHO: Record<BuddyId, string> = { lara: 'LaRa', luru: 'LuRu' }
/** 絵を言葉で言うとき（同じ名前の絵が、LaRa と LuRu にあるので） */
export const stampLabel = (s: FriendStamp) => `${WHO[s.who]} の${s.name}`

/** 絵の引き出しの並び: いちばんの友だち（club/buddy.ts）が先。選んでいなければ LaRa から */
export const stampShelves = (first: BuddyId | null) => (first === 'luru' ? (['luru', 'lara'] as const) : (['lara', 'luru'] as const))
  .map((who) => ({ who, title: `${WHO[who]} の絵`, stamps: FRIEND_STAMPS.filter((s) => s.who === who) }))

const BY_ID = new Map(FRIEND_STAMPS.map((s) => [s.id, s]))
export const stampById = (id: string | undefined): FriendStamp | undefined => (id === undefined ? undefined : BY_ID.get(id))

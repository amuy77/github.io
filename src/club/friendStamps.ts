import banzai from './stamps/banzai.png'
import bow from './stamps/bow.png'
import promise from './stamps/promise.png'
import smile from './stamps/smile.png'
import tear from './stamps/tear.png'
import wow from './stamps/wow.png'

/**
 * 伝言に 1 つ付けられる、絵のスタンプ（LaRa のオリジナル。docs/friend-messages.md）。
 * 言葉と同じで、サーバーが覚えるのは番号だけ。絵そのものは、受け取った側のアプリが持っているものを出す
 * （知らない番号は、出さない）。番号は、一度使ったら変えない。
 */
export type FriendStamp = { id: string; name: string; src: string }

export const FRIEND_STAMPS: FriendStamp[] = [
  { id: 'smile', name: 'にこにこ', src: smile },
  { id: 'tear', name: 'なみだ', src: tear },
  { id: 'bow', name: 'ぺこり', src: bow },
  { id: 'wow', name: 'びっくり', src: wow },
  { id: 'banzai', name: 'ばんざい', src: banzai },
  { id: 'promise', name: 'ゆびきり', src: promise },
]

const BY_ID = new Map(FRIEND_STAMPS.map((s) => [s.id, s]))
export const stampById = (id: string | undefined): FriendStamp | undefined => (id === undefined ? undefined : BY_ID.get(id))

import type { LaraPose, LaraProp } from './laraFigure'
import { BENCH, CASTLE, CHAIR2, DECOR_AT, DIG, FARM, KITE, LOOKOUT, OUT_SPOTS, PALMS, PARK_SWING, PIER, ROLL, CLOTHES, SAND_MOUND, SEAT_TOP, SHIP, SLIDE, STARTENT, TOWEL, TREE, TUNES, findOutsidePath, nearestFree, onPier, outsideBlocked, treeAt, type OutActivity } from './outside'

/**
 * 遊びに来た友達（LuRu など）が、お店の中と外でする遊びと、その場所の選び方。
 * 絵と歩かせ方は shopScene.ts。ここは純粋なデータと計算だけなので、単体テストで確かめられる
 */
export type FriendArea = 'inside' | 'outside'
/** 向き。camera: 見ている人の方 / lara: LaRa の方 / 数字: rotation.y（0 = 正面の海の方） */
export type FriendFace = 'camera' | 'lara' | number

/** お店の中ですること（場所は shopLayout の NODES・向き・仕草・いる秒数）。oops: ころぶ */
export interface FriendPlay { node: string; face: FriendFace; pose: LaraPose; stay: [number, number]; prop?: LaraProp; oops?: boolean }
export const FRIEND_PLAY: FriendPlay[] = [
  { node: 'dance', face: 'camera', pose: 'dance', stay: [6, 9] },
  { node: 'FM', face: 'camera', pose: 'chase', stay: [4, 6] },
  { node: 'window', face: Math.PI, pose: 'gaze', stay: [7, 10] },
  { node: 'roll', face: Math.PI / 2, pose: 'lie', stay: [7, 10] },
  { node: 'B', face: 'lara', pose: 'lookaround', stay: [4, 6] },
  { node: 'sweep', face: 'camera', pose: 'trip', stay: [3, 4], oops: true },
  { node: 'FL', face: 'camera', pose: 'stretch', stay: [4, 6] },
  { node: 'mailbox', face: Math.PI / 2, pose: 'peek', stay: [4, 6] },
]
/** お店の中で、友達が現れる・帰っていく場所（手前右の郵便受けのあたり） */
export const FRIEND_DOOR = 'mailbox'

/** 外ですること。seat があれば、最後にそこへ座る（x, 足元の高さ, z） */
export interface FriendOutPlay { at: [number, number]; face: FriendFace; pose: LaraPose; stay: [number, number]; prop?: LaraProp; seat?: [number, number, number]; oops?: boolean }

const fire = DECOR_AT.campfire
/** LaRa が外でしていること（OUT_SPOTS）を、となりでいっしょにする */
export const FRIEND_WITH: Partial<Record<OutActivity, FriendOutPlay>> = {
  // 花壇: 正面にしゃがんで、のぞきこむ
  garden: { at: [0.6, OUT_SPOTS.flowers.at[1]], face: Math.PI, pose: 'crouch', stay: [7, 10] },
  flowers: { at: [OUT_SPOTS.flowers.at[0] + 1.1, OUT_SPOTS.flowers.at[1]], face: Math.PI, pose: 'crouch', stay: [7, 10] },
  // 波打ちぎわ: いっしょに貝がら探し・海をながめる
  shells: { at: [OUT_SPOTS.shells.at[0] - 0.95, OUT_SPOTS.shells.at[1] - 0.25], face: 0.3, pose: 'crouch', stay: [6, 9] },
  sea: { at: [OUT_SPOTS.sea.at[0] + 0.95, OUT_SPOTS.sea.at[1]], face: 0, pose: 'gaze', stay: [9, 14] },
  // テラス: 向かいの椅子で、いっしょにひと休み
  terrace: { at: [CHAIR2[0] + 0.62, CHAIR2[1]], face: -Math.PI / 2, pose: 'rest', prop: 'cup', stay: [14, 20], seat: [CHAIR2[0], SEAT_TOP - 0.14, CHAIR2[1]] },
  // 砂浜: となりでごろごろ・踊る・伸び
  sunbathe: { at: [TOWEL[0], TOWEL[1] + 0.84], face: Math.PI / 2, pose: 'lie', stay: [9, 13] },
  dance: { at: [OUT_SPOTS.dance.at[0] + 1.05, OUT_SPOTS.dance.at[1] - 0.1], face: 0, pose: 'dance', stay: [8, 11] },
  stretch: { at: [OUT_SPOTS.stretch.at[0] + 1, OUT_SPOTS.stretch.at[1]], face: 0, pose: 'stretch', stay: [4, 6] },
  // 桟橋: LaRa の少しうしろで、うきや夜空を見る
  pier: { at: [PIER.x1 - 0.3, PIER.z1 - 2.05], face: 0, pose: 'gaze', stay: [8, 12] },
  // ベンチのウクレレに合わせて踊る / ハンモックで寝ている LaRa をのぞきこむ
  bench: { at: [BENCH.x + 0.9, BENCH.z + 1.05], face: 'camera', pose: 'dance', stay: [9, 13] },
  hammock: { at: [OUT_SPOTS.hammock.at[0] - 0.75, OUT_SPOTS.hammock.at[1] + 0.35], face: 'lara', pose: 'peek', stay: [7, 10] },
  // デッキチェアのとなりで砂遊び / たき火の向かい側であたる
  deckchair: { at: [DECOR_AT.castle[0] - 0.8, DECOR_AT.castle[1] - 0.2], face: Math.PI / 2, pose: 'crouch', stay: [8, 12] },
  campfire: { at: [fire[0] + 0.65, fire[1] - 0.5], face: Math.atan2(-0.65, 0.5), pose: 'crouch', stay: [9, 14] },
  // ブランコのとなりで、かわりばんこを待っておどる / 本を読む LaRa を、横からのぞきこむ
  swing: { at: treeAt(TREE.swing[0] + 0.85, TREE.swing[1] + 0.75), face: 'camera', pose: 'dance', stay: [9, 13] },
  treebench: { at: treeAt(TREE.bench[0] - 0.95, TREE.bench[1] + 0.35), face: 'lara', pose: 'peek', stay: [7, 10] },
  // 公園: ブランコのとなりで、かわりばんこを待っておどる / すべり台の横で、すべってくる LaRa にとびはねる / 砂の山の向かいにしゃがむ
  parkswing: { at: [PARK_SWING.x + PARK_SWING.w / 2 + 0.35, PARK_SWING.z + 1.0], face: 'camera', pose: 'dance', stay: [9, 13] },
  slide: { at: [SLIDE.x - 1.15, -0.6], face: 'lara', pose: 'hop', stay: [7, 10] },
  sandbox: { at: [SAND_MOUND[0] + 0.75, SAND_MOUND[1] + 0.55], face: 'lara', pose: 'crouch', stay: [8, 12] },
  // 畑: 水やりのとなりにしゃがんで、葉っぱをのぞく
  farm: { at: [FARM.watch[0] + 1.05, FARM.watch[1]], face: 0, pose: 'crouch', stay: [8, 12] },
  // 見はらし台: 入口の手前で、とびはねる（背のびしても見えないので）
  lookout: { at: [LOOKOUT.x0 - 0.5, LOOKOUT.z1 + 0.35], face: Math.PI, pose: 'hop', stay: [7, 10] },
  // 小島: あなをのぞきこむ / なおった船の前で、よろこんでおどる
  islet: { at: [DIG.x - 0.3, DIG.z + 0.75], face: 'lara', pose: 'crouch', stay: [7, 10] },
  ship: { at: [SHIP.x - 0.95, SHIP.z + 1.45], face: 'camera', pose: 'dance', stay: [9, 13] },
  // すなのお城: 奥の右から、しゃがんでのぞく
  castle: { at: [CASTLE.x + 0.9, CASTLE.watch[1]], face: Math.atan2(-0.9, CASTLE.z - CASTLE.watch[1]), pose: 'crouch', stay: [8, 12] },
  // 音あそび: となりで、いっしょにおどる
  tunes: { at: TUNES.mate, face: 0, pose: 'dance', stay: [9, 12] },
  // たこあげ: となりで、いっしょに空を見上げる
  kite: { at: KITE.mate, face: 0, pose: 'gaze', stay: [8, 11] },
  // ころころコース: 板の右どなりで、玉を見ている
  roll: { at: ROLL.mate, face: -0.6, pose: 'gaze', stay: [13, 16] },
  // 物干し: 横から、ふくを見ている
  laundry: { at: CLOTHES.mate, face: -2, pose: 'gaze', stay: [7, 10] },
  // 星のテント: となりのクッションに、ならんですわる
  stars: { at: [STARTENT.mate[0], STARTENT.watch[1]], face: Math.PI, pose: 'sit', stay: [10, 16], seat: [STARTENT.mate[0], STARTENT.cushion, STARTENT.mate[1]] },
}
/** LaRa のそばで、ひとりでする遊び（場所は、そのつど LaRa のまわりから選ぶ）。run: 着くまで LaRa のまわりを走りまわる */
export const FRIEND_NEAR: (Omit<FriendOutPlay, 'at'> & { run?: boolean })[] = [
  { face: 'lara', pose: 'hop', stay: [1.2, 2], run: true },
  { face: 'camera', pose: 'dance', stay: [5, 8] },
  { face: 'camera', pose: 'chase', stay: [4, 6] },
  { face: 'lara', pose: 'lookaround', stay: [4, 6] },
  { face: 0, pose: 'crouch', stay: [5, 8] },
  { face: 'camera', pose: 'trip', stay: [3, 4], oops: true },
]
/** 桟橋の上でする遊び（せまいので、その場で） */
const ON_PIER: LaraPose[] = ['gaze', 'lookaround', 'gaze', 'peek']
/** 傘をさしていてもできること（雨の日は、LaRa と同じように傘をさして立っている） */
const IN_RAIN: LaraPose[] = ['gaze', 'lookaround', 'stand']

const far = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** LaRa のそばの、立てる場所。avoid（LaRa の行き先など）からも離す。LaRa が桟橋にいるときは、桟橋の上 */
export function spotNear(lara: [number, number], avoid: [number, number][] = [], random = Math.random): [number, number] {
  if (onPier(...lara)) return FRIEND_WITH.pier!.at
  const from = random() * Math.PI * 2
  for (const r of [1.2, 1.6, 2.2]) for (let i = 0; i < 8; i++) {
    const a = from + (i / 8) * Math.PI * 2, p: [number, number] = [lara[0] + Math.sin(a) * r, lara[1] + Math.cos(a) * r]
    if (!outsideBlocked(...p) && !onPier(...p) && avoid.every((q) => far(p, q) > 0.8)) return p
  }
  return nearestFree(lara[0] + 1.2, lara[1])
}

/** 次にする外の遊び。LaRa がしていることを、いっしょにするのが多め。同じこと（last）は続けない */
export function pickOutPlay({ doing, last, lara, dest, rain = false, random = Math.random }: {
  doing: OutActivity | null; last: string | null; lara: [number, number]; dest: [number, number] | null; rain?: boolean; random?: () => number
}): FriendOutPlay & { id: string; via?: [number, number][] } {
  const to = dest ?? lara
  const mate = doing ? FRIEND_WITH[doing] : undefined
  if (mate && last !== doing && (!rain || IN_RAIN.includes(mate.pose)) && random() < 0.8) return { ...mate, id: doing! }
  if (onPier(...to)) return { ...FRIEND_WITH.pier!, pose: rain ? 'gaze' : ON_PIER[Math.floor(random() * ON_PIER.length)], stay: [5, 9], id: 'near' }
  const at = spotNear(to, [lara], random)
  if (rain) return { at, face: 'lara', pose: 'lookaround', stay: [5, 8], id: 'near' }
  const list = FRIEND_NEAR.filter((p) => p.pose !== last), { run, ...play } = list[Math.floor(random() * list.length)]
  // 走りまわる: LaRa のまわりをぐるっと。立てない所は飛ばす
  const from = random() * Math.PI * 2
  const via = run ? Array.from({ length: 5 }, (_, i): [number, number] => [to[0] + Math.sin(from + i * 1.3) * 1.7, to[1] + Math.cos(from + i * 1.3) * 1.7]).filter((p) => !outsideBlocked(...p) && !onPier(...p)) : undefined
  return { ...play, at, id: play.pose, via }
}

/** 外で現れる・帰っていく場所: LaRa からいちばん近い（でも、すぐそばではない）ヤシの木のかげ */
export function palmSpot(lara: [number, number]): [number, number] {
  const palms = PALMS.map(([x, z]): [number, number] => [x, z]).filter(([, z]) => z > 0)   // お店の裏の木は使わない
    .sort((a, b) => far(a, lara) - far(b, lara))
  const [px, pz] = palms.find((p) => far(p, lara) > 3) ?? palms[0]
  // 幹をはさんで、LaRa の反対側
  const d = far([px, pz], lara) || 1
  return nearestFree(px + ((px - lara[0]) / d) * 0.7, pz + ((pz - lara[1]) / d) * 0.7)
}

/** LaRa が帰るとき、ドアのそばで待つ場所（ドアの左・右） */
export const DOOR_WAIT: Record<'left' | 'right', [number, number]> = { left: [2.45, 7.45], right: [4.95, 7.55] }

/** いくつかの場所を順に通る道 */
export function friendPath(from: [number, number], stops: [number, number][]): [number, number][] {
  const out: [number, number][] = []
  let at = from
  for (const s of stops) { const p = findOutsidePath(at, s); out.push(...p); at = p[p.length - 1] ?? at }
  return out
}

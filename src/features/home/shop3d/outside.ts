import type { LaraPose, LaraProp } from './laraFigure'
import type { LifePart } from './shopLayout'

/**
 * お店のまわりの島（庭・テラス・花壇・浜辺・公園・原っぱ）の間取りと、LaRa が外で歩く道。
 * 座標はお店の中と同じ（x: 右、z: 手前＝正面の浜辺の方、y: 上。地面は y = 0）。お店の中と外はひとつながりで、
 * 玄関マット（shopLayout の door）からドアを出ると、そのまま庭に出る。
 * 外で歩く道は、地面を細かいマス目に区切って、建物・花壇・ヤシの木などを避ける最短の道を探す（A*）。
 * 絵（three.js のメッシュ）は shopScene.ts の buildOutside。ここは純粋なデータと計算だけなので、単体テストで確かめられる
 */

/** お店の建物の足元（床と土台）。壁の高さ wallH。正面（z1）と右（x1）は、中を見せるために壁を外してある */
export const ROOM = { x0: -3.4, x1: 4.6, z0: -2.8, z1: 5.5, wallH: 3.1 }
/** ドアの位置（正面の壁の右寄り。中の玄関マットの前） */
export const DOOR_X = 3.0
/** ドアを出たところ（外の道はここから始まり、ここへ帰ってくる） */
export const DOOR_SPOT: [number, number] = [DOOR_X, ROOM.z1 + 0.75]

/**
 * 島: 草地の端・砂浜の端（角の丸い長方形）。草地と砂浜の境目（正面）/ 波打ちぎわ（正面。ここから先は海）。
 * お店は島の左寄りにあって、右（東）へ公園と原っぱが広がる。奥（北）は森。原っぱには、自分で物を置ける（下の YARD）
 */
export const SAND_Z = 8.7
export const SHORE_Z = 11.4
export const GRASS = { x0: -12.5, x1: 39.5, z0: -10.8, z1: SAND_Z }
export const SAND = { x0: -14.4, x1: 41.4, z0: -12.6, z1: SHORE_Z + 0.4 }
/** 歩ける範囲（この外は波打ちぎわと海） */
export const FIELD = { x0: -11.4, x1: 38.4, z0: -9.4, z1: SHORE_Z - 0.4 }
/** 外を歩く LaRa を、カメラが追いかける範囲（島のふちまで行っても、画面が海ばかりにならないように） */
export const FOLLOW = { x0: -7.5, x1: FIELD.x1 - 2.9, z0: FIELD.z0 + 3.9, z1: 9.2 }

/** 外の郵便受け（ドアの左）・ドアの両脇の鉢植え・黒板の立て看板 */
export const MAILBOX: [number, number] = [1.9, ROOM.z1 + 0.55]
export const DOOR_POTS: [number, number][] = [[DOOR_X - 0.85, ROOM.z1 + 0.5], [DOOR_X + 0.85, ROOM.z1 + 0.5]]
export const SIGNBOARD: [number, number] = [4.4, ROOM.z1 + 1.2]
/**
 * 友だちの旗（お客さんのお店だけ。friendFlags.ts）が立つところ。先の 2 本は、ガチャと郵便受けの間（スマホで開いてすぐ見えるところ）、
 * あとは、ガチャの左。face: いつものカメラの方へ、すこし向ける
 */
export const FRIEND_FLAGS = { x: [1.22, 0.74, -1.35, -1.82, -2.29], z: ROOM.z1 + 0.4, face: 0.35 }
/** テラス（ウッドデッキ。お店の右どなり）と、テーブル・椅子 */
export const DECK = { x0: ROOM.x1 + 0.14, x1: 9.6, z0: -2.4, z1: 2.4, h: 0.1 }
export const TABLE: [number, number] = [7.2, -0.1]
export const CHAIR: [number, number] = [6.45, -0.1]
export const CHAIR2: [number, number] = [7.95, -0.1]
/** 椅子の座面の高さ（デッキの上） */
export const SEAT_TOP = DECK.h + 0.44
/**
 * テラスに増えていく家具（features/home/terrace.ts の順: ランタン → 鉢植え → ベンチ → 2 つ目のテーブル → ハンモック）の置き場所。
 * まだ届いていないうちも、LaRa はその場所をよけて歩く（届いた日に道が変わらないように。空いた床をよけても気づかれない）
 */
/** ランタン 2 つ（デッキの手前の左の角。x, z, 高さ） */
export const LANTERNS: [number, number, number][] = [[5.14, 2.08, 0.5], [5.52, 2.2, 0.34]]
/** 大きな鉢植え（デッキの奥の右の角） */
export const TERRACE_PLANT: [number, number] = [9.2, -1.95]
/** ベンチ（デッキの奥、ガーランドの下。x・z は真ん中、w は幅、d は奥行き、seat は座面の高さ＝デッキの上から） */
export const BENCH = { x: 8.0, z: -1.95, w: 1.7, d: 0.5, seat: 0.42 }
/** 2 つ目のテーブルと、丸い腰かけ 2 つ（デッキの手前の右） */
export const TABLE2: [number, number] = [8.6, 1.55]
export const STOOLS: [number, number][] = [[7.98, 1.55], [9.22, 1.55]]
/**
 * ハンモック（デッキの右どなりの草の上。柱と、右のヤシの木の間に吊るす）。
 * post: 柱の足元、span: 柱からヤシの木までの長さ（x の向き）、tie: 結ぶ高さ、sag: 布の真ん中が下がる深さ
 */
export const HAMMOCK = { post: [10.0, 1.6] as [number, number], span: 1.8, tie: 1.02, sag: 0.4 }
/** 届いた家具を見せるときに、LaRa が立つ場所（TERRACE_ITEMS の順。その家具のすぐそば） */
export const TERRACE_LOOK: [number, number][] = [[6.2, 1.5], [8.5, -0.95], [BENCH.x, BENCH.z + 0.68], [8.0, 0.62], [HAMMOCK.post[0] + HAMMOCK.span / 2, HAMMOCK.post[1] + 0.7]]
/** 花壇（お店の正面、飛び石の左どなり。育つのが楽しみな場所なので、スマホでお店の中を見ているときも全体が見える位置に） */
export const BED = { x0: -1.3, x1: 1.5, z0: 6.8, z1: 8.1, h: 0.28 }
/** ヤシの木（x, z, 高さ）。お店の裏のものは、壁の上から葉がのぞく */
export const PALMS: [number, number, number][] = [
  [-7.2, 9.6, 3.2], [10.8, 8.9, 3.4], [11.8, 1.6, 3.0], [-8.4, 6.4, 2.8], [-1.4, -5.2, 3.3], [3.4, -6.0, 3.8], [-6.2, -4.2, 3.4], [8.6, -5.9, 3.6],
  // 東の浜辺と原っぱ・奥の森（物を置く原っぱの手前には立てない: 置く画面で、マスが葉っぱに隠れる）
  [19.4, 9.3, 3.1], [24.0, 9.6, 3.4], [37.7, -2.4, 3.0], [27.6, -8.5, 3.5], [38.0, 8.7, 3.2], [15.2, -8.6, 3.3], [-9.6, -8.4, 3.2], [1.0, -9.2, 3.6],
]
/** ビーチパラソル / タオル / 岩（x, z, 半径） */
export const UMBRELLA: [number, number] = [6.6, 9.7]
export const TOWEL: [number, number] = [5.7, 10.15]
export const ROCKS: [number, number, number][] = [[-5.2, 10.7, 0.5], [10.85, 10.85, 0.42], [-0.9, 10.95, 0.3], [17.6, 10.85, 0.44], [26.4, 10.6, 0.5], [34.2, 10.8, 0.4]]

/**
 * 桟橋（砂浜のまんなかから海へのびる板の道。高さ h）。先っぽに置き竿があって、ここで釣りをする（features/home/fishing.ts）。
 * LaRa は桟橋の上も歩ける（海の上で歩けるのは、ここだけ）
 */
export const PIER = { x0: 0.65, x1: 1.75, z0: 10.9, z1: 14.9, h: 0.2 }
/**
 * 西の沖の、もうひとつの小島（features/home/isle.ts の「たからさがし」をするところ）。だ円の砂の島で、まわりは、ぎざぎざの岩（洗たく板みたいな、宮崎の海の岩）。
 * rx・rz は、砂のふちまで。LaRa が歩けるのは、ふちから ISLET_IN だけ内側
 */
export const ISLET = { x: -22.4, z: 5.4, rx: 4.7, rz: 4.4 }
const ISLET_IN = 0.55
/** 小島のだ円の上の、ふちからの近さ（0 = まん中・1 = ふち）。inset だけ小さくしただ円で */
const isletD = (x: number, z: number, inset = 0) => Math.hypot((x - ISLET.x) / (ISLET.rx - inset), (z - ISLET.z) / (ISLET.rz - inset))
export const onIslet = (x: number, z: number) => isletD(x, z) <= 1
/** 小島へわたる、木のたいこ橋（西の浜 x1 から、小島 x0 へ。z は橋のまん中、w は幅、arch は、まん中の高さ） */
export const BRIDGE = { x0: -18.7, x1: -13.1, z: 6.6, w: 1.1, h: 0.05, arch: 0.42 }
export const onBridge = (x: number, z: number) => x >= BRIDGE.x0 && x <= BRIDGE.x1 && Math.abs(z - BRIDGE.z) <= BRIDGE.w / 2
export const bridgeY = (x: number) => BRIDGE.h + BRIDGE.arch * Math.sin((Math.PI * (x - BRIDGE.x0)) / (BRIDGE.x1 - BRIDGE.x0))
/** 橋のたもと: 歩ける範囲から、橋の入口までの砂浜 */
const LANDING = { x0: BRIDGE.x1 - 0.1, x1: FIELD.x0, z0: BRIDGE.z - 1.3, z1: BRIDGE.z + 1.5 }
/** 小島にうまっている、こわれた船（まん中・向き・長さ・幅。へさきは左）・立て札・ヤシの木（x, z, 高さ） */
export const SHIP = { x: -21.9, z: 2.95, ry: 0.16, len: 3.5, w: 1.35, deck: 0.62 }
export const ISLET_SIGN: [number, number] = [-19.05, 5.35]
export const ISLET_PALMS: [number, number, number][] = [[-25.55, 3.9, 2.7], [-24.7, 2.35, 3.3], [-19.0, 3.05, 2.9]]
/** 宝がうまっている砂のところ（だ円）。船の手前の、ひらけた砂 */
export const DIG = { x: -22.4, z: 6.55, rx: 3.25, rz: 2.2 }
export const inDig = (x: number, z: number) => Math.hypot((x - DIG.x) / DIG.rx, (z - DIG.z) / DIG.rz) <= 1
/** ほるときに LaRa が立つところ: ほる場所の、すぐ右（島のふちに近ければ左）。場所の方を向く */
export function digStand(x: number, z: number): [number, number] {
  const right = nearestFree(x + 0.52, z - 0.04), left = nearestFree(x - 0.52, z - 0.04)
  return Math.hypot(right[0] - x, right[1] - z) <= Math.hypot(left[0] - x, left[1] - z) + 0.12 ? right : left
}

/** 置き竿の足元（桟橋の先の右の角）・うきが浮かぶ場所・釣りの間に LaRa が立って見ている場所 */
export const ROD_BASE: [number, number] = [PIER.x1 - 0.2, PIER.z1 - 0.22]
export const FLOAT_AT: [number, number] = [PIER.x1 + 0.05, PIER.z1 + 2.2]
export const PIER_WATCH: [number, number] = [PIER.x0 + 0.4, PIER.z1 - 1.15]
/** 桟橋の杭の場所（z。左右に 5 本ずつ。先っぽの 2 本は少し高い） */
export const PIER_POSTS = [0, 1, 2, 3, 4].map((i) => PIER.z0 + 0.5 + (i * (PIER.z1 - PIER.z0 - 0.6)) / 4)
/**
 * カタログで買える飾り（features/home/shells.ts の id）の置き場所。海のものは波打ちぎわの先、砂浜のものは LaRa がよけて歩く
 * （まだ買っていないうちも、よける。買った日に道が変わらないように）。桟橋のあかり（lights）は、桟橋の両わきの杭に沿って吊るす
 */
export const DECOR_AT = {
  ring: [PIER.x0 + 0.02, PIER_POSTS[0]],
  flag: [PIER.x1 - 0.02, PIER_POSTS[0]],
  castle: [-3.5, 10.5],
  deckchair: [-5.9, 9.75],
  campfire: [5.0, 9.05],
  buoy: [3.9, 15.6],
  boat: [2.85, 12.9],
  lighthouse: [-1.6, 15.2],
  // 来店ガチャ（features/home/gacha.ts）から出てくるもの: お店の前のはにわとしゃぼん玉・花壇のまわりのほたる・テラスの奥の柱の風りん
  haniwa: [5.35, 6.05],
  bubbles: [3.35, 8.95],
  fireflies: [(BED.x0 + BED.x1) / 2, (BED.z0 + BED.z1) / 2],
  furin: [DECK.x0 + 0.3, DECK.z0 + 0.2],
} as const satisfies Record<string, readonly [number, number]>
/** 風りんをつるす高さ（テラスの奥の柱。shopScene の buildOutside のガーランドと同じ柱） */
export const FURIN_Y = 1.86
/** かくれんぼの切りかぶと立て札（玄関のすぐ前。お店の中にいるときの画面にも、入るところ。押すと、かくれんぼが始まる。features/home/hide.ts） */
export const HIDE_STUMP: [number, number] = [2.85, 8.15]
/**
 * すなのお城を作るところ（決まりは features/home/castle.ts、絵は castlePieces.ts）: パラソルの右どなりの砂浜。横 5 × 奥行き 4 のます。
 * x・z: 台のまん中 / cell: ます 1 つの幅 / w・d: 台の幅と奥行き / bucket: バケツ / watch: 作っている間、LaRa が見ているところ（お城の奥）/
 * look: できあがりを見るところ（お城の左の手前）
 */
export const CASTLE = { x: 8.8, z: 9.75, cell: 0.4, w: 2.12, d: 1.72, bucket: [10.14, 10.33] as [number, number], watch: [8.12, 8.52] as [number, number], look: [7.4, 10.42] as [number, number] }
/**
 * 貝がらの音あそび（決まりは features/home/tunes.ts、絵は tunePieces.ts）: お城の右の、あいた砂浜。流木の台に、貝がらが 8 つ。
 * x・z: 台のまん中 / w・d: 台の幅と奥行き / watch: LaRa が立つところ（台の奥。こっちを向いて、おどる）/ mate: となりの子
 */
export const TUNES = { x: 14.35, z: 9.95, w: 2.76, d: 0.86, watch: [14.05, 8.95] as [number, number], mate: [15.3, 8.9] as [number, number] }
/**
 * たこあげ（決まりは features/home/kites.ts、絵は kitePieces.ts、とばす動きは kiteFlight.ts）: 東の浜辺の、2 本のヤシの木のあいだ。木の台に、たこがひとつ。
 * LaRa は台の左（watch）、友だちは右（mate）で、手前の空を見上げる。w・d は、足もとの広さ
 */
export const KITE = { x: 21.7, z: 9.5, w: 1.5, d: 1.1, watch: [20.45, 9.75] as [number, number], mate: [22.95, 9.7] as [number, number] }
/**
 * ころころコース（決まりは features/home/rolls.ts、玉の通り道は rollPath.ts、絵は rollPieces.ts）: 貝がらの台と、たこの台のあいだ。たて長の板が、いつものカメラの方（+z）を向いて立っている。
 * LaRa は板の左（watch）、友だちは右（mate）で見ている。w・d は、足もとの広さ
 */
export const ROLL = { x: 17.6, z: 9.25, w: 1.76, d: 0.7, watch: [16.35, 9.55] as [number, number], mate: [18.78, 9.75] as [number, number] }
/**
 * おようふくづくりの物干し（決まりは features/home/clothes.ts、絵は clothesLine.ts）: テラスの前の草地。ロープは横（x の向き）で、表は、いつものカメラの方（+z）。
 * x・z: ロープのまん中 / w: 柱の間 / h: ロープの高さ / behind: 台のうしろ（ここから上がる）/ seat: 遊びの間だけ出る台の上（x, 高さ, z。大きなふくの上から、顔が出る）/
 * front: ふくをきて、出てくるところ / look: ほしてあるふくを、ながめるところ / mate: となりの子 / basket: せんたくかご
 */
export const CLOTHES = {
  x: 6.5, z: 5.1, w: 2.5, h: 1.08, behind: [6.5, 4.1] as [number, number], seat: [6.5, 0.62, 4.7] as [number, number, number],
  front: [6.5, 5.95] as [number, number], look: [6.15, 6.05] as [number, number], mate: [8.35, 5.95] as [number, number], basket: [7.98, 5.34] as [number, number],
}
/**
 * 星のテント（決まりは features/home/stars.ts、絵は starPieces.ts）: テラスの奥の草地。口は、いつものカメラの方（+z）。
 * x・z: 口の下のまん中 / w: 口のよこ半分 / back: うしろの深さ / watch: 敷きものの手前 / seat・mate: LaRa と、となりの子のクッション（板の方を向いてすわる）
 */
export const STARTENT = { x: 11.2, z: -4.45, w: 1.95, back: 1.5, watch: [10.68, -2.42] as [number, number], seat: [10.68, -3.3] as [number, number], mate: [11.72, -3.3] as [number, number], cushion: 0.04 }
/**
 * ガチャの機械（features/home/gacha.ts）。お店の正面と花壇の間（スマホでも、お店の中を見ているときに見える）。
 * 正面（face）は、いつものカメラの方。watch: 回している間、LaRa が立って見ている場所（機械の左どなり）
 */
export const GACHA = { at: [0.3, 6.08] as [number, number], face: 0.5, watch: [-0.55, 6.22] as [number, number] }
/**
 * LaRa の木（features/home/tree.ts。みんなの来店で育つ）。お店の左どなりの草地。種のうちから、LaRa とお客さんはこのまわりをよけて歩く。
 * at・face: 木の足元と正面の向き。ほかは木から見た場所（x は右、z は正面）で、treeAt で島の場所にする:
 * branch: ブランコの枝の高さ（木がいちばん大きいとき）/ swing: ブランコ / swingSeat: 座る板の高さ / bench・benchW・benchSeat: 木のベンチ / sign: 名札 / basket: 実のかご
 */
export const TREE = {
  at: [-5.7, 6.9] as [number, number], face: 0.5, branch: 2.05, swing: [1.12, 0.02] as [number, number], swingSeat: 0.42,
  bench: [-1.2, 0.5] as [number, number], benchW: 1.15, benchSeat: 0.36, sign: [0.42, 0, 0.72] as [number, number, number], basket: [-0.38, 0, 0.72] as [number, number, number],
}
/** 木から見た場所 → 島の場所 */
export const treeAt = (x: number, z: number): [number, number] => {
  const c = Math.cos(TREE.face), s = Math.sin(TREE.face)
  return [TREE.at[0] + x * c + z * s, TREE.at[1] - x * s + z * c]
}
/** 育った木を見せるときに、LaRa が立つ場所（木の正面） */
export const TREE_LOOK = treeAt(1.2, 1.15)
/**
 * 公園（お店の右どなりの原っぱ。本物のお店にある、子どもの遊び場）。ブランコ・すべり台・砂場と、おうちの人が見ているベンチ。
 * 絵は parkPieces.ts、動き（ブランコのゆれ・すべり台をすべる）は shopScene.ts の stepPark・rideSlide
 */
export const PARK = { x0: 14.4, x1: 24.8, z0: -4.9, z1: 5.7 }
/** 公園のブランコ（2 つならび。柱は x の向きにならび、z の向きにゆれる）。x・z: まん中 / w: 柱の間 / h: 横木の高さ / seats: 座る板（まん中からの x）/ seat: 板の高さ */
export const PARK_SWING = { x: 16.7, z: -1.7, w: 2.9, h: 2.15, seats: [-0.62, 0.62] as [number, number], seat: 0.42 }
/** すべり台（はしごは奥、すべる向きは手前）。x: まん中 / ladder: はしごの足元 / top0・top1: 台の奥と手前 / end: すべり終わり（どれも z）/ h: 台の高さ / endH: すべり終わりの高さ / w: 幅 */
export const SLIDE = { x: 21.3, ladder: -3.05, top0: -2.75, top1: -1.95, end: 0.95, h: 1.2, endH: 0.2, w: 0.66 }
/**
 * すべり台で LaRa が通る場所（x, 足元の高さ, z）: はしごの足元 → 台の上に座る → すべり終わりに座る → 降りたところ → わきを通って、はしごへ戻る（lane）。
 * 座るときの高さは、椅子と同じく座面から 0.14 下
 */
export const SLIDE_AT = {
  foot: [SLIDE.x, 0, SLIDE.ladder - 0.5] as [number, number, number],
  top: [SLIDE.x, SLIDE.h - 0.14, (SLIDE.top0 + SLIDE.top1) / 2 + 0.12] as [number, number, number],
  end: [SLIDE.x, SLIDE.endH - 0.14, SLIDE.end - 0.2] as [number, number, number],
  off: [SLIDE.x, 0, SLIDE.end + 0.5] as [number, number, number],
  lane: [[SLIDE.x + 1.0, 0, SLIDE.end + 0.5], [SLIDE.x + 1.0, 0, SLIDE.ladder - 0.5]] as [number, number, number][],
}
/** 砂場（まわりは低い丸太。中も歩ける）と、中の砂の山・バケツ */
export const SANDBOX = { x0: 17.4, x1: 20.2, z0: 2.2, z1: 4.4 }
export const SAND_MOUND: [number, number] = [19.05, 3.4]
export const SAND_BUCKET: [number, number] = [19.75, 2.75]
/** 公園のベンチ（遊び場の方＝西を向く。x・z は真ん中、w は奥行き、d は幅）・あかり・丸い木（x, z, 大きさ）・入口の柱・さく */
export const PARK_BENCH = { x: 23.75, z: 2.4, w: 0.5, d: 1.6 }
export const PARK_LAMP: [number, number] = [23.8, 0.9]
export const PARK_TREES: [number, number, number][] = [[14.9, -4.1, 1.0], [24.4, -4.3, 1.15], [24.3, 5.3, 0.95], [24.9, -7.2, 1.0], [9.9, -8.3, 1.1]]
export const PARK_GATE: [number, number][] = [[14.5, 3.7], [14.5, 5.3]]
export const PARK_FENCE: { x0: number; x1: number; z0: number; z1: number }[] = [
  // 奥のさくは、まん中が空いている（おかの上の、見はらし台へ）
  { x0: 15.7, x1: 18.5, z0: -4.84, z1: -4.68 },
  { x0: 20.3, x1: 23.6, z0: -4.84, z1: -4.68 },
  { x0: 24.52, x1: 24.68, z0: -3.5, z1: 3.6 },
]
/** 原っぱと森のはずれの、丸い茂み（x, z, 半径）。LaRa はよけて歩く */
export const BUSHES: [number, number, number][] = [[6.4, -6.9, 0.7], [10.9, -6.9, 0.6], [13.0, -9.1, 0.7], [25.0, -9.1, 0.75], [37.9, 4.4, 0.65], [13.2, 0.2, 0.55], [37.8, -6.4, 0.6], [32.6, -9.2, 0.7], [7.0, -9.2, 0.65]]
/**
 * 原っぱの、物を置けるところ（決まりは features/home/yard.ts、絵は yardPieces.ts）。1 マス = 1。x0・z0 は左奥のかど、cols は右へ、rows は手前へ。
 * まわりは、何を置いても歩けるように空けてある（ヤシの木・茂み・さくは、この外）。sign: 立て札（タップすると、物を置く画面になる）
 */
export const YARD = { x0: 26, z0: -7, cols: 10, rows: 14 }
export const YARD_SIGN: [number, number] = [26.6, 7.75]
/**
 * はたけ（決まりは features/home/farm.ts、絵は farmPieces.ts）: テラスと公園の間、公園へ行く飛び石の手前。横 4 × 奥行き 2 のうね。
 * w・d: うね 1 つ分の幅と奥行き。watch: LaRa が水をやる・見ている所（畑の奥。海の方を向くと、顔が見える）。sign: 立て札
 */
export const FARM = { x0: 11.7, z0: 6.35, cols: 4, rows: 2, w: 0.74, d: 0.84, watch: [13.18, 5.85] as [number, number], sign: [11.92, 6.12] as [number, number] }
/** うねの番号の順（ふえる順）→ [列, 行]。はじめの 4 つは手前の 1 列、次は奥のまん中 2 つ、さいごに奥の両はし */
const FARM_ORDER: readonly [number, number][] = [[0, 1], [1, 1], [2, 1], [3, 1], [1, 0], [2, 0], [0, 0], [3, 0]]
/** うねの真ん中 */
export const bedAt = (bed: number): [number, number] => [FARM.x0 + (FARM_ORDER[bed][0] + 0.5) * FARM.w, FARM.z0 + (FARM_ORDER[bed][1] + 0.5) * FARM.d]
/** その点に、いちばん近いうね（畑の外なら -1） */
export function bedNear(x: number, z: number, open: number): number {
  const c = Math.floor((x - FARM.x0) / FARM.w), r = Math.floor((z - FARM.z0) / FARM.d)
  const i = FARM_ORDER.findIndex(([a, b]) => a === c && b === r)
  return i < open ? i : -1
}

/**
 * おか（公園の奥）。だ円の、なだらかな丘。手前（rs）は LaRa がのぼるのでゆるやか、奥（rn）は海側で少し急。
 * h: いちばん高いところ / flat: 上の平らなところ（まん中からふちまでを 1 としたときの割合）
 */
export const HILL = { x: 19.4, z: -8.2, rx: 4.6, rs: 3.6, rn: 2.6, h: 1.3, flat: 0.28 }
/** おかの高さ（おかの外は 0） */
export function hillY(x: number, z: number): number {
  const dx = (x - HILL.x) / HILL.rx, dz = (z - HILL.z) / (z > HILL.z ? HILL.rs : HILL.rn), d = Math.hypot(dx, dz)
  if (d >= 1) return 0
  const k = Math.min(1, (1 - d) / (1 - HILL.flat))
  return HILL.h * k * k * (3 - 2 * k)
}
/**
 * 見はらし台（おかの上の、木の台。決まりは features/home/scope.ts、絵は hillPieces.ts）。手前が入口で、奥と両わきに低いさく。
 * ぼうえんきょうは、奥の海を向く（ヤシの木も家もなくて、水平線まで見える）。
 * h: おかの上からの台の高さ / scope: ぼうえんきょうの足 / watch: LaRa が海をながめるところ / eye: ぼうえんきょうをのぞくカメラ（x, y, z。さくの、すぐ向こう）
 */
export const LOOKOUT = {
  x0: 18.4, x1: 20.4, z0: -8.85, z1: -7.4, h: 0.12,
  scope: [19.88, -8.4] as [number, number], watch: [19.08, -8.28] as [number, number], eye: [19.88, 2.7, -9.0] as [number, number, number],
}
/** 見はらし台の床の高さ */
export const LOOKOUT_TOP = HILL.h + LOOKOUT.h
const onLookout = (x: number, z: number) => x >= LOOKOUT.x0 && x <= LOOKOUT.x1 && z >= LOOKOUT.z0 && z <= LOOKOUT.z1

/** マスの真ん中（w: 物の大きさ。2 なら 2 × 2 マスの真ん中） */
export const yardAt = (c: number, r: number, w = 1): [number, number] => [YARD.x0 + c + w / 2, YARD.z0 + r + w / 2]
/** その点のマス。原っぱの外なら null */
export function yardCell(x: number, z: number): [number, number] | null {
  const c = Math.floor(x - YARD.x0), r = Math.floor(z - YARD.z0)
  return c >= 0 && r >= 0 && c < YARD.cols && r < YARD.rows ? [c, r] : null
}
/** デッキチェアの大きさ（幅・奥行き）と、寝ころぶ高さ */
export const DECKCHAIR = { w: 0.62, d: 1.2, seat: 0.3 }
/** 桟橋の上で歩ける範囲（ふちから落ちないよう、体の太さぶん内側） */
const PIER_WALK = { x0: PIER.x0 + 0.24, x1: PIER.x1 - 0.24, z1: PIER.z1 - 0.28 }

/** 歩けない場所（円 / 長方形）。LaRa の体の太さぶん広げて判定する */
type Obstacle = { kind: 'circle'; x: number; z: number; r: number } | { kind: 'rect'; x0: number; x1: number; z0: number; z1: number }
export const OBSTACLES: Obstacle[] = [
  { kind: 'rect', x0: BED.x0, x1: BED.x1, z0: BED.z0, z1: BED.z1 },
  { kind: 'circle', x: MAILBOX[0], z: MAILBOX[1], r: 0.18 },
  ...DOOR_POTS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.2 })),
  { kind: 'circle', x: SIGNBOARD[0], z: SIGNBOARD[1], r: 0.32 },
  { kind: 'circle', x: TABLE[0], z: TABLE[1], r: 0.45 },
  { kind: 'circle', x: CHAIR[0], z: CHAIR[1], r: 0.22 },
  { kind: 'circle', x: CHAIR2[0], z: CHAIR2[1], r: 0.22 },
  { kind: 'circle', x: UMBRELLA[0], z: UMBRELLA[1], r: 0.12 },
  // テラスに増えていく家具（届く前から、よけて歩く）
  { kind: 'circle', x: (LANTERNS[0][0] + LANTERNS[1][0]) / 2, z: (LANTERNS[0][1] + LANTERNS[1][1]) / 2, r: 0.28 },
  { kind: 'circle', x: TERRACE_PLANT[0], z: TERRACE_PLANT[1], r: 0.26 },
  { kind: 'rect', x0: BENCH.x - BENCH.w / 2, x1: BENCH.x + BENCH.w / 2, z0: BENCH.z - BENCH.d / 2, z1: BENCH.z + BENCH.d / 2 },
  { kind: 'circle', x: TABLE2[0], z: TABLE2[1], r: 0.36 },
  ...STOOLS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.2 })),
  { kind: 'rect', x0: HAMMOCK.post[0] - 0.1, x1: HAMMOCK.post[0] + HAMMOCK.span, z0: HAMMOCK.post[1] - 0.22, z1: HAMMOCK.post[1] + 0.22 },
  ...PALMS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.3 })),
  ...ROCKS.map(([x, z, r]) => ({ kind: 'circle' as const, x, z, r })),
  // 桟橋の先の置き竿
  { kind: 'circle', x: ROD_BASE[0], z: ROD_BASE[1], r: 0.06 },
  // カタログで買える砂浜の飾り（買う前から、よけて歩く）
  { kind: 'circle', x: DECOR_AT.castle[0], z: DECOR_AT.castle[1], r: 0.34 },
  { kind: 'rect', x0: DECOR_AT.deckchair[0] - DECKCHAIR.w / 2, x1: DECOR_AT.deckchair[0] + DECKCHAIR.w / 2, z0: DECOR_AT.deckchair[1] - DECKCHAIR.d / 2, z1: DECOR_AT.deckchair[1] + DECKCHAIR.d / 2 },
  { kind: 'circle', x: DECOR_AT.campfire[0], z: DECOR_AT.campfire[1], r: 0.3 },
  // 来店ガチャ: 機械と、出てくる飾り（はにわ・しゃぼん玉。もらう前から、よけて歩く）
  { kind: 'circle', x: GACHA.at[0], z: GACHA.at[1], r: 0.3 },
  { kind: 'circle', x: DECOR_AT.haniwa[0], z: DECOR_AT.haniwa[1], r: 0.18 },
  { kind: 'circle', x: DECOR_AT.bubbles[0], z: DECOR_AT.bubbles[1], r: 0.16 },
  // LaRa の木: 幹・ブランコ・ベンチ・名札・実のかご（まだ届いていないうちも、よけて歩く）
  { kind: 'circle', x: TREE.at[0], z: TREE.at[1], r: 0.46 },
  ...([[...TREE.swing, 0.34], [TREE.bench[0] - 0.3, TREE.bench[1], 0.26], [TREE.bench[0] + 0.3, TREE.bench[1], 0.26], [TREE.sign[0], TREE.sign[2], 0.16], [TREE.basket[0], TREE.basket[2], 0.2]] as const)
    .map(([x, z, r]) => { const [wx, wz] = treeAt(x, z); return { kind: 'circle' as const, x: wx, z: wz, r } }),
  // 公園: ブランコの柱の足（4 本）と座る板・すべり台・砂場のおもちゃ・ベンチ・あかり・丸い木・入口の柱・さく
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ kind: 'circle' as const, x: PARK_SWING.x + (sx * PARK_SWING.w) / 2, z: PARK_SWING.z + sz * 0.55, r: 0.1 }))),
  ...PARK_SWING.seats.map((dx) => ({ kind: 'circle' as const, x: PARK_SWING.x + dx, z: PARK_SWING.z, r: 0.34 })),
  { kind: 'rect', x0: SLIDE.x - SLIDE.w / 2 - 0.08, x1: SLIDE.x + SLIDE.w / 2 + 0.08, z0: SLIDE.ladder - 0.05, z1: SLIDE.end + 0.05 },
  { kind: 'circle', x: SAND_MOUND[0], z: SAND_MOUND[1], r: 0.3 },
  { kind: 'circle', x: SAND_BUCKET[0], z: SAND_BUCKET[1], r: 0.14 },
  { kind: 'rect', x0: PARK_BENCH.x - PARK_BENCH.w / 2, x1: PARK_BENCH.x + PARK_BENCH.w / 2, z0: PARK_BENCH.z - PARK_BENCH.d / 2, z1: PARK_BENCH.z + PARK_BENCH.d / 2 },
  { kind: 'circle', x: PARK_LAMP[0], z: PARK_LAMP[1], r: 0.12 },
  ...PARK_TREES.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.32 })),
  ...PARK_GATE.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.12 })),
  ...PARK_FENCE.map((f) => ({ kind: 'rect' as const, ...f })),
  ...BUSHES.map(([x, z, r]) => ({ kind: 'circle' as const, x, z, r: r * 0.8 })),
  // 原っぱの立て札
  { kind: 'circle', x: YARD_SIGN[0], z: YARD_SIGN[1], r: 0.14 },
  // かくれんぼの切りかぶ（右に立て札）
  { kind: 'circle', x: HIDE_STUMP[0], z: HIDE_STUMP[1], r: 0.34 }, { kind: 'circle', x: HIDE_STUMP[0] + 0.52, z: HIDE_STUMP[1] - 0.06, r: 0.14 },
  // すなのお城の台（まだ何も無くても、よけて歩く）と、バケツ
  { kind: 'rect', x0: CASTLE.x - CASTLE.w / 2, x1: CASTLE.x + CASTLE.w / 2, z0: CASTLE.z - CASTLE.d / 2, z1: CASTLE.z + CASTLE.d / 2 }, { kind: 'circle', x: CASTLE.bucket[0], z: CASTLE.bucket[1], r: 0.2 },
  // 音あそびの、流木の台
  { kind: 'rect', x0: TUNES.x - TUNES.w / 2, x1: TUNES.x + TUNES.w / 2, z0: TUNES.z - TUNES.d / 2, z1: TUNES.z + TUNES.d / 2 },
  { kind: 'rect', x0: KITE.x - KITE.w / 2, x1: KITE.x + KITE.w / 2, z0: KITE.z - KITE.d / 2, z1: KITE.z + KITE.d / 2 },
  { kind: 'rect', x0: ROLL.x - ROLL.w / 2, x1: ROLL.x + ROLL.w / 2, z0: ROLL.z - ROLL.d / 2, z1: ROLL.z + ROLL.d / 2 },
  // おようふくづくりの物干しと、せんたくかご
  { kind: 'rect', x0: CLOTHES.x - CLOTHES.w / 2 - 0.08, x1: CLOTHES.x + CLOTHES.w / 2 + 0.08, z0: CLOTHES.z - 0.1, z1: CLOTHES.z + 0.1 },
  { kind: 'circle', x: CLOTHES.basket[0], z: CLOTHES.basket[1], r: 0.24 },
  // 星のテント（うしろの方は細いので、2 つに分ける）
  { kind: 'rect', x0: STARTENT.x - STARTENT.w, x1: STARTENT.x + STARTENT.w, z0: STARTENT.z - 0.8, z1: STARTENT.z + 0.18 },
  { kind: 'rect', x0: STARTENT.x - 1.3, x1: STARTENT.x + 1.3, z0: STARTENT.z - STARTENT.back, z1: STARTENT.z - 0.8 },
  // 友だちの旗が立つところ（立っていない日も、よけて歩く）
  ...FRIEND_FLAGS.x.map((x) => ({ kind: 'circle' as const, x, z: FRIEND_FLAGS.z, r: 0.08 })),
  // はたけ（うねがふえる前から、全体をよけて歩く）と、その立て札
  { kind: 'rect', x0: FARM.x0, x1: FARM.x0 + FARM.cols * FARM.w, z0: FARM.z0, z1: FARM.z0 + FARM.rows * FARM.d },
  { kind: 'circle', x: FARM.sign[0], z: FARM.sign[1], r: 0.14 },
  // 見はらし台のさく（奥と両わき）と、ぼうえんきょう
  { kind: 'rect', x0: LOOKOUT.x0, x1: LOOKOUT.x1, z0: LOOKOUT.z0, z1: LOOKOUT.z0 + 0.06 },
  ...[LOOKOUT.x0, LOOKOUT.x1 - 0.06].map((x) => ({ kind: 'rect' as const, x0: x, x1: x + 0.06, z0: LOOKOUT.z0, z1: LOOKOUT.z1 })),
  { kind: 'circle', x: LOOKOUT.scope[0], z: LOOKOUT.scope[1], r: 0.16 },
  // 小島: 船（ななめなので、丸を 5 つならべて）・ヤシの木・立て札
  ...[-1.35, -0.7, 0, 0.7, 1.35].map((d) => ({ kind: 'circle' as const, x: SHIP.x + Math.cos(SHIP.ry) * d, z: SHIP.z - Math.sin(SHIP.ry) * d, r: 0.62 - Math.abs(d) * 0.12 })),
  ...ISLET_PALMS.map(([x, z]) => ({ kind: 'circle' as const, x, z, r: 0.26 })),
  { kind: 'circle', x: ISLET_SIGN[0], z: ISLET_SIGN[1], r: 0.14 },
]
/** 原っぱに置いてある、よけて歩く物（setYardBlocks） */
let yardBlocks: { x: number; z: number; h: number }[] = []
/** 置いた物の足元は、マスのふちからこれだけ内側（となりどうしの間を 1 マス空ければ、LaRa が通れる） */
const YARD_INSET = 0.14
/** 物のそばに立つときの、物の真ん中からの距離（w: 物の大きさ） */
export const yardStand = (w: number) => w / 2 - YARD_INSET + BODY + 0.06
/** 原っぱに置いてある、よけて歩く物を替える（c・r: 左奥のマス、w: 大きさ）。道のマス目は、次に使うときに作り直す */
export function setYardBlocks(list: readonly { c: number; r: number; w: number }[]) {
  yardBlocks = list.map(({ c, r, w }) => { const [x, z] = yardAt(c, r, w); return { x, z, h: w / 2 - YARD_INSET } })
  blockedGrid = null
}
/** LaRa の体の太さ（障害物からこれだけ離れて歩く） */
const BODY = 0.3

/** その点が桟橋の板の上か */
export const onPier = (x: number, z: number) => x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1
const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/**
 * 外の (x, z) にいる LaRa を追いかけるカメラが、見る場所。ふだんは FOLLOW の中で止まる。
 * 桟橋の上では海の方まで、橋をわたって小島へ行くときは小島まで、なめらかについていく
 */
export function followAt(x: number, z: number): [number, number] {
  const west = between((FIELD.x0 - x) / (FIELD.x0 - ISLET.x), 0, 1)
  return [
    west > 0 ? FOLLOW.x0 + (ISLET.x + 1 - FOLLOW.x0) * west : between(x, FOLLOW.x0, FOLLOW.x1),
    between(z, FOLLOW.z0, onPier(x, z) ? Math.max(FOLLOW.z1, z - 1.6) : FOLLOW.z1),
  ]
}
const onDeck = (x: number, z: number) => x >= DECK.x0 && x <= DECK.x1 && z >= DECK.z0 && z <= DECK.z1
/** その場所の地面の高さ（デッキと桟橋の上は少し高い。おかと、その上の見はらし台は、もっと高い） */
export const groundY = (x: number, z: number) => (onDeck(x, z) ? DECK.h : onPier(x, z) ? PIER.h : onBridge(x, z) ? bridgeY(x) : onLookout(x, z) ? LOOKOUT_TOP : hillY(x, z))
/** その場所は何の上か（足音） */
export const groundKind = (x: number, z: number): 'wood' | 'sand' | 'grass' => (onDeck(x, z) || onPier(x, z) || onBridge(x, z) || onLookout(x, z) ? 'wood' : z > SAND_Z || x < GRASS.x0 ? 'sand' : 'grass')

/** その点がお店の建物の足元か（外の地面のタップと区別するのに使う） */
export const inRoom = (x: number, z: number) => x > ROOM.x0 && x < ROOM.x1 && z > ROOM.z0 && z < ROOM.z1

/**
 * その点に LaRa が立てないか（範囲の外・海・障害物のそば）。
 * お店の建物と、その裏・左（壁の陰でカメラから見えない側）にも行かない。外で歩けるのは、正面の庭と浜辺、右のテラスのまわり
 */
export function outsideBlocked(x: number, z: number): boolean {
  // 波打ちぎわから先は海。桟橋の上と、橋をわたった小島だけは歩ける
  const pier = z > FIELD.z1 && z <= PIER_WALK.z1 && x >= PIER_WALK.x0 && x <= PIER_WALK.x1
  const west = x < FIELD.x0 && (isletD(x, z, ISLET_IN) <= 1 || (x >= LANDING.x0 && z >= LANDING.z0 && z <= LANDING.z1) || (x >= BRIDGE.x0 - 0.3 && x <= BRIDGE.x1 && Math.abs(z - BRIDGE.z) <= BRIDGE.w / 2 - 0.2))
  if (!pier && !west && (x < FIELD.x0 || x > FIELD.x1 || z < FIELD.z0 || z > FIELD.z1)) return true
  if (!west && x < ROOM.x1 + 0.14 + BODY && z < ROOM.z1 + 0.14 + BODY) return true
  for (const o of OBSTACLES) {
    if (o.kind === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + BODY) return true }
    else if (x > o.x0 - BODY && x < o.x1 + BODY && z > o.z0 - BODY && z < o.z1 + BODY) return true
  }
  for (const b of yardBlocks) if (Math.abs(x - b.x) < b.h + BODY && Math.abs(z - b.z) < b.h + BODY) return true
  return false
}

// ---------- マス目と A* ----------
const CELL = 0.25
/** 左のはし: 小島の西のふちまで（歩ける範囲の左はしから、マスの数だけきっちり左へ。マスの場所が、ずれないように） */
const GRID_X0 = FIELD.x0 - Math.ceil((FIELD.x0 - ISLET.x + ISLET.rx) / CELL) * CELL
const COLS = Math.ceil((FIELD.x1 - GRID_X0) / CELL) + 1
const ROWS = Math.ceil((PIER.z1 - FIELD.z0) / CELL) + 1   // 桟橋の先まで
const cx = (i: number) => GRID_X0 + (i % COLS) * CELL
const cz = (i: number) => FIELD.z0 + Math.floor(i / COLS) * CELL
const cellOf = (x: number, z: number) => {
  const c = Math.round((x - GRID_X0) / CELL), r = Math.round((z - FIELD.z0) / CELL)
  return Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))
}
/** マスごとに 0 = 歩ける / 1 = 立てない / 2 = 立てるけれど、ドアから歩いて行けない（原っぱで、さくなどにすっかり囲まれたところ） */
let blockedGrid: Uint8Array | null = null
const grid = () => {
  if (blockedGrid) return blockedGrid
  const g = new Uint8Array(COLS * ROWS)
  for (let i = 0; i < g.length; i++) g[i] = outsideBlocked(cx(i), cz(i)) ? 1 : 2
  // ドアの前から、となりのマスへ広げていく（斜めは両隣が通れるときだけなので、4 方向でたどれば同じ）
  const todo = [cellOf(...DOOR_SPOT)]
  g[todo[0]] = 0
  while (todo.length) {
    const u = todo.pop()!, c = u % COLS
    for (const v of [c > 0 ? u - 1 : -1, c < COLS - 1 ? u + 1 : -1, u - COLS, u + COLS]) if (v >= 0 && v < g.length && g[v] === 2) { g[v] = 0; todo.push(v) }
  }
  return (blockedGrid = g)
}
/**
 * その場所へ行くときに通るマス（行けなければ -1）。ふつうは、その場所のマス。物のすぐそばでは、立てる場所でも、そこのマスのまん中には立てないことがある
 * → そこへまっすぐ行ける、となりのマス
 */
function cellTo(x: number, z: number) {
  const g = grid(), own = cellOf(x, z)
  if (!g[own]) return own
  if (g[own] === 2) return -1
  let best = -1, bestD = Infinity
  for (const dr of [-COLS, 0, COLS]) for (const dc of [-1, 0, 1]) {
    const i = own + dr + dc
    if (i < 0 || i >= g.length || g[i]) continue
    const d = Math.hypot(cx(i) - x, cz(i) - z)
    if (d < bestD && d < CELL * 2 && clear([cx(i), cz(i)], [x, z])) { bestD = d; best = i }
  }
  return best
}
/** そこまで歩いて行けて、立てるか */
export const canStand = (x: number, z: number) => !outsideBlocked(x, z) && cellTo(x, z) >= 0

/** 立てない点（囲まれていて行けない点も）なら、いちばん近い立てる点へずらす */
export function nearestFree(x: number, z: number): [number, number] {
  if (canStand(x, z)) return [x, z]
  const g = grid()
  let best = -1, bestD = Infinity
  for (let i = 0; i < g.length; i++) {
    if (g[i]) continue
    const d = (cx(i) - x) ** 2 + (cz(i) - z) ** 2
    if (d < bestD) { bestD = d; best = i }
  }
  return [cx(best), cz(best)]
}

/** 2 点の間をまっすぐ歩けるか（細かく区切って、どこも障害物にかからないか） */
function clear(a: [number, number], b: [number, number]) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03)
  for (let k = 1; k < n; k++) if (outsideBlocked(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return false
  return true
}

/**
 * from から to までの道（曲がり角の点の並び。from は含まず、最後は to）。to に立てなければ近くの立てる点へ。
 * マス目の上で A*（8 方向）→ 見通せるところは曲がり角を省いて、まっすぐにする
 */
export function findOutsidePath(from: [number, number], to: [number, number]): [number, number][] {
  const goal = nearestFree(to[0], to[1])
  const start = canStand(from[0], from[1]) ? from : nearestFree(from[0], from[1])
  // 物の上や、囲まれたところにいたら、まず近くの立てる所へ出る
  const first: [number, number][] = start === from ? [] : [start]
  if (clear(start, goal)) return [...first, goal]
  const g = grid(), s = cellTo(start[0], start[1]), e = cellTo(goal[0], goal[1])
  const cost = new Float64Array(COLS * ROWS).fill(Infinity), prev = new Int32Array(COLS * ROWS).fill(-1), done = new Uint8Array(COLS * ROWS)
  const h = (i: number) => Math.hypot(cx(i) - cx(e), cz(i) - cz(e))
  // 小さな二分ヒープ（[f, セル]）
  const heap: [number, number][] = []
  const push = (f: number, i: number) => {
    heap.push([f, i]); let k = heap.length - 1
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p }
  }
  const pop = () => {
    const top = heap[0], last = heap.pop()!
    if (heap.length) {
      heap[0] = last; let k = 0
      for (;;) {
        const l = 2 * k + 1, r = l + 1; let m = k
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === k) break
        ;[heap[m], heap[k]] = [heap[k], heap[m]]; k = m
      }
    }
    return top
  }
  cost[s] = 0; push(h(s), s)
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
  while (heap.length) {
    const [, u] = pop()
    if (done[u]) continue
    done[u] = 1
    if (u === e) break
    const uc = u % COLS, ur = Math.floor(u / COLS)
    for (const [dc, dr] of steps) {
      const c = uc + dc, r = ur + dr
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue
      const v = r * COLS + c
      if (g[v] || done[v]) continue
      // 斜めは、角をかすめないように両隣も通れるときだけ
      if (dc && dr && (g[ur * COLS + c] || g[r * COLS + uc])) continue
      const nc = cost[u] + (dc && dr ? Math.SQRT2 : 1) * CELL
      if (nc < cost[v]) { cost[v] = nc; prev[v] = u; push(nc + h(v), v) }
    }
  }
  if (prev[e] < 0 && e !== s) return [goal]   // 行けないときは、まっすぐ（ほぼ起きない）
  const cells: number[] = []
  for (let i = e; i !== s && i >= 0; i = prev[i]) cells.unshift(i)
  const pts: [number, number][] = cells.map((i) => [cx(i), cz(i)])
  if (e === cellOf(goal[0], goal[1])) pts.pop()
  pts.push(goal)
  // 見通せるところは一気に進む（ひもを引っぱるように曲がり角を減らす）
  const out: [number, number][] = first
  let at = start, i = 0
  while (i < pts.length) {
    let j = pts.length - 1
    while (j > i && !clear(at, pts[j])) j--
    out.push(pts[j]); at = pts[j]; i = j + 1
  }
  return out
}

// ---------- 外ですること ----------
export type OutActivity = 'garden' | 'flowers' | 'shells' | 'sea' | 'terrace' | 'sunbathe' | 'dance' | 'stretch' | 'stroll' | 'bench' | 'hammock' | 'pier' | 'deckchair' | 'campfire' | 'gacha' | 'swing' | 'treebench'
  | 'parkswing' | 'slide' | 'sandbox' | 'farm' | 'lookout' | 'islet' | 'ship' | 'castle' | 'stars' | 'tunes' | 'kite' | 'roll' | 'laundry'
export interface OutSpot {
  id: OutActivity
  /** 立つ場所（座るときは座る前に立つ場所） */
  at: [number, number]
  /** 向き（rotation.y。0 = 正面の海の方、π = お店の方） */
  face: number
  pose: LaraPose; prop?: LaraProp; emote?: string
  stay: [number, number]
  /** 座る場所（x, 足元の高さ, z）。着いたら最後にここへ上がる */
  seat?: [number, number, number]
}
export const OUT_SPOTS: Record<OutActivity, OutSpot> = {
  // 花壇に水やり / しゃがんでお花に話しかける
  garden: { id: 'garden', at: [BED.x1 + 0.55, (BED.z0 + BED.z1) / 2], face: -Math.PI / 2, pose: 'water', prop: 'watering', emote: '♡', stay: [8, 12] },
  flowers: { id: 'flowers', at: [(BED.x0 + BED.x1) / 2, BED.z1 + 0.55], face: Math.PI, pose: 'crouch', emote: '♡', stay: [7, 10] },
  // 波打ちぎわで貝がら探し / 海を眺める
  shells: { id: 'shells', at: [0.4, SHORE_Z - 0.95], face: 0.3, pose: 'crouch', emote: '!', stay: [6, 9] },
  sea: { id: 'sea', at: [2.6, SHORE_Z - 0.55], face: 0, pose: 'gaze', emote: '♪', stay: [10, 15] },
  // テラスの椅子でコーヒー
  terrace: { id: 'terrace', at: [CHAIR[0] - 0.62, CHAIR[1]], face: Math.PI / 2, pose: 'rest', prop: 'cup', emote: '♡', stay: [16, 26], seat: [CHAIR[0], SEAT_TOP - 0.14, CHAIR[1]] },
  // タオルの上でごろごろ / 砂浜で踊る / 伸び / ふらふら散歩
  sunbathe: { id: 'sunbathe', at: [TOWEL[0], TOWEL[1]], face: Math.PI / 2, pose: 'lie', emote: '♪', stay: [10, 14] },
  dance: { id: 'dance', at: [-3.9, 9.6], face: 0, pose: 'dance', emote: '♪', stay: [8, 11] },
  stretch: { id: 'stretch', at: [1.4, 9.3], face: 0, pose: 'stretch', stay: [4, 6] },
  stroll: { id: 'stroll', at: [0, 0], face: 0, pose: 'lookaround', stay: [3, 6] },
  // テラスに届いた家具で: ベンチでウクレレ / ハンモックで昼寝（届くまでは、しない。OUT_NEEDS）
  bench: { id: 'bench', at: TERRACE_LOOK[2], face: 0, pose: 'strum', prop: 'ukulele', emote: '♪', stay: [14, 22], seat: [BENCH.x, DECK.h + BENCH.seat - 0.14, BENCH.z + 0.04] },
  // （寝ころぶと、体は足元から頭の方へ後ろに伸びる。布の真ん中に体が来るよう、足元はヤシの木の側へ寄せる）
  hammock: { id: 'hammock', at: TERRACE_LOOK[4], face: Math.PI / 2, pose: 'lie', emote: '♪', stay: [16, 26], seat: [HAMMOCK.post[0] + HAMMOCK.span / 2 + 0.45, HAMMOCK.tie - HAMMOCK.sag + 0.03, HAMMOCK.post[1]] },
  // 桟橋の先で、置き竿のうきを眺める（釣りの間は、ここでずっと見ている）
  pier: { id: 'pier', at: PIER_WATCH, face: 0, pose: 'gaze', emote: '♪', stay: [9, 14] },
  // カタログで買った飾りで（持っていて、置いてあるときだけ。OUT_DECOR）: デッキチェアで寝ころぶ / たき火にあたる
  deckchair: { id: 'deckchair', at: [DECOR_AT.deckchair[0] + DECKCHAIR.w / 2 + 0.42, DECOR_AT.deckchair[1] + 0.1], face: 0, pose: 'lie', emote: '♪', stay: [14, 22], seat: [DECOR_AT.deckchair[0], DECKCHAIR.seat, DECOR_AT.deckchair[1] + 0.42] },
  campfire: { id: 'campfire', at: [DECOR_AT.campfire[0] - 0.55, DECOR_AT.campfire[1] - 0.55], face: Math.PI / 4, pose: 'crouch', emote: '♡', stay: [10, 16] },
  // ガチャの機械のとなりで、何が出るか見ている（回している間だけ。自分からは来ない）
  gacha: { id: 'gacha', at: GACHA.watch, face: Math.PI / 2 - 0.35, pose: 'gaze', emote: '!', stay: [6, 9] },
  // LaRa の木に届いたもので（届くまでは、しない。OUT_TREE）: ブランコ（ゆれる動きは shopScene の stepTree）/ 木かげのベンチで本を読む
  swing: { id: 'swing', at: treeAt(TREE.swing[0], TREE.swing[1] + 0.72), face: TREE.face, pose: 'swing', emote: '♪', stay: [14, 22], seat: [treeAt(...TREE.swing)[0], TREE.swingSeat - 0.14, treeAt(...TREE.swing)[1]] },
  treebench: { id: 'treebench', at: treeAt(TREE.bench[0], TREE.bench[1] + 0.68), face: TREE.face, pose: 'read', prop: 'book', emote: '♪', stay: [14, 22], seat: [treeAt(...TREE.bench)[0], TREE.benchSeat - 0.14, treeAt(...TREE.bench)[1]] },
  // 公園: ブランコ（ゆれる動きは shopScene の stepPark）/ すべり台（はしごを上って、すべって、また上る。rideSlide）/ 砂場で砂の山を作る
  parkswing: { id: 'parkswing', at: [PARK_SWING.x + PARK_SWING.seats[0], PARK_SWING.z + 0.74], face: 0, pose: 'swing', emote: '♪', stay: [14, 22], seat: [PARK_SWING.x + PARK_SWING.seats[0], PARK_SWING.seat - 0.14, PARK_SWING.z] },
  slide: { id: 'slide', at: [SLIDE_AT.foot[0], SLIDE_AT.foot[2]], face: 0, pose: 'swing', emote: '♪', stay: [15, 21], seat: SLIDE_AT.top },
  sandbox: { id: 'sandbox', at: [SAND_MOUND[0] - 0.7, SAND_MOUND[1] - 0.6], face: Math.atan2(0.7, 0.6), pose: 'crouch', emote: '♡', stay: [9, 13] },
  // はたけに水をやる（何か植わっているときだけ。shopScene の pickOutside）。畑の画面の間は、ここで見ている
  farm: { id: 'farm', at: FARM.watch, face: 0, pose: 'water', prop: 'watering', emote: '♪', stay: [8, 12] },
  // おかの上の見はらし台で、奥の海をながめる
  lookout: { id: 'lookout', at: LOOKOUT.watch, face: Math.PI, pose: 'gaze', emote: '♪', stay: [10, 15] },
  // 小島で、砂をほって遊ぶ（本当の宝は、いっしょにさがすときだけ） / なおった船にのって、海をながめる（ぜんぶなおってから。shopScene の pickOutside）
  islet: { id: 'islet', at: [DIG.x + 1.5, DIG.z + 0.5], face: -Math.PI / 2, pose: 'dig', emote: '!', stay: [7, 11] },
  // すなのお城を、しゃがんでながめる（何か作ってあるときだけ。shopScene の pickOutside）
  castle: { id: 'castle', at: CASTLE.look, face: Math.atan2(CASTLE.x - CASTLE.look[0], CASTLE.z - CASTLE.look[1]), pose: 'crouch', emote: '♡', stay: [8, 12] },
  // 星のテントで、クッションにすわって、板の星をながめる
  stars: { id: 'stars', at: STARTENT.watch, face: Math.PI, pose: 'sit', emote: '☆', stay: [12, 18], seat: [STARTENT.seat[0], STARTENT.cushion, STARTENT.seat[1]] },
  // 貝がらをたたいて、いちばんあたらしい歌でおどる（何か作ってあるときだけ。歌は shopScene の stepTunes が鳴らす）
  tunes: { id: 'tunes', at: TUNES.watch, face: 0, pose: 'dance', emote: '♪', stay: [9, 12] },
  kite: { id: 'kite', at: KITE.watch, face: 0.1, pose: 'gaze', emote: '♪', stay: [8, 11] },
  // ころころコースに、玉をひとつころがして、ながめる（コースは、さいごに作ったもの。shopScene の stepRolls）
  roll: { id: 'roll', at: ROLL.watch, face: 0.62, pose: 'gaze', emote: '♪', stay: [13, 16] },
  // ほしてあるふくを、ながめる
  laundry: { id: 'laundry', at: CLOTHES.look, face: Math.PI - 0.25, pose: 'gaze', emote: '♡', stay: [7, 10] },
  ship: { id: 'ship', at: [SHIP.x + 0.35, SHIP.z + 1.18], face: 0.1, pose: 'gaze', emote: '♪', stay: [14, 20], seat: [SHIP.x + 0.35, SHIP.deck, SHIP.z + 0.02] },
}
/** テラスの家具がいくつ届いていると、できるようになるか（features/home/terrace.ts の数。書いていない行動は、はじめからできる） */
export const OUT_NEEDS: Partial<Record<OutActivity, number>> = { bench: 3, hammock: 5 }
/** LaRa の木がどこまで育っていると、できるようになるか（features/home/tree.ts の段。2 = 葉でベンチ・3 = 花でブランコ） */
export const OUT_TREE: Partial<Record<OutActivity, number>> = { treebench: 2, swing: 3 }
/** カタログの飾り（features/home/shells.ts の id）が島に置いてあると、できるようになること */
export const OUT_DECOR: Partial<Record<OutActivity, keyof typeof DECOR_AT>> = { deckchair: 'deckchair', campfire: 'campfire' }
/** 外にいるときの、時間帯ごとの選ばれやすさ（朝は花壇、夕方は海） */
export const OUT_PLAN: Record<LifePart, [OutActivity, number][]> = {
  morning: [['garden', 3], ['farm', 3], ['flowers', 2], ['stretch', 2], ['sea', 1], ['stroll', 1], ['swing', 1], ['parkswing', 1], ['slide', 1], ['lookout', 1], ['islet', 1], ['castle', 2], ['tunes', 1], ['kite', 1], ['roll', 1], ['laundry', 2], ['ship', 1]],
  day: [['sea', 2], ['shells', 2], ['terrace', 2], ['sunbathe', 1], ['dance', 1], ['garden', 1], ['farm', 2], ['flowers', 1], ['stroll', 2], ['hammock', 2], ['bench', 1], ['pier', 2], ['deckchair', 2], ['swing', 3], ['treebench', 2], ['parkswing', 2], ['slide', 3], ['sandbox', 2], ['lookout', 2], ['islet', 2], ['castle', 2], ['stars', 1], ['tunes', 2], ['kite', 2], ['roll', 2], ['laundry', 2], ['ship', 2]],
  evening: [['sea', 3], ['terrace', 2], ['shells', 1], ['stroll', 1], ['bench', 2], ['hammock', 1], ['pier', 2], ['deckchair', 1], ['campfire', 3], ['swing', 2], ['parkswing', 2], ['slide', 1], ['lookout', 2], ['islet', 1], ['castle', 2], ['stars', 2], ['tunes', 2], ['kite', 1], ['roll', 1], ['laundry', 1], ['ship', 2]],
  late: [['sea', 2], ['terrace', 1], ['stroll', 1], ['bench', 1], ['pier', 1], ['campfire', 2], ['parkswing', 1], ['stars', 3]],
  sleep: [['stroll', 1]],
}
/** 雨の日に外ですること（傘をさしたまま立っていられることだけ）: 海を眺める・ふらふら散歩・桟橋の先で海を見る */
export const OUT_PLAN_RAIN: [OutActivity, number][] = [['sea', 2], ['stroll', 3], ['pier', 1]]
/** 雪の日に外ですること: 眺める・散歩・うれしくて踊る */
export const OUT_PLAN_SNOW: [OutActivity, number][] = [['sea', 2], ['stroll', 3], ['dance', 2]]
/** ふらふら散歩の行き先の候補（庭・浜辺・テラスのまわり・公園・東の原っぱ・おかの上・奥の森のはずれ） */
export const STROLL_POINTS: [number, number][] = [
  [-4.9, 8.1], [-4.4, 9.2], [0.6, 9.9], [4.6, 7.9], [7.8, 7.4], [9.8, 4.6], [6.4, 3.8], [10.6, -0.8], [7.4, -4.2], [9.0, 8.1],
  [15.6, 7.6], [21.5, 7.9], [27.8, 8.0], [16.2, 10.1], [25.5, 10.2], [22.6, 4.9], [17.0, 0.9], [25.3, 1.2], [37.1, 1.4], [33.4, 8.6], [31.0, -7.9], [19.5, -7.2], [12.8, -6.6],
]

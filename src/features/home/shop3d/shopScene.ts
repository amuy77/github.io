import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { today, type DayPart } from '@/lib/dates'
import type { SoundEvent, Surface } from '@/features/home/sound/engine'
import { isSheetMoving } from '@/lib/sheetMotion'
import { BALL_R, buildBalanceBall, buildLaraFigure, type FigureKind, type LaraFigure, type LaraOutfit, type LaraPose, type LaraProp } from './laraFigure'

/** 音あそびの段: たたく → おどりをえらぶ → できあがり */
export type TunesStage = 'make' | 'dance' | 'done'
/** たこあげの段: たこを作る → とばす → できあがり（島ぜんたいを見ている） */
export type KitesStage = 'make' | 'fly' | 'done'
/** ころころコースの段: しかけをならべる → ころがす → できあがり */
export type RollsStage = 'make' | 'roll' | 'done'
/** お絵かきラテの段: のみものをえらぶ → かく → 「これ、な〜に？」 → できあがり */
export type LatteStage = 'drink' | 'draw' | 'ask' | 'done'
/** カメラが寄る遊び（いちどに 1 つ。endPlays） */
type PlayMode = 'fish' | 'sky' | 'gacha' | 'farm' | 'scope' | 'isle' | 'hide' | 'sweets' | 'castle' | 'stars' | 'tunes' | 'kites' | 'rolls' | 'latte' | 'clothes'
/** おようふくづくりの段: 形とぬのをえらぶ → 指でかく → LaRa がきる */
export type ClothesStage = 'pick' | 'draw' | 'wear'
export type Hotspot = 'clips' | 'recipes' | 'menu' | 'inbox' | 'add' | 'resident' | 'friend' | 'door' | 'garden' | 'treasure' | 'pier' | 'drift' | 'ball' | 'gacha' | 'tree' | 'yard' | 'farm' | 'flags' | 'scope' | 'isle' | 'hide' | 'sweets' | 'castle' | 'stars' | 'tunes' | 'kites' | 'rolls' | 'latte' | 'clothes'
/**
 * 桟橋のうきのようす（つりの進み具合。決めるのは画面の側 = features/home/useFishing.ts で、ここは絵を動かすだけ）:
 * rest: 竿を立てて、うきは竿の先にぶら下がっている / cast: うきが海へ飛んでいく / wait: ぷかぷか（魚の影が近くを泳ぐ）/
 * bite: 沈んだ（竿がしなる）/ catch: 竿が上がって、魚がはねる / miss: うきがぽこっと浮いて、影が逃げていく
 */
export type FishPhase = 'rest' | 'cast' | 'wait' | 'bite' | 'catch' | 'miss'
/** LaRa のいる場所（お店の中 / 外）と、出かける途中・帰る途中 */
export type ShopArea = 'inside' | 'outside' | 'going-out' | 'going-in'
/**
 * garden: 花壇の 12 マスの段階（育つ順。0 土だけ・1 芽・2 つぼみ / 若い葉・3 花 / 実。features/home/garden.ts）。渡さなければ、ぜんぶ咲いた花壇。
 * tree: LaRa の木の、みんなの来店の合計（features/home/tree.ts）。渡すまでは、木は出さない
 */
export interface ShopCounts { books: number; cards: number; leaves: number; chalk: number; inbox: number; decor?: number; garden?: number[]; terrace?: number; tree?: number; bouquets?: number }
export interface ShopSceneOptions {
  onTap: (h: Hotspot) => void
  /** 話しかけられている間に、LaRa 以外の所がタップされた（会話をしまって、そっちへ） */
  onAway?: () => void
  /** 指で LaRa をこすって、なでた（ひとなでに 1 回。asleep: 寝ている LaRa をなでた。起こさない） */
  onPet?: (asleep: boolean) => void
  /** LaRa がボールをこっちへけった（ボールをつつくと始まる。n: 続けて何回目か） */
  onBall?: (n: number) => void
  /** 浜辺に落ちていたものを拾った（byLara: LaRa が歩いていって拾った。false は、寝ている・話している などで、その場で拾ったとき） */
  onFind?: (byLara: boolean) => void
  onHover?: (h: Hotspot | null) => void
  /** 郵便受けの上に重ねる HTML バッジ（位置はシーンが毎フレーム更新） */
  badgeEl?: HTMLElement | null
  reducedMotion?: boolean
  /** LaRa に何か起きたとき（くしゃみ・つまずく・寝落ちから起きる・本を見つける・カモメ・流れ星・あくび）。吹き出しでひとこと言わせるのに使う */
  onSay?: (event: ResidentEvent) => void
  /** 遊びに来た友達（LuRu など）に何か起きたとき。吹き出しでセリフを言わせるのに使う */
  onFriend?: (event: FriendEvent) => void
  /** WebGL を取り上げられて戻ってこなかったとき（タイル版へ退避する） */
  onContextLost?: () => void
  /** ブランド素材（無ければ文字看板だけ） */
  assets?: { wordmark?: string; poster?: string }
  /** LaRa がお店の外へ出た・中へ戻った（出入りの途中も知らせる）。「おみせ」のボタンの表示に使う */
  onArea?: (a: ShopArea) => void
  /** 外の地面をタップして、LaRa をそこへ呼んだ（お店の中からなら、おでかけ） */
  onCall?: () => void
  /** 音のきっかけ（足音・家具のぽん・気持ちマーク・ウクレレ など）。鳴らすのは呼び出し側（sound/engine） */
  onSound?: (e: SoundEvent) => void
  /** 指で見まわして、いつもの向きから動いた（true）・戻った（false）。「向きを戻す」のボタンの表示に使う */
  onLook?: (turned: boolean) => void
  /**
   * 画面の下で、ボタンが乗っている高さ（px。3D を描いている枠の下のふちから）。「ぜんたい」で、島をその上に収める。
   * 夜空のボタンや「向きを戻す」で段がふえるので、決めるたびに聞く。分からなければ null（2 段ぶんにする）。段が変わったら refitAll()
   */
  lookBottom?: () => number | null
  /** あらしのあとに流れついたもの（setDrift）を押した: 拾う（貝がら・アルバム）のは呼び出し側 */
  onDrift?: (id: string) => void
  /** 畑の画面（setFarmOn）の間に、うねを押した。何をするか（まく・水をやる・とる）を決めるのは features/home/useFarm.ts */
  onFarm?: (bed: number) => void
  /** 小島の画面（setIsleOn）の間に、砂を押した（ほるかどうかを決めるのは features/home/useIsle.ts。ほるなら digAt） */
  onIsle?: (x: number, z: number) => void
  /** すなのお城づくり（setCastleOn）の間に、台のますを押した（奥の左 0 から、手前の右へ） */
  onCastle?: (cell: number) => void
  /** 星つなぎ: tap タップした（星か、何もないところ = null）/ hold 星をつかんだ / reach つかんだまま、次の星へ / up はなした */
  onStars?: (kind: 'tap' | 'hold' | 'reach' | 'up', star: number | null) => void
  /** 音あそび: 貝をたたいた（左から 0〜7。指をすべらせたときも、通った貝ごとに。late: いっぺんに通ったときの、鳴らす順のおくれ・秒） */
  onTunes?: (i: number, late: number) => void
  /** たこあげ: 空のものに会った（meet）・島ぜんたいが見えるところまで来た（top） */
  onKites?: (e: FlightEvent) => void
  /** ころころコース: 板の段をさわった（row）・玉をさわった（go）・ころがっている間に板をさわった（add）・受け皿に入った（goal）・ぜんぶとまった（end） */
  onRolls?: (e: RollsEvent) => void
  /** お絵かきラテ: ひとつかけた（stroke）・もうソースが無い（full） */
  onLatte?: (e: LatteEvent) => void
  /** おようふくづくり: ひとつかけた（stroke）・もうかけない（full）・LaRa がきて、出てきた（worn） */
  onClothes?: (e: ClothesEvent) => void
  /** digAt でたのんだ場所を、ほりおわった（LaRa がほった・来られないときは、すぐ） */
  onDug?: (x: number, z: number) => void
  /** かくれんぼ（setHideOn）の間に、かくれる場所・ヤシの木を押した（いたかどうかを決めるのは features/home/useHide.ts）/ さがしている子が、画面のどっちにいるか（変わったときだけ） */
  onHide?: (e: HideEvent) => void
  /** おかしづくり（setSweetsOn）の間に、おかしを押した（上から見た場所。sweets.ts の Top と同じ） */
  onSweet?: (u: number, v: number) => void
  /** ぼうえんきょうをのぞいている間: in カメラが着いた / どっちを見るとよいか（変わったときだけ） / near もう少し / found レンズのまん中に来た */
  onScope?: (sign: ScopeSign) => void
}
/** かくれんぼの出来事。spot: 物を押した / palm: ヤシの木（と、そのとなりの LuRu）を押した / none: 何も無いところ / side: さがしている子は、画面の左 -1・中 0・右 1 */
export type HideEvent = { kind: 'spot'; id: HideId } | { kind: 'palm'; i: number } | { kind: 'none' } | { kind: 'side'; side: -1 | 0 | 1 }
export type ResidentMood = 'idle' | 'worried'
/**
 * 友達の出来事。arrive: 来た / prank: LaRa を驚かせた（LaRa も驚く） / oops: 自分がころんだ / idle: 遊んでいる合間 / leave: 帰りはじめた / gone: いなくなった /
 * invite: 「外で遊ぼう」とさそった / follow: 出かける LaRa についていく / comeIn: LaRa について、お店に入ってきた
 */
export type FriendEvent = 'arrive' | 'prank' | 'oops' | 'idle' | 'leave' | 'gone' | 'invite' | 'follow' | 'comeIn'
/** 友達が歩く道の 1 点。node: お店の中の通り道の点 / to: ここを通ったら中・外が変わる / seat: 座面へ上がる（地面の高さに合わせない） */
interface FriendStep { p: THREE.Vector3; node?: string; to?: FriendArea; seat?: boolean }

// 海辺のカフェの色: 白っぽい木・明るいオーク・砂・コンクリート・ミント/海の青・コーラル・ロゴのオレンジ
const C = {
  wall: 0xf4efe6, plank: 0xe2d8c8, whiteWood: 0xf1ebe0, oak: 0xdcbf95, oakLine: 0xc4a47a, oakD: 0xb08d63, woodDD: 0x5e4636,
  sand: 0xe6d2a8, shell: 0xf6e7da, jute: 0xcdb48a, juteD: 0xb49a70, driftwood: 0xb7a58f, cord: 0xf3ecdf,
  concreteD: 0x8e8a83, chrome: 0x9a9a9a, ink: 0x1f1a16, white: 0xffffff, cream: 0xfff4dd, line: 0xdcd3c6,
  mint: 0x9fd4c7, sea: 0x4fa3b8, coral: 0xf08a6b, mustard: 0xe9b04f, brick: 0xc0573e, greenD: 0x244a40, terracotta: 0xc9774f,
  hibiscus: 0xf5754f, hibiscusB: 0xf5a54a, surf: 0xf7efe2, ukulele: 0xd39a5c, bread: 0xd9a86a, bean: 0x5b3a26, glassJar: 0xdfeef0,
  cushionA: 0xe8dcc6, cushionB: 0xf3e9d8, rattan: 0xcaa46a, rattanD: 0xa9834f,
  leaf: 0x4f8f5a, leafD: 0x2f6440, monstera: 0x5aa064, monsteraD: 0x3f8752, palm: 0x6aa25a, banana: 0x7cb65e, pothos: 0x8cc06a, succulent: 0x8fb9a0,
  cork: 0xd6b48c, chalk: 0x223a36,
  // お店の外: 草地・屋根・土・ぬれた砂・浅い海・ヤシの幹・岩
  grass: 0xa5cf7f, grassD: 0x8bbd68, roof: 0x6fb7b0, roofD: 0x579f98, soil: 0x7a5638, wetSand: 0xd8c08e, shallow: 0x84cbd2,
  trunk: 0xa88a62, rock: 0xaaa59c, tomato: 0xe2563e, stone: 0xd9d2c4,
}
/** 海の色（時間帯ごと）。夕方のオレンジの光や夜でも暗い緑に沈まないよう、海そのものを少し光らせる（glow） */
const SEA_LOOK: Record<DayPart, { sea: number; shallow: number; glow: number }> = {
  morning: { sea: 0x5fb0c0, shallow: 0x9bd6d8, glow: 0.12 },
  day: { sea: 0x4fa3b8, shallow: 0x84cbd2, glow: 0.1 },
  evening: { sea: 0x5a93b0, shallow: 0x8fc4cc, glow: 0.5 },
  night: { sea: 0x24506e, shallow: 0x2f6a86, glow: 0.55 },
}

/** 桟橋の置き竿: 長さと、傾き（0 がまっすぐ上。海の方へ倒すほど大きい）= 立てかけている / 釣っている / 引かれている / 上げた */
const ROD_LEN = 2.3
/** 夜空を見る間、LaRa を照らす明かりの強さ */
const SKY_FILL = 12
/** 夜空を見る間、LaRa をカメラからこれより近くでは見せない（m） */
const SKY_NEAR = 3.4
/** なでる: LaRa の上でこの長さ（px）こすったら、なでられた顔になる・ここで知らせる（onPet）・この長さごとに♡ */
const PET_START = 24, PET_TELL = 70, PET_MARK = 90
const ROD_TILT = { rest: 0.62, wait: 0.86, bite: 1.05, up: 0.1 }
/** 竿の先からぶら下がっているときの、糸の長さ */
const ROD_HANG = 0.9
/** うきが水に浮いているときの高さ */
const FLOAT_Y = -0.012
/** 裏へ回りきったときに、カメラの側から足す光の強さ（shopScene.updateCamera） */
const LOOK_FILL = 0.5
/** 夜の畑の画面で足す光（ちょうちんで照らすくらい。何が植わっているか、色が分かるように） */
const FARM_NIGHT = 1.5
/** すなのお城: 作るときと、できあがりを見るときの、見下ろす角・夜に足す光（あかりが光っているのも分かるように、畑よりひかえめ） */
const CASTLE_PITCH = 0.82, CASTLE_SHOW_PITCH = 1.16, CASTLE_NIGHT = 1.1
/** できあがりを見にきたときの向き: お城のほうへ、ななめに（顔が、カメラからも見える） */
const CASTLE_LOOK_FACE = 1.15
/** 星つなぎのカメラ（少し上を向いた板を、まっすぐ見る角）・夜の明るさ・星をおせる広さ（画面の点。指でなぞっているときは、もっと近づいたとき） */
/** できた星座を見るときは、少し上から（手前の LaRa の頭が、星座にかからないように） */
const STARS_SHOW_PITCH = 0.98
const STARS_PITCH = 1.15, STARS_NIGHT = 0.9, STAR_TAP = 36, STAR_REACH = 20
/** 音あそびのカメラ・夜の明るさ・貝をおせる広さと、指をすべらせて鳴らすときの広さ（画面の点） */
const TUNES_PITCH = 1.0, TUNES_NIGHT = 0.9, KAI_TAP = 44
/** たこあげ: たこの台を見る角・夜の明るさ（台・空から見た島） */
const KITES_PITCH = 1.24, KITES_NIGHT = 1, KITES_FAR_NIGHT = 1.5
/** ころころコース: 板を見る角（ほぼ正面）・夜の明るさ */
const ROLLS_PITCH = 1.36, ROLLS_NIGHT = 1, ROLLS_DAY = 0.7
/** ころころコースで、3D の世界から知らせること */
/** お絵かきラテで、3D の世界から知らせること */
export type LatteEvent = { kind: 'stroke' } | { kind: 'full' }
/** おようふくづくりで、3D の世界から知らせること */
export type ClothesEvent = { kind: 'stroke' } | { kind: 'full' } | { kind: 'worn' }
/** おようふくづくり: 大きなふくを、まっすぐ見る角・夜の明るさ・ふくがちぢむ／ロープをとびこえる 秒数と、とぶ高さ */
const CLOTHES_PITCH = 1.44, CLOTHES_NIGHT = 1, SHRINK_SEC = 0.6, LEAP_SEC = 0.8, LEAP = 0.95
/** 台の上で待つ / きたふくを見せる（となりの子は、どちらも「ほしてあるふくを見る」のところ） */
const CLOTHES_WAIT: OutSpot = { id: 'laundry', at: CLOTHES.behind, face: 0, pose: 'gaze', stay: [600, 600], seat: CLOTHES.seat }
const CLOTHES_SHOW: OutSpot = { id: 'laundry', at: CLOTHES.front, face: 0, pose: 'gaze', stay: [600, 600] }
/** お絵かきラテ: かくところ（ほぼ真上から）と、LaRa と話すところを見下ろす角・カップの場所・マシンのとなりの小さなカップの場所 */
const LATTE_PITCH = 0.62, LATTE_TALK_PITCH = 0.98, LATTE_AT = new THREE.Vector3(-0.25, 0.995, 0.37), MINI_AT: [number, number, number] = [-1.13, 0.995, 0.3]
export type RollsEvent = { kind: 'row'; i: number } | { kind: 'go' } | { kind: 'add' } | { kind: 'goal'; k: number } | { kind: 'end' }
/** 星と星の間の、だいたいの広さ（世界の中で） */
const STAR_STEP = new THREE.Vector3(0.36, 0, 0)
/** ぼうえんきょう: 夜に、遠くの物へ足す光の強さ・見つけたことになる近さ（レンズの半径を 1 とする）と、その秒数・指 1 px で動く角度の倍率 */
const SCOPE_NIGHT = 1.7, SCOPE_HIT = 0.42, SCOPE_HOLD = 0.55, SCOPE_DRAG = 1.3
export type ScopeSign = 'in' | 'left' | 'right' | 'up' | 'down' | 'near' | 'found'

type MatOpts = { rough?: number; metal?: number; flat?: boolean; alpha?: number; emissive?: number; ei?: number; double?: boolean }
type PlaceOpts = MatOpts & { ry?: number; rx?: number; rz?: number; seg?: number; sx?: number; sy?: number; sz?: number }

/** 時間帯ごとの光。bg は空の色（遠くの海は霧でこの色に溶ける。ShopHome の SKY_HAZE と同じ色） */
const MODES: Record<DayPart, { bg: number; hemi: [number, number, number]; sun: [number, number, [number, number, number]]; lamp: number; garland: number; exp: number }> = {
  morning: { bg: 0xf4e7d6, hemi: [0xffeedb, 0xd8bf96, 0.85], sun: [0xffddb0, 1.5, [5, 5, 4]], lamp: 0, garland: 0.1, exp: 1.0 },
  day: { bg: 0xdcefef, hemi: [0xeef6ff, 0xd8bf96, 0.95], sun: [0xffffff, 1.7, [4, 7, 3]], lamp: 0, garland: 0.05, exp: 1.02 },
  evening: { bg: 0xf0cdb0, hemi: [0xffc38f, 0x8b6b55, 0.7], sun: [0xff9e5e, 1.1, [6, 2.5, -1]], lamp: 1.6, garland: 1.3, exp: 1.0 },
  night: { bg: 0x1b2332, hemi: [0x3a4a6b, 0x1f1a16, 0.45], sun: [0x6c7bb5, 0.25, [-3, 6, 4]], lamp: 3.0, garland: 2.2, exp: 0.95 },
}

/** お店に映す天気（宮崎の本物の空）。fall は雨・雪の強さ 0..1（0 = 降っていない） */
export interface ShopWeather { sky: 'clear' | 'cloudy' | 'rain' | 'snow'; fall: number }
/** 天気ごとの光の変え方: sat = 空と海のあざやかさ、dim = 空の明るさ、sun = 日ざし、hemi = まわりの光、lamp = 昼でもつける灯りの強さ */
const WX: Record<ShopWeather['sky'], { sat: number; dim: number; sun: number; hemi: number; lamp: number }> = {
  clear: { sat: 1, dim: 1, sun: 1, hemi: 1, lamp: 0 },
  cloudy: { sat: 0.42, dim: 0.96, sun: 0.5, hemi: 1.03, lamp: 0 },
  rain: { sat: 0.26, dim: 0.88, sun: 0.4, hemi: 1.1, lamp: 1.1 },
  snow: { sat: 0.2, dim: 1, sun: 0.45, hemi: 1.08, lamp: 1 },
}
/** お店のバランスボールの、いつもの向き */
const BALL_REST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), BALL_FACE)
const toneHSL = { h: 0, s: 0, l: 0 }, toneColor = new THREE.Color()
/**
 * WebGL が描いている装置の名前（隠しているブラウザでは空か、決まり文句）。CPU 描画かどうかの見分けに使う。
 * まずふつうの名前を見て、ブラウザの名前しか返らないとき（Chrome・Safari）だけ、くわしい名前を聞く
 */
function glRendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  try {
    const plain = String(gl.getParameter(gl.RENDERER) ?? '')
    if (plain && !/^(webkit|mozilla)/i.test(plain)) return plain
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') : plain
  } catch { return '' }
}
/** 色を天気に合わせてくすませる（晴れはそのまま。くもり・雨・雪は灰色がかる） */
function weatherTone(hex: number, sky: ShopWeather['sky']): number {
  const w = WX[sky]
  if (w.sat === 1 && w.dim === 1) return hex
  toneColor.setHex(hex).getHSL(toneHSL, THREE.SRGBColorSpace)
  return toneColor.setHSL(toneHSL.h, toneHSL.s * w.sat, Math.min(1, toneHSL.l * w.dim), THREE.SRGBColorSpace).getHex()
}
/** 空の色（時間帯 × 天気）。遠くの海は霧でこの色に溶ける。画面の上のふちのかすみ（ShopHome）も同じ色を使う */
export function skyColor(part: DayPart, sky: ShopWeather['sky'] = 'clear'): number { return weatherTone(MODES[part].bg, sky) }
/** 雨・雪のつぶ: いちばん多いときの数、つぶを降らせる箱（カメラの見ているあたりを囲む。x は左右 ±11、z は奥 11・手前 9、高さ 8.5） */
const FALL_MAX = 1100
/** 傘をさしたままできる仕草（これ以外の場所にいるときに降り出したら、立てる場所へ移る） */
const RAIN_POSES: LaraPose[] = ['gaze', 'lookaround', 'stand']
const FALL_BOX = { w: 22, d: 20, h: 8.5, back: 11 }

/** 決定的な乱数（小物の配置が毎回同じになるように） */
/** 花壇の育ったマスは、この大きさから育つ */
const GROW_FROM = 0.45
/** 原っぱに物を置く画面: 見る向き（まっすぐ奥へ）と、いつもの見下ろす角（少し上から） */
const YARD_YAW = 0, YARD_PITCH = 0.62
/** おかしづくり: 作っているところ・ショーケースを見るところを見下ろす角と、カウンターの上の台の場所 */
const BAKE_PITCH = 0.9, CASE_PITCH = 1.12, BAKE_AT = new THREE.Vector3(-0.25, 0.995, 0.42)
/** 畑の画面の、いつもの見下ろす角（うねが 2 列とも見えて、奥の LaRa の顔も見えるくらい） */
const FARM_PITCH = 0.86
/** 畑の画面の間の LaRa: 水やりはせずに、畑を見ている（まいた・とれたで動く。farmAct） */
const FARM_WATCH: OutSpot = { ...OUT_SPOTS.farm, pose: 'gaze', prop: undefined }
/** 小島の画面の、いつもの見下ろす角（砂の上のあなが見えて、奥の船も、立って見えるくらい） */
const ISLE_PITCH = 0.84
/** 夜のかくれんぼの明るさ（さがすところが、見えるように） */
const HIDE_NIGHT = 0.9
type HideWho = { got: number; from?: THREE.Vector3 }
/** 小島の画面の間の LaRa: 砂の右で、どこをほるか待っている（橋からいちばん近いところ） */
const ISLE_WATCH: OutSpot = { ...OUT_SPOTS.islet, at: [DIG.x + DIG.rx - 0.35, DIG.z - 0.75], face: -0.9, pose: 'gaze', emote: '!', stay: [6, 9] }
/** ここから小島へ歩いてくる（遠くにいた LaRa を、カメラが行ったあとで、橋のたもとまで連れてくる） */
const ISLE_FROM: [number, number] = [BRIDGE.x1 + 0.5, BRIDGE.z]
/** 小島の画面での足の速さ（1 秒に進む長さ。いつもは 1.6）・ひとほりの秒数 */
const ISLE_RUN = 3.1, DIG_SEC = 1.05
/** 外で次にすることを決めるとき、原っぱに置いた物のところへ行く割合 */
const YARD_VISIT = 0.3
const inYard = (x: number, z: number) => x > YARD.x0 - 1 && x < YARD.x0 + YARD.cols + 1 && z > YARD.z0 - 1 && z < YARD.z0 + YARD.rows + 1
/** カタログで買った飾りを見せる: カメラが寄るのを待ってから現れる（wait 秒）。stay 秒たったら、いつもの眺めに戻る */
const DECOR_SHOW = { wait: 0.75, stay: 3.6 }
/** 少し行きすぎてから戻る動き（0 → 1。途中で 1.1 くらいまでふくらむ） */
const backOut = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2
function makeRand(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
}

import { HideSet } from './hidePieces'
import { HIDE_PALMS, HIDE_PITCH, HIDE_SPOTS, HIDE_X, SINK, camOf, type HidePalm, type HideSpot } from './hideSpots'
import type { HideHint, HideId } from '../hide'
import { SweetCase, SweetStand } from './sweetPieces'
import type { Draft, Sweet } from '../sweets'
import { CASTLE_TOP, SandCastle } from './castlePieces'
import { countOf, type Castle } from '../castle'
import { StarTent } from './starPieces'
import { ShellPiano } from './tunePieces'
import { KiteStand } from './kitePieces'
import { KiteFlight, type FlightEvent, type FreeBox } from './kiteFlight'
import { FIRST_KITE, encode, type Kite, type MeetId } from '../kites'
import { RollBoard } from './rollPieces'
import type { Course } from '../rolls'
import { FOAM_R, LatteCup, LatteMini } from './lattePieces'
import type { LattePad } from '../lattePad'
import { encode as latteCode, type DrinkId, type Latte } from '../latte'
import { ClothesLine } from './clothesLine'
import type { ClothesPad } from '../clothesPaint'
import { FIRST_CLOTHES, encode as clothesCode, type Clothes, type WhereId } from '../clothes'
import { REST, TONES, secOf, soundOf, tuneSeconds, type DanceId, type Tune } from '../tunes'
import { TUNE_LEAD } from '../sound/engine'
import { STARS, type Draw } from '../stars'
import { ROOM, CASTLE, STARTENT, TUNES, KITE, ROLL, CLOTHES, GRASS, SAND, SAND_Z, SHORE_Z, DOOR_X, DOOR_SPOT, DOOR_POTS, MAILBOX, SIGNBOARD, DECK, TABLE, CHAIR, CHAIR2, SEAT_TOP, BED, PALMS, UMBRELLA, TOWEL, ROCKS, LANTERNS, TERRACE_PLANT, BENCH, TABLE2, STOOLS, HAMMOCK, OUT_SPOTS, OUT_PLAN, OUT_PLAN_RAIN, OUT_PLAN_SNOW, OUT_NEEDS, OUT_DECOR, STROLL_POINTS, PIER, PIER_POSTS, DECOR_AT, DECKCHAIR, ROD_BASE, FLOAT_AT, PIER_WATCH, findOutsidePath, groundY, inRoom, nearestFree, onPier, GACHA, FURIN_Y, TREE, treeAt, OUT_TREE, PARK_SWING, SLIDE_AT, SANDBOX, BUSHES, YARD, canStand, setYardBlocks, yardAt, yardCell, yardStand, FARM, bedAt, bedNear, HILL, LOOKOUT, LOOKOUT_TOP, groundKind, hillY, DIG, digStand, BRIDGE, SHIP, onIslet, followAt, type OutActivity, type OutSpot } from './outside'
import { YardField, turnAngle } from './yardPieces'
import { YARD_SPECS, type YardPiece } from '../yard'
import { FarmField, type FarmLook } from './farmPieces'
import { hillGround, hillSteps, lookoutDeck, telescope } from './hillPieces'
import { ScopeField } from './scopePieces'
import { Islet, type DigMark } from './islePieces'
import { SHIP_PARTS, type RelicId } from '../isle'
import { LENS_DEG, lensView, scopeLens } from './scopeLens'
import { SCOPE_RANGE, SCOPE_START, type ThingId } from '../scope'
import { FriendFlags, type FriendFlag } from './friendFlags'
import { DOOR_WAIT, FRIEND_DOOR, FRIEND_PLAY, FRIEND_WITH, friendPath, palmSpot, pickOutPlay, spotNear, type FriendArea, type FriendFace, type FriendPlay } from './friendPlay'
import { isSoftwareRenderer, MAX_FRAME_DT, renderPixelRatio } from './renderBudget'
import { ISLAND_BOX, LOOK, LOOK_HOME, ROOM_PIVOT, WALLS_ALL, WALLS_HOME, WALL_NAMES, allYaw, clampPitch, clampTarget, panTarget, clampZoom, farPitch, lookTurned, pitchPerPx, shopHides, turnAbout, twistStep, wallsCrossed, wallsFor, wrapAngle, yawPerPx, type Look, type WallName, type Walls } from './lookAround'
import { GARDEN_FULL, GARDEN_PLOTS, gardenPlotAt } from '@/features/home/garden'
import { seasonOf, treeLookOf } from '@/features/home/fourSeasons'
import { flowerColor, seasonFlower, seasonVeg, wildColors } from './seasonPieces'
import { BOUQUET_AT, buildBouquet } from './bouquetPieces'
import { BOUQUET_SPOTS, bouquetAt, bouquetSpot } from '@/features/home/bouquets'
import { lifePart, NODES, SPOTS, SEATED_POSES, WANDER, PLAN, FURN_ACTIVITIES, shortestPath, pathLength, BALL_X, BALL_Z, BALL_FACE, type FurnActivity, type ResidentActivity, type ResidentEvent, type LifePart, type Spot } from './shopLayout'
import { AT_FOOT, AT_YOU, ballAt, HOME_SPEED, HOP_SEC, hopAt, inTheWay, KICK_AT, KICK_SEC, LEGS, ROLL_SEC, rollAt, WAIT_SEC } from './ballPlay'
import { FLOOR_SLOTS, FURN_USE, SLOTS, type FloorSlot, type RoomSlot, type RoomState } from '@/features/home/room'
import { songSeconds } from '../sound/songs'
import { buildLaraTree, shapeTree, swingLength, treeSize, type LaraTree } from './treePieces'
import { buildPark, type Park } from './parkPieces'
import { treeLevel, treeProgress } from '../tree'
import { buildGachaDecor, buildGachaMachine, stepGachaDecor, stepGachaMachine, type GachaDecor, type GachaMachine } from './gachaPieces'
import { SKIN_SPAN, buildRoomPieces, crescentShape, roomTexture, type RoomKit, type RoomLive } from './roomPieces'
import { SkyFx, skyView, skyViewAt, type SkyFigure, type SkyView } from './skyFx'
import { buildDrift, buildEventDecor } from './eventPieces'
import type { DayEventId, SkyShow } from '../events'
import { panelAtSide, sidePanelPx } from '../sidePanel'
// 住人の行動・通り道・時間割は shopLayout.ts。セリフ側（laraVoice）はここから型を取るので再エクスポート
export type { ResidentActivity, ResidentEvent, LifePart }
export { lifePart }



/**
 * LaRa のお店ジオラマ。vanilla three.js で組み、React からは
 * setCounts / setMode / setResident を呼ぶだけ。
 */
export class ShopScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400)   // 奥行きは、島ぜんたいを見るところまで
  private target = new THREE.Vector3(0.1, 1.0, -0.3)
  private yaw = 0.62
  /** 基本の向き。縦長の画面では少し正面寄りにして、左右の窓や棚まで収める */
  private yawBase = 0.62
  private pitch = 1.02
  /** 画面に合わせるときの部屋の箱（土台 6.8 × 5.6、壁の高さ 3.1。窓の外や飾りは数えない） */
  private readonly roomBox = new THREE.Box3(new THREE.Vector3(-3.4, -0.36, -2.8), new THREE.Vector3(4.6, 3.2, 5.5))
  private radius = 12
  private mats = new Map<string, THREE.Material>()
  private hotspots: THREE.Group[] = []
  private steam: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] = []
  private books: THREE.Mesh[] = []
  private cards: THREE.Group[] = []
  private leaves: THREE.Object3D[] = []
  private chalkLines: THREE.Mesh[] = []
  private badgeAnchor = new THREE.Object3D()
  private hemi: THREE.HemisphereLight
  private sun: THREE.DirectionalLight
  private lampLight: THREE.PointLight
  /** 裏へ回ったとき用の光: カメラの側から当てる（いつもの向きでは 0、回すほど強く）。裏から見ても、壁の内側や家具の裏が暗く沈まない */
  private lookFill = new THREE.DirectionalLight(0xfff1dc, 0)
  /** 窓から見える海（時間帯で描き変える） */
  private seaCanvas = document.createElement('canvas')
  private seaTex = new THREE.CanvasTexture(this.seaCanvas)
  /** 電球のガーランドとペンダントの電球（夕方・夜に灯る） */
  private festoonMat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffc977, emissiveIntensity: 0, roughness: 0.4 })
  private pendantMat = new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffd98a, emissiveIntensity: 0, roughness: 0.4 })
  private counts: ShopCounts = { books: 0, cards: 0, leaves: 0, chalk: 0, inbox: 0 }
  private needsRender = true
  private raf = 0
  private clock = new THREE.Clock()
  /** ぽんとはねる物。grow = 花壇の育ったマス（小さいところから、少し行きすぎて戻る） */
  /** ぽんと弾むもの。grow: 足元から大きくなる。pop: 待っている間（t < 0）は見せずに、現れるときにきらっと音がする */
  private bounces: { g: THREE.Object3D; t: number; grow?: boolean; pop?: boolean }[] = []
  private hovered: THREE.Group | null = null
  private pressed: THREE.Group | null = null
  private dragging = false
  private moved = 0
  private lastX = 0
  private lastY = 0
  /** 指を置いた場所（タップか、なぞったかを見分ける） */
  private downX = 0
  private downY = 0
  /** 画面に触れている指（2 本になったら、つまんで寄る / 引く・ずらす） */
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch: { dist: number; x: number; y: number; a: number } | null = null
  /** 2 本の指のひねり（回しはじめるまでの覚え書き。lookAround の twistStep） */
  private twist = { sum: 0, on: false }
  /** つまんでいる間の寄り具合（範囲に収める前の値）。行きすぎた分を覚えておいて、端でつまみ直したときにずれないようにする */
  private pinchZoom = 1
  /**
   * 指で見まわした分（lookAround.ts）: 見下ろす角のずれ・寄り具合・見ている場所のずれ。
   * 回した角は yaw そのもの（いつもの向きは yawBase）。カメラの行き先を決めるときに足す（stepCamera）
   */
  private look: Look = { ...LOOK_HOME }
  /** 「向きを戻す」で、いつもの向きへ戻している途中 */
  private lookBack = false
  private lookWasTurned = false
  /** 最後に指で向きを変えた時刻（LaRa がこっちを向き直すのは、少ししてから: なぞっている間は横顔も後ろ姿も見られる） */
  private lookMovedAt = -9
  /** LaRa が「カメラのほう」を向くときの向き（yaw を少し遅れて追いかける） */
  private faceYaw = 0.62
  private ray = new THREE.Raycaster()
  private ndc = new THREE.Vector2()
  private tmp = new THREE.Vector3()
  private resident: THREE.Group | null = null
  private figure: LaraFigure | null = null
  private residentTarget = new THREE.Vector3()
  private residentPath: THREE.Vector3[] = []
  private residentState: ResidentActivity = 'counter'
  /** residentPath と並ぶ通り道の点の名前 / 最後に着いた点 */
  private residentNodes: string[] = []
  private residentAt = 'counter'
  /** 今の行動の場所に着いた時刻（-1 = まだ歩いている）と、次の行動・次の短い仕草の時刻 */
  private arrivedAt = -1
  private nextSwitch = 0
  private nextGesture = 0
  private gesture: { pose: LaraPose; until: number } | null = null
  private react: { pose?: LaraPose; waving?: boolean; until: number } | null = null
  private listening = false
  /** 遊びに来ている友達（1 人まで）。phase: enter（LaRa のそばへ）→ prank → play → leave */
  private friend: {
    kind: FigureKind; group: THREE.Group; fig: LaraFigure
    phase: 'enter' | 'prank' | 'play' | 'leave'
    /** お店の中にいるか、外にいるか。at は、中にいるときの通り道の点 */
    area: FriendArea; path: FriendStep[]; at: string
    /** 着いてからの仕草・持ちもの・次へ移る時刻 */
    pose: LaraPose | null; prop: LaraProp; face: FriendFace; until: number
    /** 帰る時刻・出入りの大きさ（0→1 で現れ、1→0 で消える）・まばたき */
    leaveAt: number; scale: number; blinkAt: number; blinkUntil: number; react: { pose: LaraPose; until: number } | null
    /** 遊びで向かっている先（着いたらこの仕草）と、直前にしたこと */
    play: Pick<FriendPlay, 'pose' | 'stay' | 'prop' | 'oops'> | null; last: string | null
    /** ドアを通って、LaRa のいる方へ行くところか・LaRa が帰るのをドアのそばで待っているか */
    crossing: boolean; waiting: boolean
    /** LaRa が出かけはじめたのに気づいた時刻（-1 = 出かけていない）。友達が外へ出るまで、壁と屋根をかぶせるのを待つ */
    outAt: number
    /** 「外で遊ぼう」とさそったか（来るたび 1 回）と、その返事のあとに出かける時刻 */
    invited: boolean; goAt: number; plays: number
    /** 前に見たときの、外での LaRa の行き先（変わったら、ついていく） */
    laraDest: [number, number] | null
  } | null = null
  /** 寝返り（頭を傾ける向き）と次の寝返りの時刻 */
  private sleepSide = 1
  private nextTurn = 0
  /** 着いてから仕草を切り替えた後か（本棚で本を見つけた など） */
  private phase2 = false
  /** 曲がり角で立ち止まってきょろきょろする時刻まで / 今の道のりはスキップで歩くか */
  private pauseUntil = 0
  private skip = false
  /** 今向かっている（着いた）通り道の点。ふらふら散歩は行き先がその都度変わるので SPOTS とは別に持つ */
  private targetNode = 'counter'
  /** ベンチに立てかけてあるウクレレ（弾いている間は隠す） */
  private ukeDecor: THREE.Object3D | null = null
  private ballDecor: THREE.Group | null = null
  /**
   * 遊んでいるボール（ballPlay.ts）。hop: 置き場所でぽよん / come: LaRa の足もとへ / foot: LaRa がけるのを待つ / go: 手前へ / you: 手前で、つつかれるのを待つ /
   * back: 置き場所へ。t: その段階に入ってからの秒数・s: 道のり・from: ころがり始めた道のり・play: LaRa が相手をしに来る・kick: けりはじめてからの秒数（まだなら −1）。
   * rally: 続けて何回けったか
   */
  private ballMove: { phase: 'hop' | 'come' | 'foot' | 'go' | 'you' | 'back'; t: number; s: number; from: number; play: boolean; kick: number } | null = null
  private rally = 0
  /** 改装の飾り（記録・ネタ・レシピの累計で 1 つずつ増える。減らない） */
  private decorTiers: THREE.Object3D[] = []
  /** 花壇の 12 マス（育つ順）。マスごとに 芽・つぼみ / 若い葉・花 / 実 の絵を持っていて、今の段階のものだけ見せる */
  private gardenPlots: { plot: THREE.Group; stages: THREE.Group[]; stage: number }[] = []
  /** この絵を作ってから、ぽんと育ったマスの数（テスト用） */
  private gardenGrew = 0
  /** テラスに増えていく家具（届く順）。terraceShown = 今見せている数、terraceSet = いちど数を受け取ったか（はじめの 1 回は、ぽんと出さずに置く） */
  private terracePieces: THREE.Group[] = []
  private terraceShown = 0
  private terraceSet = false
  /** 花束の花びん（BOUQUET_SPOTS の順）。n = いま飾ってある花束が何こめか（0 = まだ無い）。bouquetSet = いちど数を受け取ったか */
  private bouquets: { g: THREE.Group; n: number }[] = []
  private bouquetSet = false
  /** カタログで買える飾り（features/home/shells.ts の id → まとまり）。decorOn = いま島に置いてあるもの、decorSet = いちど受け取ったか（はじめの 1 回は、ぽんと出さずに置く） */
  private decorPieces = new Map<string, THREE.Group>()
  private decorOn = new Set<string>()
  private decorSet = false
  /** 動く飾り: ブイ・ボート・旗の布・たき火の炎と足元の明かり・灯台の光 */
  private decorLive: { buoy: THREE.Group; boat: THREE.Group; cloth: THREE.Group; fire: THREE.Group; glow: THREE.Mesh; beam: THREE.Group } | null = null
  /**
   * 模様替え（features/home/room.ts）: 置くもの（id → まとまり。roomPieces.ts）と、いまの置き方。roomSet = いちど受け取ったか（はじめの 1 回は、ぽんと出さずに置く）。
   * roomSkins = かべ紙・ゆか・ラグの柄を貼る面（いつものときは見えない）、roomTex = 作った柄（id → 布）
   */
  private furnPieces = new Map<string, THREE.Group>()
  private roomLive: RoomLive | null = null
  private roomLook: RoomState = { wall: null, floor: null, rug: null, spots: {} }
  private roomSet = false
  private roomSkins: { wall: THREE.Mesh[]; floor: THREE.Mesh[]; rug: THREE.Mesh[] } = { wall: [], floor: [], rug: [] }
  private roomTex = new Map<string, THREE.CanvasTexture>()
  /** 置いた家具のうち、LaRa が使うもの（行動 → 置き場所）と、いま使っている・向かっている家具 */
  private furnAt = new Map<FurnActivity, FloorSlot>()
  private furnUse: { slot: FloorSlot; look: boolean; seat?: number } | null = null
  /** 模様替えの間（置き場所のしるしを出す。LaRa が外にいても、お店の中を見せる）と、買ったものを見せに少しの間だけ中を見せる時刻 */
  private roomEdit = false
  /** 原っぱに置いた物（yardPieces.ts）と、いまの並び */
  private yard: YardField | null = null
  private yardList: YardPiece[] = []
  private yardSet = false
  /** 物を置く画面の間（押したマスを知らせる先）と、その間に最後に置いた・動かした物 */
  private yardEdit: ((c: number, r: number) => void) | null = null
  private yardLast: YardPiece | null = null
  private yardCam = { target: new THREE.Vector3(), radius: 20 }
  private roomPeekUntil = -1
  private slotMarks: THREE.Group | null = null
  /** 釣りのうきの姿（'plain' = いつもの赤と白。ほかは shells.ts のうきの id） */
  private floatLooks = new Map<string, THREE.Object3D>()
  private floatId = 'plain'
  private hammockCloth: THREE.Group | null = null
  /** 季節の飾り（今の月のもの） */
  private season: string | null = null
  /** 郵便受けで知らせ終わった未読の数（これより増えたら郵便受けへ行く） */
  private mailSeen = 0
  /** さそわれて遊んでいる間は、もう届いている郵便はあとで（さそったときの数。遊びおわったら 0 に戻す） */
  private mailHeld = 0
  /** LaRa の上に置いた指の動き（なでる）。d: こすった長さ・mark: 次に♡を出す長さ・told: もう知らせたか */
  private pet: { d: number; mark: number; told: boolean } | null = null
  /** この時刻まで、なでられて気持ちよさそうにしている */
  private pettedUntil = -1
  /** この時刻まで、（立っているなら）こっちを向いている */
  private turnedUntil = -1
  /** かけよってきて、着いたら手をふる（アプリを開いたとき） */
  private welcoming = false
  /** かけよってきて、この時刻まで手をふっている */
  private wavingUntil = -1
  /** 次の「ふらふら」の行き先（決めておくとき） */
  private wanderTo: string | null = null
  /** 確認用に時刻を固定する（null なら今の時刻） */
  private hourOverride: number | null = null
  private nextScheduleCheck = 0
  /** 窓の外: 最後に描いた時刻、カモメ（夜は流れ星）が横切り始めた時刻と次に来る時刻、窓辺の LaRa が手を振ったか */
  private seaDrawnAt = -1
  private flyAt = -99
  private nextFly = 8
  private flyWaved = false
  private lastT = 0
  /** 気持ちマーク（♪ ♡ ! Zz）: 頭の上にふわっと出る小さな吹き出し */
  private emote: THREE.Sprite | null = null
  private emoteCanvas = document.createElement('canvas')
  private emoteTex = new THREE.CanvasTexture(this.emoteCanvas)
  private emoteT = 99
  private residentMood: ResidentMood = 'idle'
  private residentOutfit: LaraOutfit = 'moon'
  /** お店にいる主役の体（LaRa Club で LuRu を選んだ人には、LuRu） */
  private residentKind: FigureKind = 'lara'
  private blinkAt = 4
  private blinkUntil = 0
  private texLoader = new THREE.TextureLoader()
  private mode: DayPart = 'day'
  private disposed = false
  private ro: ResizeObserver
  private el: HTMLCanvasElement

  // 電池のため: 何も動いていないときはフレームを間引き（lively でないとき 24fps、省エネ設定なら 10fps）、
  // 影は毎フレームではなく、動きがあるときと 0.5 秒ごと、部屋や服が変わったとき（shadowDirty）だけ描き直す
  private lively = true
  private lastFrameAt = 0
  private shadowDirty = true
  private lastShadowAt = -1
  private lostTimer = 0

  // ---------- お店の外（お店のまわりの島。お店の中とひとつながり） ----------
  /** LaRa がいる場所。外へ出ると、お店に正面の壁と屋根がかぶさって、カメラが LaRa についていく */
  private area: 'inside' | 'outside' = 'inside'
  private roomGroup: THREE.Group | null = null
  /** タップして歩かせる地面（草地・砂浜・デッキ・海） */
  private outGround: THREE.Object3D[] = []
  /** 島をぐるりと囲む波打ちぎわの泡（寄せては返す）と、海のきらめき */
  private outFoam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = []
  private outGlints: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = []
  private outBadgeAnchor = new THREE.Object3D()
  /**
   * お店の外側（正面と右の壁・屋根）。ふだんは外してあって中が見える。LaRa が外にいる間だけ、
   * 壁が地面から立ち上がり、屋根がぽんと乗る（shellK: 0 = 中が見える 〜 1 = 閉じている）
   */
  private shellWalls: THREE.Group | null = null
  private shellRoof: THREE.Group | null = null
  private shellYard: THREE.Group | null = null
  private shellK = 0
  /**
   * 壁 4 枚（正面・右は外の殻、奥・左は部屋の壁）のまとまりと、それぞれの立ち上がり具合（0 = 下がっている 〜 1 = 立っている）。
   * 外から見ている間（shellK → 1）は 4 枚とも立てる。お店の中を見ている間は、カメラの手前に来た壁だけ下げる（wallsFor）
   */
  private wallG: Record<WallName, THREE.Group | null> = { front: null, right: null, back: null, left: null }
  private wallK: Record<WallName, number> = { front: 0, right: 0, back: 1, left: 1 }
  private wallsOpen: Walls = { ...WALLS_HOME }
  private wallsMoving = false
  /**
   * 外から見ている間に、お店が LaRa を隠す向きになったら、屋根と、さえぎっている壁を外して見せる（stepSight）。
   * 見えるようになっても、少しの間はそのまま（ぱたぱたしない）。sightUntil = 開けておく期限、sightWalls = 壁ごとの期限
   */
  private sightUntil = -1
  private sightWalls: Record<WallName, number> = { front: -1, right: -1, back: -1, left: -1 }
  private shellBase = 0
  /** 動かした場所を、いつもの場所（LaRa のところ）へ戻している途中 */
  private panBack = false
  /** パソコン: 右ボタン（または Shift を押しながら）で引っぱっている = 回す */
  private turnDrag = false
  /**
   * 指で動かして決めた、見ている場所（島の上の点）。LaRa が歩いて行っても、ここを見たまま。
   * さわらずにいて LaRa が画面にいなくなったら、LaRa のところへ戻る（LOOK.idleBack）
   */
  private panHold: { x: number; z: number } | null = null
  /** 最後に画面にさわった時刻 */
  private touchedAt = -9
  /** 「まわす」のボタン: まだ回しきっていない角 */
  private turnLeft = 0
  /** 「ぜんたい」: 島ぜんたいが入る向き・距離・場所へ向かっている途中 */
  private lookTo: { yaw: number; zoom: number; x: number; z: number } | null = null
  /** 島ぜんたいが画面に入るカメラ（fitAll）。ここまで引ける */
  private allCam = { x: 0, z: 0, radius: 60, yaw: 0 }
  /** 内側から見た窓のガラス（昼は空の色、夜は暗い外） */
  private inWindowMat = new THREE.MeshStandardMaterial({ color: 0xcfe6ea, roughness: 0.3 })
  /** いまの天気（setWeather）。lampNow は今つけている灯りの強さ（夜と、雨・雪の日） */
  private wx: ShopWeather = { sky: 'clear', fall: 0 }
  private lampNow = 0
  /** 雨（細い板）と雪（点）。初めて降ったときに作る。seeds はつぶごとの乱数（x, y, z, 速さ, 長さ） */
  private fall: { rain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; snow: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; seeds: Float32Array; n: number } | null = null
  /** 外から見たお店の窓（夜は明かりが灯る）と、ドアの横のランプの光 */
  private outWindowMat = new THREE.MeshStandardMaterial({ color: 0xcfe6ea, emissive: 0xffc977, emissiveIntensity: 0, roughness: 0.3 })
  /** 海と浅い海（時間帯で色を変える: SEA_LOOK） */
  private seaMat = new THREE.MeshStandardMaterial({ color: C.sea, emissive: C.sea, emissiveIntensity: 0.1, roughness: 0.62 })   // 太陽の照り返しは広くやわらかく（裏へ回ると海に白くかたまって見えるので）
  private shallowMat = new THREE.MeshStandardMaterial({ color: C.shallow, emissive: C.shallow, emissiveIntensity: 0.1, roughness: 0.62 })
  private outLamp = new THREE.PointLight(0xffc97a, 0, 8, 2)
  /** 夜空を見る間だけ、カメラの近くから LaRa をやわらかく照らす月明かり（夜は背中が真っ黒な影になるので） */
  private skyFill = new THREE.PointLight(0xdfe6ff, 0, 9, 2)
  /** タップした場所の目印（白い輪がふわっと消える） */
  private tapMarker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null
  private tapMarkerT = 9
  /**
   * 外での過ごし方: spot = 今していること（null は歩いているだけ）、path = 曲がり角の点、left = あといくつしたら帰るか、
   * home = 帰る途中（walk: ドアの前へ歩く → open: 壁と屋根が外れるのを待つ → enter: 玄関マットへ入る）、
   * seat = 最後に上がる座面、then = ドアを出たあとに向かう場所（庭をタップして呼び出したとき）
   */
  private out: { spot: OutSpot | null; path: [number, number][]; left: number; home: false | 'walk' | 'open' | 'enter'; seat: THREE.Vector3 | null; dest: [number, number] | null; then: [number, number] | null } = { spot: null, path: [], left: 0, home: false, seat: null, dest: null, then: null }
  /** 外にいる間に友達が来たら、LaRa が戻ってから呼ぶ */
  /** 浜辺に落ちているもの（1 日 1 つ）: 砂の小山から何かがのぞいていて、上で光がきらっとする。at が null なら置いていない。goneAt: 拾われた時刻（消える動きの途中） */
  private treasure: { g: THREE.Group; body: THREE.Group; glint: THREE.Sprite; at: [number, number] | null; goneAt: number } | null = null
  /** LaRa が拾いに向かっている。findAt: しゃがんでから拾う時刻（0 = まだ着いていない） */
  private findGoing = false
  private findAt = 0
  /**
   * 桟橋の釣り: 置き竿（rod）・竿の先（tip）・糸（line）・うき（float）・水の輪（rings）・魚の影（shadow）・はねる魚（jump）。
   * at = いまのようすになった時刻、nibbleAt = 最後の「ちょん」の時刻、size = 影の大きさ、flee = 影が逃げていく向き
   */
  private fish: {
    rod: THREE.Group; tip: THREE.Object3D; line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>; float: THREE.Group
    rings: { m: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; at: number; big: boolean }[]
    shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>; jump: THREE.Mesh
    phase: FishPhase; at: number; nibbleAt: number; size: number; landed: boolean; orbit: number
  } | null = null
  /** 釣りの最中（カメラは桟橋の先を見て、LaRa は動けるなら見に来る） */
  private fishOn = false
  /** 来店ガチャの機械（gachaPieces.ts）・ガチャの最中（カメラは機械へ寄って、LaRa は動けるなら見に来る）・まわせる日か（機械が光る） */
  private gacha: GachaMachine | null = null
  /** LaRa の木（treePieces.ts）。level: いまの段（−1 = まだ数を受け取っていない）/ size: 木の大きさ / swingA: ブランコのゆれの大きさ */
  private tree: (LaraTree & { hot: THREE.Group; level: number; size: number; swingA: number }) | null = null
  /** 公園（parkPieces.ts）。a: ブランコのゆれの大きさ（板ごと）/ u: すべり台で、いまの 1 周のどこにいるか（秒）/ high: すべり台の上にいる（途中で次のことを始めない） */
  private park: (Park & { a: number[]; u: number; high: boolean }) | null = null
  /** 段が上がって、木がぽんとのびているところ */
  private treeGrow: { g: THREE.Group; t: number; size: number } | null = null
  private gachaOn = false
  /** 友だちの旗（friendFlags.ts）・押せるまとまり・1 回でも立てたか（はじめから立っていた旗は、ぽんと出さない） */
  private flags: FriendFlags | null = null
  private flagsHot: THREE.Group | null = null
  private flagsSet = false
  /** はたけ（farmPieces.ts）・いまの並び（null = 土だけ）・畑の画面の間か（カメラが寄って、LaRa は動けるなら見に来る）・水やりのじょうろを、いつまで持っているか */
  private farm: FarmField | null = null
  private farmList: readonly (FarmLook | null)[] = []
  private farmSet = false
  private farmOn = false
  /** ぼうえんきょう: のぞいている間・さがしている物・向き（度。aim が行き先、now がいまの向き）・カメラが着いたか・まん中にいる秒・霧の切りかえ（0〜1） */
  private scopeOn = false
  private scopeField: ScopeField | null = null
  private scopeAim = { ...SCOPE_START } as { az: number; up: number }
  private scopeNow = { ...SCOPE_START } as { az: number; up: number }
  private scopeIn = false; private scopeAt = 0; private scopeHold = 0; private scopeGot = false; private scopeK = 0
  private scopeSign: ScopeSign | null = null
  private farmCan = 0
  private farmCam = { target: new THREE.Vector3(), radius: 12 }
  /** 小島のたからさがし: 絵・画面の間・たのまれた場所（at = ほり始めた時刻。0 はまだ）・その次・LaRa が橋のたもとへ来る時刻（0 = もう来ている）・来ないとき、ほりおわる時刻 */
  private isle: Islet | null = null
  private isleSet = false
  private isleOn = false
  private isleCam = { target: new THREE.Vector3(), radius: 14 }
  private digJob: { x: number; z: number; at: number; puffs: number; wait: number } | null = null
  private digNext: [number, number] | null = null
  private isleCome = 0
  private digAlone = 0
  /** ガチャか畑の間（カメラが寄っていて、地面のタップや、ほかのものを見せる動きはしない） */
  private get closeUp() { return this.gachaOn || this.farmOn || this.scopeOn || this.isleOn || this.hideOn || this.sweetsOn || this.castleOn || this.starsOn || this.tunesOn || this.kitesOn || this.rollsOn || this.latteOn || this.clothesOn }
  /** かくれんぼ: 絵・遊びの間・カメラ（x は指ですべらせた場所）・いまの回（だれが、どこに。k = 顔の出ぐあい、got = 見つけた時刻） */
  private hide: HideSet | null = null
  private hideOn = false
  private hideCam = { target: new THREE.Vector3(), radius: 14 }
  private hideX = 0
  private hideV = 0
  private hideRun: { spot: HideSpot; id: HideId; palm: HidePalm; hint: HideHint; since: number; k: number; stir: number; side: -1 | 0 | 1 | null; lara: HideWho; luru: HideWho } | null = null
  private gachaReady = false
  /** おかしづくり: ショーケース・作る台・遊びの間・できたあと、ショーケースを見ているところか・カメラ・作る間だけどけておくもの・ひとくち食べおわる時刻 */
  private sweetCase: SweetCase | null = null
  private sweetStand: SweetStand | null = null
  private sweetsOn = false
  private sweetShow = false
  private sweetCam = { target: new THREE.Vector3(), radius: 6 }
  private sweetAside: THREE.Object3D[] = []
  /** 浜べのパラソル（おようふくづくりの間は、物干しがかくれるので、片づける） */
  private beachKasa: THREE.Group | null = null
  private sweetAte = 0
  /** すなのお城: 台とお城・遊びの間・できあがりを見ているところか・カメラ・見にきて、もうよろこんだか */
  private castle: SandCastle | null = null
  private castleOn = false
  private castleShow = false
  private castleCam = { target: new THREE.Vector3(), radius: 6 }
  private castleJoy = false
  /** LaRa が、まだ来られていない（来られるようになったら呼ぶ） */
  private castleCall = false
  /** 星のテント: 板と敷きもの・遊びの間・できあがりを見ているところか・カメラ・LaRa がまだ来られていないか・なぞっている指（x・y: 画面の場所、from: 押したところの星、held: 星をつかんだ） */
  private starTent: StarTent | null = null
  private starsOn = false
  private starsShow = false
  private starsCam = { target: new THREE.Vector3(), radius: 8 }
  private starsCall = false
  private starsJoy = false
  private starsPen: number | null = null
  /** 星つなぎの間、カメラの前からどかすヤシの木（ハンモックの木）と、どかした分（0〜1） */
  private frontPalm: THREE.Group | null = null
  private frontK = 0
  private starsDrag: { x: number; y: number; from: number | null; held: boolean } | null = null
  /** 音あそび: 貝がらの台・遊びの間・できあがりを見ているところか・カメラ・LaRa がまだ来られていないか・鳴らしている指（指 → いまの貝） */
  private piano: ShellPiano | null = null
  private tunesOn = false
  private tunesStage: TunesStage = 'make'
  private tunesCam = { target: new THREE.Vector3(), radius: 6 }
  private tunesCall = false
  private tuneFingers = new Map<number, { i: number; x: number; y: number }>()
  /** いま鳴っている歌（at: はじまる時刻、i: つぎに鳴る音）と、いちばんあたらしい歌・散歩のとちゅうで鳴らす時刻 */
  private tuneRun: { t: Tune; at: number; i: number } | null = null
  private tuneNew: Tune | null = null
  private tuneStroll = 0
  /** たたくたびに、LaRa が体をゆらす（いまの拍 → 向かう拍・いつまで） */
  private bop = { b: 0.5, to: 0.5, until: 0 }
  private kiteStand: KiteStand | null = null
  private flight: KiteFlight | null = null
  private kitesOn = false
  private kitesStage: KitesStage = 'make'
  private kitesCam = { target: new THREE.Vector3(), radius: 6 }
  /** ちょうどお店へ帰るところで始めた: それが終わってから、LaRa が来る */
  private kitesCall = false
  /** 空に浮かべるたこ（とばしているあいだは、かえない） */
  private kiteList: readonly Kite[] = []
  /** たこを引っぱっている指 */
  private kiteFinger: { id: number; x: number; y: number; from: [number, number]; at: number; pull: boolean } | null = null
  /** 本物の風から決めた、ゆれ方 */
  private kiteSway = 1
  /** 霧と海を、空から見る用に切りかえた割合 */
  private kiteK = 0
  private flightAt = 0
  private seaPlane: THREE.Mesh | null = null
  /** ころころコース: 板・遊びの間・段・カメラ・LaRa がまだ来られていないか・散歩のとちゅうでころがす時刻と、受け皿の玉をかたづける時刻 */
  private rollBoard: RollBoard | null = null
  private rollsOn = false
  private rollsStage: RollsStage = 'make'
  private rollsCam = { target: new THREE.Vector3(), radius: 6 }
  private rollsCall = false
  private rollStroll = 0
  private rollTidy = 0
  /** お絵かきラテ: カップ・小さなカップ・かくところ（useLatte が持っている）・段・カメラ・かいている指・ひとくちのおわり・LaRa の口の泡 */
  private latteCup: LatteCup | null = null
  private latteMini: LatteMini | null = null
  private lattePad: LattePad | null = null
  private latteOn = false
  /** 小さなカップに、いま出ている絵（テストで見る） */
  private latteShown = ''
  private latteStage: LatteStage = 'drink'
  private latteCam = { target: new THREE.Vector3(), radius: 3 }
  private latteFinger: number | null = null
  private latteSip = 0
  private latteFoam: string | null = null
  /** おようふくづくり: 物干し・かくところ（useClothes が持っている）・段・カメラ・かいている指・来られるようになったら呼ぶか・これからきるふくと、きている途中（k: ちぢむ / とぶ）・いま LaRa がきている、作ったふく */
  private line: ClothesLine | null = null
  private clothesPad: ClothesPad | null = null
  private clothesOn = false
  private clothesStage: ClothesStage = 'pick'
  private clothesCam = { target: new THREE.Vector3(), radius: 5 }
  private clothesFinger: number | null = null
  private clothesCall = false
  private clothesNext: Clothes | null = null
  /** きに行く途中で、ほかのふくをえらんだとき（図かんの「これをきる」など）: きおわったら、こっちに。undefined: えらんでいない */
  private madeLater: Clothes | null | undefined
  private clothesJob: { k: 'shrink' | 'leap'; at: number } | null = null
  private made: Clothes | null = null
  private gachaDecor: GachaDecor | null = null
  /** LaRa と LuRu が身につけているもの（gacha.ts の WEARS の id） */
  private wear: readonly string[] = []
  /** 持っているうた・歌い終わる時刻（0 = 歌っていない）・「きいてみる」でウクレレを持たせた */
  private songs: readonly string[] = []
  private singUntil = 0
  private singProp = false
  /** 夜空（星・月・流れ星・花火）と、「夜空を見る」の間か（カメラが桟橋から空を見上げる） */
  private skyFx: SkyFx | null = null
  private skyFigures: readonly SkyFigure[] = []
  /** 行事の日の飾り（作ったものは取っておいて、出し入れする）と、いま出している行事 */
  private eventDecor = new Map<DayEventId, THREE.Group>()
  private dayEventOn: DayEventId | null = null
  /** あらしのあとに流れついたもの（id → 3D の物・拾われた時刻。拾われたら、ぴょんと跳ねて消える） */
  private driftItems = new Map<string, { g: THREE.Group; goneAt: number }>()
  /** 流れついたものの上の小さな光（たからものと同じ星。気づけるように） */
  private driftGlint: THREE.SpriteMaterial | null = null
  /** 外の物を入れておくまとまり（buildOutside で作る） */
  private outRoot: THREE.Group | null = null
  /** 確認用: 夜空を見るカメラを差しかえる（null = 画面の形ごとの決まり） */
  private skyViewTry: SkyView | null = null
  /** 画面の形ごとの画角（fit が決める）。夜空を見る間だけ、別の画角へ変える */
  private fovBase = 32
  private skyWatch = false
  private skyShow: SkyShow | null = null
  private skyTsukimi = false
  /** 看板の絵（外から見たお店の看板にも使う） */
  private signTex: THREE.CanvasTexture | null = null
  /** 影を描く範囲の中心（カメラの見ているあたりへ、1 マスずつ動かす） */
  private sunBase = new THREE.Vector3(1e9, 0, 0)
  /** お店の中を見るときのカメラ（fit が決める）。外では LaRa を追い、家具のページを開くときはその家具へ寄る（focus） */
  private roomCam = { target: new THREE.Vector3(), radius: 12, pitch: 1.02 }
  private focus: { target: THREE.Vector3; radius: number; until: number; slow?: boolean } | null = null
  private camGoal = new THREE.Vector3()
  /** 寄っていたカメラが、いつもの眺めへ戻っている間（この時刻まで、なめらかに描く） */
  private camBackUntil = 0
  /** カタログで買った飾りを、カメラで見せに行った回数（テストで確かめる用） */
  private decorShows = 0
  /** 季節の飾りのグループ（玄関の角。壁がかぶさっている間は隠す） */
  private seasonGroup: THREE.Group | null = null
  /** 舞っている桜の花びら・落ち葉（そのころだけ作る） */
  private petals: { pts: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; seeds: Float32Array; n: number } | null = null
  /** 音のきっかけ用: 足音・くり返す仕草（ウクレレ・ボール・ほうき）の、最後に鳴らした拍 */
  private beat = { step: -1, friend: -1, act: -1, strum: 0 }
  private shellGoal = 0
  /** GPU を使えず CPU で描いている（SwiftShader など）。このときだけ描く画素の数を抑える */
  private softwareGl = false
  /** 確認用: CPU 描画でも画面のままの細かさで描く（debugSharp） */
  private sharp = false

  constructor(private container: HTMLElement, private opts: ShopSceneOptions) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'default' })
    this.softwareGl = isSoftwareRenderer(glRendererName(this.renderer.getContext()))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap   // r186 で PCFSoft は無くなった（指定すると警告を出して PCF にされる）
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.el = this.renderer.domElement
    // iOS はバックグラウンドやメモリ不足で WebGL を取り上げる。戻してもらえたら描き直し、2 秒待っても戻らなければ呼び出し側に知らせる（タイル版へ）
    this.el.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      window.clearTimeout(this.lostTimer)
      this.lostTimer = window.setTimeout(() => { if (!this.disposed) this.opts.onContextLost?.() }, 2000)
    })
    this.el.addEventListener('webglcontextrestored', () => { window.clearTimeout(this.lostTimer); this.invalidate() })
    this.el.style.display = 'block'
    this.el.style.width = '100%'
    this.el.style.height = '100%'
    this.el.style.touchAction = 'none'
    this.el.style.cursor = 'grab'
    container.appendChild(this.el)

    this.hemi = new THREE.HemisphereLight(0xeaf2ff, 0xc9a27a, 0.9)
    this.sun = new THREE.DirectionalLight(0xffffff, 1.6)
    this.lampLight = new THREE.PointLight(0xffc97a, 0, 6, 2)
    this.buildRoom()
    this.buildOutside()
    this.buildLights()
    this.buildEmote()
    this.setMode('day')
    this.bindPointer()
    this.ro = new ResizeObserver(() => this.fit())
    this.ro.observe(container)
    this.fit()
    this.loop()
  }

  // ---------- public API ----------
  setCounts(c: Partial<ShopCounts>) {
    this.counts = { ...this.counts, ...c }
    // 読んで未読が減ったら、その数を知らせ済みにする（また増えたら郵便受けへ）
    if (this.counts.inbox < this.mailSeen) this.mailSeen = this.counts.inbox
    this.books.forEach((o, i) => { o.visible = i < this.counts.books })
    this.cards.forEach((o, i) => { o.visible = i < this.counts.cards })
    this.leaves.forEach((o, i) => { o.visible = i < this.counts.leaves })
    this.chalkLines.forEach((o, i) => { o.visible = i < this.counts.chalk })
    this.decorTiers.forEach((o, i) => { o.visible = i < (this.counts.decor ?? 0) })
    this.showGarden()
    this.showTerrace()
    this.showTree()
    this.showBouquets()
    if (this.opts.badgeEl) { this.opts.badgeEl.textContent = String(this.counts.inbox); this.opts.badgeEl.style.display = this.counts.inbox > 0 ? 'block' : 'none' }
    this.updateResidentState()
    this.invalidate()
  }

  setMode(m: DayPart) {
    this.mode = m
    this.applyLight()
    this.drawSea(m, this.lastT)
    this.applyLook()
    this.syncFall()
    this.updateResidentState()
    this.invalidate()
  }
  /** 光を今の時間帯と天気に合わせる: くもりは日ざしが弱く、雨・雪の日は昼でも灯りをつける。海の色もくすむ */
  private applyLight() {
    const d = MODES[this.mode], sky = this.wx.sky, w = WX[sky]
    this.hemi.color.set(weatherTone(d.hemi[0], sky)); this.hemi.groundColor.set(d.hemi[1]); this.hemi.intensity = d.hemi[2] * w.hemi
    this.sun.color.set(weatherTone(d.sun[0], sky)); this.sun.intensity = d.sun[1] * w.sun
    const lamp = Math.max(d.lamp, w.lamp)
    this.lampNow = lamp
    this.lampLight.intensity = lamp
    this.pendantMat.emissiveIntensity = lamp > 0 ? 1.4 : 0
    this.festoonMat.emissiveIntensity = Math.max(d.garland, w.lamp > 0 ? 0.9 : 0)
    if (this.tree) this.tree.pool.visible = this.tree.level >= 1 && this.festoonMat.emissiveIntensity > 0.5
    this.yard?.setNight(this.festoonMat.emissiveIntensity > 0.5)
    this.kiteStand?.setNight(this.mode === 'night'); this.flight?.setNight(this.mode === 'night'); this.rollBoard?.setNight(this.mode === 'night'); this.latteCup?.setNight(this.mode === 'night'); this.latteMini?.setNight(this.mode === 'night'); this.line?.setNight(this.mode === 'night')
    this.outWindowMat.emissiveIntensity = lamp > 0 ? 1.1 : 0
    // 内側から見た窓: 外の空の色で明るく（壁が日かげでも、窓だとわかるように）。夜は暗い外
    this.inWindowMat.color.set(skyColor(this.mode, sky)); this.inWindowMat.emissive.copy(this.inWindowMat.color); this.inWindowMat.emissiveIntensity = this.mode === 'night' ? 0.3 : 0.75
    this.outLamp.intensity = lamp * 1.2 * this.shellK
    this.applyLookFill()
    const sl = SEA_LOOK[this.mode]
    const sea = weatherTone(sl.sea, sky), shallow = weatherTone(sl.shallow, sky)
    // 日ざしが弱い日は、海が暗く沈まないよう、海そのものを少し明るくする
    const glow = sl.glow + (1 - w.sun) * 0.5
    this.seaMat.color.set(sea); this.seaMat.emissive.set(sea); this.seaMat.emissiveIntensity = glow
    this.shallowMat.color.set(shallow); this.shallowMat.emissive.set(shallow); this.shallowMat.emissiveIntensity = glow
    this.renderer.toneMappingExposure = d.exp
  }
  /** 雨の日で、傘がいるか（雪の日はささない） */
  private umbrellaUp() { return this.wx.sky === 'rain' && this.wx.fall > 0 }
  /**
   * 天気をお店に映す（null は晴れ）: 空と海の色、日ざし、灯り、窓の外、降る雨・雪。
   * 外にいるときに降り出したら傘をさして、座ったり寝ころんだりしていたら立てる場所へ移る。やんだら傘をたたむ
   */
  setWeather(w: ShopWeather | null) {
    const sky = w?.sky ?? 'clear'
    const fall = sky === 'rain' || sky === 'snow' ? THREE.MathUtils.clamp(w?.fall ?? 0.3, 0.05, 1) : 0
    if (sky === this.wx.sky && fall === this.wx.fall) return
    const was = this.umbrellaUp()
    this.wx = { sky, fall }
    this.applyLight(); this.drawSea(this.mode, this.lastT); this.applyLook(); this.syncFall(); this.line?.setOut(fall === 0)
    if (this.area === 'outside' && this.resident && was !== this.umbrellaUp()) {
      const o = this.out
      if (!was) {
        this.setResidentProp('umbrella'); this.gesture = null
        if (!o.home && o.spot && !RAIN_POSES.includes(o.spot.pose)) { o.left = Math.max(o.left, 1); this.nextOutside() }
      } else this.setResidentProp(this.arrivedAt >= 0 && !o.home ? o.spot?.prop ?? 'none' : 'none')
    }
    this.invalidate()
  }

  /** LaRa の 3D フィギュアをお店に住まわせる。false で撤去 */
  setResident(enabled: boolean) {
    if (this.area !== 'inside') this.showInside()
    if (this.resident) { this.scene.remove(this.resident); this.hotspots = this.hotspots.filter((h) => h !== this.resident); this.figure?.dispose(); this.resident = null; this.figure = null }
    if (this.ukeDecor) this.ukeDecor.visible = true
    if (this.ballDecor) this.ballDecor.visible = true
    if (!enabled) return
    const fig = buildLaraFigure(this.residentKind)
    fig.setOutfit(this.residentOutfit); fig.setWear(this.wear); fig.setMade(this.made)
    const g = fig.group
    g.userData.hot = 'resident'
    g.traverse((o) => { o.userData.hotRoot = g })
    this.hotspots.push(g)
    this.scene.add(g)
    this.resident = g; this.figure = fig
    this.residentState = 'counter'
    this.updateResidentState(true)
    this.invalidate()
  }

  /** 住人の気分（連続記録が途切れそうなときは心配顔） */
  setResidentMood(m: ResidentMood) { this.residentMood = m; this.updateResidentState(); this.invalidate() }

  /** 今の行動（吹き出しのセリフを選ぶのに使う） */
  residentActivity(): ResidentActivity { return this.residentState }
  /** 今の様子（ひとりごとのセリフと、しゃべってよいかの判断に使う） */
  residentStatus() {
    const spot = SPOTS[this.residentState], arrived = this.arrivedAt >= 0, waking = this.react?.pose === 'wake'
    return { activity: this.residentState, arrived, sleeping: arrived && !!spot.sleeping && !waking, waking, life: lifePart(this.hourNow()), hour: this.hourNow(), out: this.area === 'outside' ? this.out.spot?.id ?? null : null }
  }
  /** 話しかけられている間: その場で立ち止まってこっちを向く（寝ていたら起きる）。終わったら元の行動に戻る */
  setListening(on: boolean) {
    if (this.listening === on) return
    this.listening = on
    const spot = SPOTS[this.residentState], arrived = this.arrivedAt >= 0
    // カメラは LaRa のそばへ寄る（camMode の talk）。終わったら、いつもの眺めへ
    this.camBackUntil = this.clock.elapsedTime + 1.8
    this.lookNear()
    if (on) { this.gesture = null; this.react = null; this.setResidentProp('none'); this.showEmote('!') }
    else { if (arrived) this.setResidentProp(this.phase2 && spot.then?.prop ? spot.then.prop : spot.prop ?? 'none'); this.holdResident(4) }
    this.invalidate()
  }
  /** 返事をするときの小さな仕草（話しかけられている間だけ） */
  residentReply(kind: 'nod' | 'wave' | 'think' | 'happy') {
    if (!this.listening) return
    const t = this.lastT
    if (kind === 'wave') { this.react = { pose: 'stand', waving: true, until: t + 1.6 }; this.showEmote('!') }
    else if (kind === 'happy') { this.react = { pose: 'hop', until: t + 1.2 }; this.showEmote('♪') }
    else if (kind === 'think') { this.react = { pose: 'lookaround', until: t + 60 }; this.showEmote('…') }
    else { this.react = { pose: 'stand', until: t + 0.1 }; this.showEmote('♡') }
    this.invalidate()
  }
  /** さそわれたら、いま LaRa がすぐできること（寝ている時間は、外へは行かない） */
  playable(): ('outside' | 'inside' | 'treasure' | 'dance' | 'ball')[] {
    if (!this.resident) return []
    const at = this.currentArea(), up = lifePart(this.hourNow()) !== 'sleep', moves = up && !this.opts.reducedMotion
    return [
      ...(up && (at === 'inside' || at === 'going-in') ? ['outside' as const] : []),
      ...(at === 'outside' || at === 'going-out' ? ['inside' as const] : []),
      ...(moves && this.treasure?.at && this.treasure.goneAt < 0 ? ['treasure' as const] : []),
      ...(moves ? ['dance' as const] : []),
      ...(moves && at === 'inside' && this.ballDecor ? ['ball' as const] : []),
    ]
  }
  /** 浜辺のたからものを拾いに行ってもらう（タップしたときと同じ） */
  fetchTreasure() { this.tapTreasure() }
  /** おどってもらう: 中ならいつもの広い所、外なら砂浜へ行っておどる */
  askDance() {
    if (!this.resident) return
    if (this.area === 'inside') { this.mailHeld = this.counts.inbox; this.goTo('dance') }
    else {
      if (this.out.home === 'walk') { this.out.home = false; this.notifyArea() }
      if (this.out.home) return
      this.out.left = Math.max(this.out.left, 1)
      this.outWalk(OUT_SPOTS.dance.at, OUT_SPOTS.dance)
    }
    this.showEmote('♪'); this.invalidate()
  }
  /**
   * ボールをつついた: LaRa が小走りでやってきて、足もとへころがってきたボールを、こっちへける。手前に来たボールをつつくと、LaRa に返る。
   * LaRa が来られないとき（寝ている・外にいる など）は、その場ではずむだけ
   */
  private tapBall() {
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    this.opts.onTap('ball')
    this.askBall()
  }
  /** ボールで遊ぶのを始める（つついたとき・さそわれたとき）。もう遊んでいて、ボールが手前にあれば、LaRa に返す */
  askBall() {
    const m = this.ballMove, asleep = lifePart(this.hourNow()) === 'sleep'
    this.opts.onSound?.({ kind: 'boing' })
    const can = !!this.resident && !asleep && !this.listening && this.area === 'inside' && this.residentState !== 'outside' && !this.fishOn && !this.skyWatch && !this.closeUp
    if (this.opts.reducedMotion) { if (can) this.showEmote('♪'); return }   // 動きを減らす設定では、ころがさない
    if (m && m.phase !== 'you' && !(m.phase === 'back' && can)) return   // ころがっている間は、音だけ（ひとりでに戻る途中なら、そこからまた始まる）
    if (can) {
      if (this.residentState !== 'ballCatch') {
        this.rally = 0
        this.mailHeld = this.counts.inbox   // もう届いている郵便は、遊んだあとで
        this.goTo('ballCatch'); this.skip = true
        this.showEmote('!')
      } else this.nextSwitch = Math.max(this.nextSwitch, this.lastT + WAIT_SEC)
    }
    if (m) { m.play ||= can; this.ballTo('come') }
    else this.ballMove = { phase: 'hop', t: 0, s: 0, from: 0, play: can, kick: -1 }
    this.invalidate()
  }
  /**
   * これからける: ボールがこっちへ向かっている間は、待つ時間がすぎても、ほかへ行かない。
   * 待つ時間は本物の時計、ボールの動きは 1 コマずつなので、とても遅い機械では、ボールが着く前にあきてしまう
   */
  private kickDue() { const m = this.ballMove; return !!m?.play && this.residentState === 'ballCatch' && (m.phase === 'hop' || m.phase === 'come' || m.phase === 'foot') }
  private ballTo(phase: 'come' | 'foot' | 'go' | 'you' | 'back') { const m = this.ballMove!; m.phase = phase; m.t = 0; m.from = m.s; m.kick = -1 }
  /** 遊んでいるボールを動かす。LaRa がいなくなったら（あきた・寝る時間・外へ）、ひとりでに置き場所へ戻る */
  private stepBall(t: number, dt: number) {
    const m = this.ballMove
    if (!m) return
    m.t += dt
    const here = m.play && this.residentState === 'ballCatch' && this.area === 'inside', p = this.resident?.position
    if (!here && (m.phase === 'come' || m.phase === 'foot' || m.phase === 'you')) this.ballTo('back')
    let up = 0
    if (m.phase === 'hop') {
      up = hopAt(m.t)
      if (m.t >= HOP_SEC && up < 0.07) {
        if (!here) { this.endBall(); return }
        if (!p || !inTheWay(p.z)) this.ballTo('come')
      }
    } else if (m.phase === 'come' || m.phase === 'go') {
      const r = rollAt(m.t / ROLL_SEC)
      m.s = m.from + ((m.phase === 'come' ? AT_FOOT : AT_YOU) - m.from) * r.k; up = r.up
      if (m.t >= ROLL_SEC) this.ballTo(m.phase === 'come' ? 'foot' : 'you')
    } else if (m.phase === 'foot') {
      if (m.kick >= 0) {
        m.kick += dt
        if (m.kick >= KICK_AT) {
          this.ballTo('go')
          this.rally++
          this.opts.onSound?.({ kind: 'boing' })
          this.showEmote(this.rally > 1 ? String(this.rally) : '♪')   // 2 回目からは、続いた回数
          this.nextSwitch = Math.max(this.nextSwitch, t + WAIT_SEC)
          this.opts.onBall?.(this.rally)
        }
      } else if (this.arrivedAt >= 0 && t - this.arrivedAt > 0.3 && !this.listening && !this.pet) {
        // 着いて、こっちを向いてから、ける
        this.gesture = null; this.turnedUntil = -1
        this.react = { pose: 'kick', until: t + KICK_SEC }; m.kick = 0
      }
    } else if (m.phase === 'back') {
      m.s = Math.max(0, m.from - HOME_SPEED * m.t)
      if (m.s === 0) { this.endBall(); return }
    }
    this.placeBall(m.s, up)
    // 手前で待っている間は、動かない（描き直さなくてよい）
    if (m.phase !== 'you') { this.shadowDirty = true; this.needsRender = true }
  }
  /** ボールを、道のり s の所へ置く（進んだ分だけころがす。戻れば、向きも元どおり） */
  private placeBall(s: number, up: number) {
    const g = this.ballDecor
    if (!g) return
    const { x, z, turns } = ballAt(s), q = new THREE.Quaternion()
    g.position.set(x, BALL_R + up, z)
    g.quaternion.copy(BALL_REST)
    LEGS.forEach((l, i) => { if (turns[i]) g.quaternion.premultiply(q.setFromAxisAngle(this.tmp.set(l.z, 0, -l.x), turns[i])) })
  }
  private endBall() { this.placeBall(0, 0); this.ballMove = null; this.shadowDirty = true; this.invalidate() }
  /** アプリを開いたとき: お店のいちばん手前の広い所までかけよってきて、手をふる。寝ている・外にいるときは、しない（false） */
  welcome(): boolean {
    if (!this.resident || this.opts.reducedMotion || this.listening || this.area !== 'inside' || lifePart(this.hourNow()) === 'sleep') return false
    this.mailHeld = this.counts.inbox   // 届いている郵便は、あいさつのあとで
    this.wanderTo = 'roll'
    this.goTo('wander')
    this.skip = true; this.welcoming = true
    this.invalidate()
    return true
  }
  /** こっちを向いて手をふる（さそうとき）。座っている・寝ころんでいるときは、そのまま。sec の間、こっちを向いている */
  turnToYou(sec: number) {
    if (!this.resident || this.listening) return
    const t = this.lastT, pose = this.area === 'outside' ? this.out.spot?.pose : SPOTS[this.residentState].pose
    this.turnedUntil = t + sec
    this.gesture = null
    if (this.arrivedAt < 0 || !pose || !SEATED_POSES.includes(pose)) this.react = { pose: 'stand', waving: true, until: t + 1.8 }
    this.showEmote('!')
    this.invalidate()
  }
  /** しゃべっている間など、しばらく次の場所へ歩き出さない */
  holdResident(sec: number) {
    this.nextSwitch = Math.max(this.nextSwitch, this.lastT + sec)
    // 歩いている途中なら、その場で立ち止まる（吹き出しが置いていかれないように）
    if (this.arrivedAt < 0) this.pauseUntil = Math.max(this.pauseUntil, this.lastT + sec)
  }
  /** 手に持つ小物を替える。ウクレレ・バランスボールで遊んでいる間は、置いてある方を隠す（LaRa が自分のを動かす） */
  private setResidentProp(p: LaraProp) {
    this.figure?.setProp(p)
    if (this.ukeDecor) this.ukeDecor.visible = p !== 'ukulele'
    if (this.ballDecor) this.ballDecor.visible = p !== 'ball'
    if (p === 'ball' && this.ballMove) this.endBall()   // まだ戻る途中だったら、置き場所へ
  }
  /** 今の時刻（時。分は小数）。確認用に固定できる */
  private hourNow() {
    if (this.hourOverride != null) return this.hourOverride
    const d = new Date()
    return d.getHours() + d.getMinutes() / 60
  }

  /** 住人の服（一覧は outfit.ts）。日替わりの判定は呼ぶ側 */
  setResidentOutfit(o: LaraOutfit) { this.residentOutfit = o; this.figure?.setOutfit(o); if (this.friend?.kind === 'lara') this.friend.fig.setOutfit(o); this.invalidate() }
  /** おようふくづくりで作ったふくをきる（null: いつもの服）。いま、台へ来て、きるところなら、きおわってから（歩きながら、ぱっと変わらないように） */
  setResidentMade(c: Clothes | null) { if (this.clothesNext) this.madeLater = c; else this.dressIn(c) }
  private dressIn(c: Clothes | null) { this.made = c; this.figure?.setMade(c); this.invalidate() }
  /** 主役の体を決める（LaRa か LuRu）。ふつうは setResident の前に呼ぶ。もういる場合は、カウンターから作り直す（遊びに来ていた友達は、同じ顔が 2 人にならないように帰す） */
  setResidentKind(kind: FigureKind) {
    if (kind === this.residentKind) return
    this.residentKind = kind
    if (!this.resident) return
    if (this.friend) this.removeFriend()
    this.setResident(true)
  }

  /** 困り顔（今日の記録がまだ、など）。いっしょに遊んでいる間と、歌を鳴らしている間は、にっこりに戻す */
  private get worried() { return this.residentMood === 'worried' && !this.closeUp && !this.tuneRun }
  private residentExpression(t: number) {
    if (!this.figure) return
    const waking = this.react?.pose === 'wake'
    const sleeping = !!SPOTS[this.residentState].sleeping && this.arrivedAt >= 0 && !waking
    if (!sleeping && !this.opts.reducedMotion) {
      // 起こされた直後は眠そうに、まばたきが多い
      if (t >= this.blinkAt) { this.blinkUntil = t + (waking ? 0.5 : 0.14); this.blinkAt = t + (waking ? 0.8 + Math.random() : 3 + Math.random() * 5) }
    }
    const g = this.react?.pose ?? this.gesture?.pose   // いま見えている仕草（タップの反応が優先）
    const shut = t < this.pettedUntil || g === 'stretch' || g === 'yawn' || g === 'doze' || g === 'sneeze'   // 伸び・あくび・寝落ち・くしゃみの間は目を閉じる
    this.figure.setExpression({ blink: !sleeping && (t < this.blinkUntil || shut), worried: this.worried, sleeping })
  }

  /** デバッグ用の状態 */
  debugState() { return { petals: !!this.petals?.pts.visible, flags: this.flagsHot?.visible ? this.flags!.list.map((f) => `${f.initial}:${f.open ? 'here' : 'today'}`) : [], farm: { on: this.farmOn, size: this.farm?.size ?? 0, beds: this.farmList.map((b) => b && `${b.crop}:${b.stage}`), watching: this.out.spot?.id === 'farm' && this.arrivedAt >= 0 }, yard: { n: this.yardList.length, put: this.yardList.map((p) => `${p.id}@${p.c},${p.r},${p.turn}`), edit: !!this.yardEdit, visiting: this.yardVisiting }, tree: this.tree && { level: this.tree.level, size: this.tree.size, gifts: this.tree.gifts.filter((g) => g.visible).length, riding: this.onSwing() }, park: this.park && { swing: this.onParkSwing(), slide: this.onSlide(), high: this.park.high, sway: this.park.a.map((a) => +a.toFixed(3)) }, lively: this.lively, gacha: this.gachaState(), softwareGl: this.softwareGl, pixels: this.el.width * this.el.height, resident: this.resident ? this.resident.position.toArray() : null, state: this.residentState, arrived: this.arrivedAt >= 0, ball: { phase: this.ballMove?.phase ?? 'rest', at: this.ballDecor?.position.toArray() ?? null, shown: !!this.ballDecor?.visible, rally: this.rally }, path: this.residentNodes, target: this.residentTarget.toArray(), counts: this.counts, mode: this.mode, figure: !!this.figure, residentKind: this.residentKind, outfit: this.residentOutfit, life: lifePart(this.hourNow()), mailSeen: this.mailSeen, forced: this.forcedActivity(), gesture: this.gesture?.pose ?? null, listening: this.listening, radius: this.radius, look: { yaw: this.yaw, home: this.yawBase, pitch: this.pitch, zoom: this.look.zoom, pan: [this.look.panX, this.look.panZ], hold: this.panHold ? [this.panHold.x, this.panHold.z] : null, zoomMax: this.zoomMax(), all: this.allCam, to: !!this.lookTo, turning: this.turnLeft !== 0, radius: this.radius, lara: this.resident ? this.inView(this.resident.position) : null, panBack: this.panBack, turned: this.lookWasTurned, back: this.lookBack, face: this.faceYaw, target: this.target.toArray(), cam: this.camera.position.toArray() }, walls: { ...this.wallK }, roomBox: [this.roomBox.min.toArray(), this.roomBox.max.toArray()], friend: this.friend ? { kind: this.friend.kind, phase: this.friend.phase, at: this.friend.at, area: this.friend.area, pos: this.friend.group.position.toArray(), walking: this.friend.path.length > 0, pose: this.friend.pose, doing: this.friend.last, invited: this.friend.invited, prop: this.friend.fig.prop() } : null, ballDecor: this.ballDecor?.visible ?? null, season: this.season, decor: this.decorTiers.filter((o) => o.visible).length, garden: this.gardenPlots.map((p) => p.stage), gardenGrew: this.gardenGrew, gardenInView: this.gardenInView(), terrace: this.terraceShown, bouquets: this.bouquets.map((b) => b.n), dayEvent: this.dayEventOn, drift: [...this.driftItems].filter(([, d]) => d.g.visible && d.goneAt < 0).map(([id]) => id), sky: { watch: this.skyWatch, show: this.skyShow ? { moon: this.skyShow.moon ? +this.skyShow.moon.lit.toFixed(3) : null, meteors: this.skyShow.meteors, fireworks: this.skyShow.fireworks, milkyWay: this.skyShow.milkyWay, stars: this.skyShow.stars } : null, meteors: this.skyFx?.activeMeteors() ?? 0, bursts: this.skyFx?.activeBursts() ?? 0, mode: this.camMode() }, treasure: this.treasure?.at ? { at: this.treasure.at, going: this.findGoing, gone: this.treasure.goneAt >= 0 } : null, fishing: this.fishingState(), decorOn: [...this.decorOn], decorSeen: [...this.decorPieces].filter(([, g]) => g.visible).map(([id]) => id), focus: !!this.focus, decorShows: this.decorShows, float: this.floatId, room: { ...this.roomLook, seen: [...this.furnPieces].filter(([, g]) => g.visible).map(([id]) => id), edit: this.roomEdit, peek: this.roomView(), skins: { wall: this.roomSkins.wall[0]?.visible ?? false, floor: this.roomSkins.floor[0]?.visible ?? false, rug: this.roomSkins.rug[0]?.visible ?? false }, use: this.furnUse?.slot.id ?? null }, area: this.currentArea(), shell: this.shellK, out: { spot: this.out.spot?.id ?? null, dest: this.out.dest, left: this.out.left, home: this.out.home, then: this.out.then }, weather: { ...this.wx, lamp: this.lampNow, drops: this.fall && (this.fall.rain.visible || this.fall.snow.visible) ? this.fall.n : 0 }, prop: this.figure?.prop() ?? null } }
  /** 確認用（見せる画像を撮るとき）: CPU で描いている環境でも、画面のままの細かさで描く */
  debugSharp(on = true) { this.sharp = on; this.fit() }
  /** デバッグ用: 時刻を固定する（null で今の時刻に戻す） */
  debugSetHour(h: number | null) { this.hourOverride = h; this.updateResidentState(); this.drawSea(this.mode, this.lastT) }
  /** デバッグ用: 今の場所での時間を飛ばして、次の行動を選ばせる（優先の行動があるときは何もしない） */
  debugNext() { if (!this.forcedActivity()) this.pickNext() }
  /** デバッグ用: カモメ（夜は流れ星）をすぐ飛ばす */
  debugFly() { this.flyAt = this.lastT; this.flyWaved = false; this.nextFly = this.lastT + 1e6 }
  /** 確認用: 画面のその点をタップすると、何に当たるか（LaRa = 'resident'・友達 = 'friend'・家具などはその名前。何も無い所は null） */
  debugPickAt(x: number, y: number): string | null {
    const g = this.pick({ clientX: x, clientY: y } as PointerEvent)
    return !g ? null : g === this.resident ? 'resident' : this.friend && g === this.friend.group ? 'friend' : String(g.userData.hot ?? 'thing')
  }
  /**
   * テスト用: タップできる家具が画面のどこに見えているか。家具の範囲の中の点を順に試し、
   * カメラからの光線がいちばん手前でその家具の形に当たる点の画面座標を返す（タップの判定そのものは使わない）
   */
  /** テスト用: 世界の点が、いま画面のどこに見えているか */
  debugScreenOf(x: number, y: number, z: number): { x: number; y: number } {
    this.camera.updateMatrixWorld()
    this.tmp.set(x, y, z).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }
  debugHotspotScreenPos(id: Hotspot): { x: number; y: number } | null {
    const list = this.pickList(), g = list.find((h) => h.userData.hot === id)
    return g ? this.tapPosOf(g, list) : null
  }
  /** 物 g の、押せば g に当たる画面の位置（ほかの物の陰になっているところは使わない）。見えていなければ null */
  private tapPosOf(g: THREE.Group, list: THREE.Group[]): { x: number; y: number } | null {
    const box = new THREE.Box3().setFromObject(g), p = new THREE.Vector3(), ndc = new THREE.Vector2()
    const r = this.el.getBoundingClientRect()
    const inside = (o: THREE.Object3D | null) => { while (o) { if (o === g) return true; o = o.parent } return false }
    for (const fy of [0.6, 0.5, 0.75, 0.35, 0.85]) for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8]) for (const fz of [0.5, 0.8, 0.2]) {
      p.set(THREE.MathUtils.lerp(box.min.x, box.max.x, fx), THREE.MathUtils.lerp(box.min.y, box.max.y, fy), THREE.MathUtils.lerp(box.min.z, box.max.z, fz)).project(this.camera)
      if (Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95) continue
      ndc.set(p.x, p.y); this.ray.setFromCamera(ndc, this.camera)
      const hit = this.ray.intersectObjects(list, true)[0]
      if (hit && inside(hit.object)) return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
    }
    return null
  }
  /** 今日の記録が済んだ: 黒板へ行って書く。寝ている時間はそのまま寝かせておく */
  writeChalk() {
    if (!this.resident || lifePart(this.hourNow()) === 'sleep') return
    this.goTo('chalkboard'); this.showEmote('♪'); this.invalidate()
  }
  /** デバッグ用: 行動の場所へ瞬間移動して、その行動を続ける（null は今の時間帯の決まった行動） */
  debugGoto(act: ResidentActivity | null) {
    this.goTo(act ?? this.forcedActivity() ?? this.baseActivity(), true)
    this.arrive(this.lastT)
    this.nextSwitch = this.lastT + 1e6
  }

  /** 友達を呼ぶ（kind は laraFigure.ts の体の種類）。もう誰か来ていれば何もしない。stay 秒たったら帰る */
  visitFriend(kind: FigureKind, stay = 100 + Math.random() * 60) {
    if (this.friend || !this.resident) return
    if (kind === this.residentKind) return
    this.addFriend(kind, stay)
    this.opts.onFriend?.('arrive')
    this.invalidate()
  }
  private addFriend(kind: FigureKind, stay: number) {
    const fig = buildLaraFigure(kind)
    // 遊びに来る LaRa も、今日の服で
    fig.setOutfit(this.residentOutfit); fig.setWear(this.wear)
    const g = fig.group
    g.userData.hot = 'friend'
    g.traverse((o) => { o.userData.hotRoot = g })
    // LaRa がお店にいれば玄関から、外にいればヤシの木のかげから
    const area: FriendArea = this.area
    if (area === 'inside') g.position.fromArray(NODES[FRIEND_DOOR])
    else { const [x, z] = palmSpot(this.laraXZ()); g.position.set(x, groundY(x, z), z) }
    g.scale.setScalar(0.001)
    this.hotspots.push(g)
    this.scene.add(g)
    const t = this.lastT
    this.friend = {
      kind, group: g, fig, phase: 'enter', area, path: [], at: FRIEND_DOOR, pose: 'hop', prop: 'none', face: area === 'inside' ? 'camera' : 'lara', until: t + (area === 'inside' ? 1.2 : 2),
      leaveAt: t + stay, scale: 0, blinkAt: t + 2, blinkUntil: 0, react: null, play: null, last: null,
      crossing: false, waiting: false, outAt: -1, invited: area === 'outside', goAt: 0, plays: 0, laraDest: null,
    }
  }
  /** 友達に帰ってもらう（中なら郵便受け、外ならヤシの木のかげまで歩いて消える） */
  sendFriendHome() { if (this.friend && this.friend.phase !== 'leave') this.friendLeave() }
  /** 友達の様子（吹き出しを出してよいか・中と外のどちらのセリフか） */
  friendStatus() {
    const f = this.friend
    return f ? { kind: f.kind, phase: f.phase, walking: f.path.length > 0, area: f.area } : null
  }
  friendScreenPos(): { x: number; y: number } | null {
    const f = this.friend
    if (!f) return null
    f.group.updateMatrixWorld()
    f.fig.headTop(this.tmp)
    this.tmp.project(this.camera)
    if (this.tmp.z > 1) return null   // カメラのうしろ
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }
  /** 友達をタップしたとき: ぴょんと跳ねる */
  private reactFriendTap() {
    const f = this.friend
    if (!f) return
    if (f.path.length) f.fig.spin()
    else f.react = { pose: 'hop', until: this.lastT + 1.2 }
  }
  private laraXZ(): [number, number] { const p = this.resident!.position; return [p.x, p.z] }
  /** お店の中の通り道の点まで、点を順に */
  private friendNodes(to: string): FriendStep[] {
    const f = this.friend!
    const nodes = shortestPath(f.at, to)
    if (nodes.length > 1 && nodes[0] === f.at) nodes.shift()
    return nodes.map((n) => ({ p: new THREE.Vector3(...NODES[n]), node: n }))
  }
  /** 外の道（いくつかの場所を順に通る） */
  private friendRoute(from: [number, number], ...stops: [number, number][]): FriendStep[] {
    return friendPath(from, stops).map(([x, z]) => ({ p: new THREE.Vector3(x, groundY(x, z), z) }))
  }
  /** 友達を歩かせる（お店の中の点へ / 外の場所へ） */
  private friendWalk(to: string | [number, number][]) {
    const f = this.friend!, p = f.group.position
    f.path = typeof to === 'string' ? this.friendNodes(to) : this.friendRoute([p.x, p.z], ...to)
    f.pose = null; f.prop = 'none'
  }
  /** LaRa のいる場所のそばで、LaRa の行き先と重ならない床の点 */
  private nodeNearLara(): string {
    const lp = this.resident!.position
    const taken = new Set([this.residentAt, this.residentNodes[this.residentNodes.length - 1]])
    let best = 'FM', bestD = Infinity
    for (const [n, v] of Object.entries(NODES)) {
      if (v[1] !== 0 || taken.has(n) || n === 'BP') continue
      const d = Math.hypot(v[0] - lp.x, v[2] - lp.z)
      if (d > 0.45 && d < bestD) { bestD = d; best = n }
    }
    return best
  }
  /** 次の遊びへ: 中なら決まった場所のどれか。外なら、LaRa がしていることをいっしょに、または LaRa のそばで */
  private friendPlay() {
    const f = this.friend!
    f.phase = 'play'; f.until = Infinity
    if (f.area === 'outside') {
      // おようふくづくりの間は、ロープの横で見ている（大きなふくの前を、走りまわらない）
      const p = this.clothesOn ? { ...FRIEND_WITH.laundry!, id: 'laundry', via: undefined, stay: [6, 9] as [number, number] } : pickOutPlay({ doing: this.out.home ? null : this.out.spot?.id ?? null, last: f.last, lara: this.laraXZ(), dest: this.out.dest, rain: this.umbrellaUp() })
      this.friendWalk([...(p.via ?? []), p.at])
      if (p.seat) f.path.push({ p: new THREE.Vector3(...p.seat), seat: true })
      f.face = p.face; f.play = p; f.last = p.id; f.laraDest = this.out.dest
      return
    }
    // 2 つめの遊びの前に、「外で遊ぼう」とさそう（天気がよくて、LaRa が出かけられるとき）
    if (!f.invited && f.plays > 0 && this.canGoPlay()) {
      f.invited = true; f.pose = 'hop'; f.prop = 'none'; f.face = 'lara'
      f.goAt = this.lastT + 5; f.until = f.goAt + 2   // LaRa の返事が終わってから
      this.opts.onFriend?.('invite')
      return
    }
    f.plays++
    const taken = new Set([this.residentAt, this.residentNodes[this.residentNodes.length - 1], f.at])
    const options = FRIEND_PLAY.filter((p) => !taken.has(p.node))
    const p = options[Math.floor(Math.random() * options.length)] ?? FRIEND_PLAY[0]
    this.friendWalk(p.node)
    f.face = p.face; f.play = p; f.last = p.node
  }
  /** 友達にさそわれて、LaRa が外へ遊びに行けるか（雨や雪の日・寝る時間・郵便があるとき・何かしている途中は行かない） */
  private canGoPlay(): boolean {
    return !!this.resident && !this.opts.reducedMotion && this.area === 'inside' && this.residentState !== 'outside' && !this.listening && !this.focus && !this.fishOn && !this.skyWatch && !this.closeUp
      && !this.roomEdit && !this.yardEdit && !this.roomView() && this.wx.fall === 0 && !this.forcedActivity() && lifePart(this.hourNow()) !== 'sleep'
  }
  private friendLeave() {
    const f = this.friend!
    f.phase = 'leave'; f.crossing = false; f.waiting = false; f.goAt = 0
    this.friendWalk(f.area === 'inside' ? FRIEND_DOOR : [palmSpot(this.laraXZ())])
    f.face = 'camera'; f.until = Infinity
    this.opts.onFriend?.('leave')
  }
  /**
   * LaRa といっしょに出入りする: LaRa が出かけたら、少し遅れてドアから外へ。LaRa が帰りはじめたら、ドアのそばで待って、いっしょに中へ。
   * 外で LaRa が次の場所へ向かったら、ついていく
   */
  private friendFollow(t: number) {
    const f = this.friend!
    if (f.phase === 'leave') return
    const going = this.area === 'outside' || this.residentState === 'outside'
    f.outAt = !going ? -1 : f.outAt < 0 ? t : f.outAt
    if (f.goAt && t > f.goAt) { f.goAt = 0; if (this.canGoPlay()) this.goOutside() }
    if (f.crossing) return
    const p = f.group.position
    if (f.area === 'inside' && going) {
      // LaRa が先。友達は、ひと呼吸おいてから追いかける
      if (t < f.outAt + 1) return
      const [x, z] = DOOR_WAIT.left
      f.path = [...this.friendNodes('door'), { p: new THREE.Vector3(DOOR_SPOT[0], 0, DOOR_SPOT[1]), to: 'outside' }, ...this.friendRoute(DOOR_SPOT, [x, z])]
      f.crossing = true; f.pose = null; f.prop = 'none'
      f.leaveAt = Math.max(f.leaveAt, t + 75)   // 出てすぐに帰らない
      if (!f.invited) this.opts.onFriend?.('follow')
      f.invited = true
    } else if (f.area === 'outside' && !going) {
      f.path = [...this.friendRoute([p.x, p.z], DOOR_SPOT), { p: new THREE.Vector3(...NODES.door), node: 'door', to: 'inside' }, { p: new THREE.Vector3(...NODES.E), node: 'E' }]
      f.crossing = true; f.waiting = false; f.pose = null; f.prop = 'none'
    } else if (f.area === 'outside') {
      if (this.out.home && !f.waiting) {
        f.waiting = true
        // LaRa が歩いてくる方と、反対の側で待つ（テラスの方から帰ってくるなら左、浜辺や花壇からなら右）
        this.friendWalk([this.laraXZ()[0] > 4 ? DOOR_WAIT.left : DOOR_WAIT.right])
        f.face = 'lara'; f.play = null; f.until = Infinity
      } else if (!this.out.home && f.waiting) { f.waiting = false; f.until = t }
      else if (f.phase === 'play' && !f.waiting && !f.path.length && this.out.dest !== f.laraDest) { f.laraDest = this.out.dest; f.until = Math.min(f.until, onPier(p.x, p.z) ? t : t + 0.6 + Math.random() * 1.6) }   // 桟橋はせまいので、先に降りる
    }
  }
  /** 友達が驚かせたときの LaRa: 跳ねて「!」（寝ていたら起きる）。話しかけられている間は驚かない */
  private surpriseResident() {
    if (this.listening || !this.resident) return
    const t = this.lastT, spot = SPOTS[this.residentState]
    this.gesture = null
    this.react = spot.sleeping && this.arrivedAt >= 0 ? { pose: 'wake', until: t + 3 } : { pose: 'hop', until: t + 1.2 }
    this.showEmote('!')
    this.holdResident(6)
  }
  private removeFriend() {
    const f = this.friend
    if (!f) return
    this.scene.remove(f.group)
    this.hotspots = this.hotspots.filter((h) => h !== f.group)
    f.fig.dispose()
    this.friend = null
    this.opts.onFriend?.('gone')
  }
  /** 毎フレーム: 友達を歩かせ、着いたら仕草。来たら LaRa のそばへ行って驚かせ、しばらく（中でも外でも）遊んで帰る */
  private updateFriend(t: number, dt: number) {
    const f = this.friend
    if (!f) return
    // 出入りの大きさ（ぽんと現れて、すっと消える）
    const wantScale = f.phase === 'leave' && !f.path.length ? 0 : 1
    f.scale += (wantScale - f.scale) * Math.min(1, dt * 6)
    f.group.scale.setScalar(Math.max(0.001, f.scale))
    if (f.phase === 'leave' && !f.path.length && f.scale < 0.02) { this.removeFriend(); return }
    this.friendFollow(t)
    const p = f.group.position, lara = this.resident?.position
    // 外で LaRa から離れているとき・追いかけているときは、走る
    const run = f.area === 'outside' && !!lara && (f.phase === 'enter' || f.crossing || Math.hypot(lara.x - p.x, lara.z - p.z) > 3.5)
    let walking = false, facing: number | null = null
    if (f.path.length) {
      const s = f.path[0], out = f.area === 'outside' && !s.seat && !s.to
      const d = s.p.clone().sub(p)
      if (out) d.y = 0
      const dist = d.length()
      if (dist > 0.02) { facing = Math.atan2(d.x, d.z); p.add(d.normalize().multiplyScalar(Math.min(dist, dt * (run ? 2.7 : 1.9)))); walking = true }
      else {
        if (s.node) f.at = s.node
        if (s.to) { f.area = s.to; if (s.to === 'inside') { f.leaveAt = Math.max(f.leaveAt, t + 20); this.opts.onFriend?.('comeIn') } }
        f.path.shift(); walking = f.path.length > 0
        if (!f.path.length) {
          // 着いた
          if (f.crossing) { f.crossing = false; f.until = t }
          else if (f.waiting) f.pose = 'lookaround'
          else if (f.phase === 'enter') { f.phase = 'prank'; f.face = 'lara'; f.pose = 'hop'; f.until = t + 1.4; this.surpriseResident(); this.opts.onFriend?.('prank') }
          else if (f.phase === 'play') {
            const next = f.play ?? FRIEND_PLAY[0]
            f.pose = next.pose; f.prop = next.prop ?? 'none'; f.until = t + next.stay[0] + Math.random() * (next.stay[1] - next.stay[0])
            if (next.oops) this.opts.onFriend?.('oops')
            else if (Math.random() < 0.35) this.opts.onFriend?.('idle')
          }
        }
      }
      // デッキや桟橋に上がる・降りるときは、なめらかに高さを変える
      if (out) p.y += (groundY(p.x, p.z) - p.y) * Math.min(1, dt * 14)
    } else if (f.phase === 'enter' && t > f.until && !f.waiting) {
      // 現れて跳ねたら、LaRa のそばへ忍び寄る
      this.friendWalk(f.area === 'inside' ? this.nodeNearLara() : [spotNear(this.laraXZ(), this.out.dest ? [this.out.dest] : [])])
    } else if (f.phase !== 'leave' && t > f.until && !f.waiting) {
      if (t > f.leaveAt) this.friendLeave()
      else this.friendPlay()
    }
    if (walking && !this.opts.reducedMotion) {
      const n = Math.floor((t * 9) / Math.PI)
      if (n !== this.beat.friend) { this.beat.friend = n; this.opts.onSound?.({ kind: 'step', surface: f.area === 'inside' ? 'wood' : groundKind(p.x, p.z), soft: true }) }
    }
    if (!walking) {
      const face = f.face
      if (face === 'lara') facing = lara ? Math.atan2(lara.x - p.x, lara.z - p.z) : this.faceYaw
      else facing = face === 'camera' ? this.faceYaw : face
    }
    // 雨の日の外では、傘をさす
    f.fig.setProp(f.area === 'outside' && this.umbrellaUp() ? 'umbrella' : f.prop)
    // 夜空を見る間、カメラのすぐそばを通るあいだは見せない（LaRa と同じ）
    const c = this.camera.position
    f.group.visible = !(this.skyWatch && this.camMode() === 'sky' && Math.hypot(p.x - c.x, p.z - c.z) < SKY_NEAR)
    if (f.react && t > f.react.until) f.react = null
    if (t >= f.blinkAt) { f.blinkUntil = t + 0.14; f.blinkAt = t + 2.5 + Math.random() * 4 }
    f.fig.setExpression({ blink: t < f.blinkUntil, worried: f.pose === 'trip' && !walking, sleeping: false })
    f.fig.update(t, dt, {
      walking, facing, reduced: !!this.opts.reducedMotion, pose: walking ? undefined : f.react?.pose ?? f.pose ?? 'stand',
      dance: !walking && f.area === 'outside' && this.tuneRun ? this.tuneDance(t) ?? undefined : undefined,
      skip: walking && (f.phase === 'enter' || run), sleepSide: 1, waving: !walking && f.phase === 'leave', brewing: false, sleeping: false, worried: false,
    })
    this.invalidate()
  }

  /** 花壇を今の数（counts.garden）の段階にする。前より育ったマスは、ぽんと育って、きらっと音がする */
  private showGarden() {
    const want = this.counts.garden
    let grew = 0
    this.gardenPlots.forEach((p, i) => {
      const stage = want ? Math.max(0, Math.min(GARDEN_FULL, Math.floor(want[i] ?? 0))) : GARDEN_FULL
      if (stage === p.stage) return
      p.stages.forEach((g, k) => { g.visible = k === stage - 1 })
      if (stage > p.stage && !this.opts.reducedMotion) { this.bounces.push({ g: p.plot, t: -grew * 0.3, grow: true }); p.plot.scale.setScalar(GROW_FROM); grew++; this.gardenGrew++ }
      p.stage = stage
    })
    if (grew) this.opts.onSound?.({ kind: 'emote', ch: '☆' })
  }
  /** 花壇の、次に育つマスのあたりが画面に見えているか（育ったことを LaRa が教えるのは、見えているときだけ） */
  gardenInView(): boolean {
    const next = this.gardenPlots.find((p) => p.stage < GARDEN_FULL) ?? this.gardenPlots[this.gardenPlots.length - 1]
    if (!next || !this.shown(next.plot)) return false
    next.plot.getWorldPosition(this.tmp)
    if (this.behindShop(this.tmp)) return false
    this.tmp.project(this.camera)
    return Math.abs(this.tmp.x) < 0.9 && Math.abs(this.tmp.y) < 0.88 && this.tmp.z < 1
  }
  /**
   * 見たい点が、お店の向こうに隠れているか（指で回して裏から見ているとき など）:
   * 壁と屋根をかぶせている間は建物ぜんぶ、外している間は、立っている壁だけがさえぎる
   */
  private behindShop(p: THREE.Vector3): boolean {
    const cam = this.camera.position, at = { x: p.x, y: p.y + 0.3, z: p.z }
    if (this.shellK > 0.5) return shopHides(cam, at)
    return wallsCrossed(cam, at).some((w) => this.wallK[w] > 0.5)
  }

  /**
   * テラスの家具を今の数（counts.terrace）だけ見せる。あとから届いたものは、足元からぽんと大きくなって、きらっと音がする
   * （お店を作ってはじめに数を受け取ったときは、もう届いているものとして、そのまま置く）
   */
  private showTerrace() {
    if (this.counts.terrace === undefined) return
    const n = Math.max(0, Math.min(this.terracePieces.length, Math.floor(this.counts.terrace) || 0))
    const pop = this.terraceSet && !this.opts.reducedMotion
    this.terraceSet = true
    if (n === this.terraceShown) return
    let came = 0
    this.terracePieces.forEach((g, i) => {
      const on = i < n
      if (on && !g.visible && pop) { this.bounces.push({ g, t: -came * 0.3, grow: true }); g.scale.setScalar(GROW_FROM); came++ }
      g.visible = on
    })
    if (came) this.opts.onSound?.({ kind: 'emote', ch: '☆' })
    this.terraceShown = n
    this.shadowDirty = true
  }
  /**
   * 花束を今の数（counts.bouquets）だけ飾る（features/home/bouquets.ts）。あとからふえたものは、ぽんと大きくなって、きらっと音がする。
   * 新しい花束に替わる花びんは、中身を作り直す
   */
  private showBouquets() {
    if (this.counts.bouquets === undefined) return
    const count = Math.max(0, Math.floor(this.counts.bouquets) || 0)
    const pop = this.bouquetSet && !this.opts.reducedMotion
    this.bouquetSet = true
    let came = 0
    this.bouquets.forEach((b, i) => {
      const n = bouquetAt(i, count)
      if (n === b.n) return
      for (const c of [...b.g.children]) { c.removeFromParent(); c.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }
      if (n) { buildBouquet(this.kit(), b.g, seasonOf(today()), n); this.mergeStatic(b.g) }
      b.g.visible = n > 0
      if (n > b.n && pop) { this.bounces.push({ g: b.g, t: -came * 0.3, grow: true }); b.g.scale.setScalar(GROW_FROM); came++ }
      b.n = n
    })
    if (came) this.opts.onSound?.({ kind: 'emote', ch: '☆' })
    this.shadowDirty = true
  }
  /** n こめの花束を飾る場所が、画面に見えているか（飾るのは、見えているときだけ） */
  bouquetInView(n: number): boolean {
    const b = this.bouquets[BOUQUET_SPOTS.indexOf(bouquetSpot(n))]
    if (!b || !this.shown(b.g.parent)) return false
    b.g.getWorldPosition(this.tmp).y += 0.2
    if (this.behindShop(this.tmp)) return false
    this.tmp.project(this.camera)
    return Math.abs(this.tmp.x) < 0.92 && this.tmp.y > -0.62 && this.tmp.y < 0.85 && this.tmp.z < 1
  }
  /** LaRa の木を植える（形は treePieces.ts。姿を決めるのは showTree） */
  private buildTree(out: THREE.Group) {
    const tr = buildLaraTree(this.kit()), h = this.hot('tree')
    h.position.set(TREE.at[0], 0, TREE.at[1]); h.rotation.y = TREE.face; h.add(tr.g); out.add(h)
    // 種や芽のうちは小さいので、押しやすいように見えない当たりを足す
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.7, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    hit.position.y = 0.35; hit.castShadow = false; h.add(hit)
    this.finishHot(h)
    h.visible = false
    this.tree = { ...tr, hot: h, level: -1, size: 1, swingA: 0 }
  }
  /**
   * LaRa の木を、みんなの来店の合計（counts.tree）の姿にする。段の中では、だまって少しずつ大きくなる。
   * 段が上がったら、木がぽんと大きくなって、新しい贈りものも足元から出てくる（はじめに受け取ったときは、もう育っているものとして、そのまま出す）
   */
  private showTree() {
    const tr = this.tree, n = this.counts.tree
    if (!tr || n === undefined) return
    const l = treeLevel(n), was = tr.level
    tr.level = l; tr.size = treeSize(l, treeProgress(n))
    tr.hot.visible = true
    shapeTree(tr, l, tr.size)
    tr.pool.visible = l >= 1 && this.festoonMat.emissiveIntensity > 0.5
    if (was >= 0 && l > was && !this.opts.reducedMotion) {
      const body = [tr.sprout, tr.young, tr.full][Math.min(2, l - 1)]
      // 木そのものは、今までの大きさから新しい大きさへ、ぽんとのびる。贈りものは、少し遅れて順番に
      this.treeGrow = { g: body, t: 0, size: tr.size }
      tr.gifts.slice(was, l).forEach((g, i) => { this.bounces.push({ g, t: -0.5 - i * 0.3, grow: true }); g.scale.setScalar(GROW_FROM) })
    }
    if (was >= 0 && l > was) this.opts.onSound?.({ kind: 'emote', ch: '☆' })
    this.shadowDirty = true
  }
  /** 木の動き: 葉が風でそよぐ・小鳥がときどき動く・ブランコがゆれる（LaRa が乗ると、大きくこぐ） */
  private stepTree(t: number, dt: number) {
    const tr = this.tree
    if (!tr || !tr.hot.visible) return
    const gr = this.treeGrow
    if (gr) {
      gr.t += dt
      const k = Math.min(1, gr.t / 0.9), ease = 1 - Math.pow(1 - k, 3) * Math.cos(k * 7)
      gr.g.scale.setScalar(gr.size * (0.62 + 0.38 * ease))
      if (k >= 1) { gr.g.scale.setScalar(gr.size); this.treeGrow = null; this.shadowDirty = true }
    }
    if (this.opts.reducedMotion) return
    if (tr.level >= 2) { const w = 0.012 + this.wx.fall * 0.01; tr.crowns.forEach((c, i) => { c.rotation.z = Math.sin(t * 0.9 + i) * w; c.rotation.x = Math.sin(t * 0.63 + 1) * w * 0.7 }) }
    if (tr.level >= 5) tr.birds.forEach((b, i) => {
      // 7 秒に 1 回くらい、ぴょこっと跳ねて向きを変える
      const c = (t + i * 3.1) % 7, hop = c < 0.36 ? Math.sin((c / 0.36) * Math.PI) : 0
      b.position.y = (b.userData.y ??= b.position.y) + hop * 0.07
      b.rotation.y = (b.userData.ry ??= b.rotation.y) + Math.sin(Math.floor((t + i * 3.1) / 7) * 2.4) * 0.7
    })
    if (tr.level >= 3) {
      const riding = this.onSwing(), L = swingLength(tr.size)
      // だれも乗っていないときは、風でほんの少し。乗っていると、少しずつ大きく
      tr.swingA += ((riding ? 0.42 : 0.03) - tr.swingA) * Math.min(1, dt * (riding ? 0.55 : 0.9))
      tr.swing.rotation.x = -Math.sin(t * Math.sqrt(9.8 / L) * 0.72) * tr.swingA
    }
  }
  /** LaRa がブランコに座っている */
  private onSwing() { return this.area === 'outside' && this.out.spot?.id === 'swing' && this.arrivedAt >= 0 && !this.out.path.length && !this.out.seat }
  /** ブランコに座っている LaRa を、ゆれる板に合わせて動かす */
  private rideSwing(p: THREE.Vector3) {
    const tr = this.tree
    if (!tr || tr.level < 3) return
    const L = swingLength(tr.size), a = tr.swing.rotation.x, [x, z] = treeAt(TREE.swing[0], TREE.swing[1] - Math.sin(a) * L)
    p.set(x, TREE.swingSeat - 0.14 + (1 - Math.cos(a)) * L, z)
  }
  /** LaRa が、公園のブランコに座っている / すべり台で遊んでいる（はしごを上りきってから） */
  private onParkSwing() { return this.area === 'outside' && this.out.spot?.id === 'parkswing' && this.arrivedAt >= 0 && !this.out.path.length && !this.out.seat }
  private onSlide() { return this.area === 'outside' && this.out.spot?.id === 'slide' && this.arrivedAt >= 0 && !this.out.path.length && !this.out.seat && !this.out.home }
  /** 公園のブランコをゆらす: だれも乗っていない板は、風でほんの少し。LaRa が乗っている板は、少しずつ大きく */
  private stepPark(t: number, dt: number) {
    const pk = this.park
    if (!pk || this.opts.reducedMotion || !this.shown(pk.g)) return
    const L = PARK_SWING.h - PARK_SWING.seat, riding = this.onParkSwing()
    pk.swings.forEach((sw, i) => {
      const on = riding && i === 0
      pk.a[i] += ((on ? 0.44 : 0.03) - pk.a[i]) * Math.min(1, dt * (on ? 0.55 : 0.9))
      sw.rotation.x = -Math.sin(t * Math.sqrt(9.8 / L) * 0.72 + i * 1.9) * pk.a[i]
    })
  }
  /** ブランコに座っている LaRa を、ゆれる板に合わせて動かす */
  private rideParkSwing(p: THREE.Vector3) {
    const pk = this.park
    if (!pk) return
    const L = PARK_SWING.h - PARK_SWING.seat, a = pk.swings[0].rotation.x
    p.set(PARK_SWING.x + PARK_SWING.seats[0], PARK_SWING.seat - 0.14 + (1 - Math.cos(a)) * L, PARK_SWING.z - Math.sin(a) * L)
  }
  /**
   * すべり台: 台の上でひと息 → すべる → 下でひと息 → 立って、わきを歩いてはしごへ → 上る、をくり返す。
   * 返すのは、歩いているか・向き（null なら、すべる向きのまま）。台の上とすべっている間（high）は、次のことを始めない
   */
  private rideSlide(p: THREE.Vector3, dt: number): { walking: boolean; facing: number | null } {
    const pk = this.park!, { top, end, off, lane, foot } = SLIDE_AT
    const v = (a: [number, number, number]) => new THREE.Vector3(...a)
    const len = (a: [number, number, number], b: [number, number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    // 1 周の道のり（from → to を dur 秒で。walk: 歩く / ease: はじめはゆっくり、だんだん速く）
    const legs: { from: [number, number, number]; to: [number, number, number]; dur: number; walk?: boolean; ease?: boolean; high?: boolean }[] = [
      { from: top, to: top, dur: 1.5, high: true },
      { from: top, to: end, dur: 1.0, ease: true, high: true },
      { from: end, to: end, dur: 1.2 },
      { from: end, to: off, dur: 0.4, walk: true },
      { from: off, to: lane[0], dur: len(off, lane[0]) / 1.6, walk: true },
      { from: lane[0], to: lane[1], dur: len(lane[0], lane[1]) / 1.6, walk: true },
      { from: lane[1], to: foot, dur: len(lane[1], foot) / 1.6, walk: true },
      { from: foot, to: top, dur: len(foot, top) / 1.2, walk: true, high: true },
    ]
    const total = legs.reduce((sum, l) => sum + l.dur, 0)
    pk.u = (pk.u + dt) % total
    let u = pk.u, leg = legs[0]
    for (const l of legs) { leg = l; if (u < l.dur) break; u -= l.dur }
    const k = leg.dur > 0 ? Math.min(1, u / leg.dur) : 1
    p.copy(v(leg.from)).lerp(v(leg.to), leg.ease ? k * k : k)
    pk.high = !!leg.high
    const dx = leg.to[0] - leg.from[0], dz = leg.to[2] - leg.from[2]
    return { walking: !!leg.walk, facing: leg.walk && Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : null }
  }
  /** LaRa の木が、画面の真ん中あたりに見えているか（育ったところを見せるのは、見えているときだけ） */
  treeInView(): boolean {
    const tr = this.tree
    if (!tr || !this.shown(tr.hot.parent)) return false
    this.tmp.set(TREE.at[0], tr.level >= 2 ? 1.5 : 0.5, TREE.at[1])
    if (this.behindShop(this.tmp)) return false
    this.tmp.project(this.camera)
    return Math.abs(this.tmp.x) < 0.8 && Math.abs(this.tmp.y) < 0.8 && this.tmp.z < 1
  }

  /**
   * カタログで買った飾りのうち、いま島に置くもの（features/home/shells.ts の id）。あとから増えたものは、足元からぽんと大きくなって、きらっと音がする
   * （お店を作ってはじめに受け取ったときは、もう置いてあるものとして、そのまま置く）
   */
  setDecor(ids: readonly string[], delay = 0) {
    const want = new Set(ids.filter((id) => this.decorPieces.has(id)))
    const later = this.decorSet, still = !!this.opts.reducedMotion
    this.decorSet = true
    let came = 0
    for (const [id, g] of this.decorPieces) {
      const coming = this.bounces.findIndex((b) => b.pop && b.g === g)
      if (!want.has(id)) {
        // しまう: 現れる途中だったものも、やめる
        if (coming >= 0) { this.bounces.splice(coming, 1); g.scale.setScalar(1) }
        g.visible = false
        continue
      }
      if (g.visible || coming >= 0) continue
      if (later && !still) { this.bounces.push({ g, t: -0.001 - delay * 2.2 - came * 0.3, grow: true, pop: true }); g.scale.setScalar(GROW_FROM) }
      else { g.visible = true; if (later && !came) this.opts.onSound?.({ kind: 'emote', ch: '☆' }) }
      came++
    }
    this.decorOn = want
    this.shadowDirty = true
    this.stepDecor(this.lastT)
    this.invalidate()
  }
  /**
   * カタログで買ったばかりの飾りを見せる: カメラがそこへ寄って、飾りが足元からぽんと現れる。少ししたら、いつもの眺めに戻る。
   * 釣りの間・動きを減らす設定では、カメラは動かさずに置くだけ。いつもの眺めに戻るまでの時間（ms。動かさなかったら 0）を返す
   */
  showDecor(id: string): number {
    if (!this.decorPieces.has(id)) return 0
    const move = !this.opts.reducedMotion && !this.fishOn && !this.closeUp
    if (!this.decorOn.has(id)) this.setDecor([...this.decorOn, id], move ? DECOR_SHOW.wait : 0)
    if (!move) return 0
    const [x, z] = id === 'lights' ? [(PIER.x0 + PIER.x1) / 2, (PIER.z0 + PIER.z1) / 2] : DECOR_AT[id as keyof typeof DECOR_AT]
    this.focus = { target: new THREE.Vector3(x, id === 'furin' ? FURIN_Y - 0.4 : 0.5, z), radius: THREE.MathUtils.clamp(this.roomCam.radius * 0.5, 7, 13) * (id === 'furin' || id === 'haniwa' ? 0.75 : 1), until: this.clock.elapsedTime + DECOR_SHOW.stay, slow: true }
    this.decorShows++
    this.invalidate()
    return DECOR_SHOW.stay * 1000
  }
  /** 釣りのうきを替える（null = いつもの赤と白） */
  setFloat(id: string | null) {
    const use = id && this.floatLooks.has(id) ? id : 'plain'
    for (const [k, o] of this.floatLooks) o.visible = k === use
    this.floatId = use
  }
  /** カタログの飾りの場所が、画面の真ん中あたりに見えているか */
  decorInView(id: string): boolean {
    const g = this.decorPieces.get(id)
    if (!g || !g.visible || !this.shown(g.parent)) return false
    g.getWorldPosition(this.tmp); this.tmp.y += 0.3
    if (this.behindShop(this.tmp)) return false
    this.tmp.project(this.camera)
    return Math.abs(this.tmp.x) < 0.9 && Math.abs(this.tmp.y) < 0.9 && this.tmp.z < 1
  }
  /** LaRa が、ある場所のすぐそばにいるか（外で案内した先に着いたかを見る） */
  residentNear(x: number, z: number, r = 1.2): boolean {
    const p = this.resident?.position
    return !!p && Math.hypot(p.x - x, p.z - z) < r
  }
  /** テラスの i 番目の家具の場所が、画面の真ん中あたりに見えているか（届いた家具を見せるのは、見えているときだけ） */
  terraceInView(i: number): boolean {
    const g = this.terracePieces[Math.max(0, Math.min(this.terracePieces.length - 1, Math.floor(i) || 0))]
    if (!g || !this.shown(g.parent)) return false
    g.getWorldPosition(this.tmp).add(g.userData.view as THREE.Vector3)
    if (this.behindShop(this.tmp)) return false
    this.tmp.project(this.camera)
    return Math.abs(this.tmp.x) < 0.8 && this.tmp.y > -0.6 && this.tmp.y < 0.72 && this.tmp.z < 1
  }

  residentScreenPos(): { x: number; y: number } | null {
    if (!this.resident || !this.figure) return null
    this.resident.updateMatrixWorld()
    this.figure.headTop(this.tmp)
    this.tmp.project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.clearTimeout(this.lostTimer)
    this.ro.disconnect()
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      // 看板など、面ごとに違うマテリアルのものも忘れずに
      for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) { const mm = mat as THREE.MeshStandardMaterial; mm.map?.dispose(); mm.dispose() }
    })
    this.mats.forEach((m) => m.dispose())
    this.driftGlint?.dispose()
    this.seaTex.dispose(); this.festoonMat.dispose(); this.pendantMat.dispose(); this.emoteTex.dispose()
    this.roomTex.forEach((tx) => tx.dispose()); this.roomTex.clear()
    this.outWindowMat.dispose(); this.inWindowMat.dispose(); this.seaMat.dispose(); this.shallowMat.dispose()
    this.figure?.dispose()
    this.friend?.fig.dispose()
    this.renderer.dispose()
    // forceContextLoss() は呼ばない: ソフトウェア描画（テスト環境）では数秒止まり、画面の切り替えが引っかかる。canvas を外せば文脈はまもなく回収される
    this.el.remove()
  }

  // ---------- building ----------
  private M(color: number, o: MatOpts = {}): THREE.MeshStandardMaterial {
    const k = color + JSON.stringify(o)
    let m = this.mats.get(k) as THREE.MeshStandardMaterial | undefined
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color, roughness: o.rough ?? 0.9, metalness: o.metal ?? 0, flatShading: !!o.flat, transparent: o.alpha !== undefined, opacity: o.alpha ?? 1,
        emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
      })
      this.mats.set(k, m)
    }
    return m
  }
  private place<T extends THREE.Mesh>(p: THREE.Object3D, mesh: T, x: number, y: number, z: number, o: PlaceOpts): T {
    mesh.position.set(x, y, z)
    if (o.ry) mesh.rotation.y = o.ry
    if (o.rx) mesh.rotation.x = o.rx
    if (o.rz) mesh.rotation.z = o.rz
    if (o.sx || o.sy || o.sz) mesh.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)
    mesh.castShadow = true; mesh.receiveShadow = true
    p.add(mesh)
    return mesh
  }
  private box(p: THREE.Object3D, w: number, h: number, d: number, color: number, x: number, y: number, z: number, o: PlaceOpts = {}) {
    return this.place(p, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.M(color, o)), x, y, z, o)
  }
  private cyl(p: THREE.Object3D, rt: number, rb: number, h: number, color: number, x: number, y: number, z: number, o: PlaceOpts = {}) {
    return this.place(p, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 18), this.M(color, o)), x, y, z, o)
  }
  private sph(p: THREE.Object3D, r: number, color: number, x: number, y: number, z: number, o: PlaceOpts = {}) {
    return this.place(p, new THREE.Mesh(new THREE.SphereGeometry(r, o.seg ?? 14, o.seg ?? 10), this.M(color, o)), x, y, z, o)
  }
  private hot(id: Hotspot): THREE.Group {
    const g = new THREE.Group()
    g.userData.hot = id
    this.hotspots.push(g)
    return g
  }
  private finishHot(g: THREE.Group) { g.traverse((o) => { o.userData.hotRoot = g }) }

  /**
   * 海辺のカフェ「LaRa」: 明るいオークの床、白っぽい木の羽目板の壁、コンクリートのカウンター、
   * 海の見える大きな窓と窓辺のベンチ、ラタンのライト、電球のガーランド、植物（モンステラ・ヤシ・バナナの葉・ポトス）、
   * サーフボードやマクラメの飾り。動かない飾りは最後に材質ごとに 1 つのメッシュへまとめて軽くする（mergeStatic）。
   */
  private buildRoom() {
    const rand = makeRand(42)
    const room = new THREE.Group(); this.scene.add(room); this.roomGroup = room
    // S: 動かない飾り（最後にまとめる）。タップできる家具・数で増える物・光り方が変わる物は room に直接置く
    const S = new THREE.Group(); room.add(S)
    // 奥の壁と左の壁は、壁に付いている物（窓・看板・黒板・コルクボード・棚・額・ガーランド）ごと、ひとまとまりにしておく:
    // カメラが裏へ回ったら、その壁だけを下げて中を見せる（stepWalls）。SB / SL はその中の「動かない飾り」（最後にまとめる）
    const WB = new THREE.Group(), WL = new THREE.Group(); room.add(WB, WL); this.wallG.back = WB; this.wallG.left = WL
    const SB = new THREE.Group(), SL = new THREE.Group(); WB.add(SB); WL.add(SL)
    const { box, cyl, sph } = { box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this) }
    const lo = { seg: 8 }

    // ---------- 床・壁 ----------
    // 部屋は x −3.4〜4.6、z −2.8〜5.5（手前＝玄関側と右に広い）。奥の壁 z = −2.67、左の壁 x = −3.27
    box(S, 8.0, 0.35, 8.3, C.sand, 0.6, -0.18, 1.35)                          // 土台は砂浜の色
    for (let i = 0; i < 12; i++) sph(S, 0.05 + rand() * 0.03, [C.shell, C.coral, C.white][i % 3], -3.25 + rand() * 7.7, 0.0, 5.42 + rand() * 0.04, { seg: 6, sy: 0.45 })
    const floor = box(S, 7.6, 0.06, 7.9, C.oak, 0.6, 0.03, 1.35); floor.castShadow = false
    for (let i = 0; i < 19; i++) box(S, 0.015, 0.004, 7.9, C.oakLine, -2.8 + i * 0.4, 0.062, 1.35).castShadow = false
    box(SB, 7.6, 3.1, 0.14, C.wall, 0.6, 1.55, -2.67)
    box(SL, 0.14, 3.1, 7.9, C.wall, -3.27, 1.55, 1.35)
    // 羽目板の横線（内側と、外から見える側）
    for (let i = 0; i < 13; i++) {
      const y = 0.32 + i * 0.22
      box(SB, 7.6, 0.012, 0.012, C.plank, 0.6, y, -2.598).castShadow = false
      box(SL, 0.012, 0.012, 7.9, C.plank, -3.198, y, 1.35).castShadow = false
      box(SB, 7.6, 0.014, 0.014, C.plank, 0.6, y - 0.02, -2.744).castShadow = false
      box(SL, 0.014, 0.014, 7.9, C.plank, -3.344, y - 0.02, 1.35).castShadow = false
    }
    box(SB, 7.6, 0.14, 0.05, C.oakD, 0.6, 0.1, -2.58); box(SL, 0.05, 0.14, 7.9, C.oakD, -3.18, 0.1, 1.35)   // 幅木
    // 奥と左の壁が出会う角の柱（外から見たとき用。内側からは壁に隠れる）
    box(SB, 0.2, 3.1, 0.2, C.whiteWood, ROOM.x0 + 0.07, 1.55, ROOM.z0 + 0.07)
    // 外から見た、海の見える窓（内側の窓と同じ場所。夜は明かりが灯る）
    this.place(SB, new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.24, 0.04), this.outWindowMat), 3.0, 1.55, -2.75, {})
    box(SB, 1.9, 0.08, 0.1, C.whiteWood, 3.0, 2.21, -2.78); box(SB, 1.9, 0.08, 0.14, C.whiteWood, 3.0, 0.89, -2.79)
    for (const dx of [-0.91, 0, 0.91]) box(SB, 0.07, 1.24, 0.08, C.whiteWood, 3.0 + dx, 1.55, -2.78)
    // ジュートの丸いラグ
    const rug = cyl(S, 1.1, 1.1, 0.02, C.jute, 0.3, 0.07, 2.3, { seg: 40, rough: 1 }); rug.castShadow = false
    for (const r of [0.65, 0.95]) { const t = this.place(S, new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 4, 40), this.M(C.juteD)), 0.3, 0.082, 2.3, { rx: Math.PI / 2 }); t.castShadow = false }
    // 玄関マット（手前の縁の右、郵便受けの横）
    box(S, 1.1, 0.03, 0.7, C.jute, 3.0, 0.075, 4.95, { rough: 1 }).castShadow = false
    for (const dz of [-0.26, 0.26]) box(S, 1.0, 0.004, 0.02, C.juteD, 3.0, 0.092, 4.95 + dz).castShadow = false

    // ---------- 海の見える大きな窓 + 窓辺のベンチ（夜の寝床） ----------
    const win = new THREE.Group(); WB.add(win); win.position.set(3.0, 1.55, -2.585)
    this.seaCanvas.width = 512; this.seaCanvas.height = 384
    this.seaTex.colorSpace = THREE.SRGBColorSpace
    const view = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.24), new THREE.MeshBasicMaterial({ map: this.seaTex, toneMapped: false }))
    view.position.z = 0.005; win.add(view)
    const winS = new THREE.Group(); SB.add(winS); winS.position.copy(win.position)
    box(winS, 1.9, 0.08, 0.1, C.whiteWood, 0, 0.66, 0.03); box(winS, 1.9, 0.08, 0.1, C.whiteWood, 0, -0.66, 0.03)
    box(winS, 0.08, 1.4, 0.1, C.whiteWood, -0.91, 0, 0.03); box(winS, 0.08, 1.4, 0.1, C.whiteWood, 0.91, 0, 0.03)
    box(winS, 0.04, 1.24, 0.06, C.whiteWood, 0, 0, 0.02)
    box(winS, 2.05, 0.05, 0.22, C.oak, 0, -0.72, 0.1)                               // 窓台
    // 窓台の小物: 貝殻・多肉の小鉢・流木
    sph(winS, 0.05, C.shell, -0.7, -0.67, 0.12, { seg: 6, sx: 1.3, sy: 0.6 }); sph(winS, 0.04, C.coral, -0.58, -0.68, 0.14, { seg: 6, sy: 0.6 })
    for (const [x, c] of [[0.55, C.terracotta], [0.75, C.white]] as [number, number][]) {
      cyl(winS, 0.06, 0.05, 0.09, c, x, -0.65, 0.12, lo)
      for (let k = 0; k < 5; k++) { const a = k * 1.26; sph(winS, 0.035, C.succulent, x + Math.cos(a) * 0.03, -0.59, 0.12 + Math.sin(a) * 0.03, { seg: 6, sy: 1.4 }) }
    }
    cyl(winS, 0.02, 0.025, 0.4, C.driftwood, -0.15, -0.68, 0.14, { rz: Math.PI / 2 - 0.08, seg: 6 })
    // 窓辺のベンチ（座面 y≈0.45、クッションの上 y≈0.52）
    const bench = new THREE.Group(); S.add(bench); bench.position.set(3.0, 0, -2.3)
    box(bench, 1.8, 0.36, 0.52, C.whiteWood, 0, 0.18, 0)
    for (const x of [-0.45, 0.45]) box(bench, 0.8, 0.26, 0.01, C.plank, x, 0.18, 0.262)
    box(bench, 1.86, 0.06, 0.58, C.oak, 0, 0.39, 0.01)
    box(bench, 0.84, 0.08, 0.5, C.cushionA, -0.44, 0.46, 0.02, { rough: 1 }); box(bench, 0.84, 0.08, 0.5, C.cushionB, 0.44, 0.46, 0.02, { rough: 1 })
    box(bench, 0.34, 0.3, 0.12, C.coral, -0.72, 0.62, -0.16, { rx: -0.2, rz: 0.12, rough: 1 }); box(bench, 0.32, 0.28, 0.12, C.sea, 0.72, 0.61, -0.16, { rx: -0.2, rz: -0.1, rough: 1 })
    // ウクレレ（ベンチに立てかけ）
    // 弾くときに手に取って隠すので、まとめない（room に直接置く）
    const uke = new THREE.Group(); room.add(uke); uke.position.set(3.97, 0.02, -2.02); uke.rotation.set(-0.25, -0.4, 0.12); this.ukeDecor = uke
    sph(uke, 0.13, C.ukulele, 0, 0.14, 0, { seg: 10, sz: 0.35 }); sph(uke, 0.1, C.ukulele, 0, 0.32, 0, { seg: 10, sz: 0.35 })
    cyl(uke, 0.03, 0.03, 0.02, C.ink, 0, 0.19, 0.045, { rx: Math.PI / 2, seg: 10 }); box(uke, 0.05, 0.36, 0.03, C.oakD, 0, 0.58, 0)

    // バランスボール（ミント）: カウンターの右、窓辺のベンチの手前の床。LaRa が遊ぶときは自分のボールを動かすので、隠せるよう room に直接置く。
    // LaRa と同じトゥーンの見た目（入れ替わっても変わらない）。下は LaRa の足元（床の点 y=0）と同じ高さ
    // つつくと、LaRa がやってきて、こっちへける（tapBall）。指で押しやすいように、見えない大きめの当たりを付ける
    const ball = this.hot('ball'); ball.position.set(BALL_X, BALL_R, BALL_Z); ball.rotation.y = BALL_FACE; ball.add(buildBalanceBall()); room.add(ball); this.ballDecor = ball
    const ballHit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    ballHit.castShadow = false; ball.add(ballHit)
    this.finishHot(ball)

    // ---------- 看板 ----------
    this.buildSign(WB, WL)

    // ---------- コンクリートのカウンター ----------
    const counter = new THREE.Group(); room.add(counter); counter.position.set(-0.7, 0, 0.35)
    const cS = new THREE.Group(); S.add(cS); cS.position.copy(counter.position)
    // 前がわは、ガラスのショーケース（sweetPieces.ts）。そのまわりだけ、コンクリート
    for (const [w, h, d, x, y, z] of [[3.0, 0.88, 0.42, 0, 0.5, -0.19], [0.4, 0.88, 0.38, -1.3, 0.5, 0.21], [0.4, 0.88, 0.38, 1.3, 0.5, 0.21], [2.2, 0.13, 0.38, 0, 0.125, 0.21]]) {
      this.place(cS, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.concreteMat()), x, y, z, {})
    }
    const sweets = this.hot('sweets'); counter.add(sweets)
    this.sweetCase = new SweetCase(this.kit(), cS, sweets); this.finishHot(sweets)
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.08, 0.96), this.concreteMat(true)); this.place(cS, top, 0, 0.955, 0, {})
    box(cS, 3.0, 0.06, 0.74, C.oak, 0, 0.03, -0.01)                                    // 足元の木の台輪
    for (const x of [-1.3, 1.3]) for (const y of [0.3, 0.7]) cyl(cS, 0.018, 0.018, 0.012, C.concreteD, x, y, 0.401, { rx: Math.PI / 2, seg: 8 })   // 打ち放しのセパ穴
    // 多肉の小鉢とハイビスカスの花瓶
    cyl(cS, 0.07, 0.06, 0.1, C.white, -0.45, 1.04, 0.28, lo)
    for (let k = 0; k < 6; k++) { const a = k * 1.05; sph(cS, 0.04, C.succulent, -0.45 + Math.cos(a) * 0.035, 1.11, 0.28 + Math.sin(a) * 0.035, { seg: 6, sy: 1.5 }) }
    // おかしを作る間は、花瓶とサンドイッチをどけておく（setSweetsOn）
    const aside = new THREE.Group(), aS = new THREE.Group(); counter.add(aside); aside.add(aS)
    cyl(aS, 0.05, 0.06, 0.22, C.sea, 0.62, 1.1, 0.3, { seg: 12, rough: 0.4 })
    for (let k = 0; k < 3; k++) {
      const fx = 0.62 + (k - 1) * 0.07, fy = 1.3 + (k % 2) * 0.06, fz = 0.3 + (k === 1 ? -0.03 : 0.03)
      cyl(aS, 0.006, 0.006, fy - 1.2, C.leafD, fx, (fy + 1.2) / 2, fz, { seg: 4 })
      this.hibiscus(aS, fx, fy, fz, k === 1 ? C.hibiscusB : C.hibiscus, 0.07)
    }
    // コーヒーマシン（ミントのエスプレッソマシン）+ 湯気
    // さわると、お絵かきラテ（lattePieces.ts）。となりの小さなカップは、いちばんあたらしい絵
    const machine = this.hot('latte'); counter.add(machine); machine.position.set(-1.0, 0.99, -0.05)
    const mS = new THREE.Group(); machine.add(mS)
    box(mS, 0.6, 0.46, 0.42, C.mint, 0, 0.25, 0, { rough: 0.5 })
    box(mS, 0.62, 0.05, 0.44, C.chrome, 0, 0.5, 0, { rough: 0.35, metal: 0.6 })
    box(mS, 0.2, 0.08, 0.16, C.chrome, 0, 0.36, 0.25, { rough: 0.35, metal: 0.6 })
    cyl(mS, 0.02, 0.02, 0.08, C.chrome, 0.05, 0.3, 0.3, { rx: Math.PI / 2, seg: 8 })
    box(mS, 0.5, 0.02, 0.16, C.chrome, 0, 0.09, 0.2, { rough: 0.35, metal: 0.6 })
    cyl(mS, 0.035, 0.035, 0.012, C.white, -0.18, 0.4, 0.215, { rx: Math.PI / 2, seg: 12 })
    cyl(mS, 0.06, 0.045, 0.1, C.white, 0.05, 0.15, 0.2, { seg: 12 }); cyl(mS, 0.05, 0.05, 0.014, C.woodDD, 0.05, 0.205, 0.2, { seg: 12 })
    for (let i = 0; i < 3; i++) cyl(mS, 0.045, 0.035, 0.07, [C.white, C.sea, C.coral][i], -0.16 + i * 0.12, 0.555, 0, { seg: 10 })   // 上に温めているカップ
    sph(machine, 0.02, 0xe8543e, -0.22, 0.44, 0.215, { emissive: 0xe8543e, ei: 0.8, seg: 8 })
    const steamG = new THREE.Group(); machine.add(steamG); steamG.position.set(0.05, 0.22, 0.2)
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }))
      s.userData.t = i / 10; s.userData.ox = (rand() - 0.5) * 0.04
      steamG.add(s); this.steam.push(s)
    }
    this.mergeStatic(mS)
    this.latteMini = new LatteMini(this.kit()); this.latteMini.root.position.set(MINI_AT[0] - counter.position.x - machine.position.x, MINI_AT[1] - machine.position.y, MINI_AT[2] - counter.position.z - machine.position.z); machine.add(this.latteMini.root)
    this.finishHot(machine)
    this.latteCup = new LatteCup(this.kit()); this.latteCup.root.position.copy(LATTE_AT); this.latteCup.root.visible = false; room.add(this.latteCup.root)
    // ガラスドームのサンドイッチ
    const dome = new THREE.Group(); aside.add(dome); dome.position.set(0.15, 0.99, -0.02)
    const dS = new THREE.Group(); aS.add(dS); dS.position.copy(dome.position)
    cyl(dS, 0.26, 0.26, 0.03, C.oak, 0, 0.015, 0, { seg: 24 })
    const sw = new THREE.Group(); dS.add(sw); sw.position.set(0, 0.03, 0); sw.rotation.y = 0.4
    box(sw, 0.3, 0.05, 0.22, C.bread, 0, 0.025, 0); box(sw, 0.32, 0.03, 0.24, C.leaf, 0, 0.065, 0); box(sw, 0.3, 0.03, 0.22, C.brick, 0, 0.095, 0); box(sw, 0.3, 0.025, 0.22, C.mustard, 0, 0.122, 0); box(sw, 0.3, 0.06, 0.22, C.bread, 0, 0.165, 0)
    const domeGlass = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }))
    domeGlass.position.y = 0.03; dome.add(domeGlass)
    // おかしを作る台（遊びの間だけ）
    this.sweetStand = new SweetStand(this.kit()); this.sweetStand.root.position.copy(BAKE_AT); this.sweetStand.root.visible = false; room.add(this.sweetStand.root)

    // レジ + メモ帳（hotspot: add）
    const memo = this.hot('add'); counter.add(memo); memo.position.set(1.1, 0.99, 0.02)
    box(memo, 0.36, 0.22, 0.3, C.whiteWood, 0, 0.11, -0.02); box(memo, 0.3, 0.03, 0.14, C.sea, 0, 0.23, -0.04, { rx: -0.35, emissive: 0x4fa3b8, ei: 0.25 })
    box(memo, 0.24, 0.03, 0.3, C.cream, 0.02, 0.015, 0.26, { ry: -0.15 }); box(memo, 0.24, 0.005, 0.06, C.coral, 0.02, 0.035, 0.14, { ry: -0.15 })
    cyl(memo, 0.012, 0.012, 0.28, C.mustard, 0.18, 0.02, 0.26, { rz: Math.PI / 2, ry: 0.3, seg: 6 })
    this.finishHot(memo)

    // ---------- 客席: 丸テーブルとラタンのスツール ----------
    // 客席 1 はラグの上（LaRa が座る read / rest のスツール）、客席 2 は玄関寄りの右
    for (const [tx, tz, cup] of [[0.3, 2.3, C.white], [3.0, 3.2, C.sea]] as [number, number, number][]) {
      const table = new THREE.Group(); S.add(table); table.position.set(tx, 0, tz)
      cyl(table, 0.34, 0.34, 0.04, C.oak, 0, 0.72, 0, { seg: 28 }); cyl(table, 0.035, 0.035, 0.68, C.ink, 0, 0.36, 0, lo); cyl(table, 0.2, 0.22, 0.03, C.ink, 0, 0.015, 0, { seg: 16 })
      cyl(table, 0.055, 0.045, 0.08, cup, 0.1, 0.78, 0.05, { seg: 12 }); cyl(table, 0.048, 0.048, 0.01, C.woodDD, 0.1, 0.815, 0.05, { seg: 12 })
      box(table, 0.2, 0.03, 0.14, C.coral, -0.12, 0.755, -0.06, { ry: 0.4 })
      for (const [x, z] of [[-0.62, 0.12], [0.3, 0.62]] as [number, number][]) this.rattanStool(S, tx + x, tz + z)
    }

    // ---------- 壁の飾り ----------
    // サーフボード（コルクボードの上）
    const board0 = new THREE.Group(); SB.add(board0); board0.position.set(-1.75, 2.78, -2.55); board0.rotation.z = 0.04
    sph(board0, 1, C.surf, 0, 0, 0, { seg: 24, sx: 0.95, sy: 0.2, sz: 0.035 })
    box(board0, 1.7, 0.035, 0.074, C.coral, 0, 0.02, 0); box(board0, 1.6, 0.012, 0.075, C.sea, 0, -0.035, 0)
    // マクラメのタペストリー（コルクボードと黒板の間）
    const mac = new THREE.Group(); SB.add(mac); mac.position.set(-0.7, 2.25, -2.56)
    cyl(mac, 0.016, 0.016, 0.52, C.driftwood, 0, 0, 0, { rz: Math.PI / 2, seg: 6 })
    for (let i = 0; i < 9; i++) {
      const x = -0.2 + i * 0.05, len = 0.55 - Math.abs(i - 4) * 0.08
      cyl(mac, 0.007, 0.007, len, C.cord, x, -len / 2, 0.01, { seg: 4 })
      sph(mac, 0.016, C.cord, x, -0.12 - (i % 2) * 0.1, 0.012, { seg: 6 })
    }
    this.hibiscus(mac, 0, -0.08, 0.03, C.hibiscus, 0.06)
    // 左の壁の飾り棚（マグ・豆の瓶・ボトル）+ 垂れるポトス
    const wall = new THREE.Group(); SL.add(wall); wall.position.set(-3.1, 0, 1.75)
    for (const y of [1.45, 1.95]) box(wall, 0.24, 0.04, 0.9, C.oak, 0.02, y, 0)
    cyl(wall, 0.05, 0.05, 0.1, C.white, 0, 1.52, -0.3, { seg: 10 }); cyl(wall, 0.05, 0.05, 0.1, C.sea, 0, 1.52, -0.15, { seg: 10 })
    for (let i = 0; i < 3; i++) { cyl(wall, 0.055, 0.055, 0.16, C.glassJar, 0, 1.55, 0.1 + i * 0.13, { seg: 10, rough: 0.3 }); cyl(wall, 0.045, 0.045, 0.08, C.bean, 0, 1.51, 0.1 + i * 0.13, { seg: 10 }) }
    for (let i = 0; i < 3; i++) { cyl(wall, 0.04, 0.04, 0.24, [C.greenD, C.coral, C.ink][i], 0, 2.09, -0.3 + i * 0.12, { seg: 10, rough: 0.4 }); cyl(wall, 0.015, 0.015, 0.08, C.mustard, 0, 2.25, -0.3 + i * 0.12, { seg: 6 }) }
    cyl(wall, 0.08, 0.07, 0.12, C.terracotta, 0, 2.03, 0.3, { seg: 10 })
    this.vine(wall, new THREE.Vector3(0.02, 2.08, 0.3), [new THREE.Vector3(0.1, 1.8, 0.42), new THREE.Vector3(0.12, 1.4, 0.35), new THREE.Vector3(0.1, 1.05, 0.45)])
    this.vine(wall, new THREE.Vector3(0.02, 2.08, 0.26), [new THREE.Vector3(0.12, 1.85, 0.12), new THREE.Vector3(0.1, 1.55, 0.2)])
    // 玄関寄りの左の壁に小さな額（海の絵）
    box(SL, 0.04, 0.52, 0.66, C.oakD, -3.18, 1.9, 3.6); box(SL, 0.02, 0.44, 0.58, C.cream, -3.15, 1.9, 3.6)
    box(SL, 0.01, 0.16, 0.5, C.sea, -3.14, 1.82, 3.6); sph(SL, 0.05, C.mustard, -3.14, 2.02, 3.75, { seg: 8 })

    // ---------- 植物 ----------
    // ヤシ（アレカヤシ）: 奥の左の角、ラタンのバスケット
    this.basket(S, -2.8, -2.2, 0.26, 0.42)
    this.palm(S, new THREE.Vector3(-2.8, 0.4, -2.2), 9, 1.9, rand)
    // バナナの葉: 黒板と窓辺のベンチの間の角（窓で寝ている LaRa を隠さない位置）。葉は手前側へ広げる
    cyl(S, 0.2, 0.16, 0.38, C.terracotta, 0.9, 0.19, -2.3, { seg: 16 }); cyl(S, 0.18, 0.18, 0.03, C.woodDD, 0.9, 0.38, -2.3, { seg: 16 })
    for (let i = 0; i < 5; i++) this.bananaLeaf(S, new THREE.Vector3(0.9, 0.38, -2.3), 0.45 + i * 0.55, 0.5 + (i % 3) * 0.16, 0.48 + (i % 2) * 0.12)
    // モンステラ（葉 = 連続記録）: 手前の左、ラタンのバスケット
    const plant = new THREE.Group(); room.add(plant); plant.position.set(-2.45, 0, 3.0)
    this.basket(S, -2.45, 3.0, 0.25, 0.38)
    const leafGeo = this.monsteraLeafGeo()
    const leafMats = [this.M(C.monstera, { double: true }), this.M(C.monsteraD, { double: true })]
    const stemMat = this.M(C.leafD)
    const up = new THREE.Vector3(0, 1, 0), base = new THREE.Vector3(0, 0.36, 0)
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4 + 0.3, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const reach = 0.16 + (i % 4) * 0.07, h = 0.42 + (i % 5) * 0.1
      const tip = base.clone().addScaledVector(dir, reach).add(new THREE.Vector3(0, h, 0))
      const g = new THREE.Group(); plant.add(g)
      const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(base, base.clone().add(new THREE.Vector3(0, h * 0.75, 0)), tip), 8, 0.011, 4, false), stemMat)
      stem.castShadow = true; g.add(stem)
      // 葉の向き: 縦（形の +y）は外へ少し垂れる向き、表（+z）は上と外の間
      const droop = 0.3 + (i % 3) * 0.2
      const yv = dir.clone().multiplyScalar(Math.cos(droop)).addScaledVector(up, -Math.sin(droop))
      const zv = up.clone().multiplyScalar(Math.cos(droop)).addScaledVector(dir, Math.sin(droop))
      const xv = new THREE.Vector3().crossVectors(yv, zv)
      const leaf = new THREE.Mesh(leafGeo, leafMats[i % 2])
      leaf.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv, yv, zv))
      leaf.position.copy(tip); leaf.scale.setScalar(0.85 + (i % 4) * 0.13); leaf.castShadow = true
      g.add(leaf)
      this.leaves.push(g)
    }

    // ---------- 照明: ラタンのペンダント 2 つ + 電球のガーランド ----------
    const lamp = new THREE.Group(); room.add(lamp); lamp.position.set(-0.55, 3.1, 0.3)
    this.lampLight.position.set(0, -0.55, 0); lamp.add(this.lampLight)
    for (const x of [-1.0, 1.05]) {
      const y = 2.64
      cyl(S, 0.006, 0.006, 3.1 - (y + 0.19), C.ink, -0.55 + x, (3.1 + y + 0.19) / 2, 0.3, { seg: 4 })
      const shade = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.M(C.rattan, { double: true, rough: 1 }))
      this.place(S, shade, -0.55 + x, y, 0.3, { sy: 0.8 })
      for (const r of [0.2, 0.235]) this.place(S, new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 24), this.M(C.rattanD)), -0.55 + x, y + (0.24 - r) * 2.2, 0.3, { rx: Math.PI / 2 })
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), this.pendantMat); bulb.position.set(-0.55 + x, y, 0.3); room.add(bulb)
    }
    // ガーランド: 奥の壁と左の壁の上をゆるく垂れる電球（壁ごとにまとめて 1 つ、光り方は setMode で）
    let bulbGeos: THREE.BufferGeometry[] = []
    const garland = (to: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, n: number, sag: number) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= n * 3; i++) { const t = i / (n * 3); pts.push(a.clone().lerp(b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * sag, 0))) }
      this.place(to, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 6, 0.006, 4, false), this.M(C.ink)), 0, 0, 0, {}).castShadow = false
      for (let i = 1; i < n; i++) { const t = i / n; const p = a.clone().lerp(b, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * sag - 0.05, 0)); const g = new THREE.SphereGeometry(0.035, 8, 6); g.translate(p.x, p.y, p.z); bulbGeos.push(g) }
    }
    const bulbsOn = (to: THREE.Group) => { to.add(new THREE.Mesh(mergeGeometries(bulbGeos), this.festoonMat)); bulbGeos.forEach((g) => g.dispose()); bulbGeos = [] }
    garland(SB, new THREE.Vector3(-3.1, 3.02, -2.5), new THREE.Vector3(0.6, 3.02, -2.5), 10, 0.22)
    garland(SB, new THREE.Vector3(0.6, 3.02, -2.5), new THREE.Vector3(4.3, 3.02, -2.5), 10, 0.22)
    bulbsOn(WB)
    garland(SL, new THREE.Vector3(-3.1, 3.02, -2.5), new THREE.Vector3(-3.1, 3.02, 1.35), 11, 0.25)
    garland(SL, new THREE.Vector3(-3.1, 3.02, 1.35), new THREE.Vector3(-3.1, 3.02, 5.2), 11, 0.25)
    bulbsOn(WL)

    // ---------- コルクボード（hotspot: clips） ----------
    const board = this.hot('clips'); WB.add(board); board.position.set(-1.7, 1.75, -2.55)
    box(board, 1.5, 1.1, 0.06, C.oak, 0, 0, 0); box(board, 1.36, 0.96, 0.07, C.cork, 0, 0, 0.005)
    const cardColors = [C.white, C.cream, C.sand, C.white, C.cream, 0xeaf4f2]
    for (let i = 0; i < 12; i++) {
      const col = i % 4, row = Math.floor(i / 4)
      const g = new THREE.Group(); board.add(g)
      g.position.set(-0.48 + col * 0.32 + (rand() - 0.5) * 0.04, 0.28 - row * 0.3 + (rand() - 0.5) * 0.04, 0.045)
      g.rotation.z = (rand() - 0.5) * 0.25
      box(g, 0.22, 0.26, 0.012, cardColors[i % cardColors.length], 0, 0, 0)
      box(g, 0.16, 0.02, 0.014, C.line, 0, -0.05, 0.001); box(g, 0.12, 0.02, 0.014, C.line, -0.02, -0.09, 0.001)
      if (i % 3 === 0) box(g, 0.16, 0.1, 0.014, [C.coral, C.sea, C.leaf][i % 3], 0, 0.06, 0.001)
      sph(g, 0.02, [C.coral, C.sea, C.mustard][i % 3], 0, 0.12, 0.012, { seg: 8 })
      this.cards.push(g)
    }
    this.finishHot(board)

    // ---------- 黒板（hotspot: menu） ----------
    // LaRa が踏み台に乗ってチョークで書ける高さ
    const chalkboard = this.hot('menu'); WB.add(chalkboard); chalkboard.position.set(0.2, 1.45, -2.55)
    box(chalkboard, 1.3, 1.0, 0.06, C.oak, 0, 0, 0); box(chalkboard, 1.18, 0.88, 0.07, C.chalk, 0, 0, 0.005)
    box(chalkboard, 0.5, 0.02, 0.012, 0xf1eae0, -0.25, 0.32, 0.045)
    for (let i = 0; i < 30; i++) {
      const row = i % 10, col = Math.floor(i / 10)
      const w = 0.16 + rand() * 0.22
      this.chalkLines.push(box(chalkboard, w, 0.012, 0.012, [0xf1eae0, 0xf1eae0, 0x9fd8d0, 0xf6b8a8][i % 4], -0.5 + col * 0.4 + w / 2 - (col === 2 ? 0.05 : 0), 0.2 - row * 0.06, 0.045))
    }
    box(chalkboard, 1.2, 0.04, 0.12, C.oak, 0, -0.47, 0.05); cyl(chalkboard, 0.012, 0.012, 0.1, 0xf1eae0, 0.3, -0.44, 0.08, { rz: Math.PI / 2, seg: 6 })
    this.finishHot(chalkboard)
    // 黒板の下の木の踏み台（LaRa がメニューを書くときに乗る。天板 y = 0.4）
    box(S, 0.46, 0.04, 0.34, C.oak, 0.2, 0.38, -2.2); for (const x of [-0.2, 0.2]) box(S, 0.04, 0.36, 0.3, C.oakD, 0.2 + x, 0.18, -2.2)
    box(S, 0.38, 0.03, 0.03, C.oakD, 0.2, 0.12, -2.06)

    // ---------- 本棚（hotspot: recipes） ----------
    const shelf = this.hot('recipes'); room.add(shelf); shelf.position.set(-2.95, 0, -0.9)
    box(shelf, 0.04, 1.95, 1.3, C.oakD, -0.16, 0.975, 0)
    box(shelf, 0.36, 0.04, 1.3, C.oak, 0, 0.02, 0)
    box(shelf, 0.36, 1.95, 0.04, C.oak, 0, 0.975, -0.63); box(shelf, 0.36, 1.95, 0.04, C.oak, 0, 0.975, 0.63)
    const shelves = [0.42, 0.95, 1.48]
    for (const y of shelves) box(shelf, 0.36, 0.04, 1.3, C.oak, 0, y, 0)
    box(shelf, 0.36, 0.04, 1.3, C.oak, 0, 1.93, 0)
    const bookColors = [C.sea, C.coral, C.sand, C.mint, C.ink, C.cream, C.oakD, C.terracotta]
    for (let i = 0; i < 24; i++) {
      const row = 2 - Math.floor(i / 8), k = i % 8
      const h = 0.24 + rand() * 0.1, w = 0.06 + rand() * 0.03
      const b = box(shelf, 0.26, h, w, bookColors[(i * 5) % bookColors.length], 0.02, shelves[row] + 0.02 + h / 2, -0.55 + k * 0.135 + w / 2, { rough: 0.7 })
      b.rotation.x = (rand() - 0.5) * 0.06
      this.books.push(b)
    }
    this.finishHot(shelf)
    // 本棚の上: 貝殻の小物とポトスの鉢
    cyl(S, 0.09, 0.08, 0.14, C.white, -2.95, 2.02, -0.55, { seg: 12 })
    this.vine(S, new THREE.Vector3(-2.9, 2.08, -0.55), [new THREE.Vector3(-2.8, 1.9, -0.45), new THREE.Vector3(-2.76, 1.55, -0.5), new THREE.Vector3(-2.78, 1.2, -0.42)])
    this.vine(S, new THREE.Vector3(-2.9, 2.08, -0.6), [new THREE.Vector3(-2.82, 1.9, -0.8), new THREE.Vector3(-2.78, 1.62, -0.95)])
    sph(S, 0.07, C.shell, -2.95, 1.99, -0.05, { seg: 8, sx: 1.2, sy: 0.6 }); sph(S, 0.05, C.coral, -2.92, 1.98, 0.15, { seg: 6, sy: 0.7 })

    // ---------- 郵便受け（hotspot: inbox）: ミントのビーチハウス風 ----------
    const mailbox = this.hot('inbox'); room.add(mailbox); mailbox.position.set(3.9, 0, 4.5)
    cyl(mailbox, 0.04, 0.05, 0.9, C.whiteWood, 0, 0.45, 0, { seg: 10 })
    box(mailbox, 0.5, 0.34, 0.34, C.mint, 0, 1.05, 0); cyl(mailbox, 0.17, 0.17, 0.5, C.mint, 0, 1.22, 0, { rz: Math.PI / 2, seg: 16 })
    box(mailbox, 0.06, 0.2, 0.02, C.coral, 0.26, 1.2, 0.16); box(mailbox, 0.3, 0.02, 0.28, C.cream, 0.1, 1.23, 0)
    this.hibiscus(mailbox, -0.18, 1.3, 0.17, C.hibiscus, 0.05)
    this.badgeAnchor.position.set(0, 1.55, 0); mailbox.add(this.badgeAnchor)
    this.finishHot(mailbox)

    // 花束を飾る花びん 5 つ（はじめは空。数だけ飾るのは showBouquets）
    this.bouquets = BOUQUET_SPOTS.map((id) => {
      const g = new THREE.Group(), { at, size } = BOUQUET_AT[id], holder = new THREE.Group()
      holder.position.set(...at); holder.scale.setScalar(size); room.add(holder); holder.add(g); g.visible = false
      return { g, n: 0 }
    })
    this.sweetAside = [aside, this.bouquets[BOUQUET_SPOTS.indexOf('counter')].g.parent!]

    // カウンター裏の踏み板（住人が立つと顔がカウンター越しに見える高さ）と両端の段
    box(S, 3.0, 0.6, 0.85, C.oakD, -0.7, 0.3, -0.475, { rough: 1 })
    box(S, 0.35, 0.3, 0.85, C.oakD, 0.975, 0.15, -0.475, { rough: 1 })
    box(S, 0.35, 0.3, 0.85, C.oakD, -2.375, 0.15, -0.475, { rough: 1 })

    // 動かない飾りを材質ごとにまとめる（タップできる家具の中の、動かない部品も）
    this.buildSeason(room)
    this.buildDecorTiers(room, WB, WL)
    this.buildRoomStyle(room, WB, WL)
    this.mergeStatic(S); this.mergeStatic(SB); this.mergeStatic(SL); this.mergeStatic(aS)
    this.mergeStatic(board, (o) => this.cards.includes(o as THREE.Group))
    this.mergeStatic(chalkboard, (o) => this.chalkLines.includes(o as THREE.Mesh))
    this.mergeStatic(shelf, (o) => this.books.includes(o as THREE.Mesh))
    this.mergeStatic(mailbox, (o) => o === this.badgeAnchor)
    this.mergeStatic(memo)
    for (const c of this.cards) this.mergeStatic(c)
  }

  /**
   * 模様替えの土台: かべ紙・ゆか・ラグの柄を貼る面（いつものときは隠しておく）、置くもの（roomPieces.ts。置くまで隠しておく）、
   * 置き場所のしるし（模様替えの間だけ）
   */
  private buildRoomStyle(room: THREE.Group, back: THREE.Group, left: THREE.Group) {
    const skin = (geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }))
      m.receiveShadow = true; m.visible = false
      return m
    }
    // かべ紙: 奥のかべと左のかべの内側（羽目板の線のすぐ手前。窓・黒板・看板などは、その手前に出ている）
    const wb = skin(new THREE.PlaneGeometry(7.6, ROOM.wallH)); wb.position.set(0.6, ROOM.wallH / 2, -2.588); back.add(wb)
    const wl = skin(new THREE.PlaneGeometry(7.9, ROOM.wallH)); wl.position.set(-3.188, ROOM.wallH / 2, 1.35); wl.rotation.y = Math.PI / 2; left.add(wl)
    // ゆか: 板の線のすぐ上（ラグと玄関マットは、その上）
    const fl = skin(new THREE.PlaneGeometry(7.6, 7.9)); fl.position.set(0.6, 0.068, 1.35); fl.rotation.x = -Math.PI / 2; room.add(fl)
    // ラグ: いつものジュートのラグのすぐ上
    const rg = skin(new THREE.CircleGeometry(1.1, 40)); rg.position.set(0.3, 0.098, 2.3); rg.rotation.x = -Math.PI / 2; room.add(rg)
    this.roomSkins = { wall: [wb, wl], floor: [fl], rug: [rg] }

    const { pieces, live } = buildRoomPieces(this.kit())
    this.furnPieces = pieces; this.roomLive = live
    for (const g of pieces.values()) room.add(g)

    // 置き場所のしるし: 床は輪、かべは四角い枠（模様替えの間だけ見える）
    const marks = new THREE.Group(); marks.visible = false; room.add(marks); this.slotMarks = marks
    const markMat = new THREE.MeshBasicMaterial({ color: 0x2f8f7f, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide })
    for (const sl of SLOTS) {
      if (sl.kind === 'furn') {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.47, 28), markMat); ring.rotation.x = -Math.PI / 2; ring.position.set(sl.at[0], 0.076, sl.at[1]); marks.add(ring)
      } else {
        const frame = new THREE.Group(); frame.position.set(...sl.at); if (sl.wall === 'left') frame.rotation.y = Math.PI / 2
        for (const [w, h, x, y] of [[0.84, 0.03, 0, 0.34], [0.84, 0.03, 0, -0.34], [0.03, 0.71, 0.405, 0], [0.03, 0.71, -0.405, 0]] as [number, number, number, number][]) {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, h), markMat); bar.position.set(x, y, 0.03); frame.add(bar)
        }
        marks.add(frame)
      }
    }
  }
  /** かべ紙・ゆか・ラグの柄を貼る（null = いつもの: 柄の面を隠す） */
  private applySkin(kind: 'wall' | 'floor' | 'rug', id: string | null) {
    let tex: THREE.CanvasTexture | null = null
    if (id) { tex = this.roomTex.get(id) ?? roomTexture(id); if (tex) this.roomTex.set(id, tex) }
    for (const m of this.roomSkins[kind]) {
      const mat = m.material as THREE.MeshStandardMaterial
      m.visible = !!tex
      if (!tex) continue
      // かべは横に、ゆかは縦横にくり返す（同じ柄を、面の大きさに合わせて）
      let map = tex
      if (kind !== 'rug') {
        const p = (m.geometry as THREE.PlaneGeometry).parameters, span = SKIN_SPAN[id!] ?? SKIN_SPAN[kind] ?? 1
        const key = `${id}:${p.width}`
        map = this.roomTex.get(key) ?? tex.clone()
        map.repeat.set(p.width / span, kind === 'wall' ? 1 : p.height / span)
        // かべ紙は、床から上へ 1 枚ぶん（くり返しの中心を下の左に）
        if (kind === 'wall') map.center.set(0, 0)
        map.needsUpdate = true
        this.roomTex.set(key, map)
      }
      if (mat.map !== map) { mat.map = map; mat.needsUpdate = true }
    }
  }
  /** 置くものを、置き場所に据える（床の家具は部屋に、かべ飾りはそのかべに付ける: かべを下げるときは一緒に下がる） */
  private seatPiece(g: THREE.Group, slot: RoomSlot) {
    if (slot.kind === 'furn') {
      this.roomGroup?.add(g)
      g.position.set(slot.at[0], 0.05, slot.at[1]); g.rotation.y = slot.ry
      // 望遠鏡の筒は、のぞく側（+z）を LaRa が立つ点のほうへ
      if (g.userData.room === 'telescope' && this.roomLive) { const n = NODES[slot.node]; this.roomLive.scope.rotation.y = Math.atan2(n[0] - slot.at[0], n[2] - slot.at[1]) - slot.ry }
    } else {
      (slot.wall === 'left' ? this.wallG.left : this.wallG.back)?.add(g)
      g.position.set(...slot.at); g.rotation.y = slot.wall === 'left' ? Math.PI / 2 : 0
    }
  }
  /**
   * 模様替えの置き方を映す（features/home/room.ts の roomShown を通したもの）。あとから置いた・動かしたものは、ぽんと大きくなって、きらっと音がする
   * （お店を作ってはじめに受け取ったときは、もう置いてあるものとして、そのまま置く）。delay = 現れるまで待つ秒
   */
  setRoom(r: RoomState, delay = 0) {
    const later = this.roomSet, still = !!this.opts.reducedMotion
    this.roomSet = true
    this.applySkin('wall', r.wall); this.applySkin('floor', r.floor); this.applySkin('rug', r.rug)
    const where = new Map<string, RoomSlot>()
    for (const sl of SLOTS) { const id = r.spots[sl.id]; if (id && this.furnPieces.has(id)) where.set(id, sl) }
    let came = 0
    for (const [id, g] of this.furnPieces) {
      const slot = where.get(id), coming = this.bounces.findIndex((b) => b.pop && b.g === g)
      if (!slot) {
        // しまう: 現れる途中だったものも、やめる
        if (coming >= 0) { this.bounces.splice(coming, 1); g.scale.setScalar(1) }
        g.visible = false; g.userData.slot = null
        continue
      }
      const moved = g.userData.slot !== slot.id
      if (!moved && (g.visible || coming >= 0)) continue
      if (coming >= 0) this.bounces.splice(coming, 1)
      this.seatPiece(g, slot); g.userData.slot = slot.id
      if (later && !still) { g.visible = false; this.bounces.push({ g, t: -0.001 - delay * 2.2 - came * 0.3, grow: true, pop: true }); g.scale.setScalar(GROW_FROM) }
      else { g.visible = true; g.scale.setScalar(1); if (later && !came) this.opts.onSound?.({ kind: 'emote', ch: '☆' }) }
      came++
    }
    this.roomLook = { wall: r.wall, floor: r.floor, rug: r.rug, spots: Object.fromEntries([...where].map(([id, sl]) => [sl.id, id])) }
    // LaRa が使う家具: 置き場所が変わった・しまわれたら、いましていたことをやめて、いつもの場所へ
    const was = this.furnUse?.slot.id
    this.furnAt.clear()
    for (const sl of FLOOR_SLOTS) { const use = FURN_USE[this.roomLook.spots[sl.id] ?? '']; if (use) this.furnAt.set(use.act as FurnActivity, sl) }
    const act = this.residentState as FurnActivity
    if (this.resident && this.area === 'inside' && FURN_ACTIVITIES.includes(act) && this.furnAt.get(act)?.id !== was) this.goTo(this.forcedActivity() ?? this.baseActivity())
    this.shadowDirty = true
    this.stepRoom(this.lastT)
    this.invalidate()
  }
  /**
   * 模様替えを始める / 終える: 置き場所のしるしを出して、LaRa が外にいても、お店の中（いつもの眺め）を見せる。
   * 家具をタップしても、ページは開かない
   */
  setRoomEdit(on: boolean) {
    if (on === this.roomEdit) return
    this.roomEdit = on
    if (this.slotMarks) this.slotMarks.visible = on
    if (on) { this.focus = null; this.hovered = null; this.lookNear() }
    this.invalidate()
  }
  /**
   * カタログで買ったばかりの、お店の中のものを見せる: LaRa が外にいても、少しの間お店の中を見せる。
   * 釣りの間は、カメラは動かさない。お店の中を見せている時間（ms。動かさなかったら 0）を返す
   */
  showRoom(): number {
    if (this.opts.reducedMotion || this.fishOn || this.closeUp || this.area !== 'outside') return 0
    this.roomPeekUntil = this.clock.elapsedTime + DECOR_SHOW.stay
    this.invalidate()
    return DECOR_SHOW.stay * 1000
  }
  /** お店の中を見せているか（模様替えの間・買ったものを見せている間は、LaRa が外にいても） */
  private roomView(): boolean { return this.roomEdit || this.clock.elapsedTime < this.roomPeekUntil }
  /** 置き場所の、画面の上の位置（模様替えのボタンを、そのすぐ下に重ねる）。床は家具の足元、かべは飾りのまん中 */
  slotScreenPos(id: string): { x: number; y: number } | null {
    const sl = SLOTS.find((x) => x.id === id)
    if (!sl) return null
    if (sl.kind === 'furn') this.tmp.set(sl.at[0], 0.05, sl.at[1]); else this.tmp.set(...sl.at)
    this.tmp.project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }
  // ---------- 原っぱに置く物（決まりは features/home/yard.ts、形は yardPieces.ts） ----------
  private buildYard(out: THREE.Group) {
    const y = new YardField(this.kit()), h = this.hot('yard')
    out.add(y.root)
    y.setNight(this.festoonMat.emissiveIntensity > 0.5)
    // 立て札: タップすると、物を置く画面になる。押しやすいように、見えない大きめの当たり
    h.position.copy(y.sign.position); h.rotation.copy(y.sign.rotation); y.sign.position.set(0, 0, 0); y.sign.rotation.set(0, 0, 0)
    h.add(y.sign); out.add(h)
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    hit.position.y = 0.7; hit.castShadow = false; h.add(hit)
    this.finishHot(h)
    this.yard = y
    setYardBlocks([])
  }
  /**
   * 原っぱの並びを映す（yard.ts の yardShown を通したもの）。あとから置いた・動かした・まわした物は、ぽんと大きくなって、きらっと音がする
   * （お店を作ってはじめに受け取ったときは、そのまま置く）。delay = 現れるまで待つ秒
   */
  setYard(list: readonly YardPiece[], delay = 0) {
    const y = this.yard
    if (!y) return
    const same = this.yardSet && JSON.stringify(list) === JSON.stringify(this.yardList)
    if (same) return
    const later = this.yardSet, still = !!this.opts.reducedMotion
    const old = new Set(this.yardList.map((p) => JSON.stringify(p)))
    this.yardSet = true
    this.yardLast = [...list].reverse().find((p) => !old.has(JSON.stringify(p))) ?? this.yardLast
    this.yardList = [...list]
    const came = y.set(list, later && !still, delay)
    if (came && later && still) this.opts.onSound?.({ kind: 'emote', ch: '☆' })
    setYardBlocks(list.filter((p) => !YARD_SPECS[p.id].walk).map((p) => ({ c: p.c, r: p.r, w: YARD_SPECS[p.id].w })))
    this.makeWay()
    this.shadowDirty = true
    this.invalidate()
  }
  /** 物の置き方が変わった: 外にいる LaRa と LuRu の道を、引き直す（物の中に立っていたら、すぐ横へ出る） */
  private makeWay() {
    const o = this.out, p = this.resident?.position
    if (p && this.area === 'outside' && !o.home && o.spot) {
      // 遊びに来ていた物が、動かされた・しまわれた
      const gone = !!this.yardVisiting && !this.yardList.some((q) => `${q.id}@${q.c},${q.r},${q.turn}` === this.yardVisiting)
      const [x, z] = o.dest ?? [p.x, p.z]
      if (gone) { const at = nearestFree(p.x, p.z); this.outWalk(at, { id: 'stroll', at, face: this.yaw, pose: 'lookaround', stay: [4, 7] }) }
      else if (!canStand(x, z)) { const at = nearestFree(x, z); this.outWalk(at, { ...o.spot, at }, this.findGoing) }
      else if (o.path.length) this.outWalk([x, z], o.spot, this.findGoing)
    }
    const f = this.friend
    if (f?.area === 'outside' && !f.crossing) {
      const end = f.path.length ? f.path[f.path.length - 1].p : f.group.position
      if (!canStand(end.x, end.z) && inYard(end.x, end.z)) this.friendWalk([nearestFree(end.x, end.z)])
    }
  }
  /** 買ったばかりの物を見せる: カメラが原っぱへ寄って、ぽんと現れる。いつもの眺めに戻るまでの時間（ms。動かさなかったら 0）を返す */
  showYard(p: YardPiece): number {
    if (this.opts.reducedMotion || this.fishOn || this.closeUp) return 0
    const w = YARD_SPECS[p.id].w, [x, z] = yardAt(p.c, p.r, w)
    this.focus = { target: new THREE.Vector3(x, w > 1 ? 0.8 : 0.5, z), radius: THREE.MathUtils.clamp(this.roomCam.radius * 0.5, 7, 13), until: this.clock.elapsedTime + DECOR_SHOW.stay, slow: true }
    this.invalidate()
    return DECOR_SHOW.stay * 1000
  }
  /** ほかの遊びを、ぜんぶおわりにする（いちどにできる遊びは、1 つだけ）。keep: そのままにするもの */
  private endPlays(...keep: PlayMode[]) {
    const end: Record<PlayMode, () => void> = {
      fish: () => this.setFishing(false), sky: () => this.setSkyWatch(false), gacha: () => this.setGacha(false), farm: () => this.setFarmOn(false), scope: () => this.setScope(null), isle: () => this.setIsleOn(false), hide: () => this.setHideOn(false),
      sweets: () => this.setSweetsOn(false), castle: () => this.setCastleOn(false), stars: () => this.setStarsOn(false), tunes: () => this.setTunesOn(false), kites: () => this.setKitesOn(false), rolls: () => this.setRollsOn(false), latte: () => this.setLatteOn(false),
      clothes: () => this.setClothesOn(false),
    }
    for (const k of Object.keys(end) as PlayMode[]) if (!keep.includes(k)) end[k]()
  }
  /**
   * 物を置く画面を始める（onCell: 押したマスを知らせる先）/ 終える（null）。カメラは原っぱ全体を少し上から見て、マス目を出す。
   * 指で回す・寄る・ずらすは、いつもどおり。終わったら、外にいる LaRa が、最後に置いた物を見に来る
   */
  setYardEdit(onCell: ((c: number, r: number) => void) | null) {
    const was = !!this.yardEdit
    this.yardEdit = onCell
    if (was === !!onCell) return
    if (onCell) this.endPlays('fish', 'sky', 'gacha')
    this.yard?.showGrid(!!onCell)
    this.hovered = null; this.el.style.cursor = 'grab'
    this.focus = null
    if (onCell) { this.yardLast = null; this.fitYard() }
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      const v = this.yardLast && this.yardList.includes(this.yardLast) ? this.visitSpot(this.yardLast) : null, o = this.out
      if (v && this.resident && this.area === 'outside' && !o.home && !this.findGoing && !this.listening && !this.opts.reducedMotion && this.wx.fall === 0) { o.left = Math.max(o.left, 1); this.goVisit(this.yardLast!, v) }
    }
    this.resetLook()
    this.invalidate()
  }
  /** えらんでいる物の足元に、ふちを出す */
  setYardMark(p: YardPiece | null) { this.yard?.setMark(p); this.invalidate() }
  /** 原っぱ全体が、上の見出しと下のパネルを避けて収まる、カメラの距離と注視点 */
  private fitYard() {
    const pts = [0, 1].flatMap((sx) => [0, 1].map((sz) => new THREE.Vector3(YARD.x0 + sx * YARD.cols, 0, YARD.z0 + sz * YARD.rows)))
    this.yardCam.target.set(YARD.x0 + YARD.cols / 2, 0, YARD.z0 + YARD.rows / 2)
    this.fitPoints(this.yardCam, pts, YARD_PITCH, 232, 8)
  }
  /** まっすぐ奥を見るカメラで、点がぜんぶ、上の見出しと下のパネル（bottom px）を避けて収まる距離と注視点（c.target から始めて、直していく） */
  private fitPoints(c: { target: THREE.Vector3; radius: number }, pts: readonly THREE.Vector3[], pitch: number, bottomPx: number, min: number, rightPx = 0, cap = 0.5) {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1, aspect = w / h, tall = aspect < 0.8
    const top = tall ? 92 : 60, bottom = Math.min(h * cap, bottomPx), yMax = 1 - (2 * top) / h, yMin = -1 + (2 * bottom) / h, side = rightPx / w, xLim = (tall ? 0.95 : 0.9) - side
    const cam = new THREE.PerspectiveCamera(this.fovBase, aspect), tan = Math.tan(THREE.MathUtils.degToRad(this.fovBase) / 2), p = new THREE.Vector3()
    c.radius = 20
    for (let k = 0; k < 8; k++) {
      cam.position.set(c.target.x, c.target.y + c.radius * Math.cos(pitch), c.target.z + c.radius * Math.sin(pitch)); cam.lookAt(c.target); cam.updateMatrixWorld()
      let x = 0, lo = Infinity, hi = -Infinity, l = Infinity, r = -Infinity
      for (const q of pts) { p.copy(q).project(cam); x = Math.max(x, Math.abs(p.x)); l = Math.min(l, p.x); r = Math.max(r, p.x); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y) }
      // 右にパネルがあるときは、のこった左がわのまん中（-side）へ
      if (side) { x = (r - l) / 2; c.target.x += ((l + r) / 2 + side) * c.radius * tan * aspect }
      c.radius = THREE.MathUtils.clamp(c.radius * Math.max(x / xLim, (hi - lo) / (yMax - yMin)), min, 46)
      // ほとんど真横から見るときは、上下に動かして合わせる（奥へ動かすと、遠さまで変わって、合わない）
      const up = ((yMax + yMin) / 2 - (hi + lo) / 2) * c.radius * tan
      if (pitch > 1.4) c.target.y -= up / Math.sin(pitch); else c.target.z += up / Math.cos(pitch)
    }
  }
  /** 物を置く画面でのタップ: 置いてある物なら、その物のマス。何も無ければ、押したところのマス */
  private tapYard(e: PointerEvent) {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const got = this.yard?.hit(this.ray)
    if (got) { this.yardEdit?.(got.piece.c, got.piece.r); return }
    const { origin: o, direction: d } = this.ray.ray
    if (d.y >= 0) return
    const k = -o.y / d.y, cell = yardCell(o.x + d.x * k, o.z + d.z * k)
    if (cell) this.yardEdit?.(...cell)
  }
  /** LaRa が、置いてある物のところですること: 座る・しゃがんで見る・眺める。前から順に、立てる側をさがす（囲まれていたら null） */
  private visitSpot(p: YardPiece): OutSpot | null {
    const s = YARD_SPECS[p.id]
    if (!s.use) return null
    const [x, z] = yardAt(p.c, p.r, s.w), d = yardStand(s.w), front = turnAngle(p.turn)
    for (const a of s.use.do === 'sit' ? [0] : [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const at: [number, number] = [x + Math.sin(front + a) * d, z + Math.cos(front + a) * d]
      if (!canStand(...at)) continue
      if (s.use.do === 'sit') return { id: 'stroll', at, face: front, pose: 'rest', emote: '♪', stay: [14, 22], seat: [x + Math.sin(front) * 0.04, s.use.seat - 0.14, z + Math.cos(front) * 0.04] }
      return { id: 'stroll', at, face: Math.atan2(x - at[0], z - at[1]), pose: s.use.do === 'crouch' ? 'crouch' : 'gaze', emote: s.use.do === 'crouch' ? '♡' : '♪', stay: [7, 11] }
    }
    return null
  }
  /** いま LaRa が遊びに来ている（向かっている）物 */
  private yardVisiting: string | null = null
  private goVisit(p: YardPiece, v: OutSpot) { this.outWalk(v.at, v); this.yardVisiting = `${p.id}@${p.c},${p.r},${p.turn}` }
  /** 置いてある物のどれかへ、遊びに行く（行けるものが無ければ false） */
  private visitYard(): boolean {
    const rest = this.yardList.filter((p) => YARD_SPECS[p.id].use && `${p.id}@${p.c},${p.r},${p.turn}` !== this.yardVisiting)
    while (rest.length) {
      const [p] = rest.splice(Math.floor(Math.random() * rest.length), 1), v = this.visitSpot(p)
      if (v) { this.goVisit(p, v); return true }
    }
    return false
  }
  private stepYard(t: number, dt: number) {
    const y = this.yard
    if (!y) return
    const s = y.step(t, dt, !!this.opts.reducedMotion)
    if (s.appeared) { this.opts.onSound?.({ kind: 'emote', ch: '☆' }); this.shadowDirty = true }
    if (s.moving) this.needsRender = true
  }
  /** デバッグ用: 外にいる LaRa に、原っぱに置いた物のところへ行ってもらう */
  debugVisitYard(): boolean { this.out.left = Math.max(this.out.left, 1); return this.area === 'outside' && !this.out.home && this.visitYard() }
  /** テスト用: 原っぱのマスの真ん中が、画面のどこに見えるか */
  debugYardScreenPos(c: number, r: number): { x: number; y: number } { return this.groundScreenPos(...yardAt(c, r)) }

  // ---------- 見はらし台とぼうえんきょう（決まりは scope.ts、進め方は useScope.ts、見えるものの形は scopePieces.ts） ----------
  /** おかと、その上の見はらし台（絵は hillPieces.ts）。台のどこを押しても、ぼうえんきょうをのぞく画面へ */
  private buildLookout(out: THREE.Group) {
    const k = this.kit(), hill = hillGround(k)
    out.add(hill, hillSteps(k)); this.outGround.push(hill)
    // 台の、入口側のまん中を軸に、はずむ
    const h = this.hot('scope'), at = new THREE.Group()
    h.position.set(HILL.x, LOOKOUT_TOP, LOOKOUT.z1); at.position.copy(h.position).negate(); h.add(at); out.add(h)
    const t = telescope(k)
    at.add(lookoutDeck(k), t.g)
    this.finishHot(h)
    this.scopeField = new ScopeField(k); out.add(this.scopeField.root)
  }
  /**
   * ぼうえんきょうをのぞく（to = いま見えるものと、その向き）/ やめる（null）: カメラがさくの向こうの海へ。
   * LaRa は動けるなら、おかの上へ見に来る（寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも、のぞける）
   */
  setScope(to: { id: ThingId; az: number; up: number } | null) {
    if (!to && !this.scopeOn) return
    if (to) this.endPlays('scope')
    this.scopeOn = !!to
    this.focus = null
    if (to) {
      this.scopeField?.show(to, this.mode === 'night' && this.wx.sky === 'clear', this.mode === 'night')
      this.scopeAim = { ...SCOPE_START }; this.scopeNow = { ...SCOPE_START }
      this.scopeIn = false; this.scopeAt = this.clock.elapsedTime; this.scopeHold = 0; this.scopeGot = false; this.scopeSign = null
      this.lookBack = false
      const o = this.out
      const cannot = !this.resident || !!this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
      if (!cannot) {
        if (this.area === 'inside') this.goOutside(LOOKOUT.watch)
        else {
          if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
          if (o.spot?.id !== 'lookout') this.outWalk(LOOKOUT.watch, OUT_SPOTS.lookout)
        }
      }
    } else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'lookout') this.nextSwitch = this.lastT + 2
      if (this.opts.reducedMotion) { this.scopeK = 0; this.scopeField?.show(null) }
      this.resetLook()
    }
    this.invalidate()
  }
  /** いまの向きの、ぼうえんきょうのカメラ（レンズのまん中が、その向きに来るように、画面のずれの分だけ直す） */
  private scopeView(): SkyView {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1, { fov, off, side } = lensView(scopeLens(w, h), w, h), rad = THREE.MathUtils.degToRad
    return skyViewAt(LOOKOUT.eye, Math.PI + rad(this.scopeNow.az - side), rad(this.scopeNow.up - off), fov)
  }
  /** 向きを変える（度）。範囲の中だけ */
  private scopeBy(az: number, up: number) {
    const a = this.scopeAim, R = SCOPE_RANGE
    this.scopeAim = { az: THREE.MathUtils.clamp(a.az + az, -R.az, R.az), up: THREE.MathUtils.clamp(a.up + up, R.down, R.up) }
    this.invalidate()
  }
  /** 指で引っぱる: 見えている海と空が、指についてくる */
  private scopeTurn(dx: number, dy: number) {
    if (!this.scopeIn) return
    const per = (LENS_DEG / scopeLens(this.el.clientWidth || 1, this.el.clientHeight || 1).r) * SCOPE_DRAG
    this.scopeBy(-dx * per, dy * per)
  }
  /** キーボードと読み上げ用のボタン: となりへ、少し動かす（1 回ぶんは、見つけられるせまさより細かく） */
  scopeNudge(to: 'left' | 'right' | 'up' | 'down') {
    if (!this.scopeOn) return
    this.scopeBy(to === 'left' ? -5 : to === 'right' ? 5 : 0, to === 'up' ? 3 : to === 'down' ? -3 : 0)
  }
  private stepScope(t: number, dt: number) {
    // 霧と夜の光は、のぞく・やめる の間に、すっと切りかえる
    const goal = this.scopeOn ? 1 : 0
    if (this.scopeK !== goal) {
      const n = this.scopeK + (goal - this.scopeK) * (this.opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 4))
      this.scopeK = Math.abs(goal - n) < 0.01 ? goal : n
      this.applyFog(); this.applyLookFill(); this.needsRender = true
      if (!this.scopeK) this.scopeField?.show(null)
    }
    if (this.scopeField?.step(t, !!this.opts.reducedMotion)) this.needsRender = true
    if (!this.scopeOn) return
    const a = this.scopeAim, n = this.scopeNow, k = this.opts.reducedMotion ? 1 : 1 - Math.exp(-dt * (this.scopeGot ? 4 : 13))
    n.az += (a.az - n.az) * k; n.up += (a.up - n.up) * k
    if (!this.scopeIn) {
      const v = this.scopeView()
      if (!this.opts.reducedMotion && (Math.hypot(this.target.x - v.target[0], this.target.y - v.target[1], this.target.z - v.target[2]) > 0.12 || Math.abs(this.camera.fov - v.fov) > 0.4)) return
      this.scopeIn = true; this.opts.onScope?.('in')
    }
    const to = this.scopeField?.aim()
    if (!to || this.scopeGot) return
    const dx = to.az - n.az, dy = to.up - n.up, far = Math.hypot(dx, dy) / LENS_DEG
    this.scopeHold = far < SCOPE_HIT ? this.scopeHold + dt : 0
    if (this.scopeHold >= SCOPE_HOLD) {
      // 見つけた: レンズのまん中へ、すっと寄せる
      this.scopeGot = true; this.scopeAim = { ...to }; this.scopeSign = 'found'; this.opts.onScope?.('found')
      if (this.out.spot?.id === 'lookout' && this.arrivedAt >= 0 && !this.opts.reducedMotion) { this.gesture = { pose: 'hop', until: this.lastT + 1.2 }; this.showEmote('☆') }
      return
    }
    const sign: ScopeSign = far < 1.05 ? 'near' : Math.abs(dx) > Math.abs(dy) * 1.1 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'up' : 'down'
    if (sign !== this.scopeSign) { this.scopeSign = sign; this.opts.onScope?.(sign) }
  }
  /** テスト用: ぼうえんきょうの、いまのようす（a 見ている向き・to 見えるものの向き） */
  debugScope() { return { on: this.scopeOn, in: this.scopeIn, got: this.scopeGot, sign: this.scopeSign, watching: this.out.spot?.id === 'lookout' && this.arrivedAt >= 0, a: { ...this.scopeNow }, to: this.scopeField?.aim() ?? null } }
  /** テスト用: その向きへ */
  debugScopeLook(az: number, up: number) { this.scopeBy(az - this.scopeAim.az, up - this.scopeAim.up) }

  // ---------- 友だちの旗（だれの旗かは club/friendFlags.ts、形は friendFlags.ts） ----------
  private buildFlags(out: THREE.Group) {
    const h = this.hot('flags')
    this.flags = new FriendFlags(this.kit())
    h.add(this.flags.root); h.visible = false; out.add(h)
    this.flagsHot = h
  }
  /** お店の前に、友だちの旗を立てる（空なら、何も立っていない）。はじめから立っていた旗は、ぽんと出さない */
  setFriendFlags(list: readonly FriendFlag[]) {
    const h = this.flagsHot
    if (!h || !this.flags) return
    if (this.flags.set(list, this.flagsSet && !this.opts.reducedMotion, this.clock.elapsedTime)) {
      h.visible = list.length > 0
      this.finishHot(h)
      this.shadowDirty = true; this.invalidate()
    }
    this.flagsSet = true
  }

  // ---------- はたけ（決まりは features/home/farm.ts、形は farmPieces.ts） ----------
  private buildFarm(out: THREE.Group) {
    const f = new FarmField(this.kit()), h = this.hot('farm'), sign = new THREE.Group()
    // 立て札も、畑の一部（どこを押しても畑の画面へ）。畑のまん中を軸に、はずむ
    h.position.copy(f.root.position); f.root.position.set(0, 0, 0); h.add(f.root)
    sign.position.copy(h.position).negate(); sign.add(f.sign); h.add(sign); out.add(h)
    this.finishHot(h)
    this.farm = f
  }
  /** 畑の並びを映す（farm.ts の farmView。null = 土だけ、長さ = ひらいているうねの数）。あとから植わったものは、ぽんと出る */
  setFarm(view: readonly (FarmLook | null)[]) {
    if (!this.farm) return
    this.farmList = [...view]
    if (this.farm.set(view, this.farmSet && !this.opts.reducedMotion, this.clock.elapsedTime)) { this.shadowDirty = true; this.invalidate() }
    this.farmSet = true
  }
  /**
   * 畑の画面を始める（true）/ 終える: カメラが畑へ寄る。LaRa は動けるなら、畑の奥へ見に来る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも、まいたり、とったりできる）
   */
  setFarmOn(on: boolean) {
    if (this.farmOn === on) return
    if (on) this.endPlays('farm')
    this.farmOn = on
    this.focus = null; this.farmCan = 0
    if (on) {
      this.fitFarm()
      const o = this.out
      const cannot = !this.resident || !!this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
      if (!cannot) {
        if (this.area === 'inside') this.goOutside(FARM.watch)
        else {
          if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
          this.outWalk(FARM.watch, FARM_WATCH)
        }
      }
    } else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'farm') { this.nextSwitch = this.lastT + 2; if (!this.umbrellaUp()) this.setResidentProp('none') }
    }
    // 裏や遠くから見ていたら、まっすぐの向きへ（終わったら、いつもの向きへ）
    this.resetLook()
    this.invalidate()
  }
  /** 畑の全体と、奥に立つ LaRa が、上の見出しと下のパネルを避けて収まるカメラ */
  private fitFarm() {
    const x1 = FARM.x0 + FARM.cols * FARM.w, z1 = FARM.z0 + FARM.rows * FARM.d, pts: THREE.Vector3[] = []
    for (const x of [FARM.x0 - 0.12, x1 + 0.12]) pts.push(new THREE.Vector3(x, 0, z1 + 0.1), new THREE.Vector3(x, 0.4, FARM.z0))
    pts.push(new THREE.Vector3(FARM.watch[0], 1.25, FARM.watch[1]))
    this.farmCam.target.set((FARM.x0 + x1) / 2, 0.2, (FARM.z0 + z1) / 2)
    this.fitPoints(this.farmCam, pts, FARM_PITCH, 268, 5.5)
  }
  /** 畑の画面で、うねを押した（押したところに、いちばん近いうね） */
  private tapFarm(g: THREE.Group, e: PointerEvent) {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const at = this.ray.intersectObject(g, true)[0]?.point, bed = at && this.farm ? bedNear(at.x, at.z, this.farm.size) : -1
    if (bed < 0) return
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    this.opts.onFarm?.(bed)
  }
  /** 畑でしたことに合わせて、絵と LaRa が動く: sow たねをまいた / water 水をやる / pick とれた（野菜がはねて消える） */
  farmAct(act: 'sow' | 'water' | 'pick', bed: number) {
    const still = !!this.opts.reducedMotion, p = this.resident?.position
    if (act === 'pick') this.farm?.pick(bed, this.clock.elapsedTime, still)
    this.shadowDirty = true
    if (p && !still && this.farmOn && this.out.spot?.id === 'farm' && this.arrivedAt >= 0) {
      const [x, z] = bedAt(bed), sec = act === 'water' ? 2.2 : 1.2
      this.faceYaw = Math.atan2(x - p.x, z - p.z); this.turnedUntil = this.lastT + sec
      this.gesture = { pose: act === 'water' ? 'water' : act === 'sow' ? 'crouch' : 'hop', until: this.lastT + sec }
      if (!this.umbrellaUp()) this.setResidentProp(act === 'water' ? 'watering' : 'none')
      this.farmCan = act === 'water' ? this.lastT + sec : 0
      this.showEmote(act === 'pick' ? '☆' : '♪')
    }
    // いっしょにいる友達も、とれたらよろこぶ
    if (act === 'pick' && !still && this.friend?.area === 'outside' && !this.friend.path.length) this.friend.react = { pose: 'hop', until: this.lastT + 1.2 }
    this.invalidate()
  }
  private stepFarm(t: number) {
    const f = this.farm
    if (!f) return
    if (f.step(t, this.farmOn, !!this.opts.reducedMotion)) this.needsRender = true
    if (this.farmCan && t > this.farmCan) { this.farmCan = 0; if (this.out.spot?.id === 'farm' && !this.umbrellaUp()) this.setResidentProp('none') }
  }
  /** テスト用: うねの真ん中が、画面のどこに見えるか */
  debugFarmScreenPos(bed: number): { x: number; y: number } {
    this.farm?.at(bed, this.tmp); this.tmp.project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- かくれんぼ（決まりは features/home/hide.ts、進め方は useHide.ts、形は hidePieces.ts、場所は hideSpots.ts） ----------
  private buildHide(out: THREE.Group) {
    const s = new HideSet(this.kit()), h = this.hot('hide')
    // 切りかぶのまん中を軸に、はずむ
    h.position.copy(s.stump.position); s.stump.position.set(0, 0, 0); h.add(s.stump)
    this.finishHot(h); out.add(h, s.props)
    this.hide = s
  }
  /**
   * かくれんぼを始める（true）/ 終える: 島を横から見わたすカメラになって、かくれる物が出る。LaRa も LuRu も外へ（寝ていても、起きて遊ぶ）。
   * LuRu がいなければ来る。終わったら、見つかったところから、いつもの過ごし方へ
   */
  setHideOn(on: boolean) {
    if (this.hideOn === on || !this.resident) return
    const t = this.clock.elapsedTime
    if (on) {
      this.endPlays('hide')
      if (this.findGoing) this.foundTreasure(false)   // 拾いに行く途中なら、先にひろっておく
      if (this.area !== 'outside') { this.out.then = null; this.stepOut(true) }
      this.out.home = false; this.out.path = []; this.out.seat = null; this.out.spot = null; this.out.then = null
      this.gesture = null; this.react = null; this.setResidentProp('none'); this.findAt = 0
      const mate: FigureKind = this.residentKind === 'lara' ? 'luru' : 'lara'
      if (this.friend && this.friend.kind !== mate) this.removeFriend()
      if (!this.friend) this.addFriend(mate, 120)
      const f = this.friend!
      Object.assign(f, { phase: 'play', area: 'outside', path: [], crossing: false, waiting: false, outAt: -1, invited: true, scale: 1, react: null, prop: 'none', leaveAt: Math.max(f.leaveAt, this.lastT + 60) })
      f.fig.setProp('none'); f.group.scale.setScalar(1); f.group.visible = true
      this.hideX = THREE.MathUtils.clamp(this.target.x, ...HIDE_X)
    }
    this.hideOn = on
    // 始める前に指で動かした場所は、忘れる（おぼえたままだと、すべらせても、そこへ引きもどされる）
    this.focus = null; this.hideRun = null; this.hideV = 0; this.forgetPan(); this.lookBack = false; this.look = { ...LOOK_HOME }
    this.hide?.show(on, !this.opts.reducedMotion, t)
    if (on) { this.fitHide(); this.yaw = YARD_YAW; this.stepShell(9); this.stepCamera(1); this.stepWalls(9) }
    else {
      // 見つかったところの近くの、立てる場所から
      const put = (g: THREE.Group) => { const [x, z] = nearestFree(g.position.x, Math.max(g.position.z, -9)); g.position.set(x, groundY(x, z), z); g.rotation.set(0, g.rotation.y, 0) }
      const f = this.friend
      put(this.resident)
      if (f) { put(f.group); f.pose = 'stand'; f.until = this.lastT + 1.5; f.laraDest = null }
      this.out.dest = [this.resident.position.x, this.resident.position.z]; this.out.left = Math.max(this.out.left, 1)
      this.arrivedAt = this.lastT; this.nextSwitch = this.opts.reducedMotion ? Infinity : this.lastT + 4; this.nextGesture = this.lastT + 5
      this.setResidentProp(this.umbrellaUp() ? 'umbrella' : 'none')
      this.camBackUntil = t + 1.8
      this.nextScheduleCheck = this.lastT + 3
      this.resetLook()
    }
    this.notifyArea(); this.noteLook()
    this.shadowDirty = true; this.invalidate()
  }
  /** 横に 8 くらい、おくはおかの上まで、手前は波打ちぎわまでが収まるカメラ。パネルが高くなる、せまい画面・低い画面では、その分だけ上へ */
  private fitHide() {
    const under = this.container.clientWidth < 360 ? 250 : this.container.clientHeight < 480 ? 200 : 184
    this.hideCam.target.set(0, 1.7, 3)
    this.fitPoints(this.hideCam, [new THREE.Vector3(-3.9, 0, 9), new THREE.Vector3(3.9, 0, 9), new THREE.Vector3(0, 0, 11.2), new THREE.Vector3(0, 2.6, HILL.z - 2)], HIDE_PITCH, under, 12)
  }
  /** 指で dx px すべらせた分だけ、島を横へ（つかんだ地面が、指についてくる） */
  private hideSlide(dx: number) {
    const perPx = (2 * this.radius * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / Math.max(1, this.el.clientHeight)
    this.hideV = this.hideV * 0.6 - dx * perPx * 0.4
    const x = THREE.MathUtils.clamp(this.hideX - dx * perPx, ...HIDE_X)
    this.target.x = this.camGoal.x = this.hideX = x
    this.updateCamera(); this.applyFog(); this.placeSun(); this.needsRender = true
  }
  /** その x が、画面のまん中に来るように、すっと動く（矢じるし・キーボード・ホイール） */
  hideTo(x: number) { this.hideX = THREE.MathUtils.clamp(x, ...HIDE_X); this.invalidate() }
  /** LaRa がその場所へ、LuRu がヤシの木のとなりへ、かくれる（画面が「もういいかい」でかくれている間に） */
  hideRound(id: HideId, palm: number) {
    if (!this.hideOn) return
    this.hideRun = { spot: HIDE_SPOTS[id], id, palm: HIDE_PALMS[palm], hint: 0, since: this.clock.elapsedTime, k: 0, stir: this.clock.elapsedTime + 2.5, side: null, lara: { got: -1 }, luru: { got: -1 } }
    this.stepHide(this.lastT, 0)
    this.shadowDirty = true; this.invalidate()
  }
  /** 見つからないときの手がかり（hide.ts の HINTS）。false = 出さなかった（テストが止めている: debugHideHints） */
  hideHint(h: HideHint): boolean {
    if (this.hideHintsOff) return false
    const r = this.hideRun
    if (!r || r.hint === h) return true
    r.hint = h; r.since = this.clock.elapsedTime; r.stir = Math.min(r.stir, r.since + 0.6); r.side = null
    this.invalidate()
    return true
  }
  private hideHintsOff = false
  /** テスト用: 手がかりを止める・また出す。手がかりは本物の時計（6・15・30 秒）で出るので、遅い機械では、さがす手順の途中で出てしまう。止めている間の分は、出ないまま */
  debugHideHints(on: boolean) { this.hideHintsOff = !on }
  /** 見つけた: とび出してくる。カメラも、そっちへ */
  hideFound(who: 'lara' | 'luru') {
    const r = this.hideRun
    if (!r || r[who].got >= 0) return
    r[who].got = this.clock.elapsedTime
    r[who].from = this.hideFigure(who)?.group.position.clone()
    r.side = null
    if (who === 'lara') { this.hide?.shake(r.id, r.lara.got, true); this.hideTo(camOf(r.id)) } else this.hideTo(r.palm.stand[0])
    this.invalidate()
  }
  /** 押したけれど、いなかった: 物がゆれて、葉っぱや砂がとぶ */
  hideMiss(id: HideId) { this.hide?.shake(id, this.clock.elapsedTime, true); this.invalidate() }
  hideMissPalm(i: number) { const p = HIDE_PALMS[i]; this.hide?.puff(p.at[0], 0.9, p.at[1] + 0.3, 0x79b56a, this.clock.elapsedTime); this.invalidate() }
  private hideFigure(who: 'lara' | 'luru'): { group: THREE.Group; fig: LaraFigure } | null {
    const f = this.friend
    if (this.residentKind === who) return this.resident && this.figure ? { group: this.resident, fig: this.figure } : null
    return f && f.kind === who ? f : null
  }
  private stepHide(t: number, dt: number) {
    const r = this.hideRun, now = this.clock.elapsedTime, still = !!this.opts.reducedMotion
    if (!r) return
    // LaRa: 物のうしろ。手がかりが進むほど、顔を出す。見つかったら、前へとび出す
    const lara = this.hideFigure('lara'), luru = this.hideFigure('luru'), s = r.spot, seek = r.lara.got < 0
    if (seek) {
      const pulse = Math.max(0, Math.sin((now - r.since) * 1.5 - 0.3)), want = r.hint >= 3 ? 1 : r.hint === 2 ? (still ? 0.8 : 0.85 * pulse) : r.hint === 1 ? (still ? 0.6 : 0.65 * pulse) : 0
      r.k += (want - r.k) * (still || !dt ? 1 : Math.min(1, dt * 7))
      // ときどき、物がもぞもぞ動く
      if (!still && now > r.stir) { r.stir = now + 3.4 - r.hint * 0.5; this.hide?.shake(r.id, now, false); if (this.hideSeen(s.at)) this.opts.onSound?.({ kind: 'rustle' }) }
    }
    if (lara) {
      const p = lara.group.position, u = seek ? 0 : still ? 1 : Math.min(1, (now - r.lara.got) / 0.55)
      if (seek) p.set(s.in[0] + s.peek[0] * r.k, s.in[1] + s.peek[1] * r.k - (s.feet ? 0 : SINK * Math.max(0, 1 - r.k * 4)), s.in[2] + s.peek[2] * r.k)
      else this.hideHop(p, r.lara.from ?? p, s.out, u)
      this.hidePose(lara.fig, t, dt, seek ? { waving: r.hint >= 3 } : { pose: u < 1 || now - r.lara.got < 2.2 ? 'hop' : 'stand', waving: u >= 1 && now - r.lara.got > 2.2 }, now)
    }
    if (luru) {
      const p = luru.group.position, [x, z] = r.palm.stand, g = r.luru.got, u = g < 0 ? 0 : still ? 1 : Math.min(1, (now - g) / 0.5)
      if (g < 0) p.set(x, 0, z); else this.hideHop(p, r.luru.from ?? p, [x + (x > r.palm.at[0] ? 0.25 : -0.25), z + 0.7], u)
      // ヤシの木のまね: 両手をあげて、風にゆれているつもり
      luru.group.rotation.z = g < 0 && !still ? Math.sin(now * 1.5) * 0.09 : 0
      this.hidePose(luru.fig, t, dt, g < 0 ? { pose: 'palm' } : { pose: u < 1 || now - g < 2 ? 'hop' : 'stand', waving: u >= 1 && now - g > 2 }, now)
    }
    // さがしている子が、画面のどっちにいるか（矢じるし）
    const seekAt: [number, number, number] | null = seek ? s.at : r.luru.got < 0 ? [r.palm.stand[0], 0.6, r.palm.stand[1]] : null
    if (seekAt) {
      this.tmp.set(...seekAt).project(this.camera)
      const side = this.tmp.x < -0.94 ? -1 : this.tmp.x > 0.94 ? 1 : 0
      if (side !== r.side) { r.side = side; this.opts.onHide?.({ kind: 'side', side }) }
    }
    this.updateEmote(dt)
    this.needsRender = true
  }
  private hideHop(p: THREE.Vector3, from: THREE.Vector3, [x, z]: [number, number], u: number) {
    const e = 1 - (1 - u) ** 2, y = groundY(x, z)
    p.set(from.x + (x - from.x) * e, from.y + (y - from.y) * e + Math.sin(Math.PI * u) * 0.85, from.z + (z - from.z) * e)
  }
  private hidePose(fig: LaraFigure, t: number, dt: number, o: { pose?: LaraPose; waving?: boolean }, now: number) {
    if (fig !== this.figure) fig.setExpression({ blink: now % 3.7 < 0.13, worried: false, sleeping: false })
    fig.update(t, dt, { walking: false, facing: 0, reduced: !!this.opts.reducedMotion, pose: o.pose ?? 'stand', skip: false, sleepSide: 1, waving: !!o.waving, brewing: false, sleeping: false, worried: false })
  }
  /** その場所が、画面の中に見えているか */
  private hideSeen(at: readonly [number, number, number]) { this.tmp.set(at[0], at[1], at[2]).project(this.camera); return Math.abs(this.tmp.x) < 1 && Math.abs(this.tmp.y) < 1 }
  /** 遊びの間のタップ: いちばん近い、かくれる場所かヤシの木（少し外れていてもいい） */
  private tapHide(e: PointerEvent) {
    const run = this.hideRun
    if (!run) return
    const r = this.el.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top
    const far = (x: number, y: number, z: number, sy = 1) => { this.tmp.set(x, y, z).project(this.camera); return Math.hypot(((this.tmp.x + 1) / 2) * r.width - mx, (((1 - this.tmp.y) / 2) * r.height - my) * sy) }
    const unit = r.height / (2 * this.radius * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2))   // 1 の長さは、画面で何 px
    let hit: HideEvent = { kind: 'none' }, best = Math.max(46, unit * 1.05)
    for (const id of Object.keys(HIDE_SPOTS) as HideId[]) {
      const s = HIDE_SPOTS[id], d = Math.min(far(...s.at), id === run.id && run.lara.got < 0 ? far(s.in[0] + s.peek[0] * run.k, s.in[1] + s.peek[1] * run.k + 0.9, s.in[2]) : Infinity)
      if (d < best) { best = d; hit = { kind: 'spot', id } }
    }
    for (const p of HIDE_PALMS) {
      // 木は、たてに長い。LuRu は、そのとなり
      const d = Math.min(far(p.at[0], 1.2, p.at[1], 0.45), p === run.palm && run.luru.got < 0 ? far(p.stand[0], 0.6, p.stand[1], 0.8) * 0.8 : Infinity)
      if (d < best) { best = d; hit = { kind: 'palm', i: p.i } }
    }
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    this.opts.onHide?.(hit)
  }
  /** テスト用: いまの回（だれが、どこに・手がかり・見つけたか・カメラが落ち着いたか） */
  debugHide() {
    const r = this.hideRun
    return { on: this.hideOn, x: this.hideX, spot: r?.id ?? null, palm: r?.palm.i ?? null, hint: r?.hint ?? 0, k: r?.k ?? 0, lara: !!r && r.lara.got >= 0, luru: !!r && r.luru.got >= 0, still: Math.abs(this.target.x - this.hideX) < 0.02 }
  }

  // ---------- すなのお城づくり（決まりは features/home/castle.ts、進め方は useCastle.ts、形は castlePieces.ts） ----------
  private buildCastle(out: THREE.Group) {
    const c = new SandCastle(this.kit()), h = this.hot('castle')
    h.position.set(CASTLE.x, 0, CASTLE.z); h.add(c.root); out.add(h)
    this.finishHot(h)
    this.castle = c
  }
  /** 浜辺のお城。いつも、ここに立っている */
  setCastle(c: Castle) {
    if (!this.castle?.set(c)) return
    this.finishHot(this.castle.root.parent as THREE.Group)
    this.shadowDirty = true; this.invalidate()
  }
  /**
   * お城づくりを始める（true）/ 終える: カメラが浜辺へ寄る。LaRa は動けるなら、お城の奥へ見に来る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも作れる）
   */
  setCastleOn(on: boolean) {
    if (this.castleOn === on) return
    if (on) this.endPlays('castle')
    this.castleOn = on; this.castleShow = false; this.castleJoy = false; this.focus = null
    this.castle?.setOn(on)
    this.castleCall = on && !this.castleCome()
    if (on) this.fitCastle()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'castle') this.nextSwitch = this.lastT + 2
    }
    this.resetLook()
    this.invalidate()
  }
  /** LaRa が、お城のところへ来る（来られなければ false） */
  private castleCome(): boolean {
    const o = this.out
    if (!this.resident || this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))) return false
    if (this.area === 'inside') { if (!this.castleShow || !o.then) this.goOutside(CASTLE.watch); return true }
    if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
    // ドアを出たところなら、出てから（arriveOutside）
    if (!o.then) this.castleWalk()
    return true
  }
  /** 作っている間は、お城の奥から見ている。できあがったら、手前へ見に来る */
  private castleWalk() {
    const at = this.castleShow ? CASTLE.look : CASTLE.watch
    this.outWalk(at, { id: 'castle', at, face: this.castleShow ? CASTLE_LOOK_FACE : Math.atan2(CASTLE.x - at[0], CASTLE.z - at[1]), pose: 'gaze', stay: [600, 600] })
  }
  /** できあがり: カメラが低くなって、LaRa が見にくる（true）/ また作るところへ（false）。返すのは、LaRa のようす: come 見にくる / asleep 寝ている（起こさない） */
  lookCastle(show: boolean): 'come' | 'asleep' {
    const asleep = lifePart(this.hourNow()) === 'sleep'
    if (!this.castleOn || this.castleShow === show) return asleep ? 'asleep' : 'come'
    this.castleShow = show; this.castleJoy = false; this.gesture = null
    this.castle?.setOn(!show)
    this.castleCall = !this.castleCome()
    this.fitCastle(); this.resetLook(); this.invalidate()
    return asleep ? 'asleep' : 'come'
  }
  /** ますに置いた・ますからとった: そのますが、ぽすんと動く。LaRa も、ときどきよろこぶ */
  castleAct(how: 'put' | 'dig', cell: number) {
    if (this.opts.reducedMotion) return
    this.castle?.hit(cell)
    if (this.castleHere() && !this.react && !this.gesture && how === 'put' && Math.random() < 0.3) { this.showEmote('♪'); if (Math.random() < 0.4) this.gesture = { pose: 'hop', until: this.lastT + 1.2 } }
    this.invalidate()
  }
  private castleHere() { return !!this.resident && this.area === 'outside' && this.out.spot?.id === 'castle' && this.arrivedAt >= 0 && !this.listening }
  /** 作るところ: 台の全体と、奥の LaRa / 見るところ: お城と、手前の LaRa */
  private fitCastle() {
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), c = this.castleCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640
    const x0 = CASTLE.x - CASTLE.w / 2 - 0.08, x1 = CASTLE.x + CASTLE.w / 2 + 0.08, z0 = CASTLE.z - CASTLE.d / 2, z1 = CASTLE.z + CASTLE.d / 2 + 0.1
    const [wx, wz] = this.castleShow ? CASTLE.look : CASTLE.watch
    c.target.set(CASTLE.x, this.castleShow ? 0.5 : 0.25, CASTLE.z)
    const pts = this.castleShow ? [p(x1, 0, z1), p(x0, CASTLE_TOP + 0.3, CASTLE.z), p(x1, CASTLE_TOP + 0.3, CASTLE.z), p(wx - 0.4, 0, wz + 0.2), p(wx - 0.4, 1.35, wz)] : [p(x0, 0, z1), p(x1, 0, z1), p(x0, 0.5, z0), p(x1, 0.5, z0), p(wx, 1.3, wz)]
    this.fitPoints(c, pts, this.castleShow ? CASTLE_SHOW_PITCH : CASTLE_PITCH, right ? 14 : this.castleShow ? (low ? 250 : 270) : low ? 300 : 330, 3.2, right, 0.54)
  }
  private tapCastle(e: PointerEvent) {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const at = this.castleShow ? null : this.castle?.pick(this.ray) ?? null
    if (at !== null) { try { navigator.vibrate?.(10) } catch { /* noop */ } this.opts.onCastle?.(at) }
    else if (this.resident && this.area === 'outside' && this.onLara(e.clientX, e.clientY)) this.reactTap()
    this.invalidate()
  }
  private stepCastle(t: number, dt: number) {
    if (this.castle?.step(dt)) { this.needsRender = true; this.shadowDirty = true }
    // ちょうどお店へ帰るところ・話を聞いているところで始めたら、それが終わってから来る
    if (this.castleOn && this.castleCall && this.castleCome()) this.castleCall = false
    // 見にきたら、ひと呼吸ながめてから、よろこぶ
    if (!this.castleOn || !this.castleShow || this.castleJoy || !this.castleHere() || t < this.arrivedAt + 0.5) return
    this.castleJoy = true; this.react = { pose: 'hop', until: t + 1.5 }; this.showEmote('♡')
    if (this.friend?.area === 'outside' && !this.friend.path.length) this.friend.react = { pose: 'hop', until: t + 1.2 }
  }
  /** 確認用: お城づくりの間か・見ているところか・LaRa が来ているか・カメラが止まったか */
  debugCastle() {
    const c = this.castleCam
    return { on: this.castleOn, show: this.castleShow, here: this.castleHere(), count: countOf(this.castle?.castle ?? []), still: this.castleOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.01 }
  }
  /** 確認用: ます cell が、画面のどこに見えるか */
  castleScreenPos(cell: number): { x: number; y: number } | null {
    if (!this.castle) return null
    this.tmp.copy(this.castle.worldAt(cell)).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- たこあげ（決まりは features/home/kites.ts、進め方は useKites.ts、形は kitePieces.ts、とばす動きは kiteFlight.ts） ----------
  private buildKites(out: THREE.Group) {
    const s = new KiteStand(this.kit()), h = this.hot('kites')
    h.position.set(KITE.x, 0, KITE.z); s.sky.position.copy(h.position)
    h.add(s.root); out.add(h, s.sky)
    this.finishHot(h)
    this.kiteStand = s; s.show(FIRST_KITE); s.setFlying(this.kiteList)
  }
  /** 島の空に浮かべるたこ（あたらしい順）。sway: 本物の風から決めた、ゆれ方 */
  setKites(list: readonly Kite[], sway = 1) {
    this.kiteList = list; this.kiteSway = sway
    if (!this.flight?.on) this.kiteStand?.setFlying(list)
    this.invalidate()
  }
  /**
   * たこあげを始める（true）/ 終える: カメラがたこの台へ寄る。LaRa は動けるなら、台のとなりへ来る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも遊べる）
   */
  setKitesOn(on: boolean) {
    if (this.kitesOn === on) return
    if (on) this.endPlays('kites')
    this.kitesOn = on; this.focus = null
    this.landKite()
    this.kitesCall = on && !this.kitesCome()
    if (on) this.fitKites()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'kite') this.nextSwitch = this.lastT + 2
    }
    this.resetLook()
    this.invalidate()
  }
  /** LaRa が、台のところへ来る（来られなければ false） */
  private kitesCome(): boolean {
    const o = this.out
    if (!this.resident || this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))) return false
    if (this.area === 'inside') { this.goOutside(KITE.watch); return true }
    if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
    if (!o.then) this.kitesWalk()
    return true
  }
  private kitesWalk() { this.outWalk(KITE.watch, { ...OUT_SPOTS.kite, emote: undefined, stay: [600, 600] }) }
  private kitesHere() { return !!this.resident && this.area === 'outside' && this.out.spot?.id === 'kite' && this.arrivedAt >= 0 && !this.listening }
  /** 台のたこを、えらんだとおりに */
  showKite(k: Kite, pop = false) { this.kiteStand?.show(k, pop && !this.opts.reducedMotion); this.invalidate() }
  /** とばす！ stops: 空で待っているもの（下から順に）。返すのは、LaRa のようす: come / asleep 寝ている（起こさない） */
  flyKite(k: Kite, stops: readonly MeetId[]): 'come' | 'asleep' {
    const s = this.kiteStand, f = this.flight
    if (this.kitesOn && s && f) {
      this.kitesStage = 'fly'; this.kiteFinger = null; this.flightAt = this.clock.elapsedTime
      s.show(k); s.root.updateWorldMatrix(true, true)
      // おなじたこが、もう浮かんでいたら、それは下ろしておく（どれが自分のか、わかるように）
      s.setFlying(this.kiteList.filter((x) => encode(x) !== encode(k)))
      this.fitKites()
      f.begin(k, stops, s.model.root.getWorldPosition(new THREE.Vector3()), this.mode === 'night', !!this.opts.reducedMotion)
      s.model.root.visible = false
      this.resetLook()
      if (this.kitesHere()) { this.react = { pose: 'hop', until: this.lastT + 1.2 }; this.showEmote('!') }
      this.invalidate()
    }
    return lifePart(this.hourNow()) === 'sleep' ? 'asleep' : 'come'
  }
  /** 「もっと上へ」: つぎのものまで、ひとりでに飛ぶ */
  kiteUp() { this.kiteFinger = null; const go = this.flight?.up(!!this.opts.reducedMotion) ?? false; this.invalidate(); return go }
  /** 「ここまで」: 島ぜんたいが見えるところへ（着いたら onKites の top） */
  kitesTop() { this.kiteFinger = null; this.flight?.release(); this.flight?.toTop(!!this.opts.reducedMotion); this.invalidate() }
  /** もどって、また作るところから（はじめのときも） */
  kitesMake() {
    if (!this.kitesOn || this.kitesStage === 'make') return
    this.landKite(); this.fitKites(); this.resetLook(); this.invalidate()
  }
  private landKite() {
    this.kitesStage = 'make'; this.kiteFinger = null
    if (this.flight?.on) { this.flight.end(); this.kiteStand?.setFlying(this.kiteList) }
    if (this.kiteStand) this.kiteStand.model.root.visible = true
  }
  /** 作るところ: 台と、となりの LaRa。とばすところ: パネルと見出しをよけた、空の広さ */
  private fitKites() {
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), c = this.kitesCam, side = panelAtSide(), right = side ? sidePanelPx() : 0, low = window.innerHeight <= 640, [wx, wz] = KITE.watch
    c.target.set(KITE.x - 0.3, 0.9, KITE.z)
    this.fitPoints(c, [p(KITE.x + 0.85, 0, KITE.z + 0.6), p(KITE.x + 0.7, 1.95, KITE.z), p(wx - 0.5, 0, wz + 0.4), p(wx - 0.5, 1.62, wz)], KITES_PITCH, right ? 14 : low ? 300 : 372, 3.2, right, 0.6)
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1
    const free = (bottom: number): FreeBox => side ? { left: 10, right: w - right, top: 12, bottom: h - 12 } : { left: 0, right: w, top: low ? 52 : 70, bottom: h - bottom }
    this.flight?.size(w, h, free(low ? 118 : 138), free(low ? 304 : 336))
  }
  /** 指をおいた: とばしているあいだは、その指がたこを引っぱる。true = この指は、たこのもの */
  private kitesDown(e: PointerEvent): boolean {
    if (!this.kitesOn || !this.flight?.on || (e.pointerType === 'mouse' && e.button !== 0)) return false
    const r = this.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    this.kiteFinger ??= { id: e.pointerId, x, y, from: [x, y], at: this.clock.elapsedTime, pull: false }
    return true
  }
  private kitesMove(e: PointerEvent): boolean {
    const f = this.kiteFinger
    if (!f || f.id !== e.pointerId) return !!this.flight?.on
    const r = this.el.getBoundingClientRect()
    f.x = e.clientX - r.left; f.y = e.clientY - r.top
    if (Math.hypot(f.x - f.from[0], f.y - f.from[1]) >= 6) f.pull = true
    return true
  }
  /** 指をはなした: 引っぱっていなければ（ちょんとおしただけなら）、たこが、くるっと宙がえり */
  private kitesUpFinger(e: PointerEvent, tap: boolean): boolean {
    const f = this.kiteFinger
    if (!f || f.id !== e.pointerId) return false
    this.kiteFinger = null
    if (f.pull) this.flight?.release()
    else if (tap) { try { navigator.vibrate?.(8) } catch { /* noop */ } this.flight?.flip(); this.opts.onSound?.({ kind: 'boing' }) }
    this.invalidate()
    return true
  }
  private kiteHand(out: THREE.Vector3) {
    if (this.kitesHere()) { const p = this.resident!.position; return out.set(p.x + 0.2, p.y + 0.62, p.z + 0.24) }
    return out.set(KITE.x, 0.7, KITE.z + 0.2)
  }
  private stepKites(t: number, dt: number) {
    const still = !!this.opts.reducedMotion, f = this.flight, near = this.camera.position.distanceTo(this.tmp.set(KITE.x, 1, KITE.z)) < 30
    if (this.kiteStand) this.kiteStand.quiet = this.kitesOn && this.kitesStage === 'make'
    if (this.kiteStand?.step(t, dt, this.camera, this.kiteSway, still, near)) this.needsRender = true
    if (this.kitesOn && this.kitesCall && this.kitesCome()) this.kitesCall = false
    // 霧・海の広さ・夜の光は、空へ出る・もどる の間に、すっと切りかえる
    const goal = f?.on ? 1 : 0
    if (this.kiteK !== goal) {
      const n = still ? goal : this.kiteK + (goal - this.kiteK) * (1 - Math.exp(-dt * 3))
      this.kiteK = Math.abs(goal - n) < 0.01 ? goal : n
      this.seaPlane?.scale.setScalar(this.kiteK > 0.02 ? 4 : 1)
      this.applyFog(); this.applyLookFill(); this.needsRender = true
    }
    if (!f?.on) return
    const g = this.kiteFinger
    if (g && !g.pull && t - g.at > 0.16) g.pull = true
    if (g?.pull) f.point(g.x, g.y)
    for (const e of f.step(t, dt, this.camera, this.kiteSway, this.kiteHand(this.tmp).clone(), still)) {
      if (e.kind === 'top') this.kitesStage = 'done'
      else { try { navigator.vibrate?.(14) } catch { /* noop */ } if (this.kitesHere()) { this.react = { pose: 'hop', until: t + 1.2 }; this.showEmote('♡') } }
      this.opts.onKites?.(e)
    }
    this.needsRender = true
  }
  /** 確認用: たこあげの間か・段・LaRa が来ているか・浮かんでいるたこの数・とばしているようす・カメラが止まったか */
  debugKites() {
    const c = this.kitesCam, f = this.flight
    return { on: this.kitesOn, stage: this.kitesStage, here: this.kitesHere(), flying: this.kiteStand?.flying ?? 0, kite: this.kiteStand?.model.kite ?? null, flight: f?.debug() ?? null, still: this.kitesOn && !f?.on && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.01 }
  }
  /** とばしているたこ（i < 0）・空のもの i・浮かんでいるたこ（float）が、画面のどこに見えるか */
  kiteScreenPos(i = -1, float = false): { x: number; y: number; z: number } | null {
    if (float ? !this.kiteStand || i >= this.kiteStand.flying : !this.flight?.on) return null
    if (float) this.kiteStand!.flyAt(i, this.tmp); else this.flight!.where(i, this.tmp)
    this.tmp.project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height, z: this.tmp.z }
  }

  // ---------- ころころコース（決まりは features/home/rolls.ts、玉の通り道は rollPath.ts、進め方は useRolls.ts、形は rollPieces.ts） ----------
  private buildRolls(out: THREE.Group) {
    const s = new RollBoard(this.kit()), h = this.hot('rolls')
    h.position.set(ROLL.x, 0, ROLL.z); h.add(s.root); out.add(h)
    this.finishHot(h)
    this.rollBoard = s
  }
  /** 板のしかけと玉を、えらんだとおりに。sel: えらんでいる段（-1 = 玉、null = なし）。pop: かわったところが、ぽんとはねる */
  showCourse(c: Course, sel: number | null = null, pop = false) {
    const s = this.rollBoard
    if (!s) return
    if (!s.rolling) { s.clear(); this.rollTidy = 0 }
    s.set(c, pop); s.select(this.rollsOn && this.rollsStage === 'make' ? sel : null)
    this.invalidate()
  }
  /**
   * ころころコースを始める（true）/ 終える: カメラが板の前へ寄る。LaRa は動けるなら、板のとなりへ来て、玉を見ている
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも遊べる）
   */
  setRollsOn(on: boolean) {
    if (this.rollsOn === on) return
    if (on) this.endPlays('rolls')
    this.rollsOn = on; this.rollsStage = 'make'; this.focus = null; this.rollStroll = this.rollTidy = 0
    this.rollBoard?.clear(); this.rollBoard?.select(null)
    this.rollsCall = on && !this.rollsCome()
    if (on) this.fitRolls()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'roll') this.nextSwitch = this.lastT + 2
    }
    this.resetLook()
    this.invalidate()
  }
  /** LaRa が、板のところへ来る（来られなければ false） */
  private rollsCome(): boolean {
    const o = this.out
    if (!this.resident || this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))) return false
    if (this.area === 'inside') { this.goOutside(ROLL.watch); return true }
    if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
    if (!o.then) this.rollsWalk()
    return true
  }
  private rollsWalk() { this.outWalk(ROLL.watch, { ...OUT_SPOTS.roll, emote: undefined, stay: [600, 600] }) }
  private rollsHere() { return !!this.resident && this.area === 'outside' && this.out.spot?.id === 'roll' && this.arrivedAt >= 0 && !this.listening }
  /** ころがす！ 受け皿を空にして、はじめの玉を入れる。返すのは、LaRa のようす: come / asleep 寝ている（起こさない） */
  rollGo(): 'come' | 'asleep' {
    const s = this.rollBoard
    if (this.rollsOn && s) {
      s.clear(); s.select(null); s.add()
      if (this.rollsStage !== 'roll') { this.rollsStage = 'roll'; this.fitRolls(); this.resetLook() }
      if (this.rollsHere()) this.showEmote('!')
      this.invalidate()
    }
    return lifePart(this.hourNow()) === 'sleep' ? 'asleep' : 'come'
  }
  /** もう 1 こ。入ったら true */
  rollAdd(): boolean {
    const ok = this.rollsOn && this.rollsStage === 'roll' && !!this.rollBoard?.rolling && this.rollBoard.add()
    if (ok) this.invalidate()
    return ok
  }
  /** もどって、またならべるところから */
  rollsMake() {
    if (!this.rollsOn || this.rollsStage === 'make') return
    this.rollsStage = 'make'; this.rollBoard?.clear(); this.fitRolls(); this.resetLook(); this.invalidate()
  }
  /** 板ぜんたいと、となりの LaRa */
  private fitRolls() {
    const c = this.rollsCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640, [wx, wz] = ROLL.watch, st = this.rollsStage
    // 低い画面で、下にパネルがあるときは、板の足をはぶいて、しかけを大きく見せる
    const y0 = low && !right && st !== 'roll' ? 0.32 : 0
    const px = st === 'make' ? (low ? 272 : 344) : st === 'roll' ? (low ? 132 : 150) : low ? 262 : 282
    c.target.set(ROLL.x - 0.4, 1.3, ROLL.z)
    this.fitPoints(c, [...(this.rollBoard?.corners(y0) ?? []), new THREE.Vector3(wx - 0.42, Math.max(0.1, y0), wz), new THREE.Vector3(wx - 0.42, 1.62, wz)], ROLLS_PITCH, right ? 14 : px, 2.6, right, 0.6)
  }
  /** 遊んでいる間のタップ: 板の段（えらぶ）・上の玉（ころがす）・LaRa */
  private tapRolls(e: PointerEvent) {
    const s = this.rollBoard, rect = this.el.getBoundingClientRect(), hit = new THREE.Vector3()
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const at = s && this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -ROLL.z - 0.1), hit) ? s.rowAt(hit) : null
    if (at !== null) {
      try { navigator.vibrate?.(8) } catch { /* noop */ }
      this.opts.onRolls?.(this.rollsStage === 'roll' ? { kind: 'add' } : this.rollsStage === 'done' || at < 0 ? { kind: 'go' } : { kind: 'row', i: at })
    } else if (this.resident && this.area === 'outside' && this.onLara(e.clientX, e.clientY)) this.reactTap()
    this.invalidate()
  }
  private stepRolls(t: number, dt: number) {
    const s = this.rollBoard, still = !!this.opts.reducedMotion
    if (!s) return
    if (this.rollsOn && this.rollsCall && this.rollsCome()) this.rollsCall = false
    // 散歩のとちゅう: 着いたら、いまのコースに、玉を 1 つ
    if (this.rollStroll && t >= this.rollStroll) { this.rollStroll = 0; if (!this.rollsOn && this.rollsHere()) { s.clear(); s.add(); this.showEmote('♪') } }
    if (this.rollTidy && t >= this.rollTidy) { this.rollTidy = 0; if (!this.rollsOn) { s.clear(); this.needsRender = true } }
    const { moved, events } = s.step(dt, still), soft = !this.rollsOn
    if (moved) this.needsRender = true
    for (const e of events) {
      if (e.kind === 'hit') { this.opts.onSound?.({ kind: 'roll', h: e.hit.kind, n: e.hit.n, soft: soft || !e.lead }); continue }
      if (e.kind === 'goal') {
        this.opts.onSound?.({ kind: 'roll', h: 'goal', n: e.k, soft })
        if (e.k === 0 && this.rollsHere()) { this.react = { pose: 'hop', until: t + 1.4 }; this.showEmote('♡') }
      } else {
        if (soft) this.rollTidy = t + 4
        else { this.rollsStage = 'done'; this.fitRolls(); if (this.friend?.area === 'outside' && !this.friend.path.length && !still) this.friend.react = { pose: 'hop', until: t + 1.4 } }
      }
      if (this.rollsOn) this.opts.onRolls?.(e)
    }
  }
  /** 確認用: 遊びの間か・段・LaRa が来ているか・コース・玉の数・先頭の玉の場所・カメラが止まったか */
  debugRolls() {
    const c = this.rollsCam, s = this.rollBoard, lead = s?.lead()
    return { on: this.rollsOn, stage: this.rollsStage, here: this.rollsHere(), rolling: !!s?.rolling, ...s?.debug(), row: lead?.row ?? null, still: this.rollsOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.01 }
  }
  /** 確認用: 玉を、sec 秒さきへ進める（テストで、ゴールまで待たないように。時計を止めたテストは、画面の中の時間がゆっくりになる） */
  debugRollSkip(sec: number) { this.rollBoard?.skip(sec); this.invalidate() }
  /** 段 i（-1 = 上の玉）が、画面のどこに見えるか */
  rollScreenPos(i: number): { x: number; y: number } | null {
    if (!this.rollBoard) return null
    this.rollBoard.worldAt(i, this.tmp).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- 貝がらの音あそび（決まりは features/home/tunes.ts、進め方は useTunes.ts、形は tunePieces.ts） ----------
  private buildTunes(out: THREE.Group) {
    const s = new ShellPiano(this.kit()), h = this.hot('tunes')
    h.position.set(TUNES.x, 0, TUNES.z); h.add(s.root); out.add(h)
    this.finishHot(h)
    this.piano = s
  }
  /** いちばんあたらしい歌。LaRa が、散歩のとちゅうで、これでおどる */
  setNewTune(t: Tune | null) { this.tuneNew = t }
  /**
   * 音あそびを始める（true）/ 終える: カメラが貝がらの台へ寄る。LaRa は動けるなら、台の奥へ来て、おどる
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも遊べる）
   */
  setTunesOn(on: boolean) {
    if (this.tunesOn === on) return
    if (on) this.endPlays('tunes')
    this.stopTune()
    this.tunesOn = on; this.tunesStage = 'make'; this.focus = null; this.tuneStroll = 0; this.tuneFingers.clear(); this.bop.until = 0
    this.tunesCall = on && !this.tunesCome()
    if (on) this.fitTunes()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'tunes') this.nextSwitch = this.lastT + 2
    }
    this.resetLook()
    this.invalidate()
  }
  /** LaRa が、台のところへ来る（来られなければ false） */
  private tunesCome(): boolean {
    const o = this.out
    if (!this.resident || this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))) return false
    if (this.area === 'inside') { this.goOutside(TUNES.watch); return true }
    if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
    if (!o.then) this.tunesWalk()
    return true
  }
  private tunesWalk() { this.outWalk(TUNES.watch, { ...OUT_SPOTS.tunes, pose: 'gaze', emote: undefined, stay: [600, 600] }) }
  private tunesHere() { return !!this.resident && this.area === 'outside' && this.out.spot?.id === 'tunes' && this.arrivedAt >= 0 && !this.listening }
  /** 遊びの段: make たたく / dance おどりをえらぶ / done できあがり。返すのは、LaRa のようす: come / asleep 寝ている（起こさない） */
  setTunesStage(stage: TunesStage): 'come' | 'asleep' {
    if (this.tunesOn && this.tunesStage !== stage) {
      this.tunesStage = stage; this.tuneFingers.clear(); this.bop.until = 0
      if (stage === 'make') this.stopTune()
      this.fitTunes(); this.resetLook(); this.invalidate()
    }
    return lifePart(this.hourNow()) === 'sleep' ? 'asleep' : 'come'
  }
  /** 歌を 1 回鳴らす。貝が順に光って、LaRa（いれば LuRu も）が、その拍でおどる。鳴っていた歌は、やめる。soft: そっと */
  playTune(t: Tune, soft = false) {
    if (!t.s) { this.stopTune(); return }
    this.opts.onSound?.({ kind: 'tune', t: soundOf(t, soft) })
    this.tuneRun = { t, at: this.clock.elapsedTime + TUNE_LEAD, i: 0 }; this.bop.until = 0
    if (this.tunesHere()) { this.gesture = null; this.react = null }
    this.invalidate()
  }
  stopTune() {
    if (!this.tuneRun) return
    this.tuneRun = null
    this.opts.onSound?.({ kind: 'tune', t: null })
  }
  /** できた！: 貝がぜんぶ鳴って、LaRa がよろこぶ */
  cheerTune() {
    this.stopTune()
    const still = !!this.opts.reducedMotion
    TONES.forEach((_, i) => this.piano?.hit(i, still))
    if (this.tunesHere()) { this.react = { pose: 'hop', until: this.lastT + 1.6 }; this.showEmote('♪') }
    if (this.friend?.area === 'outside' && !this.friend.path.length && !still) this.friend.react = { pose: 'hop', until: this.lastT + 1.4 }
    this.invalidate()
  }
  /** 貝 i をたたいた（3D のタップ・キーボードのボタン）: 貝がはねて、LaRa が手をたたいて、体をゆらす */
  hitTune(i: number) {
    this.piano?.hit(i, !!this.opts.reducedMotion)
    if (!this.tuneRun) { const b = this.bop; if (this.lastT > b.until) { b.b = 0; b.to = 0.5 } else b.to += 1; b.until = this.lastT + 0.9 }
    this.invalidate()
  }
  /** いまのおどり（歌の拍・たたいた拍）。おどっていなければ null */
  private tuneDance(t: number): { kind: DanceId; b: number } | null {
    const r = this.tuneRun
    if (r) return { kind: r.t.d, b: Math.max(0, t - r.at) / (secOf(r.t.v) * 2) }
    return t < this.bop.until ? { kind: 'furi', b: this.bop.b } : null
  }
  /** 台ぜんたいと、奥の LaRa（とんでも、頭が切れないように） */
  private fitTunes() {
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), c = this.tunesCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640, [wx, wz] = TUNES.watch
    c.target.set(TUNES.x, 0.5, TUNES.z)
    const px = this.tunesStage === 'make' ? (low ? 212 : 224) : this.tunesStage === 'dance' ? (low ? 262 : 366) : low ? 278 : 338
    this.fitPoints(c, [...(this.piano?.corners() ?? []), p(wx, 1.62, wz)], TUNES_PITCH, right ? 14 : px, 3.2, right, 0.6)
  }
  /** 画面のこの点に、いちばん近い貝（はなれすぎていたら null） */
  private kaiNear(x: number, y: number): number | null {
    const r = this.kaiRow()
    // 貝が大きく見える画面（タブレット・パソコン）では、その分だけ広く
    let best: number | null = null, d = Math.max(KAI_TAP, (r?.gap ?? 0) * 0.6)
    r?.spots.forEach((s, i) => { const far = Math.hypot(s.x - x, s.y - y); if (far < d) { d = far; best = i } })
    return best
  }
  /** 画面での貝のならび: 場所と、いちばん左から右への向き（ux, uy）と、間かく */
  private kaiRow() {
    const spots = TONES.map((_, i) => this.tuneScreenPos(i)).filter((s) => !!s), a = spots[0], b = spots[spots.length - 1]
    if (spots.length < TONES.length) return null
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { spots, ux: (b.x - a.x) / len, uy: (b.y - a.y) / len, gap: len / (spots.length - 1) }
  }
  /** late: いっぺんに通った貝は、少しずつおくらせて鳴らす（秒） */
  private kaiHit(i: number, late = 0) { try { navigator.vibrate?.(8) } catch { /* noop */ } this.opts.onTunes?.(i, late) }
  /** 指をおいた: 貝の上なら、その場で鳴らす（はなすのを待たない・何本の指でもよい）。true = この指は、貝のもの */
  private tunesDown(e: PointerEvent): boolean {
    if (!this.tunesOn || this.tunesStage === 'done' || e.shiftKey || (e.pointerType === 'mouse' && e.button !== 0)) return false
    const i = this.kaiNear(e.clientX, e.clientY)
    if (i === null) return false
    this.tuneFingers.set(e.pointerId, { i, x: e.clientX, y: e.clientY }); this.kaiHit(i)
    return true
  }
  /**
   * おいた指をすべらせると、通った貝が鳴る。貝は上下にたがいちがいなので、指が台のどの高さでも、横に通ったら鳴ったことに（木琴みたいに、ぜんぶ順に）。
   * すばやくなぞると、指の場所はとびとびに届くので、間の道も、たどって見る
   */
  private tunesMove(e: PointerEvent): boolean {
    const f = this.tuneFingers.get(e.pointerId)
    if (!f) return false
    const dx = e.clientX - f.x, dy = e.clientY - f.y, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6)), row = this.kaiRow()
    let n = 0
    for (let k = 1; row && k <= steps; k++) {
      const x = f.x + (dx * k) / steps, y = f.y + (dy * k) / steps
      const i = row.spots.findIndex((s) => Math.abs((x - s.x) * row.ux + (y - s.y) * row.uy) < row.gap * 0.34 && Math.abs((y - s.y) * row.ux - (x - s.x) * row.uy) < Math.max(KAI_TAP, row.gap * 1.3))
      if (i >= 0 && i !== f.i) { f.i = i; this.kaiHit(i, n++ * 0.05) }
    }
    f.x = e.clientX; f.y = e.clientY
    return true
  }
  private stepTunes(t: number, dt: number) {
    const still = !!this.opts.reducedMotion, r = this.tuneRun
    if (this.piano?.step(dt, still)) this.needsRender = true
    const b = this.bop
    if (t < b.until) { b.b += (b.to - b.b) * Math.min(1, dt * 14); this.needsRender = true }
    if (this.tunesOn && this.tunesCall && this.tunesCome()) this.tunesCall = false
    // 散歩のとちゅう: 着いたら、いちばんあたらしい歌を 1 回
    if (this.tuneStroll && t >= this.tuneStroll) { this.tuneStroll = 0; if (this.tuneNew && !this.tunesOn && this.tunesHere()) this.playTune(this.tuneNew, true) }
    if (!r) return
    this.needsRender = true
    const sec = secOf(r.t.v)
    while (r.i < r.t.s.length && t >= r.at + r.i * sec) { const c = r.t.s[r.i++]; if (c !== REST) this.piano?.hit(Number(c), still) }
    // 散歩のとちゅうの歌は、LaRa がはなれたら、やめる
    if (!this.tunesOn && !this.tunesHere()) this.stopTune()
    else if (t >= r.at + tuneSeconds(r.t)) this.tuneRun = null
  }
  /** 確認用: 音あそびの間か・困り顔か・段・LaRa が来ているか・鳴っている歌・カメラが止まったか */
  debugTunes() {
    const c = this.tunesCam
    return { on: this.tunesOn, worried: this.worried, stage: this.tunesStage, here: this.tunesHere(), playing: this.tuneRun?.t.s ?? null, at: this.tuneRun?.i ?? 0, dance: this.tuneDance(this.lastT)?.kind ?? null, newest: this.tuneNew?.s ?? null, still: this.tunesOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.01 }
  }
  /** 貝 i が、画面のどこに見えるか */
  tuneScreenPos(i: number): { x: number; y: number } | null {
    if (!this.piano) return null
    this.piano.worldAt(i, this.tmp).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- 星つなぎ（決まりは features/home/stars.ts、進め方は useStars.ts、形は starPieces.ts） ----------
  private buildStars(out: THREE.Group) {
    const s = new StarTent(this.kit()), h = this.hot('stars')
    h.position.set(STARTENT.x, 0, STARTENT.z); h.add(s.root); out.add(h)
    this.finishHot(h)
    this.starTent = s
  }
  /** 板に出す空（k）と、線。遊んでいないときは、さいごに作った星座 */
  setStars(k: number, d: Draw) {
    this.starsPen = d.pen
    if (this.starTent?.set(k, d)) this.invalidate()
  }
  /**
   * 星つなぎを始める（true）/ 終える: カメラが星のテントへ寄る。LaRa は動けるなら、クッションにすわって、いっしょに見る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも遊べる）
   */
  setStarsOn(on: boolean) {
    if (this.starsOn === on) return
    if (on) this.endPlays('stars')
    this.starsOn = on; this.starsShow = false; this.starsJoy = false; this.starsDrag = null; this.focus = null
    this.starTent?.setOn(on)
    this.starsCall = on && !this.starsCome()
    if (on) this.fitStars()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'stars') this.nextSwitch = this.lastT + 2
    }
    this.resetLook()
    this.invalidate()
  }
  /** LaRa が、テントへ来る（来られなければ false） */
  private starsCome(): boolean {
    const o = this.out
    if (!this.resident || this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))) return false
    if (this.area === 'inside') { this.goOutside(STARTENT.watch); return true }
    if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
    if (!o.then) this.starsWalk()
    return true
  }
  private starsWalk() {
    // もう、すわっている
    if (this.starsHere()) { this.out.spot = this.starsSpot(); this.nextSwitch = this.lastT + 600; return }
    this.outWalk(STARTENT.watch, this.starsSpot())
  }
  /** つないでいる間は、板を見ている。できあがったら、こっちを向く */
  private starsSpot(): OutSpot { return { ...OUT_SPOTS.stars, face: this.starsShow ? 0 : Math.PI, stay: [600, 600] } }
  private starsHere() { return !!this.resident && this.area === 'outside' && this.out.spot?.id === 'stars' && this.arrivedAt >= 0 && !this.out.seat && !this.listening }
  /** できあがり: 線がふわっと光って、LaRa がこっちを向く（true）/ また、つなぐところへ（false）。返すのは、LaRa のようす: come いっしょに見る / asleep 寝ている（起こさない） */
  lookStars(show: boolean): 'come' | 'asleep' {
    const asleep = lifePart(this.hourNow()) === 'sleep'
    if (!this.starsOn || this.starsShow === show) return asleep ? 'asleep' : 'come'
    this.starsShow = show; this.starsJoy = false; this.starsDrag = null; this.gesture = null
    this.starTent?.setFinger(null)
    if (show && !this.opts.reducedMotion) this.starTent?.cheer()
    if (this.starsHere()) this.out.spot = this.starsSpot()
    this.fitStars(); this.resetLook(); this.invalidate()
    return asleep ? 'asleep' : 'come'
  }
  /** 板ぜんたいと、手前の LaRa の頭 */
  private fitStars() {
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), c = this.starsCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640
    c.target.set(STARTENT.x, 1.3, STARTENT.z)
    this.fitPoints(c, [...(this.starTent?.corners() ?? []), p(STARTENT.seat[0], this.starsShow ? 0.1 : 0.45, STARTENT.seat[1])], this.starsShow ? STARS_SHOW_PITCH : STARS_PITCH, right ? 14 : this.starsShow ? (low ? 280 : 300) : low ? 170 : 190, 3.2, right, 0.56)
  }
  /** 画面のこの点に、いちばん近い星（はなれすぎていたら null） */
  private starNear(x: number, y: number, within: number, but: number | null = null): number | null {
    let best: number | null = null, d = within
    for (let i = 0; i < STARS; i++) {
      const s = i === but ? null : this.starScreenPos(i), k = s ? Math.hypot(s.x - x, s.y - y) : Infinity
      if (k < d) { d = k; best = i }
    }
    return best
  }
  /** となりの星との間が、画面で何点か（近づきすぎた星を、まちがえてつながないように） */
  private starGap() { const a = this.starScreenPos(0), b = this.starTent?.worldAt(0, this.tmp).add(STAR_STEP).project(this.camera), r = this.el.getBoundingClientRect(); return a && b ? Math.abs(r.left + ((b.x + 1) / 2) * r.width - a.x) : 40 }
  /** 星から星へ、指をすべらせている: 前の点からここまでの間に、近くを通った星を、順につなぐ */
  private dragStars(x: number, y: number) {
    const g = this.starsDrag
    if (!g || this.starsShow) return
    if (g.from !== null) { this.starsPen = g.from; g.from = null; g.held = true; this.opts.onStars?.('hold', this.starsPen) }
    const reach = Math.min(STAR_REACH, this.starGap() * 0.42), len = Math.hypot(x - g.x, y - g.y), n = Math.max(1, Math.ceil(len / 6))
    for (let i = 1; i <= n; i++) {
      const at = this.starNear(g.x + ((x - g.x) * i) / n, g.y + ((y - g.y) * i) / n, reach)
      if (at === null || (g.held && at === this.starsPen)) continue
      const first = !g.held
      g.held = true
      try { navigator.vibrate?.(8) } catch { /* noop */ }
      this.starsPen = at
      this.opts.onStars?.(first ? 'hold' : 'reach', at)
    }
    g.x = x; g.y = y
    this.aim(x, y)
    this.starTent?.setFinger(g.held ? this.starTent.planeAt(this.ray.ray) : null)
    this.invalidate()
  }
  /** 指をはなした（星をつかんでいたら、えんぴつも、はなす） */
  private dropStars() {
    const held = !!this.starsDrag?.held
    this.starsDrag = null
    if (!held) return
    this.starTent?.setFinger(null)
    this.opts.onStars?.('up', null)
    this.invalidate()
  }
  private aim(x: number, y: number) {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
  }
  private tapStars(e: PointerEvent) {
    // 星は、LaRa の頭より先に（手前の星が、かくれていても、おせるように）
    const at = this.starsShow ? null : this.starNear(e.clientX, e.clientY, STAR_TAP)
    if (at !== null) { try { navigator.vibrate?.(10) } catch { /* noop */ } this.opts.onStars?.('tap', at) }
    else if (this.resident && this.area === 'outside' && this.onLara(e.clientX, e.clientY)) this.reactTap()
    else if (!this.starsShow) this.opts.onStars?.('tap', null)
    this.invalidate()
  }
  private stepStars(t: number, dt: number) {
    // 前のヤシの木は、すっと小さくなって、どく（ハンモックも、つってある木といっしょに）
    const away = this.starsOn ? 1 : 0
    if (this.frontK !== away && this.frontPalm) {
      this.frontK = this.opts.reducedMotion ? away : THREE.MathUtils.clamp(this.frontK + (away ? dt : -dt) / 0.45, 0, 1)
      const k = 1 - this.frontK * this.frontK
      this.frontPalm.visible = k > 0.01; this.frontPalm.scale.setScalar(Math.max(0.01, k))
      if (this.terracePieces[4]) this.terracePieces[4].visible = !away && this.terraceShown >= 5
      this.shadowDirty = true; this.needsRender = true
    }
    if (this.starTent?.step(t, dt, !!this.opts.reducedMotion)) this.needsRender = true
    if (this.starsOn && this.starsCall && this.starsCome()) this.starsCall = false
    if (!this.starsOn || !this.starsShow || this.starsJoy || !this.starsHere()) return
    // こっちを向いて、よろこぶ（すわったまま、ぴょん）
    this.starsJoy = true; this.react = { pose: 'hop', until: t + 1.4 }; this.showEmote('☆')
    if (this.friend?.area === 'outside' && !this.friend.path.length) this.friend.react = { pose: 'hop', until: t + 1.2 }
  }
  /** 確認用: 星つなぎの間か・見ているところか・LaRa が来ているか・板のようす・カメラが止まったか */
  debugStars() {
    const c = this.starsCam
    return { on: this.starsOn, show: this.starsShow, here: this.starsHere(), ...this.starTent!.debug(), still: this.starsOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.01 }
  }
  /** 星 i が、画面のどこに見えるか */
  starScreenPos(i: number): { x: number; y: number } | null {
    if (!this.starTent) return null
    this.starTent.worldAt(i, this.tmp).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- おかしづくり（決まりは features/home/sweets.ts、進め方は useSweets.ts、形は sweetPieces.ts） ----------
  /** ショーケースに並べる。遊んでいる間なら、いちばんあたらしいもの（fresh）は、あとからぽんと出てくる */
  setSweets(at: readonly (Sweet | null)[], fresh: number) {
    const g = this.sweetCase?.set(at, fresh, this.sweetsOn && !this.opts.reducedMotion)
    if (g) this.bounces.push({ g, t: -1.1, grow: true, pop: true })
    this.shadowDirty = true; this.invalidate()
  }
  /**
   * おかしづくりを始める（true）/ 終える: カメラがカウンターへ寄る。LaRa は動けるなら、カウンターのむこうに来る（外にいたら、帰ってくる）。
   * 寝ているとき・話を聞いているときは来ない。それでも作れる
   */
  setSweetsOn(on: boolean) {
    if (this.sweetsOn === on) return
    if (on) this.endPlays('sweets')
    this.sweetsOn = on; this.sweetShow = false; this.focus = null
    if (this.sweetStand) this.sweetStand.root.visible = on
    for (const o of this.sweetAside) o.visible = !on
    if (on) this.fitSweets()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8; this.sweetAte = 0
      if (this.figure?.prop() === 'bite') this.setResidentProp('none')
      this.nextSwitch = Math.max(this.nextSwitch, this.lastT + 3)
    }
    this.resetLook()
    this.shadowDirty = true; this.invalidate()
  }
  /** 作っている途中のおかし */
  setSweet(d: Draft) {
    const more = d.tops.length > (this.sweetStand?.count ?? 0)
    this.sweetStand?.set(d, !!this.opts.reducedMotion)
    if (more && this.sweetHere() && !this.react && Math.random() < 0.3) this.showEmote('♪')
    this.shadowDirty = true; this.invalidate()
  }
  /**
   * LaRa が、ひとくち食べる（cream: クリームの色）。返すのは、LaRa のようす: eat 食べる / asleep 寝ている（起こさない）/ away まだ帰ってくる途中
   */
  eatSweet(cream: string): 'eat' | 'asleep' | 'away' {
    if (lifePart(this.hourNow()) === 'sleep') return 'asleep'
    // カウンターへ歩いている途中なら、もう着いたことにする
    if (!this.sweetHere() && this.resident && this.area === 'inside' && !this.listening) this.goTo('counter', true)
    if (!this.sweetHere()) return 'away'
    this.gesture = null
    this.figure?.setBite(cream); this.setResidentProp('bite')
    this.sweetAte = this.lastT + 2.1; this.react = { pose: 'eat', until: this.sweetAte }
    this.invalidate()
    return 'eat'
  }
  /** できたあと: ショーケースを見る（true）/ また作るところへ（false） */
  showSweets(show: boolean) {
    if (!this.sweetsOn || this.sweetShow === show) return
    this.sweetShow = show; this.fitSweets(); this.resetLook(); this.invalidate()
  }
  /** LaRa が、カウンターのむこうで見ているか */
  private sweetHere() { return !!this.resident && this.area === 'inside' && this.residentState === 'counter' && this.arrivedAt >= 0 && !this.listening }
  /** 作るところ: 台のおかしと、のぞきこむ LaRa / 見るところ: ショーケースのぜんぶと、そのむこうの LaRa */
  private fitSweets() {
    // 横向きのスマホではパネルが右、ほかは下。低いスマホでは、パネルも小さい（SweetsUI.tsx）
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), c = this.sweetCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640
    const fit = (x: number, y: number, z: number, pts: THREE.Vector3[], pitch: number, bottom: number, min: number) => { c.target.set(x, y, z); this.fitPoints(c, pts, pitch, right ? 14 : bottom, min, right, 0.54) }
    if (this.sweetShow) fit(-0.7, 0.75, 0.6, [p(-1.86, 0.12, 0.76), p(0.46, 0.12, 0.76), p(-1.86, 1, 0.76), p(0.46, 1, 0.76), p(-0.2, 1.86, -0.35)], CASE_PITCH, 262, 3.5)
    else fit(BAKE_AT.x, 1.2, 0.2, [p(BAKE_AT.x - 0.42, 0.99, 0.78), p(BAKE_AT.x + 0.42, 0.99, 0.78), p(-0.2, 1.86, -0.35)], BAKE_PITCH, low ? 300 : 330, 2.4)
  }
  private tapSweet(e: PointerEvent) {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const at = this.sweetShow ? null : this.sweetStand?.hit(this.ray)
    if (at) this.opts.onSweet?.(...at)
    else if (this.resident && !this.sweetAte && this.onLara(e.clientX, e.clientY)) this.reactTap()
    this.invalidate()
  }
  private stepSweets(t: number, dt: number) {
    if (this.sweetStand?.step(dt)) { this.needsRender = true; this.shadowDirty = true }
    if (!this.sweetsOn || !this.resident) return
    // 食べおわったら、うれしくてはねる
    if (this.sweetAte && t > this.sweetAte) { this.sweetAte = 0; this.setResidentProp('none'); this.react = { pose: 'hop', until: t + 1.4 }; this.showEmote('♡') }
    if (this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep') return
    if (this.area === 'outside') { if (!this.out.home) this.goInside() }
    else if (this.residentState !== 'counter' && !this.pet) { const was = this.residentState; this.goTo('counter', !!this.opts.reducedMotion); if (was === 'outside') this.notifyArea() }
  }
  /** テスト用: 遊びの間か・LaRa がカウンターにいるか・のっている数・カメラが着いたか */
  debugSweets() {
    const c = this.sweetCam
    return { on: this.sweetsOn, show: this.sweetShow, here: this.sweetHere(), tops: this.sweetStand?.count ?? 0, eating: this.sweetAte > 0, still: this.sweetsOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.004 }
  }
  /** テスト用: 作っているおかしの、その場所が、画面のどこに見えるか */
  sweetScreenPos(u: number, v: number): { x: number; y: number } | null {
    if (!this.sweetStand) return null
    this.tmp.copy(this.sweetStand.worldAt(u, v)).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- お絵かきラテ（決まりは features/home/latte.ts、かくところは lattePad.ts、進め方は useLatte.ts、形は lattePieces.ts） ----------
  /** マシンのとなりの小さなカップに、この絵を */
  setLatteMini(l: Latte) { this.latteMini?.set(l); this.latteShown = latteCode(l); this.invalidate() }
  /** お絵かきラテを始める（true）/ 終える: カメラがカウンターへ寄る。LaRa は動けるなら、カウンターのむこうに来る（おかしづくりと同じ） */
  setLatteOn(on: boolean) {
    if (this.latteOn === on) return
    if (on) this.endPlays('latte')
    this.dropLatte()
    this.latteOn = on; this.latteStage = 'drink'; this.focus = null; this.latteFoam = null
    this.figure?.setFoam(null)
    if (this.latteCup) this.latteCup.root.visible = on
    for (const o of this.sweetAside) o.visible = !on
    if (on) this.fitLatte()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8; this.latteCup?.cursor(null); this.latteSip = 0
      if (this.figure?.prop() === 'cup') this.setResidentProp('none')
      this.nextSwitch = Math.max(this.nextSwitch, this.lastT + 3)
    }
    this.resetLook()
    this.shadowDirty = true; this.invalidate()
  }
  /** かくところ（絵は、ここにかかれる） */
  setLattePad(pad: LattePad) {
    if (this.lattePad) this.lattePad.onPaint = null
    this.lattePad = pad; this.latteCup?.setPad(pad)
    pad.onPaint = () => { this.latteCup?.refresh(); this.invalidate() }
  }
  /** のみものを注ぐ */
  pourLatte(d: DrinkId) { this.latteCup?.fill(d, !!this.opts.reducedMotion); this.invalidate() }
  setLatteStage(s: LatteStage) {
    if (!this.latteOn || this.latteStage === s) return
    this.dropLatte()
    this.latteStage = s
    if (s === 'drink' || s === 'draw') { this.latteFoam = null; this.figure?.setFoam(null) }
    if (s !== 'draw') this.latteCup?.cursor(null)
    this.fitLatte(); this.resetLook(); this.invalidate()
  }
  /** キーボードでかくときの目印（null: しまう）。pen: かいている間は、道具も見せる */
  latteCursor(at: readonly [number, number] | null, pen = false) {
    const p = this.lattePad
    this.latteCup?.cursor(at); if (p) this.latteCup?.hold(pen ? at : null, p.tool.k, p.tool.c)
    this.invalidate()
  }
  /** LaRa が、自分のカップで、ひとくちのむ（foam: 泡の色）。返すのは、LaRa のようす（eatSweet と同じ） */
  sipLatte(foam: string): 'sip' | 'asleep' | 'away' {
    if (lifePart(this.hourNow()) === 'sleep') return 'asleep'
    if (!this.latteHere() && this.resident && this.area === 'inside' && !this.listening) this.goTo('counter', true)
    if (!this.latteHere()) return 'away'
    this.gesture = null; this.latteFoam = foam
    this.setResidentProp('cup')
    this.latteSip = this.lastT + 1.9; this.react = { pose: 'eat', until: this.latteSip }
    this.invalidate()
    return 'sip'
  }
  /** LaRa は、もう寝る時間か（起こさない） */
  asleep() { return lifePart(this.hourNow()) === 'sleep' }
  private latteHere() { return !!this.resident && this.area === 'inside' && this.residentState === 'counter' && this.arrivedAt >= 0 && !this.listening }
  /** かくところ: カップを大きく（むこうから、LaRa がのぞいている）/ ほか: カップと、カウンターのむこうの LaRa */
  private fitLatte() {
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), c = this.latteCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640
    const { x, y, z } = LATTE_AT, R = FOAM_R + 0.05
    if (this.latteStage === 'draw') {
      c.target.set(x, y + 0.2, z)
      this.fitPoints(c, [p(x - R, y + 0.2, z), p(x + R, y + 0.2, z), p(x, y + 0.2, z + R), low || right ? p(x, y + 0.24, z - R - 0.02) : p(-0.2, 1.6, -0.3)], LATTE_PITCH, right ? 14 : low ? 232 : 256, 1.2, right, 0.6)
    } else {
      c.target.set(x, 1.2, 0.2)
      this.fitPoints(c, [p(x - 0.5, 0.99, 0.8), p(x + 0.5, 0.99, 0.8), p(-0.2, 1.86, -0.35)], LATTE_TALK_PITCH, right ? 14 : low ? 262 : 300, 2.2, right, 0.56)
    }
  }
  private latteAt(e: PointerEvent, far = false): [number, number] | null {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    return this.latteCup?.at(this.ray.ray, far) ?? null
  }
  /** 指をカップにおいた: かきはじめる。かいている間は、ほかの指では何も起きない（手のひらがあたっても、絵がみだれない） */
  private latteDown(e: PointerEvent): boolean {
    const pad = this.lattePad
    if (!this.latteOn || this.latteStage !== 'draw' || !pad || e.shiftKey || (e.pointerType === 'mouse' && e.button !== 0)) return false
    if (this.latteFinger !== null) return true
    const at = this.latteAt(e)
    if (!at) return false
    if (!pad.down(e.pointerId, ...at)) { if (pad.full) this.opts.onLatte?.({ kind: 'full' }); return true }
    this.latteFinger = e.pointerId
    this.latteCup?.cursor(null); this.latteCup?.hold(at, pad.tool.k, pad.tool.c)
    this.opts.onSound?.({ kind: 'latte', h: pad.tool.k })
    this.invalidate()
    return true
  }
  private latteMove(e: PointerEvent): boolean {
    if (this.latteFinger !== e.pointerId) return false
    // 速くなぞると、指の場所はとびとびに届くので、間の場所も、もらう
    for (const q of e.getCoalescedEvents?.() ?? []) { const at = this.latteAt(q, true); if (at) this.lattePad?.move(e.pointerId, ...at) }
    const at = this.latteAt(e, true)
    if (at) { this.lattePad?.move(e.pointerId, ...at); this.latteCup?.hold(at, this.lattePad?.tool.k, this.lattePad?.tool.c) }
    return true
  }
  private latteUp(e: PointerEvent, ok: boolean): boolean {
    if (this.latteFinger !== e.pointerId) return false
    this.latteFinger = null; this.latteCup?.hold(null)
    if (this.lattePad?.up(e.pointerId, ok)) {
      this.opts.onLatte?.({ kind: 'stroke' })
      if (this.latteHere() && !this.react && Math.random() < 0.12) this.showEmote('♪')
    }
    this.invalidate()
    return true
  }
  /** かいている途中なら、やめる */
  private dropLatte() { if (this.latteFinger !== null) { this.lattePad?.up(this.latteFinger, false); this.latteFinger = null } this.latteCup?.hold(null) }
  private latteUpAt = 0
  /** お絵かきラテの間: かいているときは、カップをのぞきこんで、手をとめると、こっちを見上げる（カメラが真上に近いので、いつもの顔だと、にっこりが見えない） */
  private latteGaze(dt: number, arrived: boolean) {
    const to = !this.latteOn || !arrived || this.latteSip ? 0 : this.latteStage === 'draw' ? (this.latteFinger !== null ? 0.3 : 0.52) : 0.22
    this.latteUpAt = this.opts.reducedMotion ? to : this.latteUpAt + (to - this.latteUpAt) * Math.min(1, dt * 5)
    return this.latteUpAt
  }
  private stepLatte(t: number, dt: number) {
    if (this.latteCup?.step(dt)) this.needsRender = true
    if (!this.latteOn || !this.resident) return
    // のみおわったら、口に泡がついて、うれしくてはねる
    if (this.latteSip && t > this.latteSip) { this.latteSip = 0; this.setResidentProp('none'); this.figure?.setFoam(this.latteFoam); this.react = { pose: 'hop', until: t + 1.4 }; this.showEmote('♡') }
    if (this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep') return
    if (this.area === 'outside') { if (!this.out.home) this.goInside() }
    else if (this.residentState !== 'counter' && !this.pet) { const was = this.residentState; this.goTo('counter', !!this.opts.reducedMotion); if (was === 'outside') this.notifyArea() }
  }
  /** テスト用: 遊びの間か・段・LaRa がカウンターにいるか・注いでいる間か・カメラが着いたか */
  debugLatte() {
    const c = this.latteCam
    return { mini: this.latteShown, on: this.latteOn, stage: this.latteStage, here: this.latteHere(), sipping: this.latteSip > 0, foam: !!this.latteFoam, pouring: !!this.latteCup?.pouring, still: this.latteOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.004 }
  }
  /** テスト用: 泡の上の、その場所（まん中が 0、ふちが 1）が、画面のどこに見えるか */
  latteScreenPos(u: number, v: number): { x: number; y: number } | null {
    if (!this.latteCup) return null
    this.latteCup.worldAt(u, v, this.tmp).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }

  // ---------- おようふくづくり（決まりは features/home/clothes.ts、かくところは clothesPaint.ts、進め方は useClothes.ts、形は clothesLine.ts、LaRa がきるふくは madeWear.ts） ----------
  private buildClothes(out: THREE.Group) {
    const l = new ClothesLine(this.kit()), h = this.hot('clothes')
    h.position.set(CLOTHES.x, 0, CLOTHES.z); h.add(l.root)
    // 柱とロープは細いので、ふくのほしてある広さを、押せるところに
    const touch = new THREE.Mesh(new THREE.BoxGeometry(CLOTHES.w, 0.6, 0.16), new THREE.MeshBasicMaterial({ visible: false })); touch.position.y = CLOTHES.h - 0.24; h.add(touch)
    this.finishHot(h); out.add(h)
    this.line = l; l.setHung(FIRST_CLOTHES); l.setOut(this.wx.fall === 0); l.setNight(this.mode === 'night')
  }
  /** ロープにほしておくふく（あたらしい順） */
  setHung(list: readonly Clothes[]) { this.line?.setHung(list); this.shadowDirty = true; this.invalidate() }
  /**
   * おようふくづくりを始める（true）/ 終える: カメラが物干しの正面へ。大きなふくが 1 まいかかって、LaRa は動けるなら、うしろの台にのぼって、上から顔を出す
   * （寝ている・話を聞いている ときは来ない。それでも遊べる。動きを減らす設定では、歩かずに、そこにいる）
   */
  setClothesOn(on: boolean) {
    if (this.clothesOn === on) return
    if (on) this.endPlays('clothes')
    this.dropClothes()
    if (!on && this.clothesNext) this.putOn()   // きている途中で終わったら、きたことに
    this.clothesOn = on; this.clothesStage = 'pick'; this.focus = null; this.clothesNext = null
    this.line?.setOn(on)
    this.clothesCall = on && !this.clothesCome()
    if (on) this.fitClothes()
    else {
      this.camBackUntil = this.clock.elapsedTime + 1.8
      const p = this.resident?.position, o = this.out
      if (p && o.spot?.id === 'laundry') {
        // 台の上にいたら、おりる
        if (o.spot.seat || p.y > 0.1) { o.seat = null; if (this.opts.reducedMotion) { p.set(CLOTHES.front[0], 0, CLOTHES.front[1]); o.spot = CLOTHES_SHOW } else this.outWalk(CLOTHES.behind, { ...CLOTHES_SHOW, at: CLOTHES.behind, stay: [1, 2] }) }
        else this.nextSwitch = this.lastT + 2
      }
    }
    this.resetLook()
    this.shadowDirty = true; this.invalidate()
  }
  /** LaRa が、台のところへ来る（来られなければ false） */
  private clothesCome(): boolean {
    const o = this.out
    if (!this.resident || this.listening || this.findGoing || this.asleep() || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))) return false
    if (this.opts.reducedMotion) {
      if (this.area !== 'outside') { o.then = null; this.stepOut(true) }
      Object.assign(this.out, { home: false, path: [], seat: null, then: null, spot: CLOTHES_WAIT, dest: CLOTHES.behind })
      this.resident.position.set(...CLOTHES.seat); this.arrivedAt = this.lastT; this.nextSwitch = Infinity
      this.notifyArea()
      return true
    }
    if (this.area === 'inside') { this.goOutside(CLOTHES.behind); return true }
    if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
    if (!o.then) this.clothesWalk()
    return true
  }
  private clothesWalk() { this.outWalk(CLOTHES.behind, CLOTHES_WAIT) }
  private clothesHere() { return !!this.resident && this.area === 'outside' && this.out.spot?.id === 'laundry' && !this.out.home && this.arrivedAt >= 0 && !this.listening }
  /** かくところ（絵は、ここにかかれる） */
  setClothesPad(pad: ClothesPad) {
    if (this.clothesPad) this.clothesPad.onPaint = null
    this.clothesPad = pad; this.line?.setPad(pad)
    pad.onPaint = () => { this.line?.refresh(); this.invalidate() }
  }
  /** 大きなふくの、形とぬのを、これに（絵は、かくところのまま）。pop: ふわっと */
  showClothes(c: Clothes, pop = false) {
    this.line?.setBig(c, this.clothesStage === 'draw', pop && !this.opts.reducedMotion)
    if (this.clothesOn) { this.fitClothes(); this.shadowDirty = true }
    this.invalidate()
  }
  setClothesStage(s: Exclude<ClothesStage, 'wear'>, c: Clothes) {
    if (!this.clothesOn) return
    const same = this.clothesStage === s
    this.dropClothes()
    this.clothesStage = s
    if (s !== 'draw') this.line?.cursor(null)
    // きたあとで、もう 1 まい: 新しいふくをかけて、LaRa は、また台へ
    if (this.clothesNext || this.line?.gone) { this.clothesNext = null; this.clothesJob = null; this.line?.setOn(true); this.clothesCall = !this.clothesCome() }
    this.showClothes(c)
    if (!same) { this.resetLook(); this.invalidate() }
  }
  /** できあがり: LaRa がきて、ロープをとびこえて出てくる（きおわったら onClothes の worn）。返すのは、LaRa のようす: wear / asleep 寝ている（起こさない） */
  wearClothes(c: Clothes): 'wear' | 'asleep' {
    if (!this.clothesOn) return 'asleep'
    this.dropClothes(); this.line?.cursor(null)
    this.clothesStage = 'wear'
    this.line?.setBig(c, false, false)
    const asleep = this.asleep()
    this.clothesNext = asleep ? null : c; this.madeLater = undefined
    this.fitClothes(); this.resetLook(); this.invalidate()
    return asleep ? 'asleep' : 'wear'
  }
  /** いま、ここで、きる（とちゅうは、はぶく）。LaRa が外にいれば、ロープの前に立つ */
  private putOn() {
    const c = this.clothesNext, p = this.resident?.position, later = this.madeLater
    this.clothesNext = null; this.clothesJob = null; this.madeLater = undefined
    if (!c) return
    this.dressIn(later === undefined ? c : later); this.line?.setShrink(1)
    if (p && this.area === 'outside' && this.out.spot?.id === 'laundry' && this.arrivedAt >= 0) {
      p.set(CLOTHES.front[0], 0, CLOTHES.front[1]); Object.assign(this.out, { spot: CLOTHES_SHOW, seat: null, path: [], dest: CLOTHES.front })
    }
    this.shadowDirty = true; this.invalidate()
    this.opts.onClothes?.({ kind: 'worn' })
  }
  /** 遊びのあと: 作ったふくで、そこへ行く（カメラは、いつものように、ついていく）。行けないとき（寝ている・話を聞いている・お店の中 など）は false */
  wearTo(w: WhereId): boolean {
    const o = this.out
    if (!this.resident || this.opts.reducedMotion || this.area !== 'outside' || o.home || this.listening || this.findGoing || this.asleep()) return false
    const spot = w === 'umi' ? OUT_SPOTS.sea : w === 'kouen' ? OUT_SPOTS.parkswing : w === 'hatake' ? FARM_WATCH : w === 'party' ? OUT_SPOTS.dance : w === 'hirune' ? (this.terraceShown >= OUT_NEEDS.hammock! ? OUT_SPOTS.hammock : OUT_SPOTS.sunbathe) : null
    // お店へ。雨の日の、ブランコ・おひるねなども、ぬれてしまうので、お店の中へ
    if (!spot || (this.umbrellaUp() && !RAIN_POSES.includes(spot.pose))) { this.goInside(); return true }
    o.left = Math.max(o.left, 2); o.then = null
    this.outWalk(spot.at, spot)
    return true
  }
  /** えらぶところ: 大きなふくと、上から出ている LaRa の顔 / かくところ: かけるところを、できるだけ大きく（LaRa は、目まで見えればいい） / きたところ: ロープの前の LaRa */
  private fitClothes() {
    const l = this.line
    if (!l) return
    const { x, z } = CLOTHES, p = (dx: number, y: number, pz = z) => new THREE.Vector3(x + dx, y, pz), c = this.clothesCam, right = panelAtSide() ? sidePanelPx() : 0, low = window.innerHeight <= 640
    if (this.clothesStage === 'draw') {
      const a = l.area, r = a.r * 1.05
      c.target.set(x, a.y, z)
      this.fitPoints(c, [p(-r, a.y - r), p(r, a.y - r), p(0, low || right ? a.y + r : Math.max(a.y + r, CLOTHES.seat[1] + 0.74))], CLOTHES_PITCH, right ? 14 : low ? 238 : 258, 1.2, right, 0.6)
    } else if (this.clothesStage === 'wear') {
      c.target.set(x, 0.8, CLOTHES.front[1])
      this.fitPoints(c, [p(-0.72, 0, CLOTHES.front[1]), p(0.72, 0, CLOTHES.front[1]), p(0, 1.85, CLOTHES.seat[2])], CLOTHES_PITCH, right ? 14 : low ? 262 : 300, 3, right, 0.56)
    } else {
      const b = l.box
      c.target.set(x, 1, z)
      this.fitPoints(c, [p(-b.w - 0.1, b.low), p(b.w + 0.1, b.low), p(0, CLOTHES.seat[1] + 1.4, CLOTHES.seat[2])], CLOTHES_PITCH, right ? 14 : low ? 262 : 300, 2.4, right, 0.56)
    }
  }
  private clothesAt(e: PointerEvent, far = false): [number, number] | null {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    return this.line?.at(this.ray.ray, far) ?? null
  }
  /** 指をふくにおいた: かきはじめる（お絵かきラテと同じ。かいている間は、ほかの指では何も起きない） */
  private clothesDown(e: PointerEvent): boolean {
    const pad = this.clothesPad
    if (!this.clothesOn || this.clothesStage !== 'draw' || !pad || e.shiftKey || (e.pointerType === 'mouse' && e.button !== 0)) return false
    if (this.clothesFinger !== null) return true
    const at = this.clothesAt(e)
    if (!at) return false
    if (!pad.down(e.pointerId, ...at)) { if (pad.full) this.opts.onClothes?.({ kind: 'full' }); return true }
    this.clothesFinger = e.pointerId
    this.line?.cursor(null); this.holdCrayon(at)
    this.opts.onSound?.({ kind: 'clothes', h: pad.tool.k === 'stamp' ? 'stamp' : 'line' })
    this.invalidate()
    return true
  }
  /** クレヨンは、線をかいているときだけ（ワッペンは、指についてくるので） */
  private holdCrayon(at: readonly [number, number] | null) { const t = this.clothesPad?.tool; this.line?.hold(t?.k === 'line' ? at : null, t?.c) }
  private clothesMove(e: PointerEvent): boolean {
    if (this.clothesFinger !== e.pointerId) return false
    for (const q of e.getCoalescedEvents?.() ?? []) { const at = this.clothesAt(q, true); if (at) this.clothesPad?.move(e.pointerId, ...at) }
    const at = this.clothesAt(e, true)
    if (at) { this.clothesPad?.move(e.pointerId, ...at); this.holdCrayon(at) }
    return true
  }
  private clothesUp(e: PointerEvent, ok: boolean): boolean {
    if (this.clothesFinger !== e.pointerId) return false
    this.clothesFinger = null; this.line?.hold(null)
    if (this.clothesPad?.up(e.pointerId, ok)) {
      this.opts.onClothes?.({ kind: 'stroke' })
      if (this.clothesHere() && !this.react && Math.random() < 0.12) this.showEmote('♪')
    }
    this.invalidate()
    return true
  }
  /** かいている途中なら、やめる */
  private dropClothes() { if (this.clothesFinger !== null) { this.clothesPad?.up(this.clothesFinger, false); this.clothesFinger = null } this.line?.hold(null) }
  /** キーボードでかくときの目印（null: しまう）。pen: かいている間は、クレヨンも見せる */
  clothesCursor(at: readonly [number, number] | null, pen = false) { this.line?.cursor(at); this.holdCrayon(pen ? at : null); this.invalidate() }
  private stepClothes(t: number, dt: number) {
    const l = this.line, still = !!this.opts.reducedMotion, kasa = this.beachKasa
    // 手前のパラソルは、カメラがもどりきるまで片づけておく
    if (kasa && kasa.visible === this.clothesOn && (this.clothesOn || t > this.camBackUntil)) { kasa.visible = !this.clothesOn; this.shadowDirty = true; this.needsRender = true }
    if (!l) return
    const near = this.camera.position.distanceTo(this.tmp.set(CLOTHES.x, 1, CLOTHES.z)) < 30
    if (l.step(t, dt, still || !near ? 0 : 1)) this.needsRender = true
    if (!this.clothesOn) return
    if (this.clothesCall && this.clothesCome()) this.clothesCall = false
    const c = this.clothesNext, j = this.clothesJob, p = this.resident?.position
    if (!c || !p || this.clothesStage !== 'wear') return
    if (!j) {
      if (!this.clothesHere() || this.react) return
      if (still) { this.putOn(); return }
      this.gesture = null; this.clothesJob = { k: 'shrink', at: t }; this.showEmote('!')
      this.opts.onSound?.({ kind: 'clothes', h: 'wear' })
    } else if (j.k === 'shrink') {
      // 大きなふくが、しゅるっとちぢんで、LaRa の体に
      const k = Math.min(1, (t - j.at) / SHRINK_SEC)
      l.setShrink(k)
      if (k >= 1) { this.dressIn(c); this.clothesJob = { k: 'leap', at: t + 0.12 }; this.react = { pose: 'stretch', until: t + 0.12 + LEAP_SEC }; this.opts.onSound?.({ kind: 'clothes', h: 'leap' }) }
    } else {
      // ばんざいで、ロープをとびこえる
      const u = THREE.MathUtils.clamp((t - j.at) / LEAP_SEC, 0, 1), [sx, sy, sz] = CLOTHES.seat
      p.set(sx, sy * (1 - u) + 4 * LEAP * u * (1 - u), sz + (CLOTHES.front[1] - sz) * u)
      if (u >= 1) {
        this.putOn()
        this.figure?.spin(); this.react = { pose: 'hop', until: t + 1.5 }; this.showEmote('♪')
      }
    }
    this.shadowDirty = true; this.needsRender = true
  }
  /** テスト用: 遊びの間か・段・LaRa が来ているか・きている途中か・きている作ったふく・ほしてあるふく・カメラが着いたか */
  debugClothes() {
    const c = this.clothesCam, p = this.resident?.position
    return { on: this.clothesOn, stage: this.clothesStage, here: this.clothesHere(), up: (p?.y ?? 0) > 0.3, putting: !!this.clothesNext, made: this.made ? clothesCode(this.made) : null, hung: this.line?.codes ?? [], spot: this.out.spot?.id ?? null, home: this.out.home,
      still: this.clothesOn && !this.lookBack && !this.line?.popping && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.004 }
  }
  /** テスト用: ふくの、その場所（かくところのまん中が 0、はしが 1）が、画面のどこに見えるか */
  clothesScreenPos(u: number, v: number): { x: number; y: number } | null {
    if (!this.line) return null
    this.line.worldAt(u, v, this.tmp).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }


  // ---------- もうひとつの小島（決まりは features/home/isle.ts、進め方は useIsle.ts、形は islePieces.ts） ----------
  private buildIsle(out: THREE.Group) {
    const i = new Islet(this.kit(), { shallow: this.shallowMat }), h = this.hot('isle')
    // 船と立て札は、どちらを押しても小島の画面へ。船のまん中を軸に、はずむ
    h.position.set(SHIP.x, 0, SHIP.z); i.touch.position.copy(h.position).negate(); h.add(i.touch)
    this.finishHot(h); out.add(i.root, h)
    this.outGround.push(...i.ground); this.outFoam.push(...i.foam)
    this.isle = i
  }
  /** 船についているぶひんの数を映す。あとからついたものは、ぽんと出る */
  setIsle(parts: number) {
    if (this.isle?.setParts(parts, this.isleSet && !this.opts.reducedMotion, this.clock.elapsedTime)) this.invalidate()
    this.isleSet = true
  }
  /** ほったところの目じるし（isle.ts の決まりで、画面の側が決める） */
  setDigs(list: readonly DigMark[]) { this.isle?.setMarks(list, this.clock.elapsedTime); this.invalidate() }
  /**
   * 小島の画面を始める（true）/ 終える: カメラが小島へ寄る。LaRa は動けるなら、橋をわたって走ってくる
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも、押せばほれる）
   */
  setIsleOn(on: boolean) {
    if (this.isleOn === on) return
    if (on) this.endPlays('isle')
    this.isleOn = on
    this.focus = null; this.digJob = null; this.digNext = null; this.isleCome = 0; this.digAlone = 0
    if (on) {
      this.fitIsle()
      const o = this.out, p = this.resident?.position
      const cannot = !p || !!this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
      if (!cannot) {
        // 近くにいたら、そのまま歩いてくる。遠くなら、カメラが行ってから、橋のたもとへ（stepIsle）
        if (this.area === 'outside' && p.x < ISLE_FROM[0] + 7) this.isleArrive(false)
        else this.isleCome = this.clock.elapsedTime + 0.7
      }
    } else {
      this.isle?.hide(); this.isle?.setMarks([], 0)
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'islet') this.nextSwitch = this.lastT + 2.5
    }
    this.resetLook()
    this.invalidate()
  }
  /** LaRa が小島へ来る（jump: 橋のたもとから） */
  private isleArrive(jump: boolean) {
    const p = this.resident!.position, o = this.out
    if (jump) {
      if (this.area !== 'outside') { this.out.then = null; this.stepOut(true); this.notifyArea() }
      p.set(ISLE_FROM[0], groundY(...ISLE_FROM), ISLE_FROM[1])
    }
    this.isleCome = 0
    if (o.home === 'walk') this.notifyArea()
    this.out.home = false; this.out.then = null; this.out.left = Math.max(this.out.left, 1)
    if (this.digJob) this.goDig(); else this.outWalk(ISLE_WATCH.at, ISLE_WATCH)
  }
  /** 砂の全体と、船と、右に立つ LaRa が、上の見出しと下のパネルを避けて収まるカメラ */
  private fitIsle() {
    const pts: THREE.Vector3[] = []
    for (const s of [-1, 1]) pts.push(new THREE.Vector3(DIG.x + s * (DIG.rx + 0.15), 0, DIG.z + 0.4), new THREE.Vector3(DIG.x + s * DIG.rx * 0.8, 0, DIG.z + DIG.rz + 0.15))
    pts.push(new THREE.Vector3(SHIP.x, 2.6, SHIP.z), new THREE.Vector3(ISLE_WATCH.at[0], 1.3, ISLE_WATCH.at[1]))
    this.isleCam.target.set(DIG.x, 0.3, (DIG.z + SHIP.z) / 2)
    this.fitPoints(this.isleCam, pts, ISLE_PITCH, 268, 8)
  }
  /** 小島の画面でのタップ: 砂なら、そこ。船は、かねがついていれば鳴る */
  private tapIsle(g: THREE.Group | null, e: PointerEvent) {
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    if (g?.userData.hot === 'isle') { if (this.ringBell()) return; this.bounces.push({ g, t: 0 }); this.opts.onSound?.({ kind: 'tap' }); return }
    const { origin: o, direction: d } = this.ray.ray, k = d.y < 0 ? -o.y / d.y : 0
    let x = o.x + d.x * k, z = o.z + d.z * k
    // 砂のふちを少し外れて押しても、いちばん近い砂を
    const out = Math.hypot((x - DIG.x) / DIG.rx, (z - DIG.z) / DIG.rz)
    if (!k || out > 1.3) { if (g === this.resident) { this.reactTap(); this.opts.onTap('resident') } return }
    if (out > 0.98) { x = DIG.x + ((x - DIG.x) / out) * 0.98; z = DIG.z + ((z - DIG.z) / out) * 0.98 }
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    this.opts.onIsle?.(x, z)
  }
  private ringBell(): boolean {
    if (!this.isle?.ring(this.clock.elapsedTime)) return false
    this.opts.onSound?.({ kind: 'bell' })
    return true
  }
  /** その場所をほる: LaRa が走っていって、両手でほる。来られないときは、砂だけがはねる。おわったら onDug */
  digAt(x: number, z: number) {
    if (!this.isleOn || !this.isle) return
    this.isle.hide()
    if (this.tapMarker) { this.tapMarker.position.set(x, 0.02, z); this.tapMarker.visible = true; this.tapMarkerT = 0 }
    // ほっている途中に、次のところを押した: いまのをほりおえてから
    if (this.digJob?.at) { this.digNext = [x, z]; return }
    this.digJob = { x, z, at: 0, puffs: 0, wait: 0 }
    if (this.isleCome) return   // 走ってくるところ。着いたら、ここへ
    if (this.area === 'outside' && this.resident && this.out.spot?.id === 'islet' && !this.out.home && !this.opts.reducedMotion && !this.listening) this.goDig()
    else { this.digAlone = this.clock.elapsedTime + (this.opts.reducedMotion ? 0.05 : 0.45); this.opts.onSound?.({ kind: 'dig' }); if (!this.opts.reducedMotion) this.isle.dust(x, z, this.clock.elapsedTime) }
    this.invalidate()
  }
  private goDig() {
    const { x, z } = this.digJob!, at = digStand(x, z)
    this.outWalk(at, { id: 'islet', at, face: Math.atan2(x - at[0], z - at[1]), pose: 'dig', stay: [600, 600] })
  }
  /** 出てきた宝ものを見せる。LaRa がよろこぶ */
  isleShow(id: RelicId, x: number, z: number) {
    const still = !!this.opts.reducedMotion
    this.isle?.show(id, x, z, this.clock.elapsedTime, still)
    if (!still && this.out.spot?.id === 'islet' && this.arrivedAt >= 0) { this.gesture = { pose: 'hop', until: this.lastT + 1.6 }; this.showEmote('☆') }
    if (!still && this.friend?.area === 'outside' && !this.friend.path.length) this.friend.react = { pose: 'hop', until: this.lastT + 1.2 }
    this.invalidate()
  }
  /** 宝ものをしまう */
  isleHide() { this.isle?.hide(); this.invalidate() }
  private stepIsle(t: number, dt: number) {
    const i = this.isle
    if (!i) return
    if (i.step(t, dt, !!this.opts.reducedMotion)) { this.needsRender = true; if (this.isleOn || i.relicUp) this.shadowDirty = true }
    if (!this.isleOn) return
    if (this.isleCome && t > this.isleCome && this.resident) {
      // もう画面にいない（か、待ちすぎた）ら、橋のたもとへ
      this.tmp.copy(this.resident.position).setY(0.6).project(this.camera)
      if (Math.abs(this.tmp.x) > 1.12 || Math.abs(this.tmp.y) > 1.15 || this.tmp.z > 1 || t > this.isleCome + 1.6) this.isleArrive(true)
    }
    const j = this.digJob
    if (!j) return
    const done = () => {
      this.digJob = null
      this.opts.onDug?.(j.x, j.z)
      const next = this.digNext; this.digNext = null
      if (next && this.isleOn) this.opts.onIsle?.(...next)
    }
    if (this.digAlone) { if (t > this.digAlone) { this.digAlone = 0; done() } return }
    // 来られないまま（話しかけられて止まった など）なら、待たせない。砂だけがはねる
    if (!j.at && (j.wait += dt) > 7) { this.isleCome = 0; i.dust(j.x, j.z, t); this.opts.onSound?.({ kind: 'dig' }); done(); return }
    if (this.out.spot?.pose !== 'dig') { if (!this.isleCome && !this.listening) this.goDig(); return }
    if (this.arrivedAt < 0) return
    if (!j.at) j.at = t
    // ざっ・ざっ、と 2 回
    if (j.puffs < 2 && t > j.at + 0.16 + j.puffs * 0.42) { j.puffs++; i.dust(j.x, j.z, t); this.opts.onSound?.({ kind: 'dig' }) }
    if (t > j.at + DIG_SEC) { this.out.spot = { ...this.out.spot!, pose: 'gaze' }; this.gesture = null; this.nextGesture = t + 6; done() }
  }
  /** テスト用: 小島の、いまのようす（still: カメラが、小島の場所に着いて、止まっている） */
  debugIsle() {
    const c = this.isleCam, still = this.isleOn && !this.lookBack && this.target.distanceTo(c.target) < 0.004 && Math.abs(this.radius - c.radius * this.look.zoom) < 0.004
    return { on: this.isleOn, parts: this.isle?.partCount ?? 0, here: !!this.resident && onIslet(this.resident.position.x, this.resident.position.z), digging: !!this.digJob, coming: !!this.isleCome, relic: !!this.isle?.relicUp, still }
  }

  /** まきストーブに火が入っているか: 夕方から夜と、寒い季節（11〜3 月） */
  private stoveLit(): boolean { const m = new Date().getMonth() + 1; return this.mode === 'evening' || this.mode === 'night' || m >= 11 || m <= 3 }
  /** 置いた家具のうち動くもの: 回るレコード・泳ぐ魚・ストーブの火・時計の針・ネオン・ランプと水槽のあかり。置き場所のしるしは、ゆっくり明滅 */
  private stepRoom(t: number) {
    const d = this.roomLive
    if (!d) return
    const on = (id: string) => !!this.furnPieces.get(id)?.visible, still = !!this.opts.reducedMotion
    const dark = this.mode === 'evening' || this.mode === 'night'
    d.neon.emissiveIntensity = dark ? 1.5 : 0.3
    d.shade.emissiveIntensity = this.mode === 'night' ? 0.75 : dark ? 0.45 : 0
    d.pool.visible = dark
    d.tank.emissiveIntensity = this.mode === 'night' ? 0.55 : dark ? 0.3 : 0
    d.fire.emissiveIntensity = this.stoveLit() ? (still ? 1.1 : 1.05 + Math.sin(t * 9) * 0.12 + Math.sin(t * 14.3) * 0.08) : 0
    if (on('clock')) {
      const now = new Date(), min = now.getMinutes() + now.getSeconds() / 60
      d.minute.rotation.z = -(min / 60) * Math.PI * 2
      d.hour.rotation.z = -(((now.getHours() % 12) + min / 60) / 12) * Math.PI * 2
    }
    if (this.slotMarks?.visible) ((this.slotMarks.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = still ? 0.75 : 0.6 + Math.sin(t * 3) * 0.2
    if (still) return
    if (on('record')) d.disc.rotation.y = -t * 2.6
    if (on('aquarium')) d.fish.forEach((f, i) => {
      const u = t * (0.32 + i * 0.07) + i * 2.1, x = Math.sin(u) * 0.26
      f.position.x = x; f.position.y = (f.userData.y as number) + Math.sin(t * 0.9 + i * 1.7) * 0.02
      f.rotation.y = Math.cos(u) >= 0 ? 0 : Math.PI
    })
  }

  /** 動かないメッシュを材質（と影を落とすか）ごとに 1 つへまとめる。skip(o) が true の物とその子はそのまま残す */
  /**
   * 季節の飾り: 入口の右の角（玄関マットの右）に、その月のものを置く。
   * 10 月はかぼちゃ、12 月はツリー、1 月は門松、3〜4 月は桜の枝、7〜8 月は浮き輪とバケツ。それ以外の月は何も置かない
   */
  private buildSeason(room: THREE.Group) {
    const m = new Date().getMonth() + 1
    const g = new THREE.Group(); g.position.set(4.15, 0, 5.1); room.add(g); this.seasonGroup = g
    const { box, cyl, sph } = { box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this) }
    if (m === 10) {
      this.season = 'halloween'
      for (const [x, z, r] of [[0, 0, 0.22], [-0.32, 0.12, 0.16], [0.12, -0.3, 0.13]] as [number, number, number][]) {
        sph(g, r, 0xe8862e, x, r * 0.8, z, { seg: 12, sy: 0.8 })
        for (let k = 0; k < 4; k++) sph(g, r * 1.01, 0xd4741f, x, r * 0.8, z, { seg: 12, sy: 0.8, sx: 0.35, ry: (k * Math.PI) / 4 })
        cyl(g, 0.02, 0.025, 0.08, 0x5a7a3a, x, r * 1.6 + 0.03, z, { seg: 6 })
      }
    } else if (m === 12) {
      this.season = 'christmas'
      cyl(g, 0.16, 0.14, 0.18, C.terracotta, 0, 0.09, 0, { seg: 12 })
      for (const [y, r, h] of [[0.42, 0.42, 0.5], [0.72, 0.32, 0.42], [0.98, 0.22, 0.34]] as [number, number, number][]) {
        this.place(g, new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), this.M(0x2f6b4a)), 0, y, 0, {})
      }
      sph(g, 0.06, C.mustard, 0, 1.2, 0, { seg: 8, emissive: C.mustard, ei: 0.6 })
      for (let k = 0; k < 7; k++) { const a = k * 0.9, y = 0.35 + k * 0.1, r = 0.38 - k * 0.04; sph(g, 0.03, [C.coral, C.mustard, C.white][k % 3], Math.cos(a) * r, y, Math.sin(a) * r, { seg: 6 }) }
      // 電球（天井のガーランドと同じ材質なので、夕方から夜にいっしょに灯る）。枝の段のふちに沿って並べる
      for (const [y, r, n] of [[0.24, 0.41, 9], [0.56, 0.31, 7], [0.84, 0.21, 5]] as [number, number, number][])
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + y * 3; this.place(g, new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), this.festoonMat), Math.cos(a) * r, y, Math.sin(a) * r, {}) }
    } else if (m === 1) {
      this.season = 'newyear'
      cyl(g, 0.2, 0.22, 0.28, C.rattan, 0, 0.14, 0, { seg: 14 })
      for (const [x, z, h] of [[0, 0, 0.9], [-0.07, 0.08, 0.75], [0.08, 0.07, 0.65]] as [number, number, number][]) cyl(g, 0.045, 0.045, h, 0x7fae5a, x, 0.28 + h / 2, z, { seg: 8 })
      for (let k = 0; k < 6; k++) sph(g, 0.09, C.leafD, Math.cos(k) * 0.16, 0.36, Math.sin(k) * 0.16, { seg: 6, sy: 0.6 })
      sph(g, 0.04, C.brick, 0.12, 0.42, -0.1, { seg: 6 })
    } else if (m === 3 || m === 4) {
      this.season = 'sakura'
      cyl(g, 0.12, 0.09, 0.4, C.white, 0, 0.2, 0, { seg: 12 })
      for (let k = 0; k < 3; k++) {
        const a = -0.5 + k * 0.5
        cyl(g, 0.012, 0.014, 0.7, C.woodDD, Math.sin(a) * 0.15, 0.7, Math.cos(a) * 0.04, { seg: 5, rz: a * 0.6 })
        for (let j = 0; j < 7; j++) sph(g, 0.045, j % 2 ? 0xf7c6d4 : 0xf3a9bf, Math.sin(a) * (0.12 + j * 0.03), 0.62 + j * 0.06, Math.cos(a * 3 + j) * 0.06, { seg: 6 })
      }
    } else if (m === 7 || m === 8) {
      this.season = 'summer'
      const ring = this.place(g, new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 8, 20), this.M(C.coral)), 0, 0.09, 0, { rx: Math.PI / 2 })
      ring.castShadow = true
      for (let k = 0; k < 4; k++) this.place(g, new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.081, 8, 4, Math.PI / 8), this.M(C.white)), 0, 0.09, 0, { rx: Math.PI / 2, rz: (k * Math.PI) / 2 })
      cyl(g, 0.1, 0.08, 0.16, C.sea, -0.35, 0.08, 0.15, { seg: 12 }); box(g, 0.03, 0.18, 0.02, C.mustard, -0.3, 0.2, 0.18, { rz: 0.5 })
    }
  }

  /**
   * 改装: 記録・ネタ・レシピが増えると 1 つずつ飾りが増える（setCounts の decor の数だけ見せる。減らない数を渡す）。
   * 1: 窓の上の電球のガーランド、2: 左の壁の LaRa の写真、3: 入口の左の花瓶
   */
  private buildDecorTiers(room: THREE.Group, back: THREE.Group, left: THREE.Group) {
    const { box, cyl, sph } = { box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this) }
    // 窓の上の豆電球は奥の壁に、写真は左の壁に付いている（壁を下げるときは一緒に下がる）
    const lights = new THREE.Group(); back.add(lights)
    const n = 9
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = 2.1 + t * 1.8, y = 2.42 - Math.sin(t * Math.PI) * 0.12
      sph(lights, 0.035, [0xffd27a, 0xffb36b, 0xfff0c2][i % 3], x, y, -2.53, { seg: 6, emissive: 0xffc46b, ei: 0.9 })
      if (i < n - 1) box(lights, 1.8 / (n - 1), 0.006, 0.006, C.ink, x + 0.1, y + 0.03, -2.54, { rz: (i < (n - 1) / 2 ? -1 : 1) * 0.06 })
    }
    const photo = new THREE.Group(); left.add(photo); photo.position.set(-3.17, 1.95, 4.6)
    box(photo, 0.04, 0.5, 0.42, C.whiteWood, 0, 0, 0); box(photo, 0.02, 0.42, 0.34, C.mint, 0.02, 0, 0)
    sph(photo, 0.1, C.cream, 0.035, -0.02, 0, { seg: 10, sx: 0.3 }); sph(photo, 0.07, C.mustard, 0.04, 0.1, -0.05, { seg: 8, sx: 0.3 })
    sph(photo, 0.06, C.mint, 0.045, 0.12, -0.02, { seg: 8, sx: 0.3 })
    const vase = new THREE.Group(); room.add(vase); vase.position.set(-2.95, 0, 4.95)
    cyl(vase, 0.1, 0.14, 0.5, C.sea, 0, 0.25, 0, { seg: 12 })
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2
      cyl(vase, 0.008, 0.008, 0.45, C.leafD, Math.cos(a) * 0.05, 0.68, Math.sin(a) * 0.05, { seg: 4, rz: Math.cos(a) * 0.2, rx: Math.sin(a) * 0.2 })
      this.hibiscus(vase, Math.cos(a) * 0.12, 0.9 + (k % 2) * 0.06, Math.sin(a) * 0.12, k % 2 ? C.hibiscus : C.hibiscusB, 0.06)
    }
    this.decorTiers = [lights, photo, vase]
    for (const o of this.decorTiers) o.visible = false
  }

  /**
   * テラスに増えていく家具（features/home/terrace.ts の順。setCounts の terrace の数だけ見せる。置き場所は outside.ts）:
   * 0 ランタン 2 つ（夕方から、ガーランドと一緒に灯る）/ 1 大きな鉢植え / 2 ベンチ / 3 2 つ目のテーブルと腰かけ / 4 ハンモック。
   * どれも足元を原点にした 1 つのまとまりにして、届いたときに足元から「ぽん」と大きくなる
   */
  private buildTerrace(out: THREE.Group) {
    const { box, cyl, sph } = { box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this) }
    /** view = 「見えているか」を確かめる点（足元からのずれ） */
    const piece = (x: number, y: number, z: number, view: [number, number, number] = [0, 0.4, 0]) => {
      const g = new THREE.Group(); out.add(g); g.position.set(x, y, z); g.visible = false; g.userData.view = new THREE.Vector3(...view)
      this.terracePieces.push(g)
      return g
    }
    const dark = this.M(C.woodDD)

    // 0 ランタン: 濃い木の枠の中に、あかり（ガーランドの電球と同じ素材なので、同じ時間に灯る）
    const [lx, lz] = LANTERNS[0]
    const lan = piece(lx, DECK.h, lz)
    for (const [x, z, h] of LANTERNS) {
      const dx = x - lx, dz = z - lz, w = h * 0.44
      box(lan, w + 0.05, 0.03, w + 0.05, C.woodDD, dx, 0.015, dz)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(lan, 0.024, h, 0.024, C.woodDD, dx + (sx * w) / 2, h / 2 + 0.03, dz + (sz * w) / 2)
      this.place(lan, new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, h - 0.05, w - 0.03), this.festoonMat), dx, h / 2 + 0.03, dz, {})
      box(lan, w + 0.07, 0.03, w + 0.07, C.woodDD, dx, h + 0.045, dz)
      this.place(lan, new THREE.Mesh(new THREE.ConeGeometry(w * 0.66, 0.1, 4), dark), dx, h + 0.11, dz, {}).rotation.y = Math.PI / 4
      this.place(lan, new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 4, 12), dark), dx, h + 0.2, dz, {}).castShadow = false
    }

    // 1 大きな鉢植え: テラコッタの鉢にバナナの葉。足元に小さな鉢
    const pl = piece(TERRACE_PLANT[0], DECK.h, TERRACE_PLANT[1], [0, 0.8, 0])
    cyl(pl, 0.26, 0.19, 0.4, C.terracotta, 0, 0.2, 0, { seg: 14 })
    cyl(pl, 0.28, 0.28, 0.05, C.terracotta, 0, 0.41, 0, { seg: 14 })
    cyl(pl, 0.23, 0.23, 0.02, C.soil, 0, 0.44, 0, { seg: 14 })
    const stem = new THREE.Vector3(0, 0.42, 0)
    for (const [a, h, len] of [[0.3, 1.2, 0.8], [1.5, 0.95, 0.74], [2.7, 1.32, 0.86], [3.9, 0.85, 0.7], [5.1, 1.08, 0.78]]) this.bananaLeaf(pl, stem, a, h, len)
    cyl(pl, 0.13, 0.1, 0.2, C.whiteWood, -0.06, 0.1, 0.4, { seg: 14 })
    sph(pl, 0.15, C.succulent, -0.06, 0.27, 0.4, { seg: 8 })

    // 2 ベンチ: オークの座面と背もたれ、両端にクッション（真ん中は LaRa の席）
    const { w: bw, d: bd, seat: bs } = BENCH
    const bn = piece(BENCH.x, DECK.h, BENCH.z)
    box(bn, bw, 0.06, bd, C.oak, 0, bs - 0.03, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(bn, 0.07, bs - 0.06, 0.07, C.woodDD, sx * (bw / 2 - 0.1), (bs - 0.06) / 2, sz * (bd / 2 - 0.07))
    for (const sx of [-1, 1]) box(bn, 0.06, 0.52, 0.05, C.woodDD, sx * (bw / 2 - 0.1), bs + 0.23, -bd / 2 + 0.03)
    for (const k of [0, 1, 2]) box(bn, bw, 0.11, 0.03, C.oak, 0, bs + 0.14 + k * 0.15, -bd / 2 + 0.06)
    box(bn, 0.44, 0.1, 0.36, C.mint, -bw / 2 + 0.3, bs + 0.05, 0.02)
    box(bn, 0.44, 0.1, 0.36, C.mustard, bw / 2 - 0.3, bs + 0.05, 0.02)

    // 3 2 つ目のテーブルと、丸い腰かけ 2 つ。テーブルの上に、小さな花びん
    const t2 = piece(TABLE2[0], DECK.h, TABLE2[1])
    cyl(t2, 0.36, 0.36, 0.04, C.whiteWood, 0, 0.62, 0, { seg: 20 })
    cyl(t2, 0.035, 0.05, 0.6, C.woodDD, 0, 0.3, 0, { seg: 8 })
    cyl(t2, 0.2, 0.22, 0.03, C.woodDD, 0, 0.015, 0, { seg: 8 })
    cyl(t2, 0.045, 0.035, 0.1, C.sea, 0.06, 0.69, -0.05, { seg: 8 })
    cyl(t2, 0.006, 0.006, 0.1, C.leafD, 0.06, 0.78, -0.05, { seg: 8 })
    this.hibiscus(t2, 0.06, 0.84, -0.05, C.hibiscus, 0.07)
    for (const [x, z] of STOOLS) this.rattanStool(t2, x - TABLE2[0], z - TABLE2[1])

    // 4 ハンモック: 柱とヤシの木の間に、しま模様の布を吊るす。布は別のまとまりにして、LaRa が寝ている間そっとゆらす
    const { span, tie, sag } = HAMMOCK
    const hm = piece(HAMMOCK.post[0], 0, HAMMOCK.post[1], [span / 2, tie - sag + 0.1, 0])
    cyl(hm, 0.05, 0.06, tie + 0.16, C.woodDD, 0, (tie + 0.16) / 2, 0, { seg: 8 })
    sph(hm, 0.065, C.woodDD, 0, tie + 0.17, 0, { seg: 8 })
    const cloth = new THREE.Group(); hm.add(cloth); cloth.position.set(span / 2, tie, 0)
    const len = span - 0.4, wide = 0.94, bands = 7, nu = 14
    for (let k = 0; k < bands; k++) {
      // 布の帯: 長い向き（u）は真ん中が下がり、幅の向き（v）は端が少し持ち上がる。両端へ向かって細くなる
      const pos: number[] = [], idx: number[] = []
      for (let i = 0; i <= nu; i++) for (const v of [-1 + (2 * k) / bands, -1 + (2 * (k + 1)) / bands]) {
        const u = (i / nu) * 2 - 1, open = 1 - 0.82 * u * u
        pos.push((u * len) / 2, -sag * (1 - u * u) + 0.16 * v * v * open, (v * wide * open) / 2)
      }
      for (let i = 0; i < nu; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals()
      this.place(cloth, new THREE.Mesh(geo, this.M(k % 2 ? C.mint : C.cream, { double: true })), 0, 0, 0, {})
    }
    this.mergeStatic(cloth)
    // ひも: 柱の上 → 布の端、布の端 → ヤシの幹
    const rope = (a: THREE.Vector3, b: THREE.Vector3) => { this.place(hm, new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.012, 5, false), this.M(C.cord)), 0, 0, 0, {}).castShadow = false }
    rope(new THREE.Vector3(0, tie + 0.08, 0), new THREE.Vector3(span / 2 - len / 2, tie, 0))
    rope(new THREE.Vector3(span / 2 + len / 2, tie, 0), new THREE.Vector3(span - 0.08, tie + 0.1, 0))
    this.hammockCloth = cloth
    // 描く回数を減らすため、家具ごとに同じ色の部品をまとめる（ゆらす布は別のまま）
    for (const g of this.terracePieces) this.mergeStatic(g, (o) => o === cloth)
  }

  /**
   * カタログで買える飾り（features/home/shells.ts の id。置き場所は outside.ts の DECOR_AT）。setDecor で、置いてあるものだけ見せる。
   * どれも足元（海のものは水面）を原点にした 1 つのまとまりにして、買ったときに足元から「ぽん」と大きくなる。
   * 灯り（桟橋のあかり・ブイ・灯台の窓）はテラスのガーランドと同じ素材なので、同じ時間に灯る。たき火の炎と灯台の光は、夕方と夜だけ（stepDecor）
   */
  private buildDecor(out: THREE.Group) {
    const box = this.box.bind(this), cyl = this.cyl.bind(this), sph = this.sph.bind(this)
    const piece = (id: string, x: number, y: number, z: number) => {
      const g = new THREE.Group(); out.add(g); g.position.set(x, y, z); g.visible = false
      this.decorPieces.set(id, g)
      return g
    }
    const noShadow = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; m.receiveShadow = false; return m }
    const SANDC = 0xecd6aa, SANDD = 0xd9bd8a
    const cone = (p: THREE.Object3D, r: number, h: number, color: number, x: number, y: number, z: number, seg = 10, o: MatOpts = {}) => this.place(p, new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), this.M(color, o)), x, y, z, {})

    // うきわ: 桟橋の入口の左の杭にかけた、しましまの輪（杭に通して、外側へ少し傾ける）
    const ring = piece('ring', DECOR_AT.ring[0], PIER.h + 0.075, DECOR_AT.ring[1])
    const hoop = new THREE.Group(); ring.add(hoop); hoop.rotation.set(Math.PI / 2 - 0.12, 0, 0.3)
    for (let i = 0; i < 8; i++) this.place(hoop, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.068, 8, 5, Math.PI / 4 + 0.02), this.M(i % 2 ? C.white : C.coral)), 0, 0, 0, {}).rotation.z = (i * Math.PI) / 4

    // 三日月の旗: 桟橋の入口の右の杭に立てたさお。ミント色の旗に、からし色の三日月。布は風でゆれる
    const flag = piece('flag', DECOR_AT.flag[0], PIER.h + 0.1, DECOR_AT.flag[1])
    cyl(flag, 0.022, 0.028, 1.75, C.woodDD, 0, 0.875, 0, { seg: 7 })
    sph(flag, 0.045, C.mustard, 0, 1.78, 0, { seg: 8 })
    const cloth = new THREE.Group(); flag.add(cloth); cloth.position.set(0, 1.46, 0)
    const pennant = new THREE.Shape(); pennant.moveTo(0.02, 0.22); pennant.lineTo(0.72, 0.22); pennant.lineTo(0.56, 0); pennant.lineTo(0.72, -0.22); pennant.lineTo(0.02, -0.22); pennant.closePath()
    this.place(cloth, new THREE.Mesh(new THREE.ShapeGeometry(pennant), this.M(C.mint, { double: true })), 0, 0, 0, {})
    for (const sz of [-1, 1]) noShadow(this.place(cloth, new THREE.Mesh(new THREE.ShapeGeometry(crescentShape(0.13)), this.M(C.mustard, { double: true })), 0.3, 0, sz * 0.006, {}))

    // 桟橋のあかり: 両わきの杭（2〜4 本目）に細い柱を立てて、電球をわたす
    const lights = piece('lights', 0, PIER.h, 0)
    const bulbs: THREE.BufferGeometry[] = []
    for (const x of [PIER.x0 + 0.02, PIER.x1 - 0.02]) {
      for (const i of [1, 2, 3]) { cyl(lights, 0.02, 0.026, 1.0, C.woodDD, x, 0.6, PIER_POSTS[i], { seg: 6 }); sph(lights, 0.034, C.woodDD, x, 1.11, PIER_POSTS[i], { seg: 6 }) }
      for (const i of [1, 2]) {
        const a = new THREE.Vector3(x, 1.06, PIER_POSTS[i]), b = new THREE.Vector3(x, 1.06, PIER_POSTS[i + 1])
        const sag = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(x, 0.8, (a.z + b.z) / 2), b)
        noShadow(this.place(lights, new THREE.Mesh(new THREE.TubeGeometry(sag, 8, 0.007, 4, false), this.M(C.ink)), 0, 0, 0, {}))
        for (let k = 1; k <= 3; k++) { const q = sag.getPoint(k / 4); const geo = new THREE.SphereGeometry(0.05, 8, 6); geo.translate(q.x, q.y - 0.05, q.z); bulbs.push(geo) }
      }
    }
    noShadow(this.place(lights, new THREE.Mesh(mergeGeometries(bulbs), this.festoonMat), 0, 0, 0, {})); bulbs.forEach((g) => g.dispose())

    // 砂のお城: 土台・四すみの塔・まんなかの高い塔・小さな旗
    const castle = piece('castle', DECOR_AT.castle[0], 0, DECOR_AT.castle[1])
    cyl(castle, 0.36, 0.46, 0.14, SANDD, 0, 0.07, 0, { seg: 14 })
    box(castle, 0.48, 0.26, 0.48, SANDC, 0, 0.27, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cyl(castle, 0.085, 0.1, 0.46, SANDC, sx * 0.24, 0.37, sz * 0.24, { seg: 9 }); cone(castle, 0.115, 0.16, SANDD, sx * 0.24, 0.68, sz * 0.24, 9) }
    cyl(castle, 0.12, 0.14, 0.44, SANDC, 0, 0.62, 0, { seg: 10 }); cone(castle, 0.16, 0.2, SANDD, 0, 0.94, 0, 10)
    box(castle, 0.13, 0.17, 0.02, SANDD, 0, 0.225, 0.245)
    cyl(castle, 0.008, 0.008, 0.2, C.woodDD, 0, 1.13, 0, { seg: 4 }); box(castle, 0.13, 0.075, 0.008, C.coral, 0.07, 1.19, 0)

    // デッキチェア: 海の方を向いた、木の枠としましまの布（LaRa が寝ころぶ。OUT_SPOTS の deckchair）
    const chair = piece('deckchair', DECOR_AT.deckchair[0], 0, DECOR_AT.deckchair[1])
    const lean = 0.24, cw = DECKCHAIR.w, cd = DECKCHAIR.d, cy = DECKCHAIR.seat + 0.02
    const bed = new THREE.Group(); chair.add(bed); bed.position.set(0, cy, 0); bed.rotation.x = lean
    box(bed, cw - 0.1, 0.022, cd, C.cream, 0, 0, 0)
    for (let k = 0; k < 4; k++) noShadow(box(bed, cw - 0.1, 0.006, cd / 8, C.mint, 0, 0.014, -cd / 2 + (cd / 4) * (k + 0.5)))
    for (const sx of [-1, 1]) {
      box(bed, 0.045, 0.045, cd + 0.08, C.oak, (sx * cw) / 2, -0.01, 0)
      box(chair, 0.04, 0.04, 0.78, C.oakD, (sx * cw) / 2, 0.26, -0.22, { rx: -0.95 })
      box(chair, 0.04, 0.04, 0.5, C.oakD, (sx * cw) / 2, 0.13, 0.34, { rx: 0.7 })
    }
    box(chair, cw + 0.04, 0.035, 0.035, C.oakD, 0, 0.02, -0.44); box(chair, cw + 0.04, 0.035, 0.035, C.oakD, 0, 0.02, 0.5)

    // たき火: 石の輪・組んだ薪・炎（夕方と夜だけ。stepDecor）と、足元の明かり
    const camp = piece('campfire', DECOR_AT.campfire[0], 0, DECOR_AT.campfire[1])
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; this.place(camp, new THREE.Mesh(new THREE.DodecahedronGeometry(0.075 + (k % 3) * 0.012, 0), this.M(C.rock, { flat: true })), Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3, { ry: k, sy: 0.7 }) }
    for (let k = 0; k < 3; k++) cyl(camp, 0.04, 0.045, 0.46, k % 2 ? C.driftwood : C.woodDD, 0, 0.12, 0, { seg: 6, rz: 1.15, ry: (k * Math.PI) / 1.5 })
    sph(camp, 0.16, 0x4a3b33, 0, 0.01, 0, { seg: 8, sy: 0.2 })
    const fire = new THREE.Group(); camp.add(fire); fire.position.y = 0.1; fire.visible = false
    noShadow(cone(fire, 0.17, 0.5, 0xee7b2f, 0, 0.25, 0, 8, { emissive: 0xee7b2f, ei: 1.1 }))
    noShadow(cone(fire, 0.1, 0.32, 0xf7d354, 0.01, 0.18, 0.01, 8, { emissive: 0xf7d354, ei: 1.3 }))
    noShadow(cone(fire, 0.07, 0.24, 0xee7b2f, -0.09, 0.14, 0.05, 6, { emissive: 0xee7b2f, ei: 1.1 }))
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), new THREE.MeshBasicMaterial({ color: 0xffa64d, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }))
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.025; glow.visible = false; camp.add(glow)

    // ブイ: 沖に浮かぶ赤と白。てっぺんに小さな灯り。波でゆれる（stepDecor）
    const buoy = piece('buoy', DECOR_AT.buoy[0], 0, DECOR_AT.buoy[1])
    cyl(buoy, 0.11, 0.24, 0.5, C.tomato, 0, 0.2, 0, { seg: 12 })
    cyl(buoy, 0.2, 0.235, 0.12, C.white, 0, 0.08, 0, { seg: 12 })
    cyl(buoy, 0.26, 0.2, 0.1, C.tomato, 0, -0.06, 0, { seg: 12 })
    cyl(buoy, 0.035, 0.035, 0.16, C.ink, 0, 0.52, 0, { seg: 6 })
    noShadow(this.place(buoy, new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), this.festoonMat), 0, 0.65, 0, {}))

    // 小さなボート: 桟橋のそばに浮かぶ、ミント色の手こぎ舟。腰かけ 2 枚とオール。波でゆれる（stepDecor）
    const boat = piece('boat', DECOR_AT.boat[0], 0, DECOR_AT.boat[1]); boat.rotation.y = 0.35
    const hull = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
    this.place(boat, new THREE.Mesh(hull, this.M(C.mint, { double: true })), 0, 0.16, 0, { sx: 0.4, sy: 0.3, sz: 0.86 })
    noShadow(this.place(boat, new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 5, 22), this.M(C.white)), 0, 0.16, 0, { sx: 0.4, sy: 0.86, sz: 0.5, rx: Math.PI / 2 }))
    noShadow(this.place(boat, new THREE.Mesh(new THREE.CircleGeometry(1, 18), this.M(C.oak)), 0, 0.0, 0, { sx: 0.3, sy: 0.7, rx: -Math.PI / 2 }))
    for (const z of [-0.26, 0.24]) box(boat, 0.7, 0.03, 0.13, C.oak, 0, 0.13, z)
    for (const sx of [-1, 1]) { cyl(boat, 0.014, 0.014, 0.9, C.oakD, sx * 0.42, 0.24, 0.0, { seg: 5, rz: sx * 1.05, ry: sx * 0.25 }); box(boat, 0.03, 0.2, 0.09, C.oakD, sx * 0.82, 0.02, -0.1, { rz: sx * 1.05, ry: sx * 0.25 }) }

    // 小さな灯台: 岩の上の白い塔に、コーラル色の帯。暗くなると、窓が灯って、光がゆっくり回る（stepDecor）
    const lh = piece('lighthouse', DECOR_AT.lighthouse[0], 0, DECOR_AT.lighthouse[1])
    this.place(lh, new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), this.M(C.rock, { flat: true })), 0, 0.05, 0, { sy: 0.45, ry: 0.4 })
    this.place(lh, new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), this.M(C.rock, { flat: true })), 0.5, 0.0, 0.25, { sy: 0.5, ry: 1.3 })
    this.place(lh, new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), this.M(C.rock, { flat: true })), -0.48, 0.0, -0.2, { sy: 0.5, ry: 2.1 })
    cyl(lh, 0.19, 0.3, 1.5, C.white, 0, 1.0, 0, { seg: 14 })
    cyl(lh, 0.262, 0.286, 0.3, C.coral, 0, 0.62, 0, { seg: 14 })
    cyl(lh, 0.212, 0.236, 0.3, C.coral, 0, 1.3, 0, { seg: 14 })
    box(lh, 0.1, 0.2, 0.02, C.ink, 0.1, 0.38, 0.27, { ry: 0.35 })
    cyl(lh, 0.3, 0.3, 0.05, C.ink, 0, 1.78, 0, { seg: 14 })
    noShadow(this.place(lh, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 10), this.festoonMat), 0, 1.93, 0, {}))
    cone(lh, 0.25, 0.24, C.coral, 0, 2.18, 0, 12)
    sph(lh, 0.04, C.mustard, 0, 2.32, 0, { seg: 6 })
    const beam = new THREE.Group(); lh.add(beam); beam.position.y = 1.93; beam.visible = false
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9a6, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    for (const dir of [-1, 1]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.55, 4.2, 12, 1, true), beamMat); m.rotation.z = (dir * Math.PI) / 2; m.position.x = dir * 2.1; beam.add(m) }

    // 描く回数を減らすため、飾りごとに同じ色の部品をまとめる（動かすところは別のまま）
    for (const g of this.decorPieces.values()) this.mergeStatic(g, (o) => o === cloth || o === fire || o === glow || o === beam)
    this.decorLive = { buoy, boat, cloth, fire, glow, beam }
    // 来店ガチャから出てくる飾り（自分の中で、もうまとめてある）
    this.gachaDecor = buildGachaDecor(this.kit(), (id, y = 0) => piece(id, DECOR_AT[id][0], y, DECOR_AT[id][1]))
  }
  /** 動く飾り: ブイとボートは波でゆれ、旗は風でゆれる。たき火の炎と灯台の光は、夕方と夜だけ（雨と雪の日は、たき火はつけない）。動きを減らす設定では、ゆらさない */
  private stepDecor(t: number) {
    const d = this.decorLive
    if (!d) return
    const still = !!this.opts.reducedMotion, dark = this.mode === 'evening' || this.mode === 'night'
    d.fire.visible = d.glow.visible = dark && !(this.wx.fall > 0)
    // 灯台の光は、夜だけ（夕方は、窓のあかりだけ）
    d.beam.visible = this.mode === 'night'
    if (this.gachaDecor) stepGachaDecor(this.gachaDecor, t, this.decorOn, dark, this.wx.fall > 0, still, this.yaw)
    if (still) return
    if (this.decorOn.has('campfire') && d.fire.visible) {
      const k = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17.3) * 0.06
      d.fire.scale.set(1 + Math.sin(t * 13.7) * 0.05, k, 1); d.fire.rotation.y = t * 1.3
      ;(d.glow.material as THREE.MeshBasicMaterial).opacity = 0.17 + Math.sin(t * 9) * 0.03
    }
    if (this.decorOn.has('lighthouse') && d.beam.visible) d.beam.rotation.y = t * 0.45
    if (this.decorOn.has('buoy')) { d.buoy.position.y = Math.sin(t * 1.3) * 0.035; d.buoy.rotation.z = Math.sin(t * 0.9) * 0.09; d.buoy.rotation.x = Math.sin(t * 0.7 + 1) * 0.06 }
    if (this.decorOn.has('boat')) { d.boat.position.y = Math.sin(t * 1.1 + 1) * 0.028; d.boat.rotation.z = Math.sin(t * 0.8) * 0.05; d.boat.rotation.x = Math.sin(t * 0.6 + 2) * 0.03 }
    if (this.decorOn.has('flag')) d.cloth.rotation.y = -0.5 + Math.sin(t * 2.1) * 0.2
  }

  /** ガチャの機械: お店の正面。タップするとガチャが始まる（始まったあとは、タップでまわす） */
  private buildGacha(out: THREE.Group) {
    const m = buildGachaMachine(this.kit()), h = this.hot('gacha')
    h.position.set(GACHA.at[0], 0, GACHA.at[1]); h.rotation.y = GACHA.face; h.add(m.g); out.add(h)
    // 指で押しやすいように、見えない大きめの当たり
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.7), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    hit.position.y = 0.7; hit.castShadow = false; h.add(hit)
    this.finishHot(h)
    this.gacha = m
  }
  /** 今日まわせるか（まわせる日は、機械の三日月が光って、ときどき小さくゆれる） */
  setGachaReady(ready: boolean) { if (this.gachaReady !== ready) { this.gachaReady = ready; this.invalidate() } }
  /**
   * ガチャを始める（true）/ 終える: カメラが機械へ寄る。LaRa は動けるなら、機械のとなりへ見に来る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでもまわせる）
   */
  setGacha(on: boolean) {
    if (this.gachaOn === on) return
    if (on) this.endPlays('gacha')
    this.gachaOn = on
    if (on) {
      // 裏や遠くから見ていたら、いつもの向きへ戻しながら寄る
      this.resetLook()
      const o = this.out
      const cannot = !this.resident || !!this.opts.reducedMotion || this.listening || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
      if (!cannot) {
        if (this.area === 'inside') this.goOutside(GACHA.watch)
        else {
          if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
          if (o.spot?.id !== 'gacha') this.outWalk(GACHA.watch, OUT_SPOTS.gacha)
        }
      }
    } else {
      if (this.gacha) this.gacha.at = -1
      this.lookNear()
      this.camBackUntil = this.clock.elapsedTime + 1.8
      if (this.out.spot?.id === 'gacha') this.nextSwitch = this.lastT + 2
    }
    this.invalidate()
  }
  /** 1 回まわす（color: カプセルの色）。何秒で中身を見せるかは gacha.ts の GACHA_T */
  turnGacha(color: number) {
    const m = this.gacha
    if (!m) return
    m.tint.color.setHex(color); m.at = this.opts.reducedMotion ? -1 : this.clock.elapsedTime
    this.invalidate()
  }
  /** カプセルが開いた: 見に来ている LaRa（と、いっしょの友達）がよろこぶ。dup: もう持っているものだった */
  gachaCheer(dup: boolean) {
    if (this.opts.reducedMotion) return
    if (this.resident && this.out.spot?.id === 'gacha' && this.arrivedAt >= 0) {
      if (!dup) this.gesture = { pose: 'hop', until: this.lastT + 1.2 }
      this.showEmote(dup ? '…' : '☆')
    }
    if (this.friend?.area === 'outside' && !this.friend.path.length) this.friend.react = { pose: 'hop', until: this.lastT + 1.2 }
    this.invalidate()
  }
  private stepGacha(t: number) {
    const m = this.gacha
    if (!m || !this.shown(m.g)) return
    const dark = this.mode === 'evening' || this.mode === 'night'
    if (stepGachaMachine(m, t, this.gachaReady, dark, !!this.opts.reducedMotion)) this.needsRender = true
  }
  /** LaRa と LuRu が身につけるもの（gacha.ts の WEARS の id）。着替えても、そのまま付けている */
  setWear(ids: readonly string[]) {
    this.wear = [...ids]
    this.figure?.setWear(ids); this.friend?.fig.setWear(ids)
    this.invalidate()
  }
  /** 持っている LaRa のうた（gacha のうた）。自分からウクレレをひくときに、ときどき歌う */
  setSongs(ids: readonly string[]) { this.songs = [...ids] }
  /** 「きいてみる」: うたをうたう。LaRa がそばに立っていれば、ウクレレを持ってひく（寝ている・歩いているときは、うただけ聞こえる） */
  sing(id: string) {
    this.opts.onSound?.({ kind: 'song', id })
    const can = !!this.resident && !this.opts.reducedMotion && this.gachaOn && this.out.spot?.id === 'gacha' && this.arrivedAt >= 0 && !this.umbrellaUp()
    if (!can) return
    const sec = songSeconds(id)
    this.react = null; this.gesture = { pose: 'strum', until: this.lastT + sec }; this.singUntil = this.lastT + sec; this.singProp = true
    this.setResidentProp('ukulele'); this.showEmote('♪')
    this.invalidate()
  }
  /** LaRa を見せる: カメラがそばへ寄る（身につけたとき）。見せている時間（ms。動かさなかったら 0）を返す */
  showResident(): number {
    if (this.opts.reducedMotion || this.fishOn || this.closeUp || !this.resident) return 0
    const p = this.resident.position
    this.focus = { target: new THREE.Vector3(p.x, p.y + 0.6, p.z), radius: THREE.MathUtils.clamp(this.roomCam.radius * 0.34, 4.6, 7), until: this.clock.elapsedTime + DECOR_SHOW.stay, slow: true }
    this.holdResident(DECOR_SHOW.stay)
    // 寝ているときは、起こさずに、そっと見せる
    if (lifePart(this.hourNow()) !== 'sleep' && this.arrivedAt >= 0) { this.react = { pose: 'hop', until: this.lastT + 1.4 }; this.showEmote('♡') }
    this.invalidate()
    return DECOR_SHOW.stay * 1000
  }

  /** 家具を作る道具（roomPieces.ts に渡す） */
  private kit(): RoomKit {
    return {
      box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this), M: this.M.bind(this), place: this.place.bind(this),
      glow: this.festoonMat, merge: this.mergeStatic.bind(this),
    }
  }
  private mergeStatic(container: THREE.Object3D, skip: (o: THREE.Object3D) => boolean = () => false) {
    container.updateMatrixWorld(true)
    const inv = container.matrixWorld.clone().invert()
    const buckets = new Map<string, { mat: THREE.Material; cast: boolean; hot: unknown; geos: THREE.BufferGeometry[] }>()
    const olds: THREE.Mesh[] = []
    const walk = (o: THREE.Object3D) => {
      for (const c of [...o.children]) {
        if (skip(c)) continue
        const m = c as THREE.Mesh
        if (m.isMesh && !Array.isArray(m.material) && m.children.length === 0 && m.geometry.index) {
          const g = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))
          // タップの判定に使う目印（userData.hotRoot）が違うものは混ぜない
          const hot = m.userData.hotRoot as THREE.Object3D | undefined
          const key = `${m.material.uuid}:${m.castShadow}:${hot?.uuid ?? ''}`
          let b = buckets.get(key)
          if (!b) { b = { mat: m.material, cast: m.castShadow, hot, geos: [] }; buckets.set(key, b) }
          b.geos.push(g); olds.push(m)
        } else walk(c)
      }
    }
    walk(container)
    for (const m of olds) { m.removeFromParent(); m.geometry.dispose() }
    for (const b of buckets.values()) {
      const merged = mergeGeometries(b.geos.map((g) => (g.attributes.uv ? g : (g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)), g))))
      b.geos.forEach((g) => g.dispose())
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, b.mat); mesh.castShadow = b.cast; mesh.receiveShadow = true
      if (b.hot) mesh.userData.hotRoot = b.hot
      container.add(mesh)
    }
    // 空になったグループを片付ける
    const prune = (o: THREE.Object3D) => { for (const c of [...o.children]) { prune(c); if (!(c as THREE.Mesh).isMesh && c.children.length === 0 && !skip(c) && c.type === 'Group') c.removeFromParent() } }
    prune(container)
  }

  /** コンクリートの材質（まだら模様の CanvasTexture）。top=true は天板用に少し明るく */
  private concreteMat(top = false): THREE.MeshStandardMaterial {
    const key = top ? 'concrete-top' : 'concrete'
    let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined
    if (m) return m
    const cv = document.createElement('canvas'); cv.width = cv.height = 256
    const g = cv.getContext('2d')
    if (g) {
      g.fillStyle = top ? '#c4c0b9' : '#b4b0a9'; g.fillRect(0, 0, 256, 256)
      const r = makeRand(top ? 7 : 3)
      for (let i = 0; i < 2600; i++) { const v = 150 + Math.floor(r() * 70); g.fillStyle = `rgba(${v},${v - 3},${v - 8},${0.12 + r() * 0.2})`; const s = 1 + r() * 3; g.fillRect(r() * 256, r() * 256, s, s) }
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,86,80,${0.06 + r() * 0.08})`; g.beginPath(); g.arc(r() * 256, r() * 256, 2 + r() * 10, 0, Math.PI * 2); g.fill() }
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })
    this.mats.set(key, m)
    return m
  }

  /**
   * 窓から見える海の絵（時間帯ごとに描き変える）。t（秒）で雲が流れ、波と水面の光がゆらぎ、ヤシが揺れる。
   * 太陽は 6 時に左の水平線から昇って 19 時に右へ沈み、夜は月が同じように横切る。ときどきカモメ（夜は流れ星）
   */
  private drawSea(mode: DayPart, t = 0) {
    const g = this.seaCanvas.getContext('2d'); if (!g) return
    const W = this.seaCanvas.width, H = this.seaCanvas.height, hz = H * 0.52
    const night = mode === 'night'
    const P = {
      morning: { sky: ['#ffd9c7', '#fff3e3'], sea: ['#9fd3dc', '#6fb3c6'], sun: '#fff1c9', glow: 'rgba(255,220,190,0.5)' },
      day: { sky: ['#8fd0ee', '#e4f6fb'], sea: ['#5cc3d6', '#2c8fb3'], sun: '#fffbe6', glow: 'rgba(255,255,255,0.35)' },
      evening: { sky: ['#ff9460', '#ffd48c'], sea: ['#6f6f98', '#3d4c78'], sun: '#ffd36e', glow: 'rgba(255,190,120,0.6)' },
      night: { sky: ['#0d1831', '#27396a'], sea: ['#1a2c55', '#0b1630'], sun: '#fff1bf', glow: 'rgba(255,240,190,0.25)' },
    }[mode]
    const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, P.sky[0]); sky.addColorStop(1, P.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, W, hz)
    // 星（夜。ゆっくりまたたく）
    if (night) {
      const r = makeRand(11)
      for (let i = 0; i < 40; i++) {
        const sz = r() < 0.2 ? 2 : 1, x = r() * W, y = r() * hz * 0.9
        g.fillStyle = `rgba(255,246,216,${(0.55 + 0.45 * Math.sin(t * 1.7 + i * 2.3)).toFixed(2)})`; g.fillRect(x, y, sz, sz)
      }
    }
    // 太陽 / 月: 時刻で左から右へ弧を描く（水平線より下は海に隠れる）
    const h = this.hourNow()
    const k = THREE.MathUtils.clamp(night ? ((h - 19 + 24) % 24) / 11 : (h - 6) / 13, 0.03, 0.97)
    const sx = W * (0.14 + 0.72 * k), sy = hz - Math.sin(k * Math.PI) * hz * 0.78 + 6
    const disc = (r: number, x = sx, y = sy) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill() }
    if (night) {
      // 三日月（LaRa の三日月）: 丸を空と同じグラデーションで欠けさせ、その上から淡い光
      g.fillStyle = P.sun; disc(24); g.fillStyle = sky; disc(21, sx + 10, sy - 6); g.fillStyle = P.glow; disc(46)
    } else { g.fillStyle = P.glow; disc(46); g.fillStyle = P.sun; disc(24) }
    // 雲: 朝と昼は白、夕方は茜色。ゆっくり右へ流れる
    if (!night) {
      g.fillStyle = mode === 'evening' ? 'rgba(255,214,190,0.7)' : 'rgba(255,255,255,0.85)'
      for (const [cx, cy, sc, sp] of [[90, 70, 1, 5], [300, 110, 0.8, 7], [440, 50, 0.7, 4]]) {
        const x = ((cx + t * sp) % (W + 160)) - 80
        for (const [dx, dy, rr] of [[-20, 0, 18], [0, -8, 24], [22, 0, 18]]) { g.beginPath(); g.arc(x + dx * sc, cy + dy * sc, rr * sc, 0, Math.PI * 2); g.fill() }
      }
    }
    // 海
    let gr = g.createLinearGradient(0, hz, 0, H * 0.82); gr.addColorStop(0, P.sea[0]); gr.addColorStop(1, P.sea[1]); g.fillStyle = gr; g.fillRect(0, hz, W, H * 0.82 - hz)
    // 水面の光（太陽・月の下でゆらぐ線）と、沖から寄せる小さな波
    g.fillStyle = night ? 'rgba(255,240,190,0.55)' : 'rgba(255,255,255,0.6)'
    for (let i = 0; i < 9; i++) {
      const w = (60 - i * 5) * (0.75 + 0.25 * Math.sin(t * 2.2 + i * 1.7))
      g.fillRect(sx - w / 2 + ((i * 13) % 11) - 5 + Math.sin(t * 0.9 + i) * 4, hz + 6 + i * 9, w, 2)
    }
    g.fillStyle = night ? 'rgba(200,215,255,0.18)' : 'rgba(255,255,255,0.35)'
    for (let i = 0; i < 7; i++) {
      const x = ((i * 97 + t * (8 + i * 3)) % (W + 60)) - 30
      g.fillRect(x, hz + 16 + i * 13, 22 + (i % 3) * 8, 2)
    }
    // 砂浜と、寄せて返す波打ち際
    gr = g.createLinearGradient(0, H * 0.8, 0, H); gr.addColorStop(0, night ? '#4a4a5e' : mode === 'evening' ? '#e0b48a' : '#f3dfb5'); gr.addColorStop(1, night ? '#35364a' : mode === 'evening' ? '#c89872' : '#e9cf9c')
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, H * 0.84); g.quadraticCurveTo(W * 0.5, H * 0.78, W, H * 0.83); g.lineTo(W, H); g.lineTo(0, H); g.fill()
    const surf = Math.sin(t * 0.8) * 5
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, H * 0.835 + surf); g.quadraticCurveTo(W * 0.5, H * 0.775 + surf, W, H * 0.825 + surf); g.stroke()
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H * 0.85 + surf * 1.6); g.quadraticCurveTo(W * 0.5, H * 0.79 + surf * 1.6, W, H * 0.84 + surf * 1.6); g.stroke()
    // カモメ（朝・昼・夕に 7 秒かけて横切る）/ 流れ星（夜に一瞬）
    const f = (t - this.flyAt) / (night ? 0.9 : 7)
    if (f >= 0 && f <= 1) {
      g.lineCap = 'round'
      if (night) {
        const x = W * 0.85 - f * W * 0.45, y = H * 0.07 + f * H * 0.18
        const tail = g.createLinearGradient(x, y, x + 70, y - 28); tail.addColorStop(0, `rgba(255,248,220,${(1 - f).toFixed(2)})`); tail.addColorStop(1, 'rgba(255,248,220,0)')
        g.strokeStyle = tail; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 70, y - 28); g.stroke()
      } else {
        // 窓は画面の中では小さいので、はっきり見えるよう大きめ・太めに
        const x = -50 + f * (W + 100), y = H * 0.24 + Math.sin(f * 7) * 12, flap = Math.sin(t * 9) * 9
        g.strokeStyle = mode === 'evening' ? '#4a3a48' : '#3b3f4a'; g.lineWidth = 6
        g.beginPath(); g.moveTo(x - 28, y - flap * 0.5); g.quadraticCurveTo(x - 13, y - 18 - flap, x, y); g.quadraticCurveTo(x + 13, y - 18 - flap, x + 28, y - flap * 0.5); g.stroke()
      }
    }
    // ヤシのシルエット（左端。葉が風でゆれる）
    const palmCol = night ? '#0a0f1c' : mode === 'evening' ? '#3b2a3a' : '#2f5d50'
    g.strokeStyle = palmCol; g.fillStyle = palmCol; g.lineWidth = 9; g.lineCap = 'round'
    g.beginPath(); g.moveTo(40, H); g.quadraticCurveTo(70, H * 0.55, 120, H * 0.26); g.stroke()
    const breeze = Math.sin(t * 0.7) * 0.06
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.95 + i * 0.36 + breeze * (1 + (i % 3) * 0.4)
      g.beginPath(); g.moveTo(120, H * 0.26)
      g.quadraticCurveTo(120 + Math.cos(a) * 60, H * 0.26 + Math.sin(a) * 30 - 10, 120 + Math.cos(a) * 110, H * 0.26 + Math.sin(a) * 50 + 40)
      g.lineWidth = 7; g.stroke()
    }
    this.drawSeaWeather(g, W, H, night, t)
    this.seaTex.needsUpdate = true
  }
  /** 窓の外の天気: くもり・雨・雪の日は空と海を灰色にくすませ、重たい雲を流す。雨は斜めの線、雪は白い点が降る */
  private drawSeaWeather(g: CanvasRenderingContext2D, W: number, H: number, night: boolean, t: number) {
    const { sky, fall } = this.wx
    if (sky === 'clear') return
    const veil = sky === 'cloudy' ? 0.42 : sky === 'rain' ? 0.6 : 0.5
    g.fillStyle = night ? `rgba(22,27,40,${veil})` : sky === 'snow' ? `rgba(226,232,238,${veil})` : `rgba(176,186,196,${veil})`
    g.fillRect(0, 0, W, H)
    // 重たい雲（上のほうをゆっくり流れる）
    g.fillStyle = night ? 'rgba(52,60,82,0.75)' : sky === 'rain' ? 'rgba(128,138,150,0.75)' : 'rgba(205,211,218,0.8)'
    for (const [cx, cy, sc, sp] of [[60, 36, 1.5, 3], [250, 60, 1.8, 4], [430, 30, 1.4, 2.5], [150, 96, 1.1, 5]]) {
      const x = ((cx + t * sp) % (W + 240)) - 120
      for (const [dx, dy, rr] of [[-34, 4, 20], [-12, -6, 26], [14, -2, 24], [38, 6, 18]]) { g.beginPath(); g.arc(x + dx * sc, cy + dy * sc, rr * sc, 0, Math.PI * 2); g.fill() }
    }
    if (!(fall > 0)) return
    const r = makeRand(5)
    const n = Math.round(30 + 70 * fall)
    if (sky === 'rain') {
      g.strokeStyle = night ? 'rgba(190,205,235,0.5)' : 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.lineCap = 'round'
      g.beginPath()
      for (let i = 0; i < n; i++) {
        const sp = 520 + r() * 260, x = (r() * (W + 80) + t * sp * 0.16) % (W + 80) - 40, y = (r() * H + t * sp) % (H + 40) - 20
        g.moveTo(x, y); g.lineTo(x - 5, y - 26)
      }
      g.stroke()
    } else {
      g.fillStyle = 'rgba(255,255,255,0.9)'
      for (let i = 0; i < n; i++) {
        const sp = 26 + r() * 22, x = (r() * W + Math.sin(t * 0.8 + i) * 10 + t * 6) % W, y = (r() * H + t * sp) % H
        g.beginPath(); g.arc(x, y, 2 + r() * 2, 0, Math.PI * 2); g.fill()
      }
    }
  }

  /** 角の丸い長方形（XY 平面の形。地面や泡の帯を作るのに使う） */
  private roundRect(x0: number, y0: number, x1: number, y1: number, r: number): THREE.Shape {
    const s = new THREE.Shape()
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false)
    s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false)
    s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false)
    s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false)
    return s
  }

  /**
   * お店のまわりの島: 草地の庭（飛び石・花壇・黒板の立て看板）、右どなりにテラス（ウッドデッキ・テーブル・パラソル・椅子）、
   * 正面に砂浜と海（ヤシの木・ビーチパラソル・タオル・岩・貝がら）。島は海に囲まれていて、遠くは霧で空に溶ける。
   * 右（東）へ公園と原っぱが広がり、お店の裏は森（parkPieces.ts）。
   * 間取りの数字は outside.ts（歩く道と同じ数字を使う）。お店の中と同じ座標に置く（中と外はひとつながり）。
   * 最後に、外から見たお店（正面と右の壁・屋根）も作る（buildShell）。動かない物はまとめて軽くする
   */
  private buildOutside() {
    const rand = makeRand(7)
    const out = new THREE.Group(); this.scene.add(out); this.outRoot = out
    const S = new THREE.Group(); out.add(S)
    const { box, cyl, sph } = { box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this) }
    const flat = <T extends THREE.Mesh>(m: T) => { m.castShadow = false; return m }
    const grow = (r: { x0: number; x1: number; z0: number; z1: number }, d: number) => ({ x0: r.x0 - d, x1: r.x1 + d, z0: r.z0 - d, z1: r.z1 + d })
    // 島の真ん中（泡の帯を、ここを中心に少しふくらませたり縮めたりする）
    const icx = (SAND.x0 + SAND.x1) / 2, icz = (SAND.z0 + SAND.z1) / 2
    /** 角の丸い長方形の地面（高さ y に水平に置く。形は島の真ん中からの座標で作る） */
    const landShape = (r: { x0: number; x1: number; z0: number; z1: number }, rad: number) => this.roundRect(r.x0 - icx, -(r.z1 - icz), r.x1 - icx, -(r.z0 - icz), rad)
    const land = (r: { x0: number; x1: number; z0: number; z1: number }, rad: number, color: number, y: number, o: MatOpts = { rough: 1 }) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(landShape(r, rad), 10), this.M(color, o))
      m.rotation.x = -Math.PI / 2; m.position.set(icx, y, icz); m.receiveShadow = true; out.add(m)
      return m
    }

    // ---------- 地面: 海 → 浅い海 → ぬれた砂 → 砂浜 → 草地（タップして歩かせる地面なので、まとめない） ----------
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), this.seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(icx, -0.05, icz); sea.receiveShadow = true; out.add(sea); this.seaPlane = sea
    const shallow = land(grow(SAND, 1.8), 4.8, C.shallow, -0.036); shallow.material = this.shallowMat
    land(grow(SAND, 0.45), 3.6, C.wetSand, -0.022)
    const sand = land(SAND, 3.2, C.sand, -0.011)
    const grass = land(GRASS, 2.4, C.grass, 0)
    this.outGround.push(grass, sand, shallow, sea)
    // 寄せては返す泡（島をぐるりと囲む帯を 2 本）と、海のきらめき
    for (let i = 0; i < 2; i++) {
      const a = 0.62 + i * 0.62, band = landShape(grow(SAND, a), 3.4 + a)
      band.holes.push(landShape(grow(SAND, a - 0.17), 3.23 + a))
      const foam = new THREE.Mesh(new THREE.ShapeGeometry(band, 10), new THREE.MeshStandardMaterial({ color: C.surf, transparent: true, opacity: 0.8, roughness: 0.6 }))
      foam.rotation.x = -Math.PI / 2; foam.position.set(icx, -0.016 - i * 0.012, icz); foam.userData.ph = i * 2.1
      out.add(foam); this.outFoam.push(foam)
    }
    for (let i = 0; i < 40; i++) {
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.5 + rand() * 0.6, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }))
      const front = i < 26
      gl.rotation.x = -Math.PI / 2; gl.position.set(SAND.x0 + 1.4 + rand() * (SAND.x1 - SAND.x0 - 2.8), -0.03, front ? SHORE_Z + 2.4 + rand() * 9 : SAND.z0 - 2.6 - rand() * 8); gl.userData.ph = rand() * 6; out.add(gl); this.outGlints.push(gl)
    }
    // 草地と砂浜の境目をやわらかく（砂のまだら）・草の濃いところ・草の房・小さな花（お店とデッキの下には置かない）
    const built = (x: number, z: number, d = 0.5) => (x > ROOM.x0 - d && x < ROOM.x1 + 0.14 + d && z > ROOM.z0 - d && z < ROOM.z1 + 0.14 + d) || (x > DECK.x0 - d && x < DECK.x1 + d && z > DECK.z0 - d && z < DECK.z1 + d)
      || (x > SANDBOX.x0 - d && x < SANDBOX.x1 + d && z > SANDBOX.z0 - d && z < SANDBOX.z1 + d)
      || (x > YARD.x0 - d && x < YARD.x0 + YARD.cols + d && z > YARD.z0 - d && z < YARD.z0 + YARD.rows + d)
      || (x > FARM.x0 - 0.15 - d && x < FARM.x0 + FARM.cols * FARM.w + 0.15 + d && z > FARM.z0 - 0.15 - d && z < FARM.z0 + FARM.rows * FARM.d + 0.15 + d)
    // おかの上の台と、そこへの階段には、草や花を生やさない
    const onSteps = (x: number, z: number) => Math.abs(x - HILL.x) < 1.15 && z > LOOKOUT.z0 - 0.1 && z < HILL.z + HILL.rs + 0.4
    for (let i = 0; i < 66; i++) flat(cyl(S, 0.3 + rand() * 0.5, 0.3 + rand() * 0.5, 0.01, C.sand, GRASS.x0 + 2 + rand() * (GRASS.x1 - GRASS.x0 - 4), 0.004, SAND_Z - 0.25 + rand() * 0.5, { seg: 12 }))
    for (let i = 0; i < 106; i++) {
      const x = GRASS.x0 + 1.5 + rand() * (GRASS.x1 - GRASS.x0 - 3), z = GRASS.z0 + 1.2 + rand() * (SAND_Z - GRASS.z0 - 2), r = 0.4 + rand() * 0.7
      if (!built(x, z, r) && !hillY(x, z)) flat(cyl(S, r, r, 0.01, C.grassD, x, 0.003, z, { seg: 12 }))
    }
    for (let i = 0; i < 250; i++) {
      const x = GRASS.x0 + 1 + rand() * (GRASS.x1 - GRASS.x0 - 2), z = GRASS.z0 + 1 + rand() * (SAND_Z - GRASS.z0 - 1.6), ry = rand() * 3
      if (built(x, z, 0.2) || (Math.abs(x - DOOR_X) < 0.7 && z > ROOM.z1 && z < ROOM.z1 + 1.6) || onSteps(x, z)) continue
      this.place(S, new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), this.M(C.grassD)), x, 0.08 + hillY(x, z), z, { ry })
    }
    const wild = wildColors(seasonOf(today()))
    for (let i = 0; i < 78; i++) {
      const x = GRASS.x0 + 1 + rand() * (GRASS.x1 - GRASS.x0 - 2), z = GRASS.z0 + 1 + rand() * (SAND_Z - GRASS.z0 - 1.8)
      if (!built(x, z, 0.2) && !onSteps(x, z)) sph(S, 0.035, wild[i % 3], x, 0.05 + hillY(x, z), z, { seg: 5 })
    }
    // 飛び石: ドアの前から砂浜へ
    for (let i = 0; i < 7; i++) {
      const k = i / 6, x = DOOR_X - k * 1.5 + Math.sin(k * 3.2) * 0.35, z = DOOR_SPOT[1] - 0.1 + k * (SAND_Z + 0.2 - DOOR_SPOT[1])
      flat(cyl(S, 0.26, 0.28, 0.04, C.stone, x, 0.02, z, { seg: 9, sx: 1.2 }))
    }
    // 黒板の立て看板（ドアの右手前）
    const sb = new THREE.Group(); S.add(sb); sb.position.set(SIGNBOARD[0], 0, SIGNBOARD[1]); sb.rotation.y = -0.45
    for (const sgn of [-1, 1]) { box(sb, 0.5, 0.72, 0.04, C.oakD, 0, 0.38, sgn * 0.13, { rx: -sgn * 0.18 }); box(sb, 0.42, 0.56, 0.01, C.chalk, 0, 0.4, sgn * 0.155, { rx: -sgn * 0.18 }) }
    for (let i = 0; i < 3; i++) box(sb, 0.26 - i * 0.05, 0.02, 0.005, C.white, -0.02, 0.55 - i * 0.12, 0.165, { rx: -0.18 })

    // ---------- テラス: ウッドデッキ・テーブル・パラソル・椅子 2 脚・電球のガーランド ----------
    const dw = DECK.x1 - DECK.x0, dd = DECK.z1 - DECK.z0, dmx = (DECK.x0 + DECK.x1) / 2, dmz = (DECK.z0 + DECK.z1) / 2
    const deck = flat(box(out, dw, DECK.h, dd, C.oak, dmx, DECK.h / 2, dmz)); this.outGround.push(deck)
    for (let i = 1; i < Math.floor(dw / 0.3); i++) flat(box(S, 0.014, 0.004, dd, C.oakLine, DECK.x0 + i * 0.3, DECK.h + 0.002, dmz))
    cyl(S, 0.44, 0.44, 0.04, C.whiteWood, TABLE[0], DECK.h + 0.66, TABLE[1], { seg: 20 }); cyl(S, 0.04, 0.06, 0.64, C.woodDD, TABLE[0], DECK.h + 0.33, TABLE[1], { seg: 8 })
    cyl(S, 0.025, 0.025, 1.6, C.woodDD, TABLE[0], DECK.h + 1.2, TABLE[1], { seg: 6 })
    this.place(S, new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.42, 10, 1, true), this.M(C.coral, { double: true })), TABLE[0], DECK.h + 1.92, TABLE[1], {})
    this.place(S, new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.2, 10, 1, true), this.M(C.white, { double: true })), TABLE[0], DECK.h + 2.03, TABLE[1], {})
    cyl(S, 0.06, 0.05, 0.09, C.white, TABLE[0] + 0.12, DECK.h + 0.725, TABLE[1] - 0.1, { seg: 10 })
    for (const [x, z, ry] of [[CHAIR[0], CHAIR[1], Math.PI / 2], [CHAIR2[0], CHAIR2[1], -Math.PI / 2]] as const) {
      const ch = new THREE.Group(); S.add(ch); ch.position.set(x, DECK.h, z); ch.rotation.y = ry
      cyl(ch, 0.22, 0.2, 0.06, C.cushionB, 0, SEAT_TOP - DECK.h - 0.03, 0, { seg: 14 })
      cyl(ch, 0.19, 0.17, SEAT_TOP - DECK.h - 0.06, C.rattan, 0, (SEAT_TOP - DECK.h - 0.06) / 2, 0, { seg: 12, rough: 1 })
      box(ch, 0.42, 0.42, 0.06, C.rattan, 0, SEAT_TOP - DECK.h + 0.2, -0.2, { rx: -0.12 })
    }
    // ガーランド: デッキの奥の 2 本の柱の間に電球（夕方・夜に灯る）
    const p1 = new THREE.Vector3(DECK.x0 + 0.3, 2.3, DECK.z0 + 0.2), p2 = new THREE.Vector3(DECK.x1 - 0.2, 2.3, DECK.z0 + 0.2)
    for (const pp of [p1, p2]) cyl(S, 0.05, 0.05, 2.3, C.woodDD, pp.x, 1.15, pp.z, { seg: 8 })
    const sag = new THREE.QuadraticBezierCurve3(p1, new THREE.Vector3((p1.x + p2.x) / 2, 1.8, p1.z), p2)
    this.place(S, new THREE.Mesh(new THREE.TubeGeometry(sag, 20, 0.008, 4, false), this.M(C.ink)), 0, 0, 0, {})
    for (let i = 1; i < 10; i++) { const q = sag.getPoint(i / 10); this.place(out, new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), this.festoonMat), q.x, q.y - 0.06, q.z, {}) }
    this.buildTerrace(out)
    this.buildDecor(out)
    this.buildGacha(out)
    this.buildTree(out)
    this.buildYard(out)
    this.buildFarm(out)
    this.buildFlags(out)
    this.buildLookout(out)
    this.buildIsle(out)
    this.buildCastle(out)
    this.buildStars(out)
    this.buildTunes(out)
    this.buildKites(out)
    this.buildRolls(out)
    this.buildClothes(out)
    this.flight = new KiteFlight(this.kit()); out.add(this.flight.root)
    // ---------- かくれんぼの切りかぶと、遊びの間だけ出る物 ----------
    this.buildHide(out)

    // ---------- 花壇: 木の枠・土・小さな札。タップすると、LaRa が花壇のことを話す ----------
    // 育つ 12 マス（右の列から左へ、列ごとに 手前の花 → 奥の野菜）。マスごとに 芽 → つぼみ / 若い葉 → 花 / 実 の絵を作っておいて、今の段階だけ見せる（showGarden）
    const bw = BED.x1 - BED.x0, bd = BED.z1 - BED.z0, season = seasonOf(today())
    const bed = this.hot('garden'); bed.position.set((BED.x0 + BED.x1) / 2, 0, (BED.z0 + BED.z1) / 2)
    box(bed, bw, BED.h, bd, C.oakD, 0, BED.h / 2, 0)
    flat(box(bed, bw - 0.16, 0.04, bd - 0.16, C.soil, 0, BED.h + 0.01, 0))
    // 札は左の端に（右の列から育つので、最初の芽や花を隠さないように）
    const tag = box(bed, 0.34, 0.2, 0.03, C.whiteWood, -bw / 2 + 0.3, BED.h + 0.3, bd / 2 + 0.02); tag.rotation.x = -0.2
    cyl(bed, 0.015, 0.015, 0.4, C.woodDD, -bw / 2 + 0.3, BED.h + 0.05, bd / 2 + 0.02, { seg: 4 })
    const part = (p: THREE.Object3D, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, o: PlaceOpts = {}) => this.place(p, new THREE.Mesh(geo, this.M(color)), x, y, z, o)
    for (let i = 0; i < GARDEN_PLOTS; i++) {
      const { col, flower } = gardenPlotAt(i)
      const plot = new THREE.Group(); bed.add(plot)
      plot.position.set(-bw / 2 + 0.35 + col * ((bw - 0.7) / 5), BED.h, -bd / 2 + 0.38 + (flower ? bd - 0.76 : 0))
      // スマホの小さな画面でも芽やつぼみが分かるよう、少し大きめに
      const [sprout, young, grown] = [0, 1, 2].map(() => { const g = new THREE.Group(); g.scale.setScalar(1.4); plot.add(g); return g })
      // 芽: 短い茎に、明るい緑のふた葉
      part(sprout, new THREE.CylinderGeometry(0.01, 0.014, 0.08, 5), C.banana, 0, 0.06, 0)
      for (const sgn of [-1, 1]) part(sprout, new THREE.SphereGeometry(0.046, 6, 5), C.pothos, sgn * 0.04, 0.108, 0, { sy: 0.36, rz: sgn * 0.45 })
      if (flower) {
        // 花: 短い茎につぼみ → 季節の花（チューリップ・ひまわりとハイビスカス・コスモス・パンジー。seasonPieces.ts）
        const color = flowerColor(season, col)
        part(young, new THREE.ConeGeometry(0.046, 0.16, 5), C.leafD, 0, 0.1, 0)
        part(young, new THREE.SphereGeometry(0.04, 6, 5), color, 0, 0.2, 0, { sy: 1.3 })
        seasonFlower(this.kit(), grown, season, col)
      } else {
        // 野菜: 若い葉 → 季節の野菜（いちご・トマト・かぼちゃ・だいこん）
        part(young, new THREE.SphereGeometry(0.085, 7, 7), C.leaf, 0, 0.085, 0)
        seasonVeg(this.kit(), grown, season, col)
      }
      sprout.visible = young.visible = false
      this.gardenPlots.push({ plot, stages: [sprout, young, grown], stage: GARDEN_FULL })
    }
    this.finishHot(bed)
    for (const p of this.gardenPlots) for (const g of p.stages) this.mergeStatic(g)
    this.mergeStatic(bed, (o) => this.gardenPlots.some((p) => p.plot === o))
    out.add(bed)

    // ---------- ヤシの木・ビーチパラソルとタオル・岩・貝がら・流木・サーフボード・茂み ----------
    for (const [x, z, h] of PALMS) {
      // ハンモックの木は、星つなぎの間、カメラの前からどかす。だから、島とは別のまとまりに
      const front = x === HAMMOCK.post[0] + HAMMOCK.span && z === HAMMOCK.post[1]
      const g = new THREE.Group(); (front ? out : S).add(g); g.position.set(x, 0, z)
      const lean = (rand() - 0.5) * 0.5, n = 8
      let px = 0, py = 0
      for (let i = 0; i < n; i++) {
        const nx = px + lean * 0.12 * (i + 1) / 4, ny = py + h / n
        const seg = cyl(g, 0.11 - i * 0.006, 0.13 - i * 0.006, h / n + 0.02, i % 2 ? C.trunk : C.driftwood, (px + nx) / 2, (py + ny) / 2, 0, { seg: 8 })
        seg.rotation.z = -lean * 0.12; px = nx; py = ny
      }
      const crown = new THREE.Group(); g.add(crown); crown.position.set(px, py, 0); crown.scale.setScalar(2.1)
      this.palm(crown, new THREE.Vector3(0, 0, 0), 8, 0.55, rand)
      for (let k = 0; k < 3; k++) sph(g, 0.07, C.woodDD, px + Math.cos(k * 2.1) * 0.1, py - 0.08, Math.sin(k * 2.1) * 0.1, { seg: 6 })
      if (front) { this.mergeStatic(g); this.frontPalm = g }
    }
    // 浜べのパラソルは、物干しのまっすぐ手前。おようふくづくりの間だけ片づけるので、ほかの物とまとめない
    const kasa = this.beachKasa = new THREE.Group(); out.add(kasa)
    cyl(kasa, 0.03, 0.03, 2.1, C.whiteWood, UMBRELLA[0], 1.05, UMBRELLA[1], { seg: 6 })
    this.place(kasa, new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.45, 12, 1, true), this.M(C.mint, { double: true })), UMBRELLA[0], 2.0, UMBRELLA[1], { rz: 0.12 })
    this.place(kasa, new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.19, 12, 1, true), this.M(C.white, { double: true })), UMBRELLA[0] + 0.03, 2.13, UMBRELLA[1], { rz: 0.12 })
    flat(box(S, 1.3, 0.02, 0.62, C.coral, TOWEL[0], 0.012, TOWEL[1], { ry: 0.1 }))
    for (const dz of [-0.18, 0.18]) flat(box(S, 1.3, 0.004, 0.08, C.white, TOWEL[0], 0.024, TOWEL[1] + dz, { ry: 0.1 }))
    for (const [x, z, r] of ROCKS) this.place(S, new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), this.M(C.rock, { flat: true })), x, r * 0.35, z, { sy: 0.6, ry: rand() * 3 })
    for (let i = 0; i < 52; i++) sph(S, 0.045 + rand() * 0.03, [C.shell, C.coral, C.white][i % 3], SAND.x0 + 4.4 + rand() * (SAND.x1 - SAND.x0 - 8.8), 0.01, SAND_Z + 0.6 + rand() * (SHORE_Z - SAND_Z - 1.1), { seg: 6, sy: 0.45 })
    cyl(S, 0.08, 0.1, 1.5, C.driftwood, -2.6, 0.08, 10.3, { rz: Math.PI / 2, ry: 0.4, seg: 7 })
    // ヤシの木に立てかけたサーフボード
    const [spx, spz] = PALMS[0]
    this.place(S, new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), this.M(C.coral)), spx + 0.36, 0.86, spz + 0.16, { sx: 0.2, sy: 0.9, sz: 0.035, rz: -0.22, ry: 0.5 })
    this.place(S, new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), this.M(C.white)), spx + 0.37, 0.86, spz + 0.185, { sx: 0.03, sy: 0.86, sz: 0.03, rz: -0.22, ry: 0.5 })
    // 茂み: お店の左と裏（歩かない側）に、丸い緑
    for (const [x, z, r] of [[-4.5, 5.0, 0.6], [-5.5, 3.6, 0.75], [-4.7, 2.0, 0.55], [-6.3, 0.6, 0.8], [-5.0, -1.4, 0.6], [-7.6, -2.6, 0.7], [-9.4, 1.8, 0.6], [-10.2, 4.6, 0.7], [-5.4, -6.2, 0.7], [0.8, -4.4, 0.7], [-3.4, -4.8, 0.8], [2.2, -6.9, 0.6], [4.6, -4.2, 0.65], ...BUSHES] as const) {
      sph(S, r, rand() < 0.5 ? C.leaf : C.leafD, x, r * 0.55, z, { seg: 8, sy: 0.8 })
      if (rand() < 0.6) sph(S, r * 0.6, C.monsteraD, x + r * 0.7, r * 0.35, z + r * 0.3, { seg: 7, sy: 0.8 })
    }

    // ---------- 公園（ブランコ・すべり台・砂場）と、奥の森（parkPieces.ts。ゆれ・すべる動きは stepPark・rideSlide） ----------
    const park = buildPark(this.kit(), treeLookOf(today())); out.add(park.g)
    this.park = { ...park, a: park.swings.map(() => 0), u: 0, high: false }

    // ---------- 桟橋と置き竿（釣り: features/home/fishing.ts。うきの動きは stepFishing） ----------
    {
      const pw = PIER.x1 - PIER.x0, pl = PIER.z1 - PIER.z0, pmx = (PIER.x0 + PIER.x1) / 2, pmz = (PIER.z0 + PIER.z1) / 2
      // 板の道（タップして歩かせる地面なので、まとめない）・板の継ぎ目・両わきの桁
      this.outGround.push(flat(box(out, pw, 0.07, pl, C.oak, pmx, PIER.h - 0.035, pmz)))
      for (let i = 1; i < Math.floor(pl / 0.34); i++) flat(box(S, pw, 0.004, 0.014, C.oakLine, pmx, PIER.h + 0.002, PIER.z0 + i * 0.34))
      for (const x of [PIER.x0 + 0.05, PIER.x1 - 0.05]) box(S, 0.08, 0.09, pl, C.oakD, x, PIER.h - 0.11, pmz)
      // 杭（先っぽの 2 本は少し高い）
      for (let i = 0; i < 5; i++) for (const x of [PIER.x0 + 0.02, PIER.x1 - 0.02]) {
        const z = PIER_POSTS[i], top = PIER.h + (i === 4 ? 0.36 : 0.1)
        cyl(S, 0.07, 0.08, top + 0.6, C.woodDD, x, (top - 0.6) / 2, z, { seg: 8 })
      }
      // 先っぽの左の杭の上にランタン（夕方・夜に灯る。テラスのガーランドと同じ灯り）
      const lx = PIER.x0 + 0.02, lz = PIER.z1 - 0.1, ly = PIER.h + 0.36
      for (const dy of [0.01, 0.19]) box(S, 0.14, 0.02, 0.14, C.woodDD, lx, ly + dy, lz)
      flat(this.place(out, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), this.festoonMat), lx, ly + 0.1, lz, {}))
      // 置き竿（タップすると釣りが始まる）: 竿立て・バケツ・竿（にぎり・リール）。竿は足元を軸に倒れる
      const fh = this.hot('pier'); fh.position.set(ROD_BASE[0], PIER.h, ROD_BASE[1]); out.add(fh)
      cyl(fh, 0.04, 0.05, 0.26, C.chrome, 0, 0.13, 0.03, { seg: 8, rx: 0.3 })
      cyl(fh, 0.13, 0.1, 0.2, C.mint, -0.3, 0.1, 0.04, { seg: 12 })
      const rod = new THREE.Group(); fh.add(rod); rod.rotation.x = ROD_TILT.rest
      // 竹の竿（遠くからでも見えるよう、明るい色で太め。節が 4 つ）
      cyl(rod, 0.013, 0.034, ROD_LEN, 0xdcb468, 0, ROD_LEN / 2, 0, { seg: 7 })
      for (let i = 1; i <= 4; i++) cyl(rod, 0.036 - i * 0.004, 0.037 - i * 0.004, 0.022, 0xa97f3f, 0, 0.36 + i * 0.4, 0, { seg: 7 })
      cyl(rod, 0.042, 0.042, 0.34, C.cork, 0, 0.2, 0, { seg: 8 })
      cyl(rod, 0.065, 0.065, 0.05, C.chrome, 0.06, 0.44, 0, { seg: 10, rz: Math.PI / 2 })
      const tip = new THREE.Object3D(); tip.position.y = ROD_LEN; rod.add(tip)
      // 指で押しやすいように、見えない大きめの当たり（LaRa が立って見ている場所には、かからないように右へ寄せる）
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.9), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
      hit.position.set(0.15, 0.7, 0.1); hit.castShadow = false; fh.add(hit)
      this.finishHot(fh)
      // うき（赤と白。夜も見えるよう少し光らせる）・糸・水の輪・魚の影・はねる魚。置き竿のまとまりには入れない（タップで一緒にはねないように）
      const fl = new THREE.Group(); out.add(fl)
      const look = (id: string) => { const g = new THREE.Group(); fl.add(g); g.visible = id === 'plain'; this.floatLooks.set(id, g); return g }
      const plain = look('plain')
      flat(sph(plain, 0.1, C.tomato, 0, 0, 0, { seg: 10, emissive: C.tomato, ei: 0.35 }))
      flat(sph(plain, 0.078, C.white, 0, 0.064, 0, { seg: 10, emissive: 0xffffff, ei: 0.3 }))
      flat(cyl(plain, 0.012, 0.012, 0.16, C.tomato, 0, 0.2, 0, { seg: 5, emissive: C.tomato, ei: 0.35 }))
      // カタログで買えるうき（features/home/shells.ts）。どれも水面が足元。暗い海でも見えるよう、少し光らせる
      const glowY = { emissive: 0xf3d24e, ei: 0.4 }
      const hy = look('float-hyuganatsu')
      flat(sph(hy, 0.13, 0xf3d24e, 0, 0.03, 0, { seg: 12, ...glowY }))
      flat(cyl(hy, 0.01, 0.012, 0.07, C.woodDD, 0, 0.18, 0, { seg: 5 }))
      flat(sph(hy, 0.06, C.leaf, 0.05, 0.2, 0, { seg: 8, sy: 0.25, sz: 0.5, rz: 0.4 }))
      const dk = look('float-duck'); dk.rotation.y = 0.9
      flat(sph(dk, 0.13, 0xf3d24e, 0, 0.02, 0, { seg: 12, sy: 0.72, sz: 1.25, ...glowY }))
      flat(sph(dk, 0.078, 0xf3d24e, 0, 0.14, 0.1, { seg: 10, ...glowY }))
      flat(sph(dk, 0.035, 0xee8a3a, 0, 0.13, 0.19, { seg: 6, sy: 0.6, sz: 1.3, emissive: 0xee8a3a, ei: 0.35 }))
      flat(sph(dk, 0.05, 0xf3d24e, 0, 0.07, -0.16, { seg: 6, sy: 0.9, rx: -0.6, ...glowY }))
      for (const sx of [-1, 1]) flat(sph(dk, 0.014, C.ink, sx * 0.045, 0.165, 0.155, { seg: 5 }))
      // 星と三日月は、うすい板。カメラの方（右手前）へ向けて立てる
      const slab = (shape: THREE.Shape, color: number, ei: number) => {
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }); geo.translate(0, 0, -0.025)
        const m = new THREE.Mesh(geo, this.M(color, { emissive: color, ei })); m.castShadow = false; m.receiveShadow = false
        return m
      }
      const star = new THREE.Shape()
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.075 : 0.17; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) }
      star.closePath()
      const st = look('float-star'); st.rotation.y = 0.62
      st.add(slab(star, 0xf3d24e, 0.5)).position.y = 0.1
      const mo = look('float-moon'); mo.rotation.y = 0.62
      mo.add(slab(crescentShape(0.17), C.mustard, 0.5)).position.y = 0.11
      const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); line.frustumCulled = false; out.add(line)
      const rings = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.215, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }))
        m.rotation.x = -Math.PI / 2; m.position.set(FLOAT_AT[0], -0.038, FLOAT_AT[1]); m.visible = false; out.add(m)
        return { m, at: -9, big: false }
      })
      const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), new THREE.MeshBasicMaterial({ color: 0x0f2c3d, transparent: true, opacity: 0, depthWrite: false }))
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.044; shadow.visible = false; out.add(shadow)
      const jump = flat(this.place(out, new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.M(0xdfe8ee, { rough: 0.35, emissive: 0xdfe8ee, ei: 0.2 })), 0, 0, 0, { sx: 1.9, sy: 0.8, sz: 0.5 })); jump.visible = false
      this.fish = { rod, tip, line, float: fl, rings, shadow, jump, phase: 'rest', at: -9, nibbleAt: -9, size: 1, landed: true, orbit: 0 }
      this.stepFishing(0, 0)
    }

    // 浜辺に落ちているもの（場所はその日ごとに setTreasure で決まる。それまでは出さない）
    const tr = this.hot('treasure'), trBody = new THREE.Group()
    tr.add(trBody)
    sph(trBody, 0.21, 0xcfb482, 0, 0.0, 0, { seg: 8, sy: 0.42 })
    sph(trBody, 0.09, C.coral, 0.03, 0.08, 0.03, { seg: 8, sy: 0.85 })
    // 指で押しやすいように、見えない大きめの当たり（44px ぶん）
    const trHit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.0, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    trHit.position.y = 0.45; trHit.castShadow = false; tr.add(trHit)
    const gc = document.createElement('canvas'); gc.width = gc.height = 64
    const gx = gc.getContext('2d')
    if (gx) {
      const glow = gx.createRadialGradient(32, 32, 0, 32, 32, 30)
      // 砂の色の上でも見えるように、金色の光の輪と、ふちどりのある星
      glow.addColorStop(0, 'rgba(255,214,90,0.95)'); glow.addColorStop(0.45, 'rgba(255,196,60,0.45)'); glow.addColorStop(1, 'rgba(255,196,60,0)')
      gx.fillStyle = glow; gx.fillRect(0, 0, 64, 64)
      gx.fillStyle = '#fffdf2'; gx.strokeStyle = '#e39a1c'; gx.lineWidth = 2.5; gx.lineJoin = 'round'; gx.beginPath()
      for (const [x, y] of [[32, 3], [38, 26], [61, 32], [38, 38], [32, 61], [26, 38], [3, 32], [26, 26]]) gx.lineTo(x, y)
      gx.closePath(); gx.stroke(); gx.fill()
    }
    const glintTex = new THREE.CanvasTexture(gc); glintTex.colorSpace = THREE.SRGBColorSpace
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false }))
    glint.scale.setScalar(0.62); glint.position.y = 0.55; tr.add(glint)
    this.finishHot(tr); tr.visible = false; out.add(tr)
    this.treasure = { g: tr, body: trBody, glint, at: null, goneAt: -1 }

    // タップした場所の目印
    const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }))
    marker.rotation.x = -Math.PI / 2; marker.visible = false; out.add(marker); this.tapMarker = marker

    this.mergeStatic(S)
    this.buildShell(out)
  }

  /**
   * 外から見たお店: 正面の壁（ドア・窓・ひさし・ランプ）と右の壁、三角屋根（正面が妻。そこに看板）、外の郵便受け。
   * ふだんは外してあり（中が見える）、LaRa が外へ出ると壁が地面から立ち上がって、屋根がぽんと乗る（stepShell）。
   * 正面と右の壁は別々のまとまり（お店の中を裏から見るときは、この 2 枚が立って、奥と左の壁が下がる: stepWalls）。
   * だから内側にも、羽目板・幅木・窓を付けておく
   */
  private buildShell(out: THREE.Group) {
    const { box, cyl, sph } = { box: this.box.bind(this), cyl: this.cyl.bind(this), sph: this.sph.bind(this) }
    const H = ROOM.wallH, x0 = ROOM.x0, x1 = ROOM.x1 + 0.14, z0 = ROOM.z0, z1 = ROOM.z1 + 0.14
    const zf = z1 - 0.07, xw = x1 - 0.07, xr = (x0 + x1) / 2, hw = (x1 - x0) / 2, zc = (z0 + z1) / 2, dz = z1 - z0
    const sw = new THREE.Group(); out.add(sw); this.shellWalls = sw
    // WF: 正面の壁、WR: 右の壁（SF / SR はその中の動かない部品。最後にまとめる）
    const WF = new THREE.Group(), WR = new THREE.Group(); sw.add(WF, WR); this.wallG.front = WF; this.wallG.right = WR
    const SF = new THREE.Group(), SR = new THREE.Group(); WF.add(SF); WR.add(SR)
    // 部屋の内側の面（床の板は x −3.2〜4.4、z −2.6〜5.3 まで。その外の砂色のふちに壁が立つ）
    const xi = ROOM.x1, zi = ROOM.z1, fx1 = 4.4, fz1 = 5.3, wx0 = -3.34, wz0 = -2.74

    // ---------- 正面の壁（ドアのところは開けておく）と、右の壁 ----------
    const dl = DOOR_X - 0.55, dr = DOOR_X + 0.55
    box(SF, dl - x0, H, 0.14, C.wall, (x0 + dl) / 2, H / 2, zf)
    box(SF, x1 - dr, H, 0.14, C.wall, (dr + x1) / 2, H / 2, zf)
    box(SF, dr - dl, H - 1.95, 0.14, C.wall, DOOR_X, (H + 1.95) / 2, zf)
    box(SR, 0.14, H, dz, C.wall, xw, H / 2, zc)
    // 奥・左の壁（床の板の端まで）とのすき間をふさぐ
    box(SF, 0.14, H, zi - fz1, C.wall, wx0 + 0.07, H / 2, (fz1 + zi) / 2)
    box(SR, xi - fx1, H, 0.14, C.wall, (fx1 + xi) / 2, H / 2, wz0 + 0.07)
    for (let i = 0; i < 13; i++) {
      const y = 0.3 + i * 0.22
      box(SF, x1 - x0, 0.014, 0.014, C.plank, xr, y, z1 + 0.004).castShadow = false
      box(SR, 0.014, 0.014, dz, C.plank, x1 + 0.004, y, zc).castShadow = false
    }
    for (const [x, z] of [[x0 + 0.07, zf], [xw, zf]]) box(SF, 0.2, H, 0.2, C.whiteWood, x, H / 2, z)
    box(SR, 0.2, H, 0.2, C.whiteWood, xw, H / 2, z0 + 0.07)
    // 窓: 夜は明かりが灯る。正面の窓の下には花の箱
    for (const x of [-1.95, 0.5]) {
      this.place(SF, new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 0.04), this.outWindowMat), x, 1.55, z1 + 0.01, {})
      box(SF, 1.86, 0.08, 0.1, C.whiteWood, x, 2.2, z1 + 0.04); box(SF, 1.86, 0.08, 0.14, C.whiteWood, x, 0.9, z1 + 0.05)
      for (const dx of [-0.89, 0, 0.89]) box(SF, 0.07, 1.25, 0.08, C.whiteWood, x + dx, 1.55, z1 + 0.04)
      box(SF, 1.6, 0.18, 0.22, C.oakD, x, 0.76, z1 + 0.15)
      for (let k = 0; k < 6; k++) this.hibiscus(SF, x - 0.62 + k * 0.25, 0.92, z1 + 0.19, k % 2 ? C.hibiscus : C.hibiscusB, 0.07)
    }
    for (const [z, w] of [[-0.3, 2.2], [3.4, 1.7]]) {
      this.place(SR, new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, w), this.outWindowMat), x1 + 0.01, 1.55, z, {})
      box(SR, 0.1, 0.08, w + 0.16, C.whiteWood, x1 + 0.04, 2.2, z); box(SR, 0.14, 0.08, w + 0.16, C.whiteWood, x1 + 0.05, 0.9, z)
      for (const d of [-w / 2 - 0.04, 0, w / 2 + 0.04]) box(SR, 0.08, 1.25, 0.07, C.whiteWood, x1 + 0.04, 1.55, z + d)
    }
    // ドアの上のしましまのひさし・ドアの横のランプ（夕方・夜に灯る。光も足す）
    for (let i = 0; i < 6; i++) box(SF, 0.25, 0.04, 0.66, i % 2 ? C.white : C.coral, DOOR_X - 0.625 + i * 0.25, 2.18, z1 + 0.3, { rx: 0.42 })
    for (const sgn of [-1, 1]) {
      box(SF, 0.06, 0.06, 0.16, C.woodDD, DOOR_X + sgn * 0.8, 1.72, z1 + 0.06)
      this.place(SF, new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), this.festoonMat), DOOR_X + sgn * 0.8, 1.62, z1 + 0.16, {})
    }
    this.outLamp.position.set(DOOR_X, 1.7, z1 + 0.9); out.add(this.outLamp)
    // ドアの両脇の鉢植え・玄関マット
    for (const [i, [x, z]] of DOOR_POTS.entries()) { this.basket(SF, x, z, 0.2, 0.34); sph(SF, 0.27, i ? C.palm : C.monstera, x, 0.6, z, { seg: 8, sy: i ? 1.1 : 0.9 }) }
    box(SF, 1.0, 0.03, 0.55, C.jute, DOOR_X, 0.02, z1 + 0.42, { rough: 1 }).castShadow = false

    // ---------- 内側（お店の中を裏から見たときに見える面）: 床のふち・羽目板・幅木・窓 ----------
    // 床の板を壁の足元まで足す（砂色のふちと貝殻を覆う）
    box(SF, xi - (wx0 + 0.14), 0.066, zi - fz1, C.oak, (wx0 + 0.14 + xi) / 2, 0.033, (fz1 + zi) / 2).castShadow = false
    box(SR, xi - fx1, 0.066, fz1 - (wz0 + 0.14), C.oak, (fx1 + xi) / 2, 0.033, (wz0 + 0.14 + fz1) / 2).castShadow = false
    // 正面の壁は、ドアの左・右・上に分けて線を引く
    const spans: [number, number][] = [[wx0 + 0.14, dl - 0.1], [dr + 0.1, xi]]
    for (let i = 0; i < 13; i++) {
      const y = 0.32 + i * 0.22
      for (const [a, b] of y < 2.05 ? spans : [[wx0 + 0.14, xi] as [number, number]]) box(SF, b - a, 0.012, 0.012, C.plank, (a + b) / 2, y, zi - 0.002).castShadow = false
      box(SR, 0.012, 0.012, zi - (wz0 + 0.14), C.plank, xi - 0.002, y, (wz0 + 0.14 + zi) / 2).castShadow = false
    }
    for (const [a, b] of spans) box(SF, b - a, 0.14, 0.05, C.oakD, (a + b) / 2, 0.136, zi - 0.02)
    box(SR, 0.05, 0.14, zi - (wz0 + 0.14), C.oakD, xi - 0.02, 0.136, (wz0 + 0.14 + zi) / 2)
    // 窓（外の窓と同じ場所）: 白い枠と、空の色のガラス（昼は空、夜は暗い外: setMode）
    for (const x of [-1.95, 0.5]) {
      this.place(SF, new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 0.03), this.inWindowMat), x, 1.55, zi - 0.005, {}).castShadow = false
      box(SF, 1.86, 0.08, 0.08, C.whiteWood, x, 2.2, zi - 0.03); box(SF, 1.92, 0.05, 0.18, C.oak, x, 0.9, zi - 0.08)
      for (const dx of [-0.89, 0, 0.89]) box(SF, 0.07, 1.25, 0.06, C.whiteWood, x + dx, 1.55, zi - 0.03)
    }
    for (const [z, w] of [[-0.3, 2.2], [3.4, 1.7]]) {
      this.place(SR, new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.25, w), this.inWindowMat), xi - 0.005, 1.55, z, {}).castShadow = false
      box(SR, 0.08, 0.08, w + 0.16, C.whiteWood, xi - 0.03, 2.2, z); box(SR, 0.18, 0.05, w + 0.22, C.oak, xi - 0.08, 0.9, z)
      for (const d of [-w / 2 - 0.04, 0, w / 2 + 0.04]) box(SR, 0.06, 1.25, 0.07, C.whiteWood, xi - 0.03, 1.55, z + d)
    }

    // ドア（タップすると LaRa がお店に戻る）: 濃い木の扉・丸窓・取っ手。拡大・はねるのは扉の足元を中心に
    const door = this.hot('door'); door.position.set(DOOR_X, 0, zf)
    box(door, 1.0, 1.9, 0.08, C.woodDD, 0, 0.97, 0.02)
    box(door, 1.18, 0.09, 0.2, C.whiteWood, 0, 1.97, 0.03)
    for (const sgn of [-1, 1]) box(door, 0.09, 1.95, 0.2, C.whiteWood, sgn * 0.545, 0.975, 0.03)
    this.place(door, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16), this.outWindowMat), 0, 1.42, 0.07, { rx: Math.PI / 2 })
    sph(door, 0.045, C.mustard, 0.34, 0.95, 0.09, { seg: 8 })
    // 内側の丸窓と取っ手
    this.place(door, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 16), this.inWindowMat), 0, 1.42, -0.03, { rx: Math.PI / 2 })
    sph(door, 0.045, C.mustard, 0.34, 0.95, -0.05, { seg: 8 })
    this.finishHot(door)
    // 外の郵便受け（タップでトレイ）: 壁とは別に、お店が閉じている間だけ出す
    const yard = new THREE.Group(); out.add(yard); this.shellYard = yard
    const mailbox = this.hot('inbox'); mailbox.position.set(MAILBOX[0], 0, MAILBOX[1])
    cyl(mailbox, 0.04, 0.04, 0.9, C.woodDD, 0, 0.45, 0, { seg: 8 })
    box(mailbox, 0.42, 0.3, 0.3, C.mint, 0, 1.0, 0); cyl(mailbox, 0.15, 0.15, 0.42, C.mint, 0, 1.15, 0, { rz: Math.PI / 2, seg: 14 })
    box(mailbox, 0.05, 0.16, 0.02, C.coral, 0.23, 1.12, 0.06)
    this.outBadgeAnchor.position.set(0, 1.55, 0); mailbox.add(this.outBadgeAnchor)
    this.finishHot(mailbox)
    this.mergeStatic(SF); this.mergeStatic(SR)
    this.mergeStatic(door); this.mergeStatic(mailbox, (o) => o === this.outBadgeAnchor)
    WF.add(door); yard.add(mailbox)

    // ---------- 屋根: 正面から裏へ棟が走る三角屋根（ミント色）。棟の先に三日月の風見、右の面に煙突 ----------
    const sr = new THREE.Group(); sr.position.set(xr, H, zc); out.add(sr); this.shellRoof = sr
    const rh = 2.0
    const over = 0.5, ang = Math.atan2(rh, hw), run = hw + over, len = run / Math.cos(ang), depth = dz + 2 * over
    for (const sgn of [1, -1]) {
      const cxs = sgn * run / 2, cys = rh - (run / 2) * Math.tan(ang) + 0.06
      box(sr, len, 0.12, depth, sgn > 0 ? C.roof : C.roofD, cxs, cys, 0, { rz: -sgn * ang })
      // 瓦の線（棟に平行に）と、正面・裏のふちの白い板
      for (let k = 1; k < 6; k++) { const u = (k / 6) * run; box(sr, 0.03, 0.02, depth, C.roofD, sgn * u, rh - u * Math.tan(ang) + 0.13, 0, { rz: -sgn * ang }).castShadow = false }
      for (const e of [1, -1]) box(sr, len + 0.06, 0.2, 0.09, C.whiteWood, cxs, cys - 0.04, e * depth / 2, { rz: -sgn * ang })
    }
    cyl(sr, 0.09, 0.09, depth + 0.1, C.roofD, 0, rh + 0.1, 0, { rx: Math.PI / 2, seg: 10 })
    // 煙突（右の面の奥）
    box(sr, 0.55, 1.3, 0.55, C.whiteWood, hw * 0.55, rh * 0.45 + 0.5, -dz * 0.26); box(sr, 0.66, 0.14, 0.66, C.coral, hw * 0.55, rh * 0.45 + 1.2, -dz * 0.26)
    // 三日月の風見（棟の正面の先）
    cyl(sr, 0.02, 0.02, 0.7, C.woodDD, 0, rh + 0.5, dz / 2 - 0.3, { seg: 6 })
    this.place(sr, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 20, Math.PI * 1.25), this.M(C.mustard, { metal: 0.2, rough: 0.5 })), 0, rh + 1.02, dz / 2 - 0.3, { rz: Math.PI * 0.6 })
    // 妻（屋根の下の三角の壁）: 正面と裏。屋根と一緒に乗せる（お店の中を見ているときは、屋根と一緒に外れている）。
    // top の中は、お店と同じ座標で置ける
    const top = new THREE.Group(); top.position.set(-xr, -H, -zc); sr.add(top)
    const tri = new THREE.Shape(); tri.moveTo(x0, H); tri.lineTo(x1, H); tri.lineTo(xr, H + rh); tri.closePath()
    for (const z of [zf, z0 + 0.07]) { const gm = new THREE.Mesh(new THREE.ShapeGeometry(tri), this.M(C.wall, { double: true })); gm.position.z = z; gm.castShadow = true; gm.receiveShadow = true; top.add(gm) }
    for (let i = 1; i < 8; i++) {
      const y = H + i * 0.22, w = (x1 - x0) * (1 - (y - H) / rh)
      box(top, w, 0.014, 0.014, C.plank, xr, y, zf + 0.01).castShadow = false
      box(top, w, 0.014, 0.014, C.plank, xr, y, z0 + 0.06).castShadow = false
    }
    // 看板（お店の中の看板と同じ絵）を、正面の妻に
    if (this.signTex) {
      const frame = this.M(C.whiteWood), face = new THREE.MeshStandardMaterial({ map: this.signTex, roughness: 0.85 })
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.84, 0.07), [frame, frame, frame, frame, face, frame])
      sign.position.set(xr, H + 0.62, zf + 0.06); sign.castShadow = true; top.add(sign)
    }
    this.mergeStatic(sr)
    this.applyShell()
  }

  /** ハイビスカスの花（5 枚の花びら + 黄色いしべ） */
  private hibiscus(p: THREE.Object3D, x: number, y: number, z: number, color: number, r: number) {
    const f = new THREE.Group(); p.add(f); f.position.set(x, y, z)
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const pe = this.sph(f, r * 0.55, color, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0, { seg: 6, sz: 0.3 }); pe.rotation.z = a }
    this.cyl(f, r * 0.08, r * 0.08, r * 0.8, C.mustard, 0, 0, r * 0.3, { rx: Math.PI / 2, seg: 4 })
  }
  /** ラタン（籐）のバスケット鉢 */
  private basket(p: THREE.Object3D, x: number, z: number, r: number, h: number) {
    this.cyl(p, r, r * 0.82, h, C.rattan, x, h / 2, z, { seg: 18, rough: 1 })
    for (let i = 1; i < 4; i++) this.place(p, new THREE.Mesh(new THREE.TorusGeometry(r * (0.84 + 0.05 * i), 0.01, 4, 24), this.M(C.rattanD)), x, (h / 4) * i, z, { rx: Math.PI / 2 })
    this.cyl(p, r * 0.95, r * 0.95, 0.03, C.woodDD, x, h - 0.01, z, { seg: 18 })
  }
  /** ラタンのスツール */
  private rattanStool(p: THREE.Object3D, x: number, z: number) {
    this.cyl(p, 0.18, 0.2, 0.46, C.rattan, x, 0.23, z, { seg: 16, rough: 1 })
    for (let i = 0; i < 4; i++) this.place(p, new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.01, 4, 20), this.M(C.rattanD)), x, 0.08 + i * 0.11, z, { rx: Math.PI / 2 })
    this.cyl(p, 0.2, 0.2, 0.05, C.cushionB, x, 0.485, z, { seg: 16, rough: 1 })
  }
  /** 垂れ下がるポトス（ハート形の小さな葉が茎に沿って並ぶ） */
  private vine(p: THREE.Object3D, from: THREE.Vector3, via: THREE.Vector3[]) {
    const curve = new THREE.CatmullRomCurve3([from, ...via])
    this.place(p, new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.006, 4, false), this.M(C.leafD)), 0, 0, 0, {}).castShadow = false
    const n = 12
    for (let i = 1; i <= n; i++) {
      const q = curve.getPoint(i / n)
      const l = this.sph(p, 0.045, i % 3 ? C.pothos : C.leaf, q.x + (i % 2 ? 0.03 : -0.03), q.y, q.z + (i % 2 ? -0.02 : 0.03), { seg: 6, sx: 1, sy: 0.9, sz: 0.3 })
      l.rotation.y = i * 1.3; l.castShadow = false
    }
  }
  /** アレカヤシ: 鉢から弓なりに伸びる葉軸に、細い小葉が左右に並ぶ */
  private palm(p: THREE.Object3D, base: THREE.Vector3, fronds: number, height: number, rand: () => number) {
    const mat = this.M(C.palm), matD = this.M(C.leafD)
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * Math.PI * 2 + rand() * 0.3
      const reach = 0.45 + rand() * 0.3, h = height * (0.65 + rand() * 0.35)
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const tip = base.clone().addScaledVector(dir, reach).add(new THREE.Vector3(0, h * 0.8, 0))
      const mid = base.clone().addScaledVector(dir, reach * 0.35).add(new THREE.Vector3(0, h, 0))
      const curve = new THREE.QuadraticBezierCurve3(base.clone(), mid, tip)
      this.place(p, new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.012, 4, false), matD), 0, 0, 0, {})
      for (let i = 3; i <= 10; i++) {
        const t = i / 11, q = curve.getPoint(t), tan = curve.getTangent(t)
        const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize()
        for (const s of [-1, 1]) {
          const len = 0.22 * (1 - t * 0.5)
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), mat)
          leaf.scale.set(0.02, 0.006, len / 2)
          leaf.position.copy(q).addScaledVector(side, s * len * 0.45).add(new THREE.Vector3(0, -len * 0.25, 0))
          leaf.lookAt(q.clone().addScaledVector(side, s * len).add(new THREE.Vector3(0, -len * 0.6, 0)))
          leaf.castShadow = true; p.add(leaf)
        }
      }
    }
  }
  /** バナナの葉: 長い楕円の葉が茎の先から外へ垂れる */
  private bananaLeaf(p: THREE.Object3D, base: THREE.Vector3, a: number, h: number, len: number) {
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    const top = base.clone().addScaledVector(dir, 0.08).add(new THREE.Vector3(0, h, 0))
    this.place(p, new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(base.clone(), top), 2, 0.018, 5, false), this.M(C.leafD)), 0, 0, 0, {})
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), this.M(C.banana, { double: true }))
    leaf.scale.set(len * 0.2, 0.012, len / 2)
    leaf.position.copy(top).addScaledVector(dir, len * 0.42).add(new THREE.Vector3(0, -len * 0.12, 0))
    leaf.lookAt(top.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, -len * 0.35, 0)))
    leaf.castShadow = true; p.add(leaf)
  }
  /** モンステラの葉（切れ込みのあるハート形）。全部の葉で使い回す */
  private monsteraLeafGeo(): THREE.BufferGeometry {
    const s = new THREE.Shape()
    s.moveTo(0, -0.02)
    s.bezierCurveTo(0.12, -0.02, 0.24, 0.08, 0.23, 0.22)
    s.bezierCurveTo(0.22, 0.34, 0.1, 0.42, 0, 0.44)
    s.bezierCurveTo(-0.1, 0.42, -0.22, 0.34, -0.23, 0.22)
    s.bezierCurveTo(-0.24, 0.08, -0.12, -0.02, 0, -0.02)
    for (const sd of [-1, 1]) for (const [y, l] of [[0.12, 0.09], [0.24, 0.1], [0.34, 0.07]] as [number, number][]) {
      const h = new THREE.Path(); const x0 = sd * 0.07, x1 = sd * (0.07 + l)
      h.moveTo(x0, y); h.lineTo(x1, y + 0.03); h.lineTo(x1, y + 0.05); h.lineTo(x0, y + 0.018); h.lineTo(x0, y)
      s.holes.push(h)
    }
    const g = new THREE.ShapeGeometry(s, 6)
    return g
  }

  private buildSign(back: THREE.Group, left: THREE.Group) {
    const { wordmark, poster } = this.opts.assets ?? {}
    // 壁の看板: クリーム色の板 + ロゴのワードマーク（無ければ文字を描く）
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 160
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace
    this.signTex = tex
    const draw = () => {
      const g = canvas.getContext('2d')!
      g.fillStyle = '#FBF7F0'; g.fillRect(0, 0, 512, 160)
      g.strokeStyle = '#6FB7B0'; g.lineWidth = 6; g.strokeRect(14, 14, 484, 132)
      g.fillStyle = '#3B2A20'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.font = '800 92px "Shippori Mincho B1", "Hiragino Mincho ProN", serif'; g.fillText('LaRa', 256, 84)
      tex.needsUpdate = true; this.invalidate()
    }
    const frame = this.M(C.whiteWood)
    const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.06), [frame, frame, frame, frame, face, frame])
    sign.position.set(1.3, 2.72, -2.57); sign.castShadow = true; back.add(sign)
    draw()
    if (wordmark) {
      this.texLoader.load(wordmark, (wm) => {
        if (this.disposed) return
        wm.colorSpace = THREE.SRGBColorSpace
        const g = canvas.getContext('2d')!
        g.fillStyle = '#FBF7F0'; g.fillRect(0, 0, 512, 160)
        g.strokeStyle = '#6FB7B0'; g.lineWidth = 6; g.strokeRect(14, 14, 484, 132)
        const img = wm.image as HTMLImageElement
        const scale = Math.min(400 / img.width, 110 / img.height)
        g.drawImage(img, 256 - (img.width * scale) / 2, 80 - (img.height * scale) / 2, img.width * scale, img.height * scale)
        tex.needsUpdate = true; this.invalidate()
      })
    } else if (document.fonts?.load) document.fonts.load('800 92px "Shippori Mincho B1"').then(() => { if (!this.disposed) draw() }).catch(() => {})

    // 左の壁のポスター: ロゴ全体
    if (poster) {
      this.texLoader.load(poster, (pt) => {
        if (this.disposed) return
        pt.colorSpace = THREE.SRGBColorSpace
        const img = pt.image as { width: number; height: number }
        const ph = 1.3, pw = ph * (img.width / img.height)
        const fr = this.box(left, 0.04, ph + 0.1, pw + 0.1, C.oak, -3.18, 1.85, 0.55)
        fr.castShadow = false
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9 }))
        plane.position.set(-3.155, 1.85, 0.55); plane.rotation.y = Math.PI / 2; plane.receiveShadow = true
        left.add(plane)
        this.invalidate()
      })
    }
  }

  private buildLights() {
    this.scene.add(this.hemi)
    // 夜空を見る間の明かり（はじめから置いておく: あとから足すと、描き方を作り直して一瞬止まるので）
    this.scene.add(this.skyFill)
    this.sun.position.set(4, 7, 3); this.sun.castShadow = true
    // 影を描く範囲は、お店とそのまわりの庭・浜辺まで（カメラの見ているあたりを中心に動かす: placeSun）
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 42
    const sc = this.sun.shadow.camera; sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11
    this.sun.shadow.bias = -0.001; this.sun.shadow.normalBias = 0.03
    this.scene.add(this.sun); this.scene.add(this.sun.target)
    const fill = new THREE.DirectionalLight(0xfff1dc, 0.35); fill.position.set(-5, 3, 5); this.scene.add(fill)
    this.scene.add(this.lookFill)
  }

  // ---------- resident (LaRa) ----------
  /**
   * 優先される行動: 夜 11 時〜朝 6 時は寝る、新しい未読が届いたら郵便受けへ（知らせたら、あとはふつうに暮らす）。
   * 記録がまだで心配なときも動き回る（顔は心配顔、カウンターと黒板に寄りやすい）
   */
  private forcedActivity(): ResidentActivity | null {
    if (lifePart(this.hourNow()) === 'sleep') return 'sleep'
    if (this.counts.inbox > Math.max(this.mailSeen, this.mailHeld)) return 'mailbox'
    return null
  }
  /** 気ままに動かないときの居場所（朝はコーヒーマシン、それ以外はカウンター） */
  private baseActivity(): ResidentActivity { return lifePart(this.hourNow()) === 'morning' ? 'machine' : 'counter' }
  private updateResidentState(force = false) {
    if (!this.resident) return
    if ((this.hideOn || this.sweetsOn || this.latteOn) && !force) { this.nextScheduleCheck = this.lastT + 2; return }   // かくれんぼ・おかしづくり・お絵かきラテの間は、寝る時間も郵便も、終わってから
    const want = this.forcedActivity(), s = this.residentState
    // なでられている間は、郵便も寝る時間も、少しあとで
    if (!force && (this.pet || this.lastT < this.pettedUntil)) { this.nextScheduleCheck = Math.min(this.nextScheduleCheck, this.lastT + 2); return }
    // かけよってくる途中・着いて手をふっている間に件数が届いたら（開いてすぐは、まだ数えていないことがある）、郵便はあいさつのあとで
    if (!force && want === 'mailbox' && (this.welcoming || this.lastT < this.wavingUntil)) { this.mailHeld = this.counts.inbox; return }
    // ボールで遊ぶ約束をしたら、郵便は遊んだあとで（さそった直後に件数が届くと、一度もけらないまま行ってしまう）
    if (!force && want === 'mailbox' && s === 'ballCatch' && this.ballMove?.play) { this.mailHeld = this.counts.inbox; return }
    // 浜辺に落ちているものを頼まれて拾いに行く途中は、先にそれを済ませる（郵便や寝る時間は、拾ってから）
    if (!force && this.findGoing && (this.area === 'outside' || s === 'outside')) return
    // 外にいる間: 寝る時間や新しい郵便が来たら、お店へ帰る（中に戻ってから、そっちへ行く）。
    // いっしょに釣り・夜空を見ている間は、郵便はあとで（終わってから帰る）
    if (!force && this.area === 'outside') { if (want && !this.out.home && !(want === 'mailbox' && (this.fishOn || this.skyWatch || this.closeUp))) this.goInside(); return }
    if (force) { this.goTo(want ?? this.baseActivity(), true); return }
    // 郵便受けの前にいるうちにまた届いたら、その場で知らせる
    if (want === 'mailbox' && s === 'mailbox' && this.arrivedAt >= 0) { this.mailSeen = this.counts.inbox; this.showEmote('!'); this.holdResident(8); return }
    // 釣り・夜空を見に、外へ出かけるところ（ドアへ歩いている）なら、郵便はあとで
    if (want === 'mailbox' && s === 'outside' && (this.fishOn || this.skyWatch || this.closeUp)) return
    if (want && want !== s) this.goTo(want)
    else if (!want && s === 'sleep') this.goTo(this.baseActivity())
    else if (!want && this.opts.reducedMotion && s !== this.baseActivity()) this.goTo(this.baseActivity())
  }
  /** 行動を始める: 通り道の最短経路で場所へ向かう（teleport なら瞬間移動。keepProp なら持っている小物を持ったまま歩く） */
  private goTo(act: ResidentActivity, teleport = false, keepProp = false) {
    if (!this.resident) return
    if (this.area !== 'inside') this.showInside()   // お店の中の行動は、中にいるときだけ
    // 模様替えで置いた家具を使う行動は、その家具の置き場所の前へ（座る家具は、そこから家具の上へ）
    const fs = this.furnAt.get(act as FurnActivity) ?? null, use = fs ? FURN_USE[this.roomLook.spots[fs.id]] : undefined
    this.furnUse = fs && use ? { slot: fs, look: !!use.look, seat: use.seat } : null
    const seat = this.furnUse?.seat === undefined ? null : new THREE.Vector3(fs!.at[0], this.furnUse.seat, fs!.at[1])
    const target = act === 'wander' ? this.wanderNode() : fs ? fs.node : SPOTS[act].node
    this.targetNode = target
    this.residentState = act; this.arrivedAt = -1; this.gesture = null; this.react = null; this.pauseUntil = 0; this.nextSwitch = 0; this.welcoming = false
    this.skip = !teleport && !this.opts.reducedMotion && Math.random() < 0.15
    if (!keepProp) this.setResidentProp('none')
    const p = this.resident.position
    if (teleport) {
      this.residentAt = target; p.fromArray(NODES[target]); this.residentNodes = [target]
      if (seat) p.copy(seat)
    } else {
      // 歩いている途中なら、さっき通った点と向かっている点のうち近道になる方から
      const cands = [this.residentAt, this.residentNodes[0]].filter((n, i, a) => !!n && a.indexOf(n) === i)
      let best: string[] = [target], bestLen = Infinity
      for (const c of cands) {
        const path = shortestPath(c, target)
        const len = this.tmp.fromArray(NODES[c]).distanceTo(p) + pathLength(path)
        if (len < bestLen) { bestLen = len; best = path }
      }
      this.residentNodes = best
      if (this.residentNodes.length > 1 && this.tmp.fromArray(NODES[this.residentNodes[0]]).distanceTo(p) < 0.03) this.residentNodes.shift()
    }
    this.residentPath = this.residentNodes.map((n) => new THREE.Vector3(...NODES[n]))
    if (seat) { if (teleport) this.residentPath = [seat]; else { this.residentPath.push(seat); this.residentNodes.push(target) } }
    this.residentTarget.copy(this.residentPath[0])
    this.invalidate()
  }
  /** ふらふら散歩の行き先: 今いる点以外から気まぐれに */
  private wanderNode() {
    const to = this.wanderTo
    if (to) { this.wanderTo = null; return to }
    const opts = WANDER.filter((n) => n !== this.residentAt)
    return opts[Math.floor(Math.random() * opts.length)]
  }
  /** 出来事を知らせて、ひとこと言わせる */
  private emitSay(e: ResidentEvent) { this.opts.onSay?.(e) }
  /** 場所に着いたとき: 小物を持ち、気持ちマークを出し、次の行動・次の小さな仕草までの時間を決める */
  private arrive(t: number) {
    this.arrivedAt = t; this.phase2 = false
    const spot = SPOTS[this.residentState]
    if (this.residentState === 'mailbox') this.mailSeen = Math.max(this.mailSeen, this.counts.inbox)
    this.setResidentProp(spot.prop ?? 'none')
    if (this.welcoming) { this.welcoming = false; this.wavingUntil = t + 2.6; this.react = { pose: 'stand', waving: true, until: this.wavingUntil }; this.showEmote('♪') }
    // 夜の窓辺では月と星を眺めて ☆
    const emote = this.residentState === 'window' && (this.mode === 'night' || lifePart(this.hourNow()) === 'late') ? '☆' : spot.emote
    if (emote) this.showEmote(emote)
    const [a, b] = spot.stay ?? [12, 25]
    this.nextSwitch = Math.max(this.nextSwitch, t + a + Math.random() * (b - a))   // しゃべっている途中に着いたら、その分も待つ
    this.nextGesture = t + 4 + Math.random() * 4
    this.nextTurn = t + 20 + Math.random() * 20
  }
  /** 次の行動を 1 日の区分ごとの選ばれやすさで選ぶ（今と同じ行動は選ばない）。未読があれば郵便受け、心配なときはカウンターと黒板に寄りやすい */
  private pickNext() {
    this.mailHeld = 0
    const w = new Map(PLAN[lifePart(this.hourNow())])
    const add = (a: ResidentActivity, n: number) => w.set(a, (w.get(a) ?? 0) + n)
    if (this.counts.inbox > 0) add('mailbox', 2)
    if (this.residentMood === 'worried') { add('counter', 3); add('chalkboard', 2) }
    if (this.counts.inbox > 0) w.delete('peek')   // 何か届いているときは「からっぽ」をのぞかない
    // 模様替えで置いた家具を使う: 望遠鏡は暗くなってから、ストーブは火が入っているとき、水やりは昼まで
    const life = lifePart(this.hourNow()), dark = this.mode === 'evening' || this.mode === 'night' || life === 'late'
    const furn: Record<FurnActivity, number> = { tend: life === 'morning' || life === 'day' ? 1 : 0, cushion: 2, plush: 1, record: life === 'late' ? 1 : 2, aquarium: 2, stove: this.stoveLit() ? 2 : 0, telescope: dark ? 3 : 0 }
    if (life !== 'sleep') for (const a of this.furnAt.keys()) if (furn[a]) add(a, furn[a])
    // 雨・雪の日: 窓の外をよく眺める。外へは小雨のときだけ、たまに（傘をさして）。本降りの日は出かけない
    if (this.wx.fall > 0) {
      add('window', 2)
      const n = w.get('outside')
      if (n) { if (this.wx.sky === 'rain' && this.wx.fall >= 0.6) w.delete('outside'); else w.set('outside', n * 0.4) }
    }
    w.delete(this.residentState)
    const plan = [...w]
    if (!plan.length) return
    let r = Math.random() * plan.reduce((sum, [, n]) => sum + n, 0)
    for (const [a, n] of plan) { r -= n; if (r <= 0) { this.goTo(a); return } }
    this.goTo(plan[plan.length - 1][0])
  }
  /**
   * 着いてから 4〜8 秒ごとの小さな仕草: 場所ごとの候補から 1 つ。夜ふかしの遅い時間ほどあくび、昼下がりと夜はカウンターで立ったまま寝落ち、
   * ときどきくしゃみ。踊っているときはくるっと回る。候補が無い場所ではときどき鼻歌 ♪
   */
  private idleGesture(t: number, spot: Spot) {
    this.nextGesture = t + 4 + Math.random() * 4
    // おかしづくりの間は、あくびや居ねむりをしない（たのしみに待っている）
    if (this.sweetsOn || this.latteOn) { const hop = Math.random() < 0.4; this.gesture = { pose: hop ? 'hop' : 'lookaround', until: t + 1.8 }; if (hop) this.showEmote('♪'); return }
    if (this.residentState === 'dance' || this.residentState === 'record') { this.figure?.spin(); this.showEmote('♪'); return }
    if (spot.sleeping) return
    const h = this.hourNow(), life = lifePart(h)
    const standing = !spot.pose || ['gaze', 'daze', 'lookaround', 'water', 'sweep', 'wipe'].includes(spot.pose)
    const seated = !!spot.pose && SEATED_POSES.includes(spot.pose)
    const sleepy = life === 'late' && Math.random() < (h - 21) / 4   // 9 時過ぎから、11 時に近いほどあくび
    const pool = spot.gestures ?? []
    if (sleepy) {
      // 座っているときは姿勢はそのままで「…」だけ（立ち姿のあくびを重ねると、座面に足が埋まる）
      if (!seated) this.gesture = { pose: 'yawn', until: t + 2.4 }
      this.showEmote('…'); if (Math.random() < 0.3) this.emitSay('yawn'); return
    }
    if (this.residentState === 'counter' && ((h >= 13 && h < 16) || life === 'late') && Math.random() < 0.2) { this.gesture = { pose: 'doze', until: t + 4 }; return }
    if (standing && Math.random() < 0.05) { this.gesture = { pose: 'sneeze', until: t + 1.2 }; this.showEmote('!'); this.emitSay('sneeze'); return }
    if (pool.length && Math.random() < 0.8) {
      const g = pool[Math.floor(Math.random() * pool.length)]
      this.gesture = { pose: g, until: t + 2.4 }
      if (g === 'hop') this.showEmote('♪')
    } else if (!spot.sleeping && Math.random() < 0.35) this.showEmote('♪')
  }
  /** タップされたとき: くるっと回る / ぴょんと跳ねて ♪ / 手を振る / ♡。座っているときは気持ちマークだけ。寝ているときは起き上がって目をこする */
  private reactTap() {
    if (this.listening) { this.residentReply('happy'); return }
    const t = this.lastT, spot = SPOTS[this.residentState], walking = this.arrivedAt < 0
    if (!walking && spot.sleeping) { this.react = { pose: 'wake', until: t + 4 }; this.showEmote('…'); this.holdResident(6); return }
    // 立ったまま寝落ちしかけていたら、タップではっと起きる（あとで勝手に起きる分はなし）
    if (this.gesture?.pose === 'doze') { this.gesture = null; this.react = { pose: 'hop', until: t + 1 }; this.showEmote('!'); return }
    this.gesture = null
    // 座っている・寝ころんでいるときは、その姿勢のまま気持ちマークだけ
    const pose = this.area === 'outside' ? this.out.spot?.pose : spot.pose
    if (!walking && pose && SEATED_POSES.includes(pose)) { this.showEmote(pose === 'lie' ? '♪' : '♡'); return }
    const r = Math.random()
    if (walking || r < 0.4) this.figure?.spin()
    else if (r < 0.65) { this.react = { pose: 'hop', until: t + 1.4 }; this.showEmote('♪') }
    else if (r < 0.82) { this.react = { pose: 'stand', waving: true, until: t + 1.8 }; this.showEmote('!') }
    else { this.react = { pose: 'stand', until: t + 1.6 }; this.showEmote('♡') }
  }
  private buildEmote() {
    this.emoteCanvas.width = this.emoteCanvas.height = 128
    this.emoteTex.colorSpace = THREE.SRGBColorSpace
    const m = new THREE.SpriteMaterial({ map: this.emoteTex, transparent: true, depthTest: false, opacity: 0 })
    this.emote = new THREE.Sprite(m); this.emote.scale.setScalar(0.36); this.emote.renderOrder = 10; this.emote.visible = false
    this.scene.add(this.emote)
  }
  private showEmote(ch: string) {
    const g = this.emoteCanvas.getContext('2d')
    if (!g || !this.emote) return
    g.clearRect(0, 0, 128, 128)
    g.fillStyle = '#fffdf8'; g.strokeStyle = '#3b2a20'; g.lineWidth = 5; g.lineJoin = 'round'
    g.beginPath(); g.arc(64, 56, 42, 0.35 * Math.PI, 0.65 * Math.PI, true); g.lineTo(58, 118); g.closePath(); g.fill(); g.stroke()
    const col: Record<string, string> = { '♪': '#e8744f', '♡': '#e0607e', '!': '#d99a2b', z: '#4fa3b8', '☆': '#e9b04f', '…': '#7c6e62' }
    g.fillStyle = col[ch] ?? '#3b2a20'
    g.font = `bold ${ch === 'z' ? 40 : 58}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(ch === 'z' ? 'Zz' : ch, 64, 58)
    this.emoteTex.needsUpdate = true
    this.emoteT = 0; this.emote.visible = true
    this.opts.onSound?.({ kind: 'emote', ch })
  }
  private updateEmote(dt: number) {
    if (!this.emote || !this.figure) return
    if (this.emoteT > 2.2) { this.emote.visible = false; return }
    this.emoteT += dt
    this.figure.headTop(this.emote.position)
    this.emote.position.y += 0.2 + this.emoteT * 0.08
    const k = this.emoteT
    ;(this.emote.material as THREE.SpriteMaterial).opacity = Math.min(1, k * 5) * Math.max(0, Math.min(1, (2.2 - k) * 3))
  }

  // ---------- camera ----------
  /**
   * 画面に合わせる: 縦横比ごとに画角・見下ろし角・注視点を決めたあと、部屋全体（床・壁・家具）が
   * 上の見出しと下の案内カードの帯を避けて画面いっぱいに収まるよう、カメラの距離と注視点を数回くり返して合わせる
   */
  private fit() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1
    const aspect = w / h
    this.camera.aspect = aspect
    const base = aspect < 0.8 ? 0.36 : 0.62
    if (base !== this.yawBase) { this.yaw += base - this.yawBase; this.faceYaw += base - this.yawBase; this.yawBase = base }
    // 合わせるのは「いつもの向き」で（指で回していても、距離と注視点は変わらない）。終わったら今の向きへ戻す
    const yawNow = this.yaw
    this.yaw = base
    const portrait = aspect < 0.8
    // 縦長はもう少し上から見下ろして、床の奥行きを画面の縦に広げる
    if (portrait) { this.radius = 17.8; this.camera.fov = 38; this.pitch = 1.0; this.target.set(0.22, 0.45, 0.2) }
    else if (aspect < 1.2) { this.radius = 13.5; this.camera.fov = 34; this.pitch = 1.02; this.target.set(0.1, 0.9, -0.3) }
    else { this.radius = 12; this.camera.fov = 32; this.pitch = 1.02; this.target.set(0.1, 1.0, -0.3) }
    this.fovBase = this.camera.fov
    this.camera.updateProjectionMatrix()
    {
      // 見出し（上）と案内カード（下）が重なる帯（px）を避けた、使える範囲（NDC）。
      // 部屋は横に広いので、縦長の画面では床の手前の角が左右に少しはみ出すところまで寄る（xLim > 1）
      const top = portrait ? 70 : 50, bottom = portrait ? 155 : 90
      const yMax = 1 - (2 * top) / h - 0.03, yMin = -1 + (2 * bottom) / h + 0.03, xLim = portrait ? 1.3 : 0.98
      const b = this.roomBox, p = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3()
      const tanF = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)
      for (let k = 0; k < 5; k++) {
        this.updateCamera(); this.camera.updateMatrixWorld()
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
        for (let i = 0; i < 8; i++) {
          p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(this.camera)
          minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
        }
        // 距離: はみ出している割合だけ遠ざける（余っていれば近づける）
        this.radius = THREE.MathUtils.clamp(this.radius * Math.max((maxX - minX) / (2 * xLim), (maxY - minY) / (yMax - yMin)), 6, 40)
        // 中心: 部屋の中心が使える範囲の中心に来るよう、注視点をカメラの右・上の向きにずらす
        right.setFromMatrixColumn(this.camera.matrixWorld, 0); up.setFromMatrixColumn(this.camera.matrixWorld, 1)
        this.target.addScaledVector(right, ((maxX + minX) / 2) * this.radius * tanF * aspect).addScaledVector(up, ((maxY + minY) / 2 - (yMax + yMin) / 2) * this.radius * tanF)
      }
    }
    // 描く細かさ: ふつうは画面のまま。CPU で描いている環境だけ、画素の数を抑える（renderBudget.ts）
    this.renderer.setPixelRatio(renderPixelRatio(window.devicePixelRatio || 1, w, h, this.softwareGl && !this.sharp))
    this.renderer.setSize(w, h, false)
    // ここで決めたのは「お店の中を見るカメラ」。外にいる間・家具へ寄っている間は、そちらの位置へすぐ合わせる
    this.roomCam.target.copy(this.target); this.roomCam.radius = this.radius; this.roomCam.pitch = this.pitch
    this.yaw = yawNow
    this.fitAll()
    if (this.yardEdit) this.fitYard()
    if (this.farmOn) this.fitFarm()
    if (this.isleOn) this.fitIsle()
    if (this.hideOn) this.fitHide()
    if (this.sweetsOn) this.fitSweets()
    if (this.castleOn) this.fitCastle()
    if (this.starsOn) this.fitStars()
    if (this.tunesOn) this.fitTunes()
    if (this.kitesOn) this.fitKites()
    if (this.rollsOn) this.fitRolls()
    if (this.latteOn) this.fitLatte()
    if (this.clothesOn) this.fitClothes()
    this.stepCamera(1)
    this.updateCamera()
    this.invalidate()
  }
  private updateCamera() {
    const { target: t, radius: r, pitch, yaw } = this
    this.camera.position.set(t.x + r * Math.sin(pitch) * Math.sin(yaw), t.y + r * Math.cos(pitch), t.z + r * Math.sin(pitch) * Math.cos(yaw))
    this.camera.lookAt(t)
    this.applyLookFill()
  }
  /**
   * 太陽とふだんの光は、いつもの向き（手前の右）から当たっている。裏へ回るほど、カメラの側からの光を足す
   * （いつもの向きの見た目は変えない。夜は少し弱く: 灯りの雰囲気を残す）
   */
  private applyLookFill() {
    this.lookFill.intensity = LOOK_FILL * (this.mode === 'night' ? 0.7 : 1) * (1 - Math.cos(this.yaw - this.yawBase)) / 2
    // 畑へ寄るほど明るく・はなれるほど、もとの夜に
    if (this.mode === 'night' && (this.farmOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += FARM_NIGHT * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.farmCam.target) / 5, 0, 1)
    if (this.mode === 'night' && (this.castleOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += CASTLE_NIGHT * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.castleCam.target) / 5, 0, 1)
    if (this.mode === 'night' && (this.starsOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += STARS_NIGHT * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.starsCam.target) / 5, 0, 1)
    if (this.mode === 'night' && (this.tunesOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += TUNES_NIGHT * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.tunesCam.target) / 5, 0, 1)
    if (this.mode === 'night' && (this.kitesOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += Math.max(KITES_NIGHT * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.kitesCam.target) / 5, 0, 1), KITES_FAR_NIGHT * this.kiteK)
    // （昼でも、お日さまが板のうしろにあるので、手前から少し照らす）
    if (this.rollsOn || this.clock.elapsedTime < this.camBackUntil) this.lookFill.intensity += (this.mode === 'night' ? ROLLS_NIGHT : ROLLS_DAY) * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.rollsCam.target) / 5, 0, 1)
    if (this.mode === 'night' && (this.clothesOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += CLOTHES_NIGHT * THREE.MathUtils.clamp(1 - this.target.distanceTo(this.clothesCam.target) / 5, 0, 1)
    if (this.mode === 'night' && (this.isleOn || this.clock.elapsedTime < this.camBackUntil)) this.lookFill.intensity += FARM_NIGHT * THREE.MathUtils.clamp(1.4 - this.target.distanceTo(this.isleCam.target) / 6, 0, 1)
    if (this.mode === 'night') this.lookFill.intensity += SCOPE_NIGHT * this.scopeK + (this.hideOn ? HIDE_NIGHT : 0)
    this.lookFill.position.set(Math.sin(this.yaw) * 8, 5, Math.cos(this.yaw) * 8)
  }

  // ---------- pointer ----------
  private pick(e: PointerEvent): THREE.Group | null {
    if (this.yardEdit || this.scopeOn || this.flight?.on) return null   // 物を置く画面の間は、マスだけ（tapYard）。ぼうえんきょう・たこをとばしている間は、見わたすだけ
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const hits = this.ray.intersectObjects(this.pickList(), true)
    if (!hits.length) return null
    const root = hits[0].object.userData.hotRoot as THREE.Group | undefined
    if (root) return root
    // 目印が無いとき（飾りをまとめた後など）は、親をたどってタップできる家具（userData.hot）を探す
    let o: THREE.Object3D | null = hits[0].object
    while (o && !o.userData.hot) o = o.parent
    return (o as THREE.Group | null) ?? null
  }
  private bindPointer() {
    const el = this.el
    el.addEventListener('pointerdown', (e) => {
      if (this.tunesDown(e) || this.kitesDown(e) || this.latteDown(e) || this.clothesDown(e)) { try { el.setPointerCapture(e.pointerId) } catch { /* もう離れている指 */ } return }
      if (e.isPrimary) this.pointers.clear()   // はじめの 1 本なのに、ほかの指がのこっている = はなしたことが、届かなかった指
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.touchedAt = this.clock.elapsedTime
      try { el.setPointerCapture(e.pointerId) } catch { /* もう離れている指 */ }
      if (this.pointers.size === 1) {
        this.dragging = true; this.moved = 0; this.lastX = this.downX = e.clientX; this.lastY = this.downY = e.clientY
        // パソコン: 右ボタン（または Shift を押しながら）で引っぱると、回す（ふつうに引っぱると、見ている場所が動く）
        this.turnDrag = e.pointerType === 'mouse' && (e.button !== 0 || e.shiftKey)
        this.pressed = this.turnDrag ? null : this.pick(e)
        this.starsDrag = this.starsOn && !this.starsShow && !this.turnDrag ? { x: e.clientX, y: e.clientY, from: this.starNear(e.clientX, e.clientY, STAR_TAP * 0.8), held: false } : null
        this.pet = this.pressed && this.pressed === this.resident && !this.roomEdit && !this.skyWatch && !this.hideOn && !this.starsDrag ? { d: 0, mark: PET_MARK, told: false } : null
      }
      else { this.dropStars(); this.pressed = null; this.pet = null; this.moved = 99; this.pinch = this.pinchNow(); this.pinchZoom = this.look.zoom; this.twist = { sum: 0, on: false } }   // 2 本目: タップにはしない
    })
    el.addEventListener('pointermove', (e) => {
      if (this.tunesMove(e) || this.kitesMove(e) || this.latteMove(e) || this.clothesMove(e)) return
      const at = this.pointers.get(e.pointerId), dragX = at ? e.clientX - at.x : 0
      if (at) { at.x = e.clientX; at.y = e.clientY }
      if (this.hideOn) {
        // いちばん新しい指で、すべらせる（スマホを持つ手の指が、画面のはしにふれたままでも）
        if (at) { this.moved = Math.max(this.moved, Math.hypot(e.clientX - this.downX, e.clientY - this.downY)); if (this.moved >= 6 && e.pointerId === [...this.pointers.keys()].pop()) this.hideSlide(dragX) }
        else if (e.pointerType === 'mouse') el.style.cursor = 'grab'
      } else if (this.pointers.size >= 2 && this.pinch) {
        // 2 本の指: 間を広げると寄る・狭めると引く。ひねると回る。そろえて動かすと、見ている場所が動く
        const now = this.pinchNow(), max = this.zoomMax()
        if (now.dist > 8 && this.pinch.dist > 8) {
          // 指は 1 本ずつ動いたことになって届くので、端（いちばん寄った / 引いた所）で「行きすぎて戻る」が片方だけ効かないように、
          // 範囲に収める前の値を持っておく（行きすぎは少しまで: 端で逆へ動かしたら、すぐ反応するように）
          this.pinchZoom = THREE.MathUtils.clamp((this.pinchZoom * this.pinch.dist) / now.dist, LOOK.zoomMin / 1.25, max * 1.25)
          this.lookBy({ zoom: clampZoom(this.pinchZoom, max) / this.look.zoom })
        }
        // ひねる: 指の回った向きへ、世界が回る（つまむときの小さなぶれでは回さない）
        if (now.dist > LOOK.twistDist && this.pinch.dist > LOOK.twistDist) { const turn = twistStep(this.twist, wrapAngle(now.a - this.pinch.a)); if (turn) this.lookBy({ yaw: turn }) }
        this.panBy(now.x - this.pinch.x, now.y - this.pinch.y)
        this.pinch = now
      } else if (this.dragging && at) {
        const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY
        this.lastX = e.clientX; this.lastY = e.clientY
        // 押した所からどれだけ離れたか（指の細かいふるえを足し合わせない: 長めに押しただけのタップを、なぞったことにしない）
        this.moved = Math.max(this.moved, Math.hypot(e.clientX - this.downX, e.clientY - this.downY))
        // タップのつもりの小さなぶれでは動かさない。なぞったら、見ている場所が動く（つかんだ地面が、指についてくる）
        // LaRa の上でこすっている間は、なでる（動かさない）。指が LaRa から離れたら、そこからは動かす
        if (this.pet && !this.onLara(e.clientX, e.clientY)) this.pet = null
        if (this.scopeOn) this.scopeTurn(dx, dy)
        else if (this.starsDrag) { if (this.moved >= 6) this.dragStars(e.clientX, e.clientY) }
        else if (this.turnDrag) this.turnByDrag(dx, dy)
        else if (this.pet) this.stroke(Math.hypot(dx, dy))
        else if (this.moved >= 6) this.panBy(dx, dy)
      } else if (e.pointerType === 'mouse') {
        const h = this.pick(e)
        if (h !== this.hovered) { this.hovered = h; el.style.cursor = h ? 'pointer' : 'grab'; this.opts.onHover?.(h ? (h.userData.hot as Hotspot) : null); this.invalidate() }
      }
    })
    const lift = (e: PointerEvent, tap: boolean) => {
      if (this.tuneFingers.delete(e.pointerId) || this.kitesUpFinger(e, tap) || this.latteUp(e, tap) || this.clothesUp(e, tap)) return
      const had = this.pointers.delete(e.pointerId)
      if (this.pointers.size >= 2) { this.pinch = this.pinchNow(); this.pinchZoom = this.look.zoom; return }
      this.pinch = null
      if (this.pointers.size === 1) {
        // 2 本のうち 1 本を離した: 残った指で、そのまま動かせる（タップにはしない）
        const [rest] = this.pointers.values()
        this.lastX = rest.x; this.lastY = rest.y; this.moved = 99
        return
      }
      const wasDrag = this.dragging
      this.dragging = false
      this.dropStars()
      // かくれんぼ: はらうように動かしたら、指をはなしたあとも、少しすべる
      if (this.hideOn && wasDrag && this.moved >= 6 && !this.opts.reducedMotion) this.hideTo(this.hideX + THREE.MathUtils.clamp(this.hideV * 16, -7, 7))
      this.hideV = 0
      if (tap && had && wasDrag && !this.turnDrag && this.moved < 6) { this.tap(this.pressed ?? (this.resident && this.onLara(e.clientX, e.clientY) ? this.resident : null), e) }
      this.pressed = null; this.pet = null; this.turnDrag = false
    }
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    el.addEventListener('pointerup', (e) => lift(e, true))
    el.addEventListener('pointercancel', (e) => lift(e, false))
    // パソコン: ホイール（トラックパッドのつまむ動きも）で寄る / 引く
    el.addEventListener('wheel', (e) => {
      e.preventDefault()
      const d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
      if (this.flight?.on) return
      if (this.hideOn) { this.hideTo(this.hideX + (Math.abs(e.deltaX) > Math.abs(d) ? e.deltaX : d) * 0.012); return }
      this.touchedAt = this.clock.elapsedTime
      this.lookBy({ zoom: Math.exp(THREE.MathUtils.clamp(d, -240, 240) * LOOK.wheel * (e.ctrlKey ? 4 : 1)) })
    }, { passive: false })
  }
  /** 画面のこの点が、LaRa の上（と、そのすぐまわり）か */
  private onLara(x: number, y: number) {
    const top = this.residentScreenPos()
    if (!top || !this.resident) return false
    const r = this.el.getBoundingClientRect(), f = this.tmp.copy(this.resident.position).project(this.camera)
    if (f.z > 1) return false   // カメラのうしろ（飾りを見に出かけている間など）
    const feet = r.top + ((1 - f.y) / 2) * r.height, h = Math.max(40, feet - top.y)
    return Math.abs(x - (r.left + ((f.x + 1) / 2) * r.width)) < h * 0.5 + 14 && y > top.y - 20 && y < feet + 14
  }
  /** なでている: 目を細めて、頭をすりよせる。寝ていたら起こさず、寝たまま♡ */
  private stroke(px: number) {
    const p = this.pet
    if (!p) return
    p.d += px
    if (p.d < PET_START) return
    const t = this.lastT, spot = SPOTS[this.residentState], arrived = this.arrivedAt >= 0
    const asleep = this.area === 'inside' && arrived && !!spot.sleeping && this.react?.pose !== 'wake' && !this.listening
    this.pettedUntil = t + 0.9; this.turnedUntil = t + 1.5
    if (!asleep) {
      this.gesture = null
      this.holdResident(2)
      // 座っている・寝ころんでいるときは、その姿勢のまま目を細めるだけ
      const pose = this.area === 'outside' ? this.out.spot?.pose : spot.pose
      if (this.listening || !arrived || !pose || !SEATED_POSES.includes(pose)) this.react = { pose: 'pet', until: t + 0.9 }
    }
    if (p.d >= p.mark) { p.mark += PET_MARK; this.showEmote('♡'); try { navigator.vibrate?.(8) } catch { /* noop */ } }
    if (!p.told && p.d >= PET_TELL) { p.told = true; this.opts.onPet?.(asleep) }
    this.invalidate()
  }
  /** 2 本の指の間の距離と、真ん中の位置 */
  private pinchNow() {
    const [a, b] = [...this.pointers.values()]
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) }
  }
  /** カメラが追いかけているもの: 家具へ寄っている（focus）・話している LaRa（talk）・釣りの桟橋の先（fish）・外の LaRa（follow）・お店の中の部屋全体（room）・原っぱに物を置く画面（yard） */
  private camMode(): 'focus' | 'yard' | 'scope' | 'sky' | 'fish' | 'gacha' | 'farm' | 'isle' | 'hide' | 'sweets' | 'castle' | 'stars' | 'tunes' | 'kites' | 'rolls' | 'latte' | 'clothes' | 'talk' | 'follow' | 'room' {
    return this.focus ? 'focus' : this.yardEdit ? 'yard' : this.scopeOn ? 'scope' : this.skyWatch ? 'sky' : this.fishOn ? 'fish' : this.gachaOn ? 'gacha' : this.farmOn ? 'farm' : this.isleOn ? 'isle' : this.hideOn ? 'hide' : this.sweetsOn ? 'sweets' : this.castleOn ? 'castle' : this.starsOn ? 'stars' : this.tunesOn ? 'tunes' : this.kitesOn ? 'kites' : this.rollsOn ? 'rolls' : this.latteOn ? 'latte' : this.clothesOn ? 'clothes' : this.listening && this.resident && !this.opts.reducedMotion && !this.roomView() ? 'talk' : this.area === 'outside' && this.resident && this.out.home !== 'enter' && !this.roomView() ? 'follow' : 'room'
  }
  /** いつもの見下ろす角（指で動かす前）: お店の中は fit が決めた角、外では少し高めから */
  private basePitch() { const m = this.camMode(); if (m === 'yard') return YARD_PITCH; if (m === 'farm') return FARM_PITCH; if (m === 'isle') return ISLE_PITCH; if (m === 'hide') return HIDE_PITCH; if (m === 'sweets') return this.sweetShow ? CASE_PITCH : BAKE_PITCH; if (m === 'latte') return this.latteStage === 'draw' ? LATTE_PITCH : LATTE_TALK_PITCH; if (m === 'clothes') return CLOTHES_PITCH; if (m === 'castle') return this.castleShow ? CASTLE_SHOW_PITCH : CASTLE_PITCH; if (m === 'stars') return this.starsShow ? STARS_SHOW_PITCH : STARS_PITCH; if (m === 'tunes') return TUNES_PITCH; if (m === 'kites') return KITES_PITCH; if (m === 'rolls') return ROLLS_PITCH; const base = this.roomCam.pitch - (m === 'gacha' ? 0.2 : m === 'follow' || m === 'fish' ? 0.08 : 0); return m === 'room' || m === 'follow' ? farPitch(base, this.look.zoom, this.zoomMax()) : base }
  /** ふだんの眺め（お店の中・外の LaRa）の、いつもの距離。遊びの画面・話している間などは null（そこでは、島ぜんたいまでは引かない） */
  private freeBase(): number | null { const m = this.camMode(); return m === 'room' ? this.roomCam.radius : m === 'follow' ? THREE.MathUtils.clamp(this.roomCam.radius * 0.94, 9, 28) : null }
  /** いちばん引いたところ: ふだんの眺めでは、島ぜんたいが入るところまで（fitAll） */
  private zoomMax() { const b = this.freeBase(); return b ? Math.max(LOOK.zoomMax, this.allCam.radius / b) : LOOK.zoomMax }
  /**
   * 島ぜんたい（ISLAND_BOX）が、上の見出しと下のボタンを避けて画面に入るカメラ: 向きは画面の形で決めて（allYaw）、
   * 見下ろす角は LOOK.pitchAll。距離と注視点を、はみ出した分だけ直していく
   */
  private fitAll() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1, aspect = w / h
    const yaw = allYaw(aspect), pitch = LOOK.pitchAll, b = ISLAND_BOX
    // 下は、ボタンが乗っている高さ（ページがはかる: lookBottom）に、すき間を足したところまで。分からなければ、2 段ぶん
    const low = this.opts.lookBottom?.() ?? 0, lowPx = low > 0 ? Math.min(low + LOOK.allGap, h * 0.45) : Math.min(h * 0.22, 128)
    const yMax = 1 - (2 * (aspect < 0.8 ? 84 : 56)) / h, yMin = -1 + (2 * lowPx) / h, xLim = 0.94
    const cam = new THREE.PerspectiveCamera(this.fovBase, aspect), tan = Math.tan(THREE.MathUtils.degToRad(this.fovBase) / 2), p = new THREE.Vector3()
    const right = new THREE.Vector3(), fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), at = new THREE.Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2)
    const pts = [b.x0, b.x1].flatMap((x) => [b.z0, b.z1].flatMap((z) => [0, 2.5].map((y) => new THREE.Vector3(x, y, z))))
    let r = 60
    for (let k = 0; k < 8; k++) {
      cam.position.set(at.x + r * Math.sin(pitch) * Math.sin(yaw), r * Math.cos(pitch), at.z + r * Math.sin(pitch) * Math.cos(yaw)); cam.lookAt(at); cam.updateMatrixWorld()
      let l = Infinity, rt = -Infinity, lo = Infinity, hi = -Infinity
      for (const q of pts) { p.copy(q).project(cam); l = Math.min(l, p.x); rt = Math.max(rt, p.x); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y) }
      right.setFromMatrixColumn(cam.matrixWorld, 0)
      // まん中へ: 左右は画面の右の向きへ、上下は地面に沿って奥へ（見下ろす角のぶん、伸びる）
      at.addScaledVector(right, ((l + rt) / 2) * r * tan * aspect).addScaledVector(fwd, (((hi + lo) / 2 - (yMax + yMin) / 2) * r * tan) / Math.cos(pitch))
      r = THREE.MathUtils.clamp(r * Math.max((rt - l) / (2 * xLim), (hi - lo) / (yMax - yMin)), 30, 240)
    }
    const [x, z] = clampTarget(at.x, at.z)
    this.allCam = { x, z, radius: r, yaw }
  }
  /**
   * お店の中を見るカメラの注視点を、向き yaw のときの場所にずらす量（x, z）: いつもの注視点（fit が決めた、部屋が画面に収まる点）を、
   * 部屋の真ん中を軸に、回した分だけ回す。こうすると、どの向きから見ても部屋が画面の同じ所に残る
   */
  private roomTurn(yaw: number): [number, number] {
    const rc = this.roomCam.target
    const [x, z] = turnAbout(rc.x - ROOM_PIVOT.x, rc.z - ROOM_PIVOT.z, yaw - this.yawBase)
    return [ROOM_PIVOT.x + x - rc.x, ROOM_PIVOT.z + z - rc.z]
  }
  /**
   * 指で見まわす: 回す（yaw）・見下ろす角を変える（pitch）・寄る / 引く（zoom は倍率）・見ている場所をずらす（panX, panZ）。
   * 範囲に収めて、今のカメラにもすぐ足す（指についてくる。行き先 = stepCamera にも同じだけ足してあるので、あとで戻されない）
   */
  private lookBy(d: { yaw?: number; pitch?: number; zoom?: number; panX?: number; panZ?: number }, byHand = true) {
    // 夜空を見ている間は、指で見まわさない（空のまん中を見たまま）。ぼうえんきょうの向きは、scopeTurn が変える
    if (this.skyWatch || this.scopeOn || (this.hideOn && byHand)) return   // かくれんぼの間は、横へすべらせるだけ（hideSlide）
    if (byHand && ((this.latteOn && this.latteStage === 'draw') || (this.clothesOn && this.clothesStage === 'draw'))) return   // 絵をかいている間は、カップやふくのそばをなぞっても、動かないように
    const l = this.look
    if (d.yaw) {
      const [ax, az] = this.roomTurn(this.yaw)
      this.yaw = wrapAngle(this.yaw + d.yaw)
      // お店の中を見ているときは、部屋の真ん中を軸に回す（注視点も一緒に回る）。場所を動かしてあるときは、見ている場所を軸に
      if (this.camMode() === 'room' && !this.panHold) {
        const [bx, bz] = this.roomTurn(this.yaw)
        this.target.x += bx - ax; this.target.z += bz - az; this.camGoal.x += bx - ax; this.camGoal.z += bz - az
      }
    }
    if (d.pitch) {
      const base = this.basePitch(), next = clampPitch(base, l.pitch + d.pitch)
      this.pitch = THREE.MathUtils.clamp(this.pitch + next - l.pitch, LOOK.pitchMin, LOOK.pitchMax); l.pitch = next
    }
    if (d.zoom && d.zoom !== 1) { const next = clampZoom(l.zoom * d.zoom, this.zoomMax()); this.radius *= next / l.zoom; l.zoom = next }
    if (d.panX || d.panZ) {
      // 見ている場所は島の上まで（カメラの行き先 = いつもの場所 + ずらした分 を、島の中に収める）
      const bx = this.camGoal.x - l.panX, bz = this.camGoal.z - l.panZ
      const [gx, gz] = panTarget(bx, bz, l.panX + (d.panX ?? 0), l.panZ + (d.panZ ?? 0))
      const nx = gx - bx, nz = gz - bz
      this.target.x += nx - l.panX; this.target.z += nz - l.panZ
      this.camGoal.x += nx - l.panX; this.camGoal.z += nz - l.panZ
      l.panX = nx; l.panZ = nz
      // 指で動かした: ここを見たままにする（LaRa が歩いて行っても、ついていかない）
      if (byHand) this.panHold = { x: gx, z: gz }
    }
    if (byHand) { this.lookBack = false; this.lookTo = null; this.touchedAt = this.lookMovedAt = this.clock.elapsedTime }
    this.updateCamera(); this.applyFog(); this.placeSun()
    this.noteLook()
    // 影は描き直さない（カメラが動いただけ。太陽を置き直したときは placeSun が、壁が動いたときは applyShell が描き直す）: 回している間も軽く
    this.needsRender = true
  }
  /** 画面の上で (dx, dy) px 動かした分だけ、見ている場所を地面に沿ってずらす（つかんだ地面が指についてくる向き） */
  private panBy(dx: number, dy: number) {
    if (!dx && !dy) return
    this.panBack = false; this.turnLeft = 0
    const perPx = (2 * this.radius * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / Math.max(1, this.el.clientHeight)
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw)
    // 画面の右 = (cos yaw, −sin yaw)、画面の奥（地面に沿って）= (−sin yaw, −cos yaw)。奥行きは見下ろす角のぶん伸びる
    const right = -dx * perPx, fwd = (dy * perPx) / Math.max(0.35, Math.cos(this.pitch))
    this.lookBy({ panX: right * cy - fwd * sy, panZ: -right * sy - fwd * cy })
  }
  /** 回す: 左右でぐるっと 360°、上下で見下ろす角（パソコンの右ボタン・「まわす」のボタンの上からなぞったとき） */
  turnByDrag(dx: number, dy: number) {
    this.turnLeft = 0
    this.lookBy({ yaw: -dx * yawPerPx(this.el.clientWidth), pitch: -dy * pitchPerPx(this.el.clientHeight) })
  }
  /** 「まわす」のボタン: 8 分の 1 周ずつ、すっと回す（dir = 1 で右回り: 世界が時計回りに回って見える。省エネ設定ではすぐ） */
  turnBy(dir: 1 | -1) {
    if (this.skyWatch || this.scopeOn || this.hideOn) return
    this.lookBack = false; this.lookTo = null; this.touchedAt = this.clock.elapsedTime
    this.turnLeft += dir * LOOK.turnStep
    if (this.opts.reducedMotion) this.stepTurn(1)
    this.invalidate()
  }
  private stepTurn(k: number) {
    const d = k >= 1 || Math.abs(this.turnLeft) < 0.004 ? this.turnLeft : this.turnLeft * k
    this.turnLeft -= d
    if (Math.abs(this.turnLeft) < 1e-6) this.turnLeft = 0
    this.lookBy({ yaw: d }, false)
    this.lookMovedAt = this.clock.elapsedTime
  }
  /** キーボード: 見ている場所を、画面の向きで 1 歩ぶん動かす（dx = 右へ、dy = 奥へ） */
  panStep(dx: -1 | 0 | 1, dy: -1 | 0 | 1) {
    const step = Math.max(48, Math.min(this.el.clientWidth, this.el.clientHeight) * 0.18)
    this.panBy(-dx * step, dy * step)
    this.invalidate()
  }
  /** 「ぜんたい」: 島ぜんたいが入るところまで引いて、まん中を見る（省エネ設定ではすぐ）。戻るのは「向きを戻す」 */
  lookAll() {
    const base = this.freeBase()
    if (!base) return
    this.fitAll()
    const a = this.allCam
    this.lookBack = false; this.panBack = false; this.turnLeft = 0; this.touchedAt = this.clock.elapsedTime
    this.lookTo = { yaw: a.yaw, zoom: a.radius / base, x: a.x, z: a.z }
    if (this.opts.reducedMotion) this.stepLookTo(1)
    this.invalidate()
  }
  /**
   * 下のボタンの段が変わった（夜空のボタンが出た・「向きを戻す」が出た など）: 島ぜんたいの収め方を、はかり直す。
   * いま「ぜんたい」の眺めにいる（か、そこへ寄せている途中）なら、そのまま収め直す。自分で動かしたあとは、動かさない
   */
  refitAll() {
    const was = this.allCam, base = this.freeBase(), h = this.panHold
    const atAll = !!base && (!!this.lookTo || (!!h && Math.hypot(h.x - was.x, h.z - was.z) < 0.1 && Math.abs(wrapAngle(was.yaw - this.yaw)) < 0.01 && Math.abs(this.look.pitch) < 0.01 && Math.abs((this.look.zoom * base) / was.radius - 1) < 0.01))
    this.fitAll()
    const a = this.allCam
    if (atAll && (Math.abs(a.radius / was.radius - 1) > 0.002 || Math.hypot(a.x - was.x, a.z - was.z) > 0.02)) this.lookAll()
  }
  /** 「ぜんたい」へ寄せる（k = 寄せる割合。1 ですぐ）。ほぼ着いたら、ぴったり合わせて終わる */
  private stepLookTo(k: number) {
    const g = this.lookTo
    if (!g) return
    const l = this.look, hx = this.panHold?.x ?? this.camGoal.x, hz = this.panHold?.z ?? this.camGoal.z
    const dy = wrapAngle(g.yaw - this.yaw), zoom = Math.min(g.zoom, this.zoomMax())
    const near = Math.abs(dy) < 0.004 && Math.abs(l.pitch) < 0.004 && Math.abs(l.zoom / zoom - 1) < 0.004 && Math.hypot(g.x - hx, g.z - hz) < 0.03
    if (near) k = 1
    this.panHold = { x: hx + (g.x - hx) * k, z: hz + (g.z - hz) * k }
    this.lookBy({ yaw: dy * k, pitch: -l.pitch * k, zoom: Math.pow(zoom / l.zoom, k) }, false)
    this.lookMovedAt = this.clock.elapsedTime
    if (k >= 1) { this.lookTo = null; this.stepCamera(this.opts.reducedMotion ? 1 : 0); this.updateCamera(); this.noteLook(); this.invalidate() }
  }
  /** 寄って見る場面（話す・釣り・ガチャ・模様替え）: 動かした場所と、引きすぎた距離を、いつものところへ */
  private lookNear() {
    this.panHold = null; this.lookTo = null; this.turnLeft = 0
    if (this.look.panX || this.look.panZ) this.panBack = true
    if (this.look.zoom > LOOK.zoomMax) this.look.zoom = LOOK.zoomMax
  }
  /** この点が、画面の中（はしの少し内側）に見えているか */
  private inView(p: THREE.Vector3) { this.tmp.copy(p).project(this.camera); return this.tmp.z < 1 && Math.abs(this.tmp.x) < 0.94 && this.tmp.y > -0.9 && this.tmp.y < 0.84 }
  /** いつもの向き（原っぱに物を置く画面・畑・小島の画面では、まっすぐ奥へ） */
  private homeYaw() { return this.yardEdit || this.farmOn || this.isleOn || this.hideOn || this.sweetsOn || this.castleOn || this.starsOn || this.tunesOn || this.kitesOn || this.rollsOn || this.latteOn || this.clothesOn ? YARD_YAW : this.yawBase }
  /** いつもの向きから動いたか・戻ったかを、変わったときだけ知らせる */
  private noteLook() {
    const turned = lookTurned(this.yaw - this.homeYaw(), this.look)
    if (turned === this.lookWasTurned) return
    this.lookWasTurned = turned
    this.opts.onLook?.(turned)
  }
  /** 指で動かして決めた場所と、「ぜんたい」「まわす」のつづきを、やめる */
  private forgetPan() { this.panHold = null; this.lookTo = null; this.turnLeft = 0; this.panBack = false }
  /** 「向きを戻す」: いつもの向き・角・距離・場所へ、すっと戻す（省エネ設定ではすぐ） */
  resetLook() {
    this.forgetPan()
    if (this.opts.reducedMotion) { this.stepLookBack(1); return }
    this.lookBack = true
    this.invalidate()
  }
  /** いつもの向きへ寄せる（k = 寄せる割合。1 ですぐ）。ほぼ戻ったら、ぴったり合わせて終わる */
  private stepLookBack(k: number) {
    const l = this.look, home = this.homeYaw(), dy = wrapAngle(home - this.yaw)
    const near = Math.abs(dy) < 0.004 && Math.abs(l.pitch) < 0.004 && Math.abs(l.zoom - 1) < 0.004 && Math.hypot(l.panX, l.panZ) < 0.02
    if (k >= 1 || near) k = 1
    this.lookBy({ yaw: dy * k, pitch: -l.pitch * k, zoom: Math.pow(1 / l.zoom, k), panX: -l.panX * k, panZ: -l.panZ * k }, false)
    if (k >= 1) {
      this.yaw = home; this.look = { ...LOOK_HOME }; this.lookBack = false
      this.stepCamera(this.opts.reducedMotion ? 1 : 0); this.updateCamera(); this.noteLook(); this.invalidate()
    }
  }
  /** タップ: 物の上ならその物（LaRa は小さいので、すぐそばでも LaRa）。何も無ければ、地面かお店 */
  private tap(g: THREE.Group | null, e: PointerEvent) {
    if (this.yardEdit) { this.tapYard(e); return }
    if (this.scopeOn) return
    if (this.isleOn) { this.tapIsle(g, e); return }
    if (this.hideOn) { this.tapHide(e); return }
    if (this.sweetsOn) { this.tapSweet(e); return }
    if (this.latteOn) { if (this.resident && !this.latteSip && this.onLara(e.clientX, e.clientY)) this.reactTap(); this.invalidate(); return }
    if (this.castleOn) { this.tapCastle(e); return }
    if (this.starsOn) { this.tapStars(e); return }
    if (this.rollsOn) { this.tapRolls(e); return }
    if (this.kitesOn) { if (this.resident && this.area === 'outside' && this.onLara(e.clientX, e.clientY)) this.reactTap(); this.invalidate(); return }
    if (this.clothesOn) { if (this.resident && this.area === 'outside' && !this.clothesJob && this.onLara(e.clientX, e.clientY)) this.reactTap(); this.invalidate(); return }
    if (this.tunesOn) { if (this.resident && this.area === 'outside' && !this.tuneRun && this.onLara(e.clientX, e.clientY)) this.reactTap(); this.invalidate(); return }
    if (!g) { this.tapGround(e); return }
    if (this.roomEdit) return   // 模様替えの間は、家具をさわっても何も開かない
    if (this.gachaOn && g.userData.hot !== 'gacha' && g !== this.resident) return   // ガチャの間は、機械と LaRa だけ
    if (this.farmOn && g.userData.hot === 'farm') { this.tapFarm(g, e); return }
    if (this.farmOn && g !== this.resident) return   // 畑の間は、畑と LaRa だけ
    if (this.listening && g !== this.resident) this.opts.onAway?.()   // 先に会話をしまう（拾いに行く・LuRu に話しかけるなどが、すぐできるように）
    if (g.userData.hot === 'treasure') { this.tapTreasure(); return }
    if (g.userData.hot === 'drift') { this.tapDrift(g); return }
    if (g.userData.hot === 'ball') { this.tapBall(); return }
    if (g === this.resident) this.reactTap()
    else if (this.friend && g === this.friend.group) this.reactFriendTap()
    // ガチャの機械は、まわしている間は押しても何も起きない（はねると、出てくるカプセルまでゆれるので）
    else if (g.userData.hot === 'gacha' && this.gachaOn) { if (this.gacha && this.gacha.at >= 0) return }
    // ショーケースは、はねさせない（中のおかしが、ガラスから出てしまうので）。すぐ、おかしづくりのカメラが寄る
    else { if (g.userData.hot !== 'sweets') this.bounces.push({ g, t: 0 }); this.opts.onSound?.({ kind: 'tap' }) }
    this.invalidate()
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    this.opts.onTap(g.userData.hot as Hotspot)
  }

  // ---------- loop ----------
  private placeBadge() {
    const b = this.opts.badgeEl
    if (!b) return
    const closed = this.shellK > 0.5
    ;(closed ? this.outBadgeAnchor : this.badgeAnchor).getWorldPosition(this.tmp)
    // 外の郵便受けがお店の向こうに隠れる向きでは、バッジも出さない（屋根の上に浮いて見えるので）
    // たこをとばしている間も（空から島を見ているときに、数だけが大きく見えるので）
    const hidden = !!this.flight?.on || (closed && shopHides(this.camera.position, this.tmp))
    this.tmp.project(this.camera)
    // カメラの後ろ（夜空を見ているときなど）や画面の外にあるときも出さない（裏返って、空に浮いて見えるので）
    b.style.visibility = hidden || this.tmp.z > 1 || Math.abs(this.tmp.x) > 1.05 || Math.abs(this.tmp.y) > 1.05 ? 'hidden' : ''
    const r = this.el.getBoundingClientRect()
    b.style.left = `${r.left + ((this.tmp.x + 1) / 2) * r.width}px`
    b.style.top = `${r.top + ((1 - this.tmp.y) / 2) * r.height}px`
  }
  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    // シートが開く・閉じる動きの間は描かない（動きがカクつかないように）
    if (document.hidden || isSheetMoving()) return
    // フレームの間引き（動きがあるときは画面のままの速さ、静かなときは 24fps、省エネ設定は 10fps）
    const now = performance.now()
    const fps = this.opts.reducedMotion ? 10 : this.lively ? 60 : 24
    if (now - this.lastFrameAt < 1000 / fps - 2) return
    this.lastFrameAt = now
    const dt = Math.min(this.clock.getDelta(), MAX_FRAME_DT)
    const t = this.clock.elapsedTime
    // お店の壁と屋根の出し入れ、カメラ（お店の中 ⇄ 外の LaRa ⇄ 家具へ寄る）
    this.stepSight(t)
    this.stepShell(dt)
    // 寄り終わったら、いつもの眺めへ戻る（戻る間も、なめらかに描く）
    if (this.focus && t > this.focus.until) { this.focus = null; this.camBackUntil = t + 1.8 }
    if (this.lookBack) this.stepLookBack(1 - Math.exp(-dt * 7))
    else if (this.lookTo) this.stepLookTo(1 - Math.exp(-dt * 5))
    else if (this.turnLeft) this.stepTurn(1 - Math.exp(-dt * 11))
    // 動かした場所を見たまま、しばらくさわっていなくて、LaRa が画面にいない: LaRa のところへ戻る（置いてきぼりにしない）
    if (this.panHold && !this.pointers.size && this.freeBase() !== null && !this.roomEdit && this.resident && t - this.touchedAt > LOOK.idleBack && !this.inView(this.resident.position)) { this.panHold = null; this.panBack = true }
    if (!this.lookBack && this.panBack) {
      // 動かした場所だけ、いつもの場所へ（カメラはあとからついてくる: stepCamera）
      const l = this.look, keep = this.opts.reducedMotion ? 0 : Math.exp(-dt * 4)
      l.panX *= keep; l.panZ *= keep
      if (Math.hypot(l.panX, l.panZ) < 0.03) { l.panX = 0; l.panZ = 0; this.panBack = false }
      this.noteLook(); this.needsRender = true
    }
    this.stepScope(t, dt)
    this.stepCamera(this.opts.reducedMotion || (this.scopeOn && this.scopeIn) ? 1 : 1 - Math.exp(-dt * (this.focus ? (this.focus.slow ? 3.6 : 9) : this.flight?.on ? Math.min(8, 2.6 + Math.max(0, t - this.flightAt - 0.8) * 2.4) : this.scopeOn ? 2.4 + (t - this.scopeAt) * 4 : 2.6)))
    // カメラの手前に来た壁を下げる（お店の中を見ているとき）。動きを減らす設定では、すっと動かさずにすぐ切り替える
    this.stepWalls(this.opts.reducedMotion ? 9 : dt)
    // LaRa が「こっち」を向くのは、指を離して少ししてから
    if (!this.dragging && !this.lookBack && t - this.lookMovedAt > LOOK.faceDelay) this.faceYaw = this.yaw

    if (!this.opts.reducedMotion) {
      for (const s of this.steam) {
        s.userData.t += dt * 0.35; if (s.userData.t > 1) s.userData.t -= 1
        const k = s.userData.t as number
        s.position.set((s.userData.ox as number) + Math.sin(k * 9) * 0.03, k * 0.45, 0)
        s.material.opacity = 0.45 * (1 - k) * Math.min(1, k * 6)
        s.scale.setScalar(0.6 + k * 1.4)
      }
      // 窓の外: 1 秒に 8 回ほど描き直して、雲・波・光を動かす。ときどきカモメ（夜は流れ星）
      // 雨・雪の日はカモメは飛ばず、空がくもっている夜は流れ星も見えない
      if (t > this.nextFly) {
        this.nextFly = t + 20 + Math.random() * 30
        if (this.mode === 'night' ? this.wx.sky === 'clear' : this.wx.fall === 0) { this.flyAt = t; this.flyWaved = false; this.opts.onSound?.({ kind: this.mode === 'night' ? 'star' : 'gull' }) }
      }
      if (this.shellK < 1 && t - this.seaDrawnAt > (this.lively ? 0.12 : 0.25)) { this.seaDrawnAt = t; this.drawSea(this.mode, t) }
      this.animateOutside(t, dt)
      if (this.wx.fall > 0) this.stepFall(t)
      else this.stepPetals(t)
      this.needsRender = true
    }
    this.stepFishing(t, dt)
    this.stepGacha(t)
    this.stepDrift(t)
    if (this.skyFx?.step(this.camera, t, this.skyViewNow())) this.needsRender = true
    {
      // 夜空を見る間の明かり: カメラの少し上から。ふわっと点いて、ふわっと消える
      const goal = this.skyWatch ? SKY_FILL : 0, now = this.skyFill.intensity
      if (goal !== now) {
        this.skyFill.intensity = this.opts.reducedMotion || Math.abs(goal - now) < 0.05 ? goal : now + (goal - now) * Math.min(1, dt * 2.5)
        this.needsRender = true
      }
      if (this.skyFill.intensity > 0) this.skyFill.position.copy(this.camera.position).y += 0.8
    }
    // 夜空を見る間: 桟橋の先へ歩いていく LaRa が、カメラのすぐそばを通るあいだは見せない（大きな頭が空をふさがないように）
    if (this.resident) {
      const r = this.resident.position, c = this.camera.position
      const near = this.skyWatch && this.camMode() === 'sky' && Math.hypot(r.x - c.x, r.z - c.z) < SKY_NEAR
      if (this.resident.visible === near) { this.resident.visible = !near; this.needsRender = true }
    }
    this.stepDecor(t)
    this.stepTree(t, dt)
    this.stepPark(t, dt)
    this.stepRoom(t)
    this.stepYard(t, dt)
    this.stepFarm(t)
    this.stepIsle(t, dt)
    this.stepSweets(t, dt)
    this.stepCastle(t, dt)
    this.stepStars(t, dt)
    this.stepTunes(t, dt)
    this.stepKites(t, dt)
    this.stepRolls(t, dt)
    this.stepLatte(t, dt)
    this.stepClothes(t, dt)
    if (this.hide?.step(t, !!this.opts.reducedMotion)) { this.needsRender = true; this.shadowDirty = true }
    if (this.flags?.step(t, !!this.opts.reducedMotion)) this.needsRender = true
    // 住人: 通り道に沿って歩く（曲がり角でときどき立ち止まる）→ 着いたら場所ごとの仕草と、合間の小さな仕草 → しばらくしたら次の行動へ
    if (this.resident && this.figure) {
      this.lastT = t
      // 時刻で予定が変わる（夜 11 時に寝る・朝 6 時に起きる）のを 20 秒ごとに見直す
      if (t > this.nextScheduleCheck) { this.nextScheduleCheck = t + 20; this.updateResidentState() }
      // LaRa の上に指がある間は、その場で待つ（歩いていってしまうと、なでられない）
      if (this.pet) this.holdResident(0.6)
      this.residentExpression(t)
      if (this.hideOn) this.stepHide(t, dt)
      else if (this.listening) {
        // 話しかけられている間は歩かず、こっちを向いて立つ
        this.holdResident(4)
        if (this.react && t > this.react.until) this.react = null
        this.figure.update(t, dt, {
          walking: false, facing: this.faceYaw, reduced: !!this.opts.reducedMotion, pose: this.react?.pose ?? 'stand', skip: false, sleepSide: this.sleepSide,
          waving: !!this.react?.waving, brewing: false, sleeping: false, worried: this.worried,
        })
        this.updateEmote(dt)
        this.needsRender = true
      } else if (this.area === 'outside') this.updateOutside(t, dt)
      else {
      const p = this.resident.position
      const paused = t < this.pauseUntil
      const hurry = this.welcoming || this.residentState === 'ballCatch' || this.sweetsOn || this.latteOn || this.clothesOn   // かけよってくるとき・ボールを追いかけるときは、小走りで、寄り道しない
      let walking = false
      let facing: number | null = null
      if (!paused) {
        const d = this.residentTarget.clone().sub(p)   // y も補間する（踏み板・ベンチ・スツール・踏み台に上る）
        const dist = d.length()
        if (dist > 0.02) {
          const step = Math.min(dist, dt * (hurry ? 2.3 : 1.6))
          facing = Math.atan2(d.x, d.z)
          p.add(d.normalize().multiplyScalar(step))
          walking = true
        } else if (this.residentPath.length > 1) {
          this.residentAt = this.residentNodes.shift() ?? this.residentAt
          this.residentPath.shift()
          this.residentTarget.copy(this.residentPath[0])
          walking = true
          // 曲がり角でときどき立ち止まって、きょろきょろ。まれにつまずく
          const r = this.opts.reducedMotion || hurry ? 1 : Math.random()
          if (r < 0.04) { this.pauseUntil = t + 1.5; this.react = { pose: 'trip', until: t + 0.8 }; this.showEmote('!'); this.emitSay('trip') }
          else if (r < 0.22) this.pauseUntil = t + 1.2 + Math.random() * 0.8
        }
      }
      if (paused && t < this.turnedUntil) facing = this.faceYaw   // 歩いている途中でなでられた・さそっている間は、こっちを向く
      this.stepSound(t, walking, 'wood')
      const spot = SPOTS[this.residentState]
      const arrived = !walking && !paused
      if (arrived && this.arrivedAt < 0) { this.residentAt = this.targetNode; this.arrive(t) }
      // 玄関マットに着いたら、そのままドアを出て外へ（ここからは外の道。この回は、お店の中の続きはしない）
      const leaving = arrived && this.residentState === 'outside'
      if (leaving) this.stepOut()
      const free = !this.forcedActivity() && !this.opts.reducedMotion
      if (arrived && !leaving) {
        // 置いた家具を見る行動（水槽・ストーブ・望遠鏡 など）は、その家具のほうを向く
        const fu = this.furnUse
        facing = fu?.look ? Math.atan2(fu.slot.at[0] - p.x, fu.slot.at[1] - p.z) : spot.face === 'camera' ? this.faceYaw : spot.face
        if (t < this.turnedUntil && !(spot.pose && SEATED_POSES.includes(spot.pose)) && !spot.sleeping) facing = this.faceYaw
        if (this.gesture && t > this.gesture.until) {
          // 立ったまま寝落ちしかけたら、はっと起きる
          if (this.gesture.pose === 'doze') { this.react = { pose: 'hop', until: t + 1 }; this.showEmote('!'); this.emitSay('doze') }
          this.gesture = null
        }
        if (spot.then && !this.phase2 && t - this.arrivedAt > spot.then.after) {
          this.phase2 = true
          if (spot.then.prop) this.setResidentProp(spot.then.prop)
          if (spot.then.emote) this.showEmote(spot.then.emote)
          if (this.residentState === 'shelf') this.emitSay('foundBook')
        }
        if (free && !this.gesture && !this.react && t > this.nextGesture) this.idleGesture(t, spot)
        if (spot.sleeping && !this.opts.reducedMotion && !this.react) {
          if (this.emoteT > 4) this.showEmote('z')
          if (t > this.nextTurn) { this.sleepSide = -this.sleepSide; this.nextTurn = t + 25 + Math.random() * 20 }   // 寝返り
        }
        // 窓辺にいるときにカモメが横切ったら手を振る。夜に流れ星が流れたら ☆
        if (this.residentState === 'window' && !this.flyWaved) {
          const since = t - this.flyAt
          if (this.mode !== 'night' && since > 1.5 && since < 5) { this.flyWaved = true; this.react = { pose: 'stand', waving: true, until: t + 2 }; this.showEmote('!'); this.emitSay('gull') }
          else if (this.mode === 'night' && since > 0.2 && since < 1.5) { this.flyWaved = true; this.react = { pose: 'hop', until: t + 1.4 }; this.showEmote('☆'); this.emitSay('star') }
        }
        if (free && t > this.nextSwitch && !this.kickDue() && !this.sweetsOn && !this.latteOn) {
          if (spot.next) this.goTo(spot.next, false, true)
          else if (this.residentState === 'wander' && Math.random() < 0.5) this.goTo('wander')   // ふらふら、もう一か所
          else this.pickNext()
        }
      }
      if (this.react && t > this.react.until) this.react = null
      const waking = this.react?.pose === 'wake'
      const spotPose = this.phase2 && spot.then ? spot.then.pose : spot.pose
      const pose = paused ? this.react?.pose ?? (t < this.turnedUntil ? 'stand' : 'lookaround') : arrived ? this.react?.pose ?? this.gesture?.pose ?? spotPose : undefined
      this.actSound(t, pose)
      this.figure.update(t, dt, {
        walking, facing, reduced: !!this.opts.reducedMotion, pose, skip: walking && this.skip, sleepSide: this.sleepSide,
        waving: (arrived && !!spot.waving) || (!walking && !!this.react?.waving), brewing: arrived && !!spot.brewing && !this.react, sleeping: arrived && !!spot.sleeping && !waking,
        worried: this.worried, up: this.latteGaze(dt, arrived),
      })
      this.updateEmote(dt)
      this.needsRender = true
      }
    }
    this.stepBall(t, dt)
    if (!this.hideOn) this.updateFriend(t, dt)
    for (let i = this.bounces.length - 1; i >= 0; i--) {
      const b = this.bounces[i], was = b.t; b.t += dt * (b.grow ? 2.2 : 3)
      if (b.pop) {
        b.g.visible = b.t >= 0
        if (was < 0 && b.t >= 0) { this.opts.onSound?.({ kind: 'emote', ch: '☆' }); this.shadowDirty = true }
      }
      const s = b.t >= 1 ? 1 : b.grow ? GROW_FROM + (1 - GROW_FROM) * backOut(Math.max(0, b.t)) : 1 + Math.sin(b.t * Math.PI) * 0.1
      b.g.scale.setScalar(s)
      if (b.t >= 1) { b.g.scale.setScalar(1); this.bounces.splice(i, 1) }
      this.needsRender = true
    }
    for (const g of this.hotspots) {
      const want = g === this.hovered && g.userData.hot !== 'sweets' ? 1.04 : 1
      if (!this.bounces.some((b) => b.g === g) && Math.abs(g.scale.x - want) > 0.001) { g.scale.setScalar(want); this.needsRender = true }
    }
    // 次のフレームの速さを決める「動きがあるか」: 歩いている・友達がいる・ドラッグ中・はねている小物・仕草や反応の最中・吹き出しの絵文字・話しかけ中
    this.lively = (!!this.resident && this.arrivedAt < 0) || (!!this.ballMove && this.ballMove.phase !== 'you') || this.fishOn || this.closeUp || !!this.yardEdit || (this.skyWatch && !!this.skyFx?.busy()) || (!!this.fish && this.fish.phase !== 'rest') || (!!this.treasure && this.treasure.goneAt >= 0 && this.treasure.g.visible) || (this.shellK > 0 && this.shellK < 1) || this.wallsMoving || this.lookBack || this.panBack || !!this.lookTo || this.turnLeft !== 0 || !!this.focus || this.lastT < this.camBackUntil || (this.roomPeekUntil > 0 && this.clock.elapsedTime < this.roomPeekUntil + 1.8) || this.tapMarkerT < 1.2 || !!this.friend || this.dragging || this.bounces.length > 0 || !!this.react || !!this.gesture || this.emoteT < 3 || this.listening
    if (this.needsRender) {
      if (this.shadowDirty || this.lively || t - this.lastShadowAt > 0.5) { this.renderer.shadowMap.needsUpdate = true; this.shadowDirty = false; this.lastShadowAt = t }
      this.renderer.render(this.scene, this.camera); this.placeBadge(); this.needsRender = false
    }
  }

  // ---------- お店の外: 出入り・外での過ごし方・カメラ ----------
  /** 今 LaRa がいる場所（出かける途中・帰る途中も） */
  currentArea(): ShopArea {
    if (this.area === 'inside') return this.residentState === 'outside' ? 'going-out' : 'inside'
    return this.out.home ? 'going-in' : 'outside'
  }
  private notifyArea() { this.opts.onArea?.(this.currentArea()) }
  /**
   * おでかけ: 玄関マットまで歩いて、ドアからそのまま庭へ出る（dest があれば、出たあとそこへ向かう）。
   * 友達が来ていたら、いっしょに出かける（friendFollow）。省エネ設定なら歩かずにドアの前へ
   */
  goOutside(dest?: [number, number]) {
    if (!this.resident) return
    if (this.area === 'outside') {
      // 帰る途中（ドアへ歩いているあいだ）なら、引き返してもう少し外にいる
      if (this.out.home === 'walk') { this.out.home = false; this.out.left = Math.max(this.out.left, 2); this.nextOutside(); this.notifyArea() }
      return
    }
    if (this.residentState === 'outside') { if (dest) this.out.then = dest; return }
    // 寝ている時間は出かけない（Zz のまま）
    if (lifePart(this.hourNow()) === 'sleep') { this.showEmote('z'); return }
    this.mailHeld = this.counts.inbox
    if (this.opts.reducedMotion) { this.residentState = 'outside'; this.out.then = null; this.stepOut(true); return }
    this.goTo('outside'); this.out.then = dest ?? null
    this.showEmote('♪'); this.emitSay('goOut'); this.notifyArea()
  }
  /** 「おみせ」: 外にいたらドアの前まで歩いて、中へ入る。ドアへ向かっている途中なら、出かけるのをやめる */
  goInside() {
    if (!this.resident) return
    if (this.area === 'inside') {
      if (this.residentState === 'outside') { this.mailHeld = 0; this.goTo(this.forcedActivity() ?? this.baseActivity()); this.notifyArea() }
      return
    }
    if (this.out.home) return
    if (this.opts.reducedMotion) { this.enterInside(true); return }
    this.outWalk(DOOR_SPOT, null); this.out.home = 'walk'
    this.notifyArea()
  }
  /** 玄関マットからドアを出る: ここからは外の道を歩く（まずドアの前へまっすぐ）。teleport ならすぐドアの前に立つ */
  private stepOut(teleport = false) {
    if (!this.resident) return
    const t = this.lastT, then = this.out.then
    this.area = 'outside'; this.residentState = 'outside'
    this.setResidentProp(this.umbrellaUp() ? 'umbrella' : 'none'); this.gesture = null; this.react = null; this.pauseUntil = 0
    // 雨の日は 1〜2 か所だけ回って帰る
    this.out = { spot: null, path: [DOOR_SPOT], left: this.umbrellaUp() ? 1 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * 3), home: false, seat: null, dest: DOOR_SPOT, then }
    this.arrivedAt = -1; this.nextSwitch = 0
    if (teleport) {
      this.resident.position.set(DOOR_SPOT[0], 0, DOOR_SPOT[1])
      this.out.path = []; this.arrivedAt = t; this.nextGesture = t + 5
      // 省エネ設定ではドアの前に立ったまま。確認用（debugArea）のときは、ひと呼吸してから歩き出す
      this.nextSwitch = this.opts.reducedMotion ? Infinity : t + 1.2
      this.stepShell(9); this.stepCamera(1); this.stepWalls(9)
    }
    this.notifyArea(); this.invalidate()
  }
  /** お店の中の見え方に戻す（壁と屋根を外す）。snap なら LaRa を玄関マットに置き、カメラもすぐ戻す */
  private showInside(snap = true) {
    this.area = 'inside'; this.mailHeld = 0
    this.out = { spot: null, path: [], left: 0, home: false, seat: null, dest: null, then: null }
    if (this.umbrellaUp()) this.setResidentProp('none')   // 傘は玄関でたたむ
    if (this.resident) this.resident.position.fromArray(NODES.door)
    this.residentAt = 'door'; this.residentNodes = ['door']; this.targetNode = 'door'
    if (snap) { this.shellK = 0; this.shellGoal = 0; this.stepCamera(1); this.stepWalls(9); this.applyShell() }
    this.invalidate()
  }
  /** 外から帰ってきた: 「ただいま」。寝る時間・郵便があればそっちへ、なければ次の行動を選び直す */
  private enterInside(snap = false) {
    this.showInside(snap)
    this.residentState = 'outside'   // pickNext がすぐにまた「外」を選ばないように
    this.showEmote('♡'); this.emitSay('comeHome')
    const want = this.forcedActivity()
    if (want) this.goTo(want)
    else if (this.opts.reducedMotion) this.goTo(this.baseActivity())
    else this.pickNext()
    this.notifyArea()
  }
  /** LaRa が外にいて、ドアから離れている（＝ 壁と屋根をかぶせる）。帰ってきてドアの前に着いたら外す */
  private outsideAway(): boolean {
    if (this.area !== 'outside' || !this.resident) return false
    if (this.out.home === 'open' || this.out.home === 'enter') return false
    // いっしょに出かける友達が、まだお店の中にいる: ドアを出るまで待つ
    const f = this.friend
    if (f && f.area === 'inside' && f.phase !== 'leave' && this.lastT < (f.outAt < 0 ? this.lastT : f.outAt) + 12) return false
    const p = this.resident.position
    return p.z > ROOM.z1 + 0.5 || p.x > ROOM.x1 + 0.6
  }
  /** 壁と屋根をかぶせるか: LaRa が外にいる間。ただし、お店が LaRa を隠す向きから見ている間は外しておく */
  private shellWant() {
    if (this.hideOn) return 1
    if (this.sweetsOn || this.latteOn) return 0
    return this.outsideAway() && this.clock.elapsedTime >= this.sightUntil && !this.roomView() ? 1 : 0
  }
  /**
   * 外から見ている間: カメラから LaRa を見る線をお店がさえぎるなら、屋根と、その線が横切る壁を外す
   * （指でぐるっと回して裏へ行っても、LaRa を見失わない。カメラがお店の中へ入るほど寄ったときも）
   */
  private stepSight(t: number) {
    if (!this.resident || this.hideOn || this.sweetsOn || this.latteOn || !this.outsideAway()) { this.sightUntil = -1; return }
    const p = this.resident.position, cam = this.camera.position
    // 足元と顔のどちらかでも隠れたら（屋根のふちから耳だけ見えている、というのも隠れているうち）
    for (const h of [0.3, 0.95]) {
      const at = { x: p.x, y: p.y + h, z: p.z }
      if (!shopHides(cam, at)) continue
      this.sightUntil = t + 1.2
      for (const w of wallsCrossed(cam, at)) this.sightWalls[w] = t + 1.2
    }
  }
  /** 壁と屋根の出し入れを進める: 壁は地面から立ち上がり、屋根は少し遅れてぽんと乗る（外すときは逆） */
  private stepShell(dt: number) {
    const want = this.shellWant()
    this.shellGoal = want
    // 音は、LaRa の出入りで壁と屋根が動くときだけ（見まわして外れる・戻るときは鳴らさない）
    const base = this.outsideAway() ? 1 : 0
    if (base !== this.shellBase) { this.shellBase = base; if (dt < 1) this.opts.onSound?.({ kind: 'shell', up: base === 1 }) }
    if (this.shellK === want) return
    this.shellK = THREE.MathUtils.clamp(this.shellK + (want > this.shellK ? 1 : -1) * dt / 0.6, 0, 1)
    this.applyShell()
  }
  /**
   * 壁 4 枚の出し入れを進める。外から見ている間は 4 枚とも立てる。
   * お店の中を見ている間は、カメラの手前に来た壁だけを下げる（家具へ寄っている間は、そのまま）
   */
  private stepWalls(dt: number) {
    const closed = this.shellGoal === 1, t = this.clock.elapsedTime
    if (!closed && !this.focus) this.wallsOpen = wallsFor(this.camera.position, this.wallsOpen)
    const want = closed ? WALLS_ALL : this.wallsOpen
    // 外にいる LaRa を見せるために開けている間は、さえぎっている壁も下げておく
    const sight = !closed && t < this.sightUntil
    let moving = false
    for (const w of WALL_NAMES) {
      const to = want[w] && !(sight && t < this.sightWalls[w]) ? 1 : 0, k = this.wallK[w]
      if (k === to) continue
      moving = true
      // 下げるのは、屋根が外れはじめてから（外から帰ってきたとき）
      if (to < k && this.shellK > 0.7) continue
      this.wallK[w] = THREE.MathUtils.clamp(k + (to > k ? 1 : -1) * dt / 0.42, 0, 1)
    }
    if (moving || this.wallsMoving) this.applyShell()
    this.wallsMoving = moving
  }
  private applyShell() {
    const k = this.shellK
    // 壁: それぞれの具合で、地面から立ち上がる
    let low = 1
    for (const w of WALL_NAMES) {
      const g = this.wallG[w], e = 1 - (1 - this.wallK[w]) ** 3
      low = Math.min(low, e)
      if (g) { g.visible = this.wallK[w] > 0.001; g.scale.y = Math.max(0.001, e) }
    }
    const wk = 1 - (1 - Math.min(1, k / 0.7)) ** 3
    const r = Math.max(0, (k - 0.3) / 0.7), rk = k >= 1 ? 1 : 1 + 2.3 * (r - 1) ** 3 + 1.3 * (r - 1) ** 2   // 少し行きすぎてから戻る
    if (this.shellYard) { this.shellYard.visible = k > 0.001; this.shellYard.scale.y = Math.max(0.001, wk) }
    // 屋根（と妻・看板）は、いちばん低い壁の上に乗る
    if (this.shellRoof) { this.shellRoof.visible = r > 0.001; this.shellRoof.scale.setScalar(Math.max(0.001, rk)); this.shellRoof.position.y = ROOM.wallH * Math.max(0.001, low) + (1 - Math.min(1, rk)) * 0.9 }
    if (this.seasonGroup) this.seasonGroup.visible = k < 0.5
    this.outLamp.intensity = this.lampNow * 1.2 * k
    this.invalidate()
  }
  /**
   * 桜の花びら（桜のころ）・落ち葉（紅葉のころ）を、風にのせてゆっくり舞わせる。雨と雪の日・動きを減らす設定では出さない。
   * つぶの置き方は雪と同じ（世界に対して動かず、舞わせる箱だけがカメラについていく。お店の中には入れない）
   */
  private syncPetals() {
    const look = treeLookOf(today())
    const on = (look === 'blossom' || look === 'red') && this.wx.fall === 0 && !this.opts.reducedMotion
    if (!on) { if (this.petals) this.petals.pts.visible = false; return }
    if (!this.petals) {
      const n = look === 'blossom' ? 130 : 46, r = makeRand(41)
      const seeds = Float32Array.from({ length: n * 4 }, () => r()), color = new Float32Array(n * 3), tone = new THREE.Color()
      for (let i = 0; i < n; i++) { tone.set(look === 'blossom' ? [0xf4a9bf, 0xffd3df, 0xee8fac][i % 3] : [0xd9653b, 0xf0a24a, 0xb8443a][i % 3]); tone.toArray(color, i * 3) }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(color, 3))
      // 花びらの形（先のとがった、だ円）
      const cv = document.createElement('canvas'); cv.width = cv.height = 32
      const g = cv.getContext('2d')
      if (g) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(5, 27); g.quadraticCurveTo(3, 9, 26, 5); g.quadraticCurveTo(27, 25, 5, 27); g.fill() }
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: look === 'blossom' ? 0.3 : 0.36, vertexColors: true, transparent: true, alphaTest: 0.3, depthWrite: false }))
      pts.frustumCulled = false; pts.raycast = () => {}; pts.renderOrder = 5; this.scene.add(pts)
      this.petals = { pts, seeds, n }
    }
    this.petals.pts.visible = true
    this.stepPetals(this.lastT)
  }
  private stepPetals(t: number) {
    const f = this.petals
    if (!f?.pts.visible) return
    const cam = this.camera.position, { w: W, d: D, back } = FALL_BOX, H = 5.2, open = this.shellK < 0.5
    const ox = this.target.x - W / 2, oz = this.target.z - back
    const wrap = (v: number, size: number) => v - Math.floor(v / size) * size
    const pos = f.pts.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array
    for (let i = 0; i < f.n; i++) {
      const s = i * 4, y = H - wrap(f.seeds[s + 1] * H + t * (0.28 + f.seeds[s + 3] * 0.26), H)
      const x = ox + wrap(f.seeds[s] * W + t * 0.42 + Math.sin(t * 0.9 + i) * 0.5 - ox, W)
      const z = oz + wrap(f.seeds[s + 2] * D + Math.cos(t * 0.7 + i * 1.7) * 0.45 - oz, D)
      const hide = (open && this.overRoom(x, y, z)) || cam.distanceToSquared(this.tmp.set(x, y, z)) < 9
      a[i * 3] = x; a[i * 3 + 1] = hide ? -50 : y; a[i * 3 + 2] = z
    }
    pos.needsUpdate = true
  }
  /** カメラから見て、点 (x, y, z) の向こうにお店の中（部屋の箱）があるか */
  private overRoom(x: number, y: number, z: number): boolean {
    const cam = this.camera.position, dx = x - cam.x, dy = y - cam.y, dz = z - cam.z
    let t0 = 0, t1 = Infinity
    for (const [p, d, lo, hi] of [[x, dx, ROOM.x0, ROOM.x1], [y, dy, 0, ROOM.wallH], [z, dz, ROOM.z0, ROOM.z1]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue }
      const a = (lo - p) / d, b = (hi - p) / d
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b))
      if (t0 > t1) return false
    }
    return true
  }
  /** 雨・雪のつぶを、今の天気に合わせて出す・しまう（省エネ設定のときは降らせない: 空の色と灯りだけ変わる） */
  private syncFall() {
    const { sky, fall } = this.wx
    this.syncPetals()
    const on = fall > 0 && !this.opts.reducedMotion
    if (!on) { if (this.fall) { this.fall.rain.visible = false; this.fall.snow.visible = false } return }
    if (!this.fall) {
      const seeds = new Float32Array(FALL_MAX * 5)
      const r = makeRand(77)
      for (let i = 0; i < seeds.length; i++) seeds[i] = r()
      // 雨: つぶ 1 つが細長い板（4 頂点）。カメラの方を向くように毎フレーム置き直す
      const rg = new THREE.BufferGeometry()
      rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FALL_MAX * 12), 3))
      const idx = new Uint16Array(FALL_MAX * 6)
      for (let i = 0; i < FALL_MAX; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6)
      rg.setIndex(new THREE.BufferAttribute(idx, 1))
      const rain = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }))
      // 雪: 丸くてやわらかい点
      const sg = new THREE.BufferGeometry()
      sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FALL_MAX * 3), 3))
      const dot = document.createElement('canvas'); dot.width = dot.height = 32
      const g = dot.getContext('2d')
      if (g) { const gr = g.createRadialGradient(16, 16, 2, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32) }
      const snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, map: new THREE.CanvasTexture(dot), size: 0.2, transparent: true, opacity: 0.95, depthWrite: false }))
      for (const o of [rain, snow]) { o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 5; this.scene.add(o) }
      this.fall = { rain, snow, seeds, n: 0 }
    }
    const f = this.fall
    f.n = Math.round(sky === 'snow' ? 260 + 500 * fall : 280 + (FALL_MAX - 280) * fall)
    f.rain.visible = sky === 'rain'; f.snow.visible = sky === 'snow'
    f.rain.geometry.setDrawRange(0, f.n * 6); f.snow.geometry.setDrawRange(0, f.n)
    // 夜は雨つぶを青白く、少しうすく
    f.rain.material.color.set(this.mode === 'night' ? 0xb9c8e6 : 0xffffff); f.rain.material.opacity = this.mode === 'night' ? 0.34 : 0.5
    this.stepFall(this.lastT)
  }
  /**
   * 雨・雪のつぶを落とす。つぶは世界に対して動かず、降らせる箱だけがカメラについていく（箱を出たつぶは反対側から入る）。
   * 壁と屋根を外している間（お店の中を見ているとき）は、お店の中に重なって見えるつぶを消す: 部屋の中には降らない
   */
  private stepFall(t: number) {
    const f = this.fall
    if (!f || !(f.rain.visible || f.snow.visible)) return
    const snowing = f.snow.visible, cam = this.camera.position
    const { w: W, d: D, h: H, back } = FALL_BOX
    const ox = this.target.x - W / 2, oz = this.target.z - back
    const open = this.shellK < 0.5
    const wrap = (v: number, size: number) => v - Math.floor(v / size) * size
    if (snowing) {
      const pos = f.snow.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array
      for (let i = 0; i < f.n; i++) {
        const s = i * 5, sp = 0.9 + f.seeds[s + 3] * 0.9
        const y = H - wrap(f.seeds[s + 1] * H + t * sp, H)
        const x = ox + wrap(f.seeds[s] * W + Math.sin(t * 0.7 + i) * 0.35 + t * 0.25 - ox, W)
        const z = oz + wrap(f.seeds[s + 2] * D + Math.cos(t * 0.6 + i * 1.7) * 0.3 - oz, D)
        const hide = (open && this.overRoom(x, y, z)) || cam.distanceToSquared(this.tmp.set(x, y, z)) < 16
        a[i * 3] = x; a[i * 3 + 1] = hide ? -50 : y; a[i * 3 + 2] = z
      }
      pos.needsUpdate = true
      return
    }
    // 雨: 少し斜めに落ちる。板の幅の向きは、落ちる向きとカメラの向きの両方に直角
    const pos = f.rain.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array
    const sx = 0.14, sz = 0.05   // 1 落ちるあいだに横へ流れる量（風）
    const fwd = this.camera.getWorldDirection(this.tmp)
    // 幅の向き = (落ちる向き) × (カメラの向き)
    let rx = -1 * fwd.z - sz * fwd.y, ry = sz * fwd.x - sx * fwd.z, rz = sx * fwd.y - -1 * fwd.x
    const rl = Math.hypot(rx, ry, rz) || 1, hw = 0.011
    rx = (rx / rl) * hw; ry = (ry / rl) * hw; rz = (rz / rl) * hw
    for (let i = 0; i < f.n; i++) {
      const s = i * 5, sp = 9 + f.seeds[s + 3] * 4, len = 0.45 + f.seeds[s + 4] * 0.45
      const fallen = f.seeds[s + 1] * H + t * sp
      const y = H - wrap(fallen, H)
      const x = ox + wrap(f.seeds[s] * W + fallen * sx - ox, W), z = oz + wrap(f.seeds[s + 2] * D + fallen * sz - oz, D)
      const o = i * 12
      if ((open && this.overRoom(x, y, z)) || (x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2 < 16) { a.fill(0, o, o + 12); continue }
      const tx = x - sx * len, ty = y + len, tz = z - sz * len
      a[o] = x - rx; a[o + 1] = y - ry; a[o + 2] = z - rz
      a[o + 3] = x + rx; a[o + 4] = y + ry; a[o + 5] = z + rz
      a[o + 6] = tx - rx; a[o + 7] = ty - ry; a[o + 8] = tz - rz
      a[o + 9] = tx + rx; a[o + 10] = ty + ry; a[o + 11] = tz + rz
    }
    pos.needsUpdate = true
  }
  /** 空の色・遠くの霧・影を描く範囲（時間帯が変わったとき） */
  private applyLook() {
    const sky = skyColor(this.mode, this.wx.sky)
    this.scene.background = new THREE.Color(sky)
    this.scene.fog = new THREE.Fog(sky, 1, 2)
    this.applyFog()
    this.placeSun(true)
    this.invalidate()
  }
  /** 霧のかかりはじめと終わり（カメラの距離に合わせる）。雨・雪の日は近くからかすむ */
  private applyFog() {
    const fog = this.scene.fog as THREE.Fog | null
    if (!fog) return
    const wet = this.wx.fall > 0 ? 0.5 + 0.5 * this.wx.fall : this.wx.sky === 'cloudy' ? 0.2 : 0
    // 島ぜんたいが入るほど引いたら、島のはしまで、かすませない（いつもの距離までは、今までどおり）
    const wide = Math.max(0, this.look.zoom / LOOK.zoomMax - 1) * 60
    fog.near = this.radius + 7 - 4 * wet + wide; fog.far = this.radius + 32 - 11 * wet + wide * 2
    // ぼうえんきょうの先は、遠くまで見える（海のはし = 水平線は、空の色にとけるように）
    if (this.scopeK) { fog.near = THREE.MathUtils.lerp(fog.near, 27 - 8 * wet, this.scopeK); fog.far = THREE.MathUtils.lerp(fog.far, 78 - 8 * wet, this.scopeK) }
    // たこあげ: 空からは、島がはっきり見えて、海は遠くで空にとける
    if (this.kiteK && this.flight) { const g = this.flight, e = g.on ? g.wide : 1, far = g.reach; fog.near = THREE.MathUtils.lerp(fog.near, THREE.MathUtils.lerp(38 - 14 * wet, far + 22, e), this.kiteK); fog.far = THREE.MathUtils.lerp(fog.far, THREE.MathUtils.lerp(120 - 40 * wet, far + 150, e), this.kiteK) }
  }
  /** 太陽（影を落とす光）を、カメラの見ているあたりに向ける（1 マスずつ動かして、影のちらつきを抑える） */
  private placeSun(force = false) {
    const bx = Math.round(this.target.x), bz = Math.round(this.target.z)
    if (!force && bx === this.sunBase.x && bz === this.sunBase.z) return
    this.sunBase.set(bx, 0, bz)
    const [x, y, z] = MODES[this.mode].sun[2]
    this.sun.position.set(bx + x, y, bz + z)
    this.sun.target.position.set(bx, 0, bz); this.sun.target.updateMatrixWorld()
    this.shadowDirty = true
  }
  /**
   * カメラを、今いるべき場所へ寄せる（k = 追いつく割合。1 ですぐ）: お店の中にいる間は部屋全体（fit が決めた roomCam）、
   * 外では LaRa についていく（少し寄って、少し高めから）、家具のページを開くときはその家具へ寄る（focus）
   */
  private stepCamera(k: number) {
    const rc = this.roomCam, goal = this.camGoal, l = this.look
    let rad = rc.radius * l.zoom
    // 指で見まわした分（見下ろす角・寄り具合・ずらした場所）を足す。家具へ寄るときは、場所と距離はその家具に合わせる
    let pit = THREE.MathUtils.clamp(this.basePitch() + l.pitch, LOOK.pitchMin, LOOK.pitchMax), turning = false
    const mode = this.camMode()
    // 画角: 夜空を見る間だけ、空を広く見せる画角へ（ほかはいつもの画角）
    const sky = mode === 'sky' ? this.skyViewNow() : mode === 'scope' ? this.scopeView() : mode === 'kites' && this.flight?.on ? this.flight.view() : null
    const fovGoal = sky ? sky.fov : this.fovBase, fovNow = this.camera.fov
    if (fovGoal !== fovNow) {
      this.camera.fov = k >= 1 || Math.abs(fovGoal - fovNow) < 0.02 ? fovGoal : fovNow + (fovGoal - fovNow) * k
      this.camera.updateProjectionMatrix(); turning = true
    }
    if (mode === 'focus') { goal.copy(this.focus!.target); rad = this.focus!.radius }
    else if (sky) {
      // 夜空を見る: 桟橋のつけ根から、海の上の空を少し見上げる（指で動かした分は使わない。向きも海の方へ回す）
      goal.set(...sky.target); rad = sky.radius; pit = sky.pitch
      const dy = wrapAngle(sky.yaw - this.yaw)
      if (Math.abs(dy) > 1e-4) { this.yaw = k >= 1 || Math.abs(dy) < 0.002 ? sky.yaw : this.yaw + dy * k; turning = true }
    }
    else {
      if (mode === 'yard') { goal.copy(this.yardCam.target); rad = this.yardCam.radius * l.zoom }
      else if (mode === 'farm') { goal.copy(this.farmCam.target); rad = this.farmCam.radius * l.zoom }
      else if (mode === 'isle') { goal.copy(this.isleCam.target); rad = this.isleCam.radius * l.zoom }
      else if (mode === 'hide') { goal.copy(this.hideCam.target).setX(this.hideX); rad = this.hideCam.radius }
      else if (mode === 'sweets') { goal.copy(this.sweetCam.target); rad = this.sweetCam.radius * l.zoom }
      else if (mode === 'castle') { goal.copy(this.castleCam.target); rad = this.castleCam.radius * l.zoom }
      else if (mode === 'stars') { goal.copy(this.starsCam.target); rad = this.starsCam.radius * l.zoom }
      else if (mode === 'tunes') { goal.copy(this.tunesCam.target); rad = this.tunesCam.radius * l.zoom }
      else if (mode === 'kites') { goal.copy(this.kitesCam.target); rad = this.kitesCam.radius * l.zoom }
      else if (mode === 'rolls') { goal.copy(this.rollsCam.target); rad = this.rollsCam.radius * l.zoom }
      else if (mode === 'latte') { goal.copy(this.latteCam.target); rad = this.latteCam.radius * l.zoom }
      else if (mode === 'clothes') { goal.copy(this.clothesCam.target); rad = this.clothesCam.radius * l.zoom }
      else if (mode === 'fish') {
        // 釣り: 桟橋の先と、うきの間を見る（LaRa が見に来ていても、いなくても同じ）
        goal.set((PIER.x0 + PIER.x1) / 2 + 0.3, 0.45, PIER.z1 + 0.9)
        rad = THREE.MathUtils.clamp(rc.radius * 0.66, 8, 16) * l.zoom
      } else if (mode === 'gacha') {
        // ガチャ: 機械へ寄る。下にパネルが出るので、機械は画面のまん中より上に
        rad = THREE.MathUtils.clamp(rc.radius * 0.36, 4.6, 6.2)
        // LaRa が見に来たら、機械と LaRa の間を見る（たて長の画面でも、LaRa の顔が切れないように）
        const mid = this.out.spot?.id === 'gacha' ? (this.camera.aspect < 1 ? 0.52 : 0.25) : 0
        goal.set(THREE.MathUtils.lerp(GACHA.at[0], GACHA.watch[0], mid), 0.72 - 0.16 * 2 * rad * Math.tan(THREE.MathUtils.degToRad(this.fovBase) / 2), THREE.MathUtils.lerp(GACHA.at[1], GACHA.watch[1], mid))
        rad *= l.zoom
      } else if (mode === 'talk') {
        // 話している間: LaRa のそばへ寄る。頭の上に吹き出し、下に入力欄が入るように、画面のまん中より少し下に立たせる
        const p = this.resident!.position
        rad = THREE.MathUtils.clamp(rc.radius * 0.6, 7.5, 14)
        goal.set(p.x, p.y + 0.5 + 0.1 * 2 * rad * Math.tan(THREE.MathUtils.degToRad(this.fovBase) / 2), p.z)
        rad *= l.zoom
      } else if (mode === 'follow') {
        // 桟橋の上では海の方まで、橋をわたったら小島まで、ついていく（ふだんは、砂浜の手前まで）
        const p = this.resident!.position, [fx, fz] = followAt(p.x, p.z)
        goal.set(fx, 0.6, fz)
        rad = THREE.MathUtils.clamp(rc.radius * 0.94, 9, 28) * l.zoom
      } else { const [x, z] = this.roomTurn(this.yaw); goal.set(rc.target.x + x, rc.target.y, rc.target.z + z) }
      // 指で動かして決めた場所は、見たまま（いつもの場所 = LaRa が動いても、ずれた分を足し直す）
      // LaRa が遠くへ歩いて行ったら「向きを戻す」を出す（noteLook）
      if (this.panHold && !this.lookBack && !this.panBack) { l.panX = this.panHold.x - goal.x; l.panZ = this.panHold.z - goal.z; this.noteLook() }
      if (l.panX || l.panZ) { const [x, z] = panTarget(goal.x, goal.z, l.panX, l.panZ); goal.x = x; goal.z = z }
      // 島ぜんたいが入るところより遠くへは、引かない（LaRa が出入りして、いつもの距離が変わっても）
      if (mode === 'room' || mode === 'follow') rad = Math.min(rad, Math.max(this.allCam.radius, rad / l.zoom * LOOK.zoomMax))
    }
    if (k < 1 && !turning && goal.distanceToSquared(this.target) < 1e-6 && Math.abs(rad - this.radius) < 1e-3 && Math.abs(pit - this.pitch) < 1e-4) return
    if (k >= 1) { this.target.copy(goal); this.radius = rad; this.pitch = pit }
    else { this.target.lerp(goal, k); this.radius += (rad - this.radius) * k; this.pitch += (pit - this.pitch) * k }
    this.updateCamera()
    this.applyFog()
    this.placeSun()
    this.needsRender = true
  }
  /** 家具のページを開く前に、その家具へカメラを寄せる（ms かけて）。寄り終わったら解決する */
  focusOn(id: Hotspot, ms = 300): Promise<void> {
    const g = this.pickList().find((h) => h.userData.hot === id)
    if (!g || this.opts.reducedMotion) return Promise.resolve()
    const box = new THREE.Box3().setFromObject(g)
    // ページへ移れば画面ごと作り直される。移らなかったとき（すぐ戻った など）のために、少ししたら元へ戻す
    this.focus = { target: box.getCenter(new THREE.Vector3()), radius: this.radius * 0.5, until: this.clock.elapsedTime + 1.5 }
    this.invalidate()
    return new Promise((res) => window.setTimeout(res, ms))
  }
  /** 外での毎フレーム: 道に沿って歩く → 着いたらすること → しばらくしたら次へ（何回かしたらお店へ帰る） */
  private updateOutside(t: number, dt: number) {
    const fig = this.figure!, p = this.resident!.position, o = this.out
    const paused = t < this.pauseUntil
    let walking = false, facing: number | null = null
    if (!paused && o.path.length) {
      const [tx, tz] = o.path[0], dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz)
      if (dist > 0.02) {
        const step = Math.min(dist, dt * (this.isleOn ? ISLE_RUN : this.clothesOn ? 2.3 : 1.6))
        p.x += (dx / dist) * step; p.z += (dz / dist) * step
        facing = Math.atan2(dx, dz); walking = true
      } else {
        o.path.shift()
        walking = o.path.length > 0 || !!o.seat
        // 曲がり角でときどき立ち止まって、きょろきょろ
        if (o.path.length && !o.home && !this.isleOn && !this.opts.reducedMotion && Math.random() < 0.12) this.pauseUntil = t + 0.8 + Math.random() * 0.8
      }
      // デッキに上がる・降りるときは、なめらかに高さを変える
      p.y += (groundY(p.x, p.z) - p.y) * Math.min(1, dt * 14)
    } else if (!paused && o.seat) {
      // 最後に座面へ上がる
      const d = this.tmp.copy(o.seat).sub(p), dist = d.length()
      if (dist > 0.02) { p.add(d.normalize().multiplyScalar(Math.min(dist, dt * 1.2))); walking = true }
      else { p.copy(o.seat); o.seat = null }
    }
    // すべり台: 上りきったら、すべって、また上る（その間の場所と歩き方は rideSlide が決める）
    const sliding = !paused && !this.opts.reducedMotion && this.onSlide()
    if (sliding) { const r = this.rideSlide(p, dt); walking = r.walking; facing = r.facing }
    else if (this.park) this.park.high = false
    if (paused && t < this.turnedUntil) facing = this.faceYaw
    this.stepSound(t, walking, groundKind(p.x, p.z))
    let arrived = !walking && !paused
    // 着いたときの処理で、そのまま次の場所へ歩き出すことがある（ドアを出て、呼ばれた場所へ）。そのときは「着いた」の続きはしない
    if (arrived && this.arrivedAt < 0) { this.arriveOutside(t); if (this.arrivedAt < 0) arrived = false }
    if (this.findAt && t > this.findAt) this.foundTreasure(true)
    const spot = o.spot
    if (arrived) {
      if (spot) facing = t < this.turnedUntil && !SEATED_POSES.includes(spot.pose) ? this.faceYaw : spot.face
      if (sliding) facing = spot!.face
      if (o.home === 'open') {
        // ドアの前で、壁と屋根が外れるのを待ってから、玄関マットへ入る
        facing = Math.PI
        if (this.shellK < 0.2) { o.home = 'enter'; o.path = [[NODES.door[0], NODES.door[2]]]; this.arrivedAt = -1 }
      } else if (o.home === 'enter') { this.enterInside(); return }
      else if (!o.home) {
        if (this.gesture && t > this.gesture.until) this.gesture = null
        const standing = !spot || ['gaze', 'lookaround', 'water'].includes(spot.pose)
        if (!this.opts.reducedMotion && standing && !this.gesture && !this.react && t > this.nextGesture) {
          this.nextGesture = t + 5 + Math.random() * 4
          const r = Math.random()
          // 傘をさしているときは、伸びや小さなジャンプはしない（鼻歌だけ）
          if (this.umbrellaUp()) { if (r < 0.4) this.showEmote('♪') }
          else if (r < 0.25) this.gesture = { pose: 'stretch', until: t + 2.4 }
          else if (r < 0.5) { this.gesture = { pose: 'hop', until: t + 1.2 }; this.showEmote('♪') }
          else if (r < 0.7) this.showEmote('♪')
        }
        // 釣りを見ている間は、桟橋から動かない
        if (!this.opts.reducedMotion && t > this.nextSwitch && !((this.fishOn || this.skyWatch) && spot?.id === 'pier') && !(this.gachaOn && spot?.id === 'gacha') && !(this.farmOn && spot?.id === 'farm') && !(this.scopeOn && spot?.id === 'lookout') && !(this.isleOn && spot?.id === 'islet') && !(this.castleOn && spot?.id === 'castle') && !(this.starsOn && spot?.id === 'stars') && !((this.tunesOn || this.tuneRun) && spot?.id === 'tunes') && !(this.kitesOn && spot?.id === 'kite') && !((this.rollsOn || this.rollBoard?.rolling) && spot?.id === 'roll') && !(this.clothesOn && spot?.id === 'laundry') && !(sliding && this.park?.high)) this.nextOutside()
      }
    }
    if (this.react && t > this.react.until) this.react = null
    const pose = paused ? this.react?.pose ?? (t < this.turnedUntil ? 'stand' : 'lookaround') : arrived ? this.react?.pose ?? this.gesture?.pose ?? spot?.pose ?? 'stand' : undefined
    // ベンチでウクレレをひいている間は、お店の中と同じ拍で音を鳴らす
    this.actSound(t, pose)
    // 音あそび: 歌の拍・たたいた拍でおどる
    const dance = arrived && !paused && !this.react && spot?.id === 'tunes' ? this.tuneDance(t) : null
    // ハンモックで寝ている間は、布をそっとゆらす（ごろごろする体と同じ拍。降りたら止める）
    if (this.onSwing()) this.rideSwing(p)
    if (this.onParkSwing()) this.rideParkSwing(p)
    if (this.hammockCloth) {
      const swing = pose === 'lie' && spot?.id === 'hammock' && !this.opts.reducedMotion ? Math.sin(t * 1.6) * 0.09 : 0
      this.hammockCloth.rotation.x += (swing - this.hammockCloth.rotation.x) * Math.min(1, dt * 6)
    }
    fig.update(t, dt, {
      walking, facing, reduced: !!this.opts.reducedMotion, pose: dance ? 'dance' : pose, dance: dance ?? undefined, skip: false, sleepSide: this.sleepSide,
      waving: !walking && !!this.react?.waving, brewing: false, sleeping: false, worried: this.worried,
    })
    this.updateEmote(dt)
    this.needsRender = true
  }
  /** 外の場所に着いた: 小物を持ち、気持ちマーク、いる時間を決める */
  private arriveOutside(t: number) {
    this.arrivedAt = t
    const o = this.out, s = o.spot
    if (o.home === 'walk') { o.home = 'open'; return }
    if (o.home) return
    if (!s) {
      // ドアを出たところ: 呼ばれた場所があればそこへ、なければひと呼吸してから気ままに
      if (o.then) {
        const [x, z] = o.then, at = this.findGoing ? this.treasure?.at : null
        o.then = null
        // 浜辺に落ちているものを拾いに出てきたときは、そこでしゃがむ
        if (at) this.outWalk([x, z], this.findSpot([x, z], at), true)
        // 釣りを見に出てきたときは、桟橋の先で見ている
        else if ((this.fishOn || this.skyWatch) && x === PIER_WATCH[0] && z === PIER_WATCH[1]) this.outWalk(PIER_WATCH, OUT_SPOTS.pier)
        else if (this.gachaOn && x === GACHA.watch[0] && z === GACHA.watch[1]) this.outWalk(GACHA.watch, OUT_SPOTS.gacha)
        else if (this.farmOn && x === FARM.watch[0] && z === FARM.watch[1]) this.outWalk(FARM.watch, FARM_WATCH)
        else if (this.castleOn && x === CASTLE.watch[0] && z === CASTLE.watch[1]) this.castleWalk()
        else if (this.starsOn && x === STARTENT.watch[0] && z === STARTENT.watch[1]) this.starsWalk()
        else if (this.tunesOn && x === TUNES.watch[0] && z === TUNES.watch[1]) this.tunesWalk()
        else if (this.kitesOn && x === KITE.watch[0] && z === KITE.watch[1]) this.kitesWalk()
        else if (this.rollsOn && x === ROLL.watch[0] && z === ROLL.watch[1]) this.rollsWalk()
        else if (this.clothesOn && x === CLOTHES.behind[0] && z === CLOTHES.behind[1]) this.clothesWalk()
        else if (this.scopeOn && x === LOOKOUT.watch[0] && z === LOOKOUT.watch[1]) this.outWalk(LOOKOUT.watch, OUT_SPOTS.lookout)
        else this.outWalk([x, z], { id: 'stroll', at: [x, z], face: this.yaw, pose: 'lookaround', emote: '♪', stay: [6, 9] })
      }
      else this.nextSwitch = t + 0.6
      return
    }
    // 落ちているものの前に着いた: しゃがんで、ひと呼吸してから拾う
    if (this.findGoing) this.findAt = t + 0.9
    this.setResidentProp(this.umbrellaUp() ? 'umbrella' : s.prop ?? 'none')
    this.tuneStroll = s.id === 'tunes' && !this.tunesOn && this.tuneNew ? t + 0.9 : 0
    this.rollStroll = s.id === 'roll' && !this.rollsOn ? t + 1.1 : 0
    if (s.emote) this.showEmote(this.mode === 'night' && s.id === 'sea' && this.wx.sky === 'clear' ? '☆' : s.emote)
    const [a, b] = s.stay
    this.nextSwitch = Math.max(this.nextSwitch, t + a + Math.random() * (b - a))
    this.nextGesture = t + 4 + Math.random() * 4
  }
  /** 外で次にすることを、時間帯ごとの選ばれやすさで選ぶ（同じことは続けない）。何回かしたら、お店へ帰る */
  private nextOutside() {
    const o = this.out
    if (o.left <= 0 || this.forcedActivity()) { this.goInside(); return }
    o.left--
    // ときどき、原っぱに置いた物のところへ（雨や雪の日は行かない）
    if (this.yardList.length && this.wx.fall === 0 && Math.random() < YARD_VISIT && this.visitYard()) return
    const pick = this.pickOutside()
    const spot = OUT_SPOTS[pick]
    this.outWalk(pick === 'stroll' ? STROLL_POINTS[Math.floor(Math.random() * STROLL_POINTS.length)] : spot.at, spot)
  }
  /** 外で次にすること: 天気と時間帯の予定から選ぶ。テラスの家具を使うこと（ベンチ・ハンモック）は、その家具が届いてから */
  private pickOutside(skipHere = true): OutActivity {
    const plan = (this.umbrellaUp() ? OUT_PLAN_RAIN : this.wx.fall > 0 ? OUT_PLAN_SNOW : OUT_PLAN[lifePart(this.hourNow())]).filter(([a]) => this.terraceShown >= (OUT_NEEDS[a] ?? 0) && (this.tree?.level ?? -1) >= (OUT_TREE[a] ?? -1) && (!OUT_DECOR[a] || this.decorOn.has(OUT_DECOR[a])) && (a !== 'farm' || this.farmList.some(Boolean)) && (a !== 'castle' || !!this.castle && countOf(this.castle.castle) > 0) && (a !== 'tunes' || !!this.tuneNew) && (a !== 'kite' || this.kiteList.length > 0) && (a !== 'ship' || this.isle?.partCount === SHIP_PARTS.length))
    const w = plan.filter(([a]) => !skipHere || a !== this.out.spot?.id || plan.length < 2)
    let r = Math.random() * w.reduce((sum, [, n]) => sum + n, 0), pick = w[w.length - 1][0]
    for (const [a, n] of w) { r -= n; if (r <= 0) { pick = a; break } }
    return pick
  }
  /**
   * 確認用: 外で次にすることを n 回選んでみて、出てきた行動の種類を返す（LaRa は動かさない）。
   * いまいる場所も数える: 「同じことは続けない」を入れると、LaRa がたまたまそこにいるかどうかで、答えが変わってしまう
   */
  debugOutsidePicks(n: number): OutActivity[] { return [...new Set(Array.from({ length: n }, () => this.pickOutside(false)))] }
  /** デバッグ用: 外にいる LaRa に、その行動の場所へ歩いていってもらう（着いたら、いつもどおりそこで過ごす。stay を渡すと、その秒数いる） */
  debugOutGoto(a: OutActivity, stay?: number) {
    if (!this.resident || this.area !== 'outside' || this.out.home) return
    this.out.left = Math.max(this.out.left, 1)
    this.outWalk(OUT_SPOTS[a].at, stay ? { ...OUT_SPOTS[a], stay: [stay, stay] } : OUT_SPOTS[a])
  }
  /** デバッグ用: 外にいる LaRa に、地面のその場所へ歩いていってもらう（地面をタップしたのと同じ。立てない所なら、近くの立てる所へ） */
  debugOutWalk(x: number, z: number) {
    if (!this.resident || this.area !== 'outside' || this.out.home) return
    const at = nearestFree(x, z)
    this.out.left = Math.max(this.out.left, 1)
    this.outWalk(at, { id: 'stroll', at, face: this.yaw, pose: 'lookaround', emote: '♪', stay: [6, 9] })
  }
  /** 外のある場所へ歩き出す（spot が null なら着いたら立つだけ。座る場所なら、最後に座面へ上がる） */
  private outWalk(to: [number, number], spot: OutSpot | null, find = false) {
    if (!this.resident) return
    this.findGoing = find; this.findAt = 0; this.yardVisiting = null
    const p = this.resident.position
    this.out.path = findOutsidePath([p.x, p.z], to)
    this.out.spot = spot
    this.out.dest = this.out.path[this.out.path.length - 1] ?? to
    this.out.seat = spot?.seat ? new THREE.Vector3(...spot.seat) : null
    if (this.park) { this.park.u = 0; this.park.high = false }
    this.arrivedAt = -1; this.gesture = null; this.react = null; this.pauseUntil = 0
    this.setResidentProp(this.umbrellaUp() ? 'umbrella' : 'none')
    this.invalidate()
  }
  /** 浜辺に落ちているものを置く（null で片づける）。at は砂浜の上の場所 */
  setTreasure(at: [number, number] | null) {
    const tr = this.treasure
    if (!tr) return
    tr.at = at; tr.goneAt = -1; this.findAt = 0
    if (!at) this.findGoing = false
    tr.g.visible = !!at
    if (at) { tr.g.position.set(at[0], 0, at[1]); tr.body.scale.setScalar(1); tr.glint.scale.setScalar(0.62); tr.glint.material.opacity = 0.95 }
    this.invalidate()
  }
  /** 浜辺に落ちているものが、まだそこにあって、LaRa も拾いに向かっていない */
  treasureWaiting(): boolean {
    const tr = this.treasure
    return !!tr?.at && tr.goneAt < 0 && !this.findGoing
  }
  /**
   * 外にいる LaRa に、ある場所まで歩いてもらう（テラスに届いた家具を見せに行く）。ドアを出るところなら、出てから向かう。
   * いまは行けない（お店の中・帰る途中・拾いものの途中・話を聞いている・釣りや夜空やガチャを見ている）ときは false
   */
  leadTo(dest: [number, number]): boolean {
    if (!this.resident || this.area !== 'outside' || this.out.home || this.findGoing || this.listening || this.fishOn || this.skyWatch || this.closeUp) return false
    if (!this.out.spot && this.out.path.length) { this.out.then = dest; return true }
    const [x, z] = nearestFree(dest[0], dest[1])
    this.outWalk([x, z], { id: 'stroll', at: [x, z], face: this.yaw, pose: 'lookaround', emote: '♪', stay: [6, 9] })
    return true
  }
  /** 拾いに行くときに立つ場所と向き（落ちているものの方を向いてしゃがむ） */
  private findSpot(stand: [number, number], at: [number, number]): OutSpot {
    return { id: 'shells', at: stand, face: Math.atan2(at[0] - stand[0], at[1] - stand[1]), pose: 'crouch', stay: [4, 6] }
  }
  /**
   * 浜辺に落ちているものをタップ: LaRa が歩いていって、しゃがんで拾う（お店の中にいたら、ドアから出て向かう）。
   * LaRa が動けないとき（寝ている・話を聞いている・家具に寄っている・お店へ入るところ・動きを減らす設定）は、その場で拾える
   */
  private tapTreasure() {
    const tr = this.treasure
    if (!tr?.at || tr.goneAt >= 0) return
    this.bounces.push({ g: tr.g, t: 0 }); this.opts.onSound?.({ kind: 'tap' })
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    const o = this.out
    const cannot = !this.resident || !!this.opts.reducedMotion || this.listening || !!this.focus || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
    if (cannot) { this.foundTreasure(false); return }
    const [x, z] = tr.at, stand = nearestFree(x - 0.5, z)
    if (this.area === 'inside') { this.goOutside(stand); this.findGoing = true }
    else {
      // 帰る途中なら引き返す
      if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
      this.outWalk(stand, this.findSpot(stand, [x, z]), true)
      this.showEmote('!')
    }
    if (this.tapMarker) { this.tapMarker.position.set(x, 0.02, z); this.tapMarker.visible = true; this.tapMarkerT = 0 }
    this.invalidate()
  }
  /** 拾った: きらっと消えて、呼び出し側に知らせる（アルバムに入れる・LaRa のひとこと） */
  private foundTreasure(byLara: boolean) {
    const tr = this.treasure
    if (!tr?.at || tr.goneAt >= 0) return
    this.findGoing = false; this.findAt = 0
    tr.goneAt = this.lastT
    if (this.opts.reducedMotion) { tr.g.visible = false; tr.at = null }
    if (byLara) { this.gesture = { pose: 'hop', until: this.lastT + 1.2 }; this.showEmote('☆') }
    else this.opts.onSound?.({ kind: 'emote', ch: '☆' })
    this.opts.onFind?.(byLara)
    this.invalidate()
  }
  // ---------- 桟橋の釣り（進め方は features/home/useFishing.ts。ここは絵とカメラと、見に来る LaRa） ----------
  // ---------- 夜空（決まりは features/home/events.ts、絵は skyFx.ts） ----------
  /** 今の夜空（null = 昼・くもり・何も無い）。tsukimi = お月見の夜（月を大きく） */
  setSkyShow(show: SkyShow | null, tsukimi = false) {
    this.skyShow = show; this.skyTsukimi = tsukimi
    if (show && !this.skyFx) {
      this.skyFx = new SkyFx(!!this.opts.reducedMotion, (e) => this.opts.onSound?.(e))
      this.skyFx.onEvent = (e) => this.skyReact(e)
      this.skyFx.setFigures(this.skyFigures)
      this.scene.add(this.skyFx.group)
    }
    this.skyFx?.set(show, this.skyWatch, tsukimi)
    this.invalidate()
  }
  /**
   * 夜空を見る（true）/ やめる: カメラが桟橋のつけ根から海の上の空を見上げる。LaRa は動けるなら桟橋の先で、いっしょに見る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも空は見られる）
   */
  setSkyWatch(on: boolean) {
    if (this.skyWatch === on) return
    if (on && this.fishOn) this.setFishing(false)
    if (on) this.endPlays('fish', 'sky')
    this.skyWatch = on
    this.skyFx?.set(this.skyShow, on, this.skyTsukimi)
    // 置き竿は、夜空を見る間だけ片づける（空を見上げる画面のまん中に、竿とうきが立ってしまうので）
    const f = this.fish
    if (f) { if (f.rod.parent) f.rod.parent.visible = !on; f.float.visible = !on; f.line.visible = !on }
    if (on) {
      const o = this.out
      const cannot = !this.resident || !!this.opts.reducedMotion || this.listening || !!this.focus || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
      if (!cannot) {
        if (this.area === 'inside') this.goOutside(PIER_WATCH)
        else {
          if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
          if (o.spot?.id !== 'pier') this.outWalk(PIER_WATCH, OUT_SPOTS.pier)
        }
      }
    } else {
      // いつもの向き・見下ろす角へ戻す（指で見まわしていた分も、いったん戻す）
      this.lookBack = true
      if (this.out.spot?.id === 'pier') this.nextSwitch = this.lastT + 2
    }
    this.invalidate()
  }
  /** いま流れ星が見えている（見えなくなって 2.5 秒以内も、まにあったことにする） */
  /** 夜空に出す、自分で作った星座（features/home/stars.ts。あたらしい順） */
  setSkyFigures(list: readonly SkyFigure[]) { this.skyFigures = list; this.skyFx?.setFigures(list); if (this.skyWatch) this.invalidate() }
  /** 確認用: 夜空に出ている星座の数 */
  debugSkyFigures() { return this.skyFx?.figureCount ?? 0 }
  skyMeteorNow(): boolean { return !!this.skyFx && this.skyWatch && this.clock.elapsedTime - this.skyFx.lastMeteor < 2.5 }
  /** 流れ星・花火に、桟橋で見ている LaRa が反応する（ときどき） */
  private skyReact(e: 'meteor' | 'burst') {
    if (!this.skyWatch || this.area !== 'outside' || this.out.spot?.id !== 'pier' || !this.figure) return
    if (e === 'meteor') { this.showEmote('!'); return }
    const r = Math.random()
    if (r < 0.22) { this.gesture = { pose: 'hop', until: this.lastT + 1.1 }; this.showEmote('♪') }
    else if (r < 0.4) this.showEmote('!')
  }
  // ---------- 行事の日の飾り・あらしのあとに流れついたもの（決まりは features/home/events.ts、形は eventPieces.ts） ----------
  /** 行事の日の飾りを出す（null = しまう）。お店の入口の右の角（季節の飾りのとなり）と、テラスのテーブル */
  setDayEvent(id: DayEventId | null) {
    if (id === this.dayEventOn) return
    this.dayEventOn = id
    for (const [k, g] of this.eventDecor) g.visible = k === id
    if (id && !this.eventDecor.has(id) && this.seasonGroup && this.outRoot) {
      const { g, place } = buildEventDecor(id, this.kit())
      // 角の飾りは季節の飾りのまとまりに入れる（屋根を下ろすと一緒に隠れる）。お月見はテラスのテーブルの上（マグのとなり）
      if (place === 'corner') this.seasonGroup.add(g)
      else { g.position.set(TABLE[0], DECK.h + 0.68, TABLE[1]); this.outRoot.add(g) }
      this.eventDecor.set(id, g)
    }
    this.shadowDirty = true
    this.invalidate()
  }
  /** 波打ちぎわに流れついたものを置く（拾われて、もう無いものは渡さない）。消えたものは、拾われたところなら跳ねてから消える */
  setDrift(items: { id: string; at: [number, number] }[]) {
    const ids = new Set(items.map((i) => i.id))
    for (const [id, d] of this.driftItems) if (!ids.has(id) && d.goneAt < 0) d.g.visible = false
    for (const it of items) {
      let d = this.driftItems.get(it.id)
      if (!d) {
        const g = this.hot('drift'); g.userData.drift = it.id
        // 浜辺の上で見つけやすいように、少し大きめに。上に小さな光
        const body = new THREE.Group(); body.scale.setScalar(1.45); g.add(body)
        buildDrift(it.id, body, this.kit())
        if (!this.driftGlint && this.treasure) this.driftGlint = new THREE.SpriteMaterial({ map: this.treasure.glint.material.map, transparent: true, depthWrite: false, opacity: 0.85 })
        if (this.driftGlint) { const gl = new THREE.Sprite(this.driftGlint); gl.scale.setScalar(0.4); gl.position.y = 0.62; gl.raycast = () => {}; g.add(gl) }
        this.finishHot(g); this.outRoot?.add(g)
        d = { g, goneAt: -1 }; this.driftItems.set(it.id, d)
      }
      const [x, z] = it.at
      d.g.position.set(x, groundY(x, z), z); d.g.scale.setScalar(1); d.g.visible = true; d.goneAt = -1
    }
    this.shadowDirty = true
    this.invalidate()
  }
  /** 流れついたものを押した: 小さく跳ねて消える（動きを減らす設定では、すぐ消える）。拾うのは呼び出し側 */
  private tapDrift(g: THREE.Group) {
    const id = g.userData.drift as string | undefined, d = id ? this.driftItems.get(id) : undefined
    if (!id || !d || d.goneAt >= 0) return
    d.goneAt = this.lastT
    if (this.opts.reducedMotion) d.g.visible = false
    this.opts.onSound?.({ kind: 'tap' })
    try { navigator.vibrate?.(10) } catch { /* noop */ }
    this.opts.onDrift?.(id)
    this.invalidate()
  }
  private stepDrift(t: number) {
    for (const d of this.driftItems.values()) {
      if (d.goneAt < 0 || !d.g.visible) continue
      const k = (t - d.goneAt) / 0.6
      if (k >= 1) { d.g.visible = false; this.shadowDirty = true; continue }
      d.g.position.y = groundY(d.g.position.x, d.g.position.z) + Math.sin(Math.PI * k) * 0.45
      d.g.scale.setScalar(Math.max(0.01, 1 - k * k))
      this.needsRender = true
    }
  }
  /** 確認用: 流れついたものを押せる画面の位置（無い・拾われた・画面の外・陰になっているなら null） */
  debugDriftScreenPos(id: string): { x: number; y: number } | null {
    const d = this.driftItems.get(id)
    if (!d || !this.shown(d.g) || d.goneAt >= 0) return null
    return this.tapPosOf(d.g, this.pickList())
  }

  /** デバッグ・テスト用: いま流れ星を 1 つ流す */
  debugMeteor() { if (this.skyFx && this.skyWatch) { this.skyFx.meteorNow(this.clock.elapsedTime); this.invalidate() } }
  /** 夜空を見るカメラ（画面の形ごと。確認用に差しかえられる） */
  private skyViewNow(): SkyView { return this.skyViewTry ?? skyView(this.camera.aspect) }
  /** 確認用: 夜空を見るカメラを、場所・向き（az 右へ・up 見上げる）・画角で差しかえる（null で元へ） */
  debugSkyView(v: { pos: [number, number, number]; az: number; up: number; fov: number } | null) {
    this.skyViewTry = v ? skyViewAt(v.pos, v.az, v.up, v.fov) : null
    this.invalidate()
  }

  /**
   * 釣りを始める（true）/ 終える: カメラが桟橋の先へ向く。LaRa は動けるなら桟橋まで見に来る
   * （寝ている・話を聞いている・動きを減らす設定 などのときは来ない。それでも釣りはできる）
   */
  setFishing(on: boolean) {
    if (this.fishOn === on) return
    if (on && this.skyWatch) this.setSkyWatch(false)
    if (on) this.endPlays('fish', 'sky')
    this.fishOn = on
    this.lookNear()
    if (on) {
      const o = this.out
      const cannot = !this.resident || !!this.opts.reducedMotion || this.listening || !!this.focus || this.findGoing || lifePart(this.hourNow()) === 'sleep' || (this.area === 'outside' && (o.home === 'open' || o.home === 'enter'))
      if (!cannot) {
        if (this.area === 'inside') this.goOutside(PIER_WATCH)
        else {
          // 帰る途中なら引き返す
          if (o.home === 'walk') { o.home = false; o.left = Math.max(o.left, 1); this.notifyArea() }
          if (o.spot?.id !== 'pier') this.outWalk(PIER_WATCH, OUT_SPOTS.pier)
        }
      }
    } else {
      this.fishSet('rest')
      // 見ていた LaRa は、ひと呼吸おいてから次のことへ
      if (this.out.spot?.id === 'pier') this.nextSwitch = this.lastT + 2
    }
    this.invalidate()
  }
  /** うきのようすを変える（size: 近づいてくる魚の影の大きさ。cast のときに渡す） */
  fishSet(phase: FishPhase, size = 1) {
    const f = this.fish
    if (!f || (f.phase === phase && phase !== 'cast')) return
    // 釣り糸が海に入っていないときは、沈む・釣れる・逃げるは起きない
    if ((phase === 'bite' || phase === 'catch' || phase === 'miss') && (f.phase === 'rest' || f.phase === 'catch' || f.phase === 'miss')) return
    const t = this.clock.elapsedTime
    if (phase === 'cast') { f.size = size; f.landed = false; f.orbit = Math.random() * 6.28; f.nibbleAt = -9 }
    f.phase = phase; f.at = t
    const still = !!this.opts.reducedMotion
    if (this.resident && this.out.spot?.id === 'pier' && this.arrivedAt >= 0 && !still) {
      // 見ている LaRa: かかったら「!」、釣れたら小さく跳ねて「☆」
      if (phase === 'bite') this.showEmote('!')
      else if (phase === 'catch') { this.gesture = { pose: 'hop', until: this.lastT + 1.2 }; this.showEmote('☆') }
    }
    // いっしょに見ている友達も、釣れたらよろこぶ
    if (phase === 'catch' && this.friend?.area === 'outside' && !this.friend.path.length && !still) this.friend.react = { pose: 'hop', until: this.lastT + 1.2 }
    if (phase === 'bite') { this.fishRing(true); try { navigator.vibrate?.(30) } catch { /* noop */ } }
    if (phase === 'miss') this.fishRing(false)
    this.invalidate()
  }
  /** うきが「ちょん」と動く（まだ引かない）。魚の影が一瞬寄ってくる */
  fishNibble() {
    const f = this.fish
    if (!f || f.phase !== 'wait') return
    f.nibbleAt = this.clock.elapsedTime
    this.fishRing(false)
    this.invalidate()
  }
  /** 水の輪をひとつ広げる（big: 沈んだとき・着水のとき） */
  private fishRing(big: boolean) {
    const f = this.fish
    if (!f) return
    const r = f.rings.reduce((a, b) => (a.at <= b.at ? a : b))
    r.at = this.clock.elapsedTime; r.big = big; r.m.visible = true
  }
  /** 釣りの絵を動かす: 竿の傾き → 竿の先 → うき・糸・水の輪・魚の影・はねる魚（動きを減らす設定では、動かさずに決まった姿へ） */
  private stepFishing(t: number, dt: number) {
    const f = this.fish
    if (!f) return
    const still = !!this.opts.reducedMotion
    const [wx, wz] = FLOAT_AT, k = t - f.at, ease = (u: number) => u * u * (3 - 2 * u)
    // 竿の傾き
    let tilt = ROD_TILT.rest
    if (f.phase === 'cast') tilt = !still && k < 0.28 ? ROD_TILT.rest - 0.3 : ROD_TILT.wait
    else if (f.phase === 'wait') tilt = ROD_TILT.wait
    else if (f.phase === 'miss') tilt = k < 0.35 ? ROD_TILT.wait : k < 0.8 ? ROD_TILT.up + 0.25 : ROD_TILT.rest
    else if (f.phase === 'bite') tilt = ROD_TILT.bite + (still ? 0 : Math.sin(t * 34) * 0.025)
    else if (f.phase === 'catch') tilt = ROD_TILT.up
    f.rod.rotation.x += (tilt - f.rod.rotation.x) * (still || dt === 0 ? 1 : Math.min(1, dt * (f.phase === 'catch' || f.phase === 'cast' ? 11 : 7)))
    f.rod.updateWorldMatrix(true, true)
    const tip = f.tip.getWorldPosition(this.tmp), fp = f.float.position
    // ぶら下がっているときのうきの場所（竿の先の下で、少しゆれる）
    const hx = tip.x + (still ? 0 : Math.sin(t * 1.3) * 0.03), hy = tip.y - ROD_HANG, hz = tip.z
    let shadowA = 0, sx = wx, sz = wz, heading = 0
    f.jump.visible = false
    if (f.phase === 'rest') { fp.set(hx, hy, hz); f.float.rotation.z = 0 }
    else if (f.phase === 'cast') {
      // 竿の先から海へ、山なりに飛んでいく → ぽちゃん
      const u = still ? 1 : Math.min(1, k / 0.8), e = ease(u)
      fp.set(hx + (wx - hx) * e, hy + (FLOAT_Y - hy) * e + Math.sin(Math.PI * u) * 1.1, hz + (wz - hz) * e)
      if (u >= 1) { f.phase = 'wait'; f.at = t; f.landed = true; this.fishRing(true); this.opts.onSound?.({ kind: 'plop' }) }
    } else if (f.phase === 'wait') {
      const nib = t - f.nibbleAt
      const dip = nib < 0.4 ? Math.sin((Math.PI * nib) / 0.4) * 0.075 : 0
      fp.set(wx, FLOAT_Y + (still ? 0 : Math.sin(t * 2.1) * 0.012) - dip, wz); f.float.rotation.z = still ? 0 : Math.sin(t * 1.7) * 0.07
      // 魚の影: うきのまわりを、だんだん近づきながら回る。ちょんのときは、すっと寄る
      if (!still) {
        f.orbit += dt * 0.9
        const r = nib < 0.5 ? 0.3 : Math.max(0.6, 1.7 - k * 0.22)
        sx = wx + Math.cos(f.orbit) * r; sz = wz + Math.sin(f.orbit) * r * 0.8; heading = f.orbit + Math.PI / 2
        shadowA = 0.3 * Math.min(1, k / 0.8)
      }
    } else if (f.phase === 'bite') {
      fp.set(wx, FLOAT_Y - 0.15 + (still ? 0 : Math.sin(t * 26) * 0.012), wz); f.float.rotation.z = 0.25
      shadowA = 0.38; heading = f.orbit + Math.PI / 2
      if (!still && f.rings.every((r) => t - r.at > 0.5)) this.fishRing(true)
    } else if (f.phase === 'catch') {
      // 竿が上がって、うきは竿の先へ。魚が水からはねて、桟橋の上へ
      const u = still ? 1 : Math.min(1, k / 0.75), e = ease(Math.min(1, u * 1.5))
      fp.set(wx + (hx - wx) * e, FLOAT_Y + (hy - FLOAT_Y) * e, wz + (hz - wz) * e); f.float.rotation.z = 0
      if (u > 0.04 && u < 1) {
        f.jump.visible = true
        const jx = ROD_BASE[0] - 0.32, jz = ROD_BASE[1] + 0.02
        f.jump.position.set(wx + (jx - wx) * u, 0.1 + (PIER.h + 0.2) * u + Math.sin(Math.PI * u) * 1.5, wz + (jz - wz) * u)
        f.jump.rotation.set(0, 0.6, Math.sin(t * 22) * 0.5 + u * 2.4); f.jump.scale.set(1.9 * f.size, 0.8 * f.size, 0.5 * f.size)
      }
      if (u >= 1) { f.phase = 'rest'; f.at = t }
    } else {
      // miss: うきがぽこっと浮いて、影はすっと逃げていく → うきは竿の先へ戻る
      f.float.rotation.z = 0
      if (still || k >= 1) { fp.set(hx, hy, hz); f.phase = 'rest'; f.at = t }
      else if (k < 0.35) fp.set(wx, FLOAT_Y + Math.sin((Math.PI * k) / 0.35) * 0.1, wz)
      else { const e = ease((k - 0.35) / 0.65); fp.set(wx + (hx - wx) * e, FLOAT_Y + (hy - FLOAT_Y) * e + Math.sin(Math.PI * e) * 0.35, wz + (hz - wz) * e) }
      if (!still && k < 0.9) { const r = 0.15 + k * 3.4; sx = wx + Math.cos(f.orbit) * r; sz = wz + Math.sin(f.orbit) * r; heading = f.orbit; shadowA = 0.36 * (1 - k / 0.9) }
    }
    // 魚の影（細長いだ円。泳ぐ向きに合わせる）
    f.shadow.visible = shadowA > 0.01
    if (f.shadow.visible) { f.shadow.position.set(sx, -0.044, sz); f.shadow.rotation.z = -heading; f.shadow.scale.set(2.3 * f.size, 0.9 * f.size, 1); f.shadow.material.opacity = shadowA }
    // 糸: 竿の先から、うきの頭まで
    const pos = f.line.geometry.getAttribute('position') as THREE.BufferAttribute
    pos.setXYZ(0, tip.x, tip.y, tip.z); pos.setXYZ(1, fp.x, fp.y + 0.26, fp.z); pos.needsUpdate = true
    // 水の輪: 広がりながら消える
    let ringing = false
    for (const r of f.rings) {
      if (!r.m.visible) continue
      const age = t - r.at, life = r.big ? 1.1 : 0.8
      if (age > life || still) { r.m.visible = false; continue }
      r.m.scale.setScalar(1 + age * (r.big ? 4.2 : 2.4)); r.m.material.opacity = (r.big ? 0.85 : 0.6) * (1 - age / life); ringing = true
    }
    if (this.fishOn || ringing || f.phase !== 'rest' || Math.abs(f.rod.rotation.x - ROD_TILT.rest) > 0.002) this.needsRender = true
  }
  /** 確認用: ガチャのようす（機械が画面のどこに見えるか・まわしているか・LaRa が見に来ているか） */
  private gachaState() {
    const m = this.gacha
    if (!m) return null
    m.g.getWorldPosition(this.tmp); this.tmp.y += 0.7; this.tmp.project(this.camera)
    const r = this.el.getBoundingClientRect()
    return {
      on: this.gachaOn, ready: this.gachaReady, turning: m.at >= 0, capsule: m.capsule.visible, watching: this.out.spot?.id === 'gacha' && this.arrivedAt >= 0, wear: this.wear,
      screen: { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height },
    }
  }
  /** 確認用: 釣りのようす（うきが画面のどこに見えるか・LaRa が見に来ているか） */
  private fishingState() {
    const f = this.fish
    if (!f) return null
    this.tmp.copy(f.float.position).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return {
      on: this.fishOn, phase: f.phase, landed: f.landed, size: f.size, tilt: f.rod.rotation.x, float: f.float.position.toArray(),
      screen: { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height },
      shadow: f.shadow.visible, jump: f.jump.visible, watching: this.out.spot?.id === 'pier' && this.arrivedAt >= 0,
    }
  }

  /** 外の地面の点が、画面のどこに見えるか（落ちているものの置き場所を、画面に見えている砂浜から選ぶのに使う） */
  groundScreenPos(x: number, z: number): { x: number; y: number } {
    this.tmp.set(x, groundY(x, z), z).project(this.camera)
    const r = this.el.getBoundingClientRect()
    return { x: r.left + ((this.tmp.x + 1) / 2) * r.width, y: r.top + ((1 - this.tmp.y) / 2) * r.height }
  }
  /**
   * 何もない所をタップ: 外の地面（庭・浜辺・テラス・海）なら、LaRa がそこへ歩いていく（お店の中にいたら、ドアから出て向かう）。
   * 外にいるときにお店（壁・屋根・中の床）をタップしたら、お店へ帰る。
   * 建物や家具・木の向こう側の地面は数えない（手前にある物をタップしたことにする）
   */
  private tapGround(e: PointerEvent) {
    // 話している間に、ほかの所をタップ: 会話をしまうだけ（LaRa は、自分のしていたことに戻る）
    if (this.listening) { this.opts.onAway?.(); return }
    // 釣りの間は、海や地面に触れても LaRa を呼ばない（うきを見ている LaRa が、歩いていってしまわないように）
    if (!this.resident || this.focus || this.fishOn || this.closeUp) return
    const r = this.el.getBoundingClientRect()
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
    const hit = this.ray.intersectObjects([...this.outGround, ...this.blockers()], true)[0]
    if (!hit) return
    if (!this.outGround.includes(hit.object) || inRoom(hit.point.x, hit.point.z)) {
      if (this.area !== 'outside' || this.out.home) return
      this.opts.onSound?.({ kind: 'mark' }); this.showEmote('!')
      this.goInside()
      try { navigator.vibrate?.(8) } catch { /* noop */ }
      return
    }
    if (this.area === 'outside' && this.out.home) return
    const [x, z] = nearestFree(hit.point.x, hit.point.z)
    if (this.area === 'inside') { if (lifePart(this.hourNow()) === 'sleep') { this.showEmote('z'); return } this.goOutside([x, z]) }
    else this.outWalk([x, z], { id: 'stroll', at: [x, z], face: this.yaw, pose: 'lookaround', emote: '♪', stay: [6, 9] })
    if (this.tapMarker) { this.tapMarker.position.set(x, groundY(x, z) + 0.02, z); this.tapMarker.visible = true; this.tapMarkerT = 0 }
    // LaRa を呼んだ: 動かした場所は見たまま（押したところは画面の中。LaRa のほうから、歩いてくる）
    this.opts.onSound?.({ kind: 'mark' }); this.opts.onCall?.()
    if (this.area === 'outside') this.showEmote('!')
    try { navigator.vibrate?.(8) } catch { /* noop */ }
  }
  /** 島の動き: 寄せては返す泡、海のきらめき、タップの目印 */
  private animateOutside(t: number, dt: number) {
    for (const f of this.outFoam) {
      const k = Math.sin(t * 0.7 + (f.userData.ph as number))
      f.scale.setScalar(1 + k * 0.011); f.material.opacity = 0.55 + 0.3 * k
    }
    for (const g of this.outGlints) g.material.opacity = Math.max(0, Math.sin(t * 1.3 + (g.userData.ph as number))) * 0.5
    // 浜辺に落ちているもの: 光がゆっくりまたたく。拾われたら、きらっと大きくなって消える
    const tr = this.treasure
    if (tr?.g.visible) {
      if (tr.goneAt >= 0) {
        const k = Math.min(1, (t - tr.goneAt) / 0.45)
        tr.glint.scale.setScalar(0.62 + k * 0.9); tr.glint.material.opacity = 1 - k; tr.body.scale.setScalar(Math.max(0.001, 1 - k))
        if (k >= 1) { tr.g.visible = false; tr.at = null }
      } else {
        const p = 0.5 + 0.5 * Math.sin(t * 3.1)
        tr.glint.scale.setScalar(0.52 + 0.2 * p); tr.glint.material.opacity = 0.7 + 0.3 * p
        tr.glint.position.y = 0.55 + 0.05 * Math.sin(t * 1.7); tr.glint.material.rotation = Math.sin(t * 0.9) * 0.35
      }
    }
    if (this.tapMarker?.visible) {
      this.tapMarkerT += dt
      const k = Math.min(1, this.tapMarkerT / 1.2)
      this.tapMarker.material.opacity = 0.9 * (1 - k); this.tapMarker.scale.setScalar(1 + k * 0.8)
      if (k >= 1) this.tapMarker.visible = false
    }
  }
  /** 足音のきっかけ: 歩いている間、足が地面に着くたびに 1 回（歩く動きと同じ拍） */
  private stepSound(t: number, walking: boolean, surface: Surface) {
    const n = Math.floor((t * 9) / Math.PI)
    if (walking && n !== this.beat.step) this.opts.onSound?.({ kind: 'step', surface })
    this.beat.step = n
  }
  /** くり返す仕草の音のきっかけ: ウクレレ（下ろす・上げる）、ボールでぽよん、ほうきでさっさっ。仕草の動きと同じ拍で */
  private actSound(t: number, pose: LaraPose | undefined) {
    if (this.opts.reducedMotion) return
    // うたっている間は、伴奏もうたの中に入っている。ウクレレをおいたら（歩き出したら）、うたもやめる
    if (this.singUntil) {
      if (t < this.singUntil && pose === 'strum') return
      if (t < this.singUntil) this.opts.onSound?.({ kind: 'song', id: null })
      if (this.singProp) { this.singProp = false; this.setResidentProp(this.umbrellaUp() ? 'umbrella' : 'none') }
      this.singUntil = 0; this.beat.act = pose === 'strum' ? 0 : -1   // 歌い終わったら、いつもの伴奏にもどる（続けて歌わない）
    }
    // 自分からウクレレをひくときも、持っているうたを、ときどき歌う
    if (pose === 'strum' && this.beat.act < 0 && this.songs.length && Math.random() < 0.6) {
      const id = this.songs[Math.floor(Math.random() * this.songs.length)]
      this.opts.onSound?.({ kind: 'song', id }); this.singUntil = t + songSeconds(id); this.showEmote('♪')
      return
    }
    const every = pose === 'strum' ? Math.PI / 9 : pose === 'ballBounce' ? Math.PI / 4.4 : pose === 'sweep' ? Math.PI / 4 : 0
    if (!every) { this.beat.act = -1; this.beat.strum = 0; return }
    const n = Math.floor(t / every)
    if (n === this.beat.act) return
    const first = this.beat.act < 0
    this.beat.act = n
    // ウクレレは拍がそろっていてほしいので、「次の拍」を時刻つきで先に頼んでおく（静かなときは画面を 24fps に間引いていて、その場で鳴らすと拍がよれる）
    if (pose === 'strum') this.opts.onSound?.({ kind: 'strum', n: this.beat.strum++, in: (n + 1) * every - t })
    else if (!first) this.opts.onSound?.({ kind: pose === 'sweep' ? 'sweep' : 'boing' })   // 始めた瞬間は鳴らさず、次の拍から
  }
  /** 見えているか（親までさかのぼって確かめる） */
  private shown(o: THREE.Object3D | null): boolean {
    for (; o; o = o.parent) if (!o.visible) return false
    return true
  }
  /**
   * 今タップできる物: 見えている物だけ（下がっている壁の黒板やコルクボードは数えない）。
   * 壁と屋根がかぶさっている間は、お店の中の家具と、中にいる友達はタップできない。ドアは、外から見ているときだけ
   */
  private pickList(): THREE.Group[] {
    const closed = this.shellK > 0.5
    const inside = (o: THREE.Object3D | null) => { for (; o; o = o.parent) if (o === this.roomGroup) return true; return false }
    return this.hotspots.filter((g) => this.shown(g) && (closed ? !(inside(g) || (g === this.friend?.group && this.friend.area === 'inside')) : g.userData.hot !== 'door'))
  }
  /** 地面のタップをさえぎる物: お店（部屋・壁・屋根）。下がっている壁と外してある屋根は、ぺたんこなので当たらない */
  private blockers(): THREE.Object3D[] {
    return [this.roomGroup, this.shellWalls, this.shellRoof].filter((o): o is THREE.Group => !!o)
  }
  /** テスト用: 外の地面の点が画面のどこに見えるか */
  debugOutsideScreenPos(x: number, z: number): { x: number; y: number } { return this.groundScreenPos(x, z) }
  /**
   * テスト用: いま画面に見えていて、タップすれば LaRa が歩いていける地面を、LaRa のまわりから探す。
   * 画面の位置（x, y）と、歩いていく先（dest）を返す。LaRa は外を気ままに歩き、カメラもついていくので、
   * 決め打ちの場所は木や家具・お店の陰に入ることがある。ok を渡すと、その画面の位置が使えるか（ボタンが重なっていないか）を
   * そちらで確かめる（そのときは画面の端でもよい）。around を渡すと、LaRa のまわりではなく、その場所のまわりから探す
   */
  debugFreeGround(ok?: (x: number, y: number) => boolean, around?: [number, number]): { x: number; y: number; dest: [number, number] } | null {
    if (!this.resident) return null
    const [cx, cz] = around ?? [this.resident.position.x, this.resident.position.z], r = this.el.getBoundingClientRect()
    const blockers = this.blockers()
    for (const d of around ? [0, 0.6, 1.2, 1.8, 2.4] : [2.4, 3.2, 1.7]) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d
      if (inRoom(x, z)) continue
      // 物のそば・海の中は避ける（行き先が、空いている所へずらされる）
      const [fx, fz] = nearestFree(x, z)
      if (Math.hypot(fx - x, fz - z) > 0.05) continue
      this.tmp.set(x, groundY(x, z), z).project(this.camera)
      // 画面の端は避ける（見出しやボタンが重なっている）。重なりを ok で確かめるときは、画面の中ならよい
      if (ok ? Math.abs(this.tmp.x) > 0.95 || Math.abs(this.tmp.y) > 0.95 : Math.abs(this.tmp.x) > 0.7 || this.tmp.y > 0.5 || this.tmp.y < -0.4) continue
      this.ndc.set(this.tmp.x, this.tmp.y); this.ray.setFromCamera(this.ndc, this.camera)
      if (this.ray.intersectObjects(this.pickList(), true).length) continue
      const hit = this.ray.intersectObjects([...this.outGround, ...blockers], true)[0]
      if (!hit || !this.outGround.includes(hit.object) || inRoom(hit.point.x, hit.point.z)) continue
      const sx = r.left + ((this.tmp.x + 1) / 2) * r.width, sy = r.top + ((1 - this.tmp.y) / 2) * r.height
      if (ok && !ok(sx, sy)) continue
      return { x: sx, y: sy, dest: nearestFree(hit.point.x, hit.point.z) }
    }
    return null
  }
  /** テスト用: 指で見まわしたのと同じように、向き（いつもの向きからの角）・見下ろす角のずれ・寄り具合を決める。壁もすぐ合わせる */
  debugLook(to: { yaw?: number; pitch?: number; zoom?: number; pan?: [number, number] }) {
    this.lookBy({ yaw: to.yaw === undefined ? 0 : wrapAngle(this.yawBase + to.yaw - this.yaw), pitch: to.pitch === undefined ? 0 : to.pitch - this.look.pitch, zoom: to.zoom === undefined ? 1 : to.zoom / this.look.zoom, panX: to.pan ? to.pan[0] - this.look.panX : 0, panZ: to.pan ? to.pan[1] - this.look.panZ : 0 })
    this.stepSight(this.clock.elapsedTime); this.stepShell(9)
    for (let i = 0; i < 12; i++) this.stepWalls(0.1)
    this.faceYaw = this.yaw
  }
  /** デバッグ用: 歩かずに、すぐ外（ドアの前）/ 中（玄関マット）へ */
  debugArea(a: 'inside' | 'outside') {
    if (!this.resident) return
    if (a === 'outside') { if (this.area !== 'outside') { this.out.then = null; this.stepOut(true) } }
    else if (this.area !== 'inside') this.enterInside(true)
  }

  /** 描き直す（部屋・服・照明・小物が変わったとき。影も描き直す） */
  private invalidate() { this.needsRender = true; this.shadowDirty = true }
  /** テスト用: WebGL を取り上げられたふりをする */
  debugLoseContext() { this.renderer.getContext().getExtension('WEBGL_lose_context')?.loseContext() }
}

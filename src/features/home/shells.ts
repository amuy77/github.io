/**
 * 貝がらとカタログ（お買いもの）。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - **貝がら**は、ゲームの中だけのお金。釣り（catchShells）・浜辺のたからもの（FIND_SHELLS）・
 *   来た日のおまけ（VISIT_SHELLS。LaRa Club ではお店でスタンプを押した日、お店側では今日の記録をつけた日）でたまる。
 *   本物のお金では買えない・減るのは自分で使ったときだけ・期限は無い
 * - **カタログ**は毎日、島とつりのもの 4 つ（dailyCatalog）・お店の中のもの 4 つ（dailyRoomCatalog）・原っぱのもの 4 つ（dailyYardCatalog）。
 *   日付だけで決まるので、だれが見ても同じ。島とつりは 4 日、お店の中は 6 日、原っぱは 3 日あれば、ぜんぶの品がいちどは並ぶ
 * - 買ったもの（owned）は無くならない。飾り（decor）は島の決まった場所に置かれて、しまうこともできる。うき（float）は釣りのうきが替わる。
 *   お店の中のもの（家具 furn・かべ飾り art・かべ紙 wall・ゆか floor・ラグ rug）は、模様替え（room.ts）で自分で置く。
 *   原っぱのもの（yard）は、原っぱの好きなマスに自分で置く（yard.ts。1 回買えば、いくつも置ける）
 * - えさのおかわり（BAIT_PACK）は 1 日 1 回
 * - 島のお客さんのお礼（gift）と、来店ガチャのもの（gacha）は買えない。もらったら、同じ owned に入る（receive）
 * この端末に覚える（サーバーには送らない）。絵は ShopArt.tsx、3D は shop3d/shopScene.ts（setDecor / setFloat / setYard）、画面は ShellsUI.tsx
 */
import { isBig, type Fish, type FishRarity } from './fishing'

/** decor: 島に置く飾り / float: 釣りのうき / wear: LaRa と LuRu が身につけるもの / song: LaRa のうた / お店の中（模様替え）: furn 家具・art かべ飾り・wall かべ紙・floor ゆか・rug ラグ / yard: 原っぱに置くもの */
export type ItemKind = 'decor' | 'float' | 'wear' | 'song' | 'yard' | RoomKind
export type RoomKind = 'furn' | 'art' | 'wall' | 'floor' | 'rug'
const ROOM_KINDS: readonly ItemKind[] = ['furn', 'art', 'wall', 'floor', 'rug']
/** お店の中に置くもの（模様替えで使うもの）か */
export const isRoomKind = (k: ItemKind): k is RoomKind => ROOM_KINDS.includes(k)
export interface ShopItem {
  id: string
  name: string
  kind: ItemKind
  /** 貝がらの数 */
  price: number
  /** 置かれる場所（「桟橋」「砂浜」「海」「つりのうき」「お店の中」「かべ」「かべ紙」「ゆか」「ラグ」「原っぱ」） */
  where: string
  /** 買ったときの LaRa のひとこと（吹き出し 1 つ。22 文字まで） */
  line: string
  note: string
  /** 島のお客さんからのお礼の品（guests.ts の id）。カタログには並ばず、買えない */
  gift?: string
  /** 来店ガチャ（gacha.ts）から出てくるもの。カタログには並ばず、買えない */
  gacha?: true
  /** はじめから、みんな持っているもの（yard.ts の STARTER）。カタログには並ばず、買えない */
  starter?: true
}
/** 貝がらで買えるもの（カタログに並ぶもの）か */
export const isForSale = (i: ShopItem) => !i.gift && !i.gacha && !i.starter

export const ITEMS: readonly ShopItem[] = [
  // ---------- 釣りのうき ----------
  { id: 'float-hyuganatsu', name: '日向夏のうき', kind: 'float', price: 12, where: 'つりのうき', line: '日向夏の色だね。いい香り', note: '宮崎生まれのくだもの、日向夏の色のうき。' },
  { id: 'float-duck', name: 'あひるのうき', kind: 'float', price: 20, where: 'つりのうき', line: 'ぷかぷか、あひるさん', note: 'うきの代わりに、あひるが浮かぶ。' },
  { id: 'float-star', name: 'ほしのうき', kind: 'float', price: 25, where: 'つりのうき', line: '海に、星がひとつ', note: '暗い海でも、よく見える。' },
  { id: 'float-moon', name: '三日月のうき', kind: 'float', price: 40, where: 'つりのうき', line: 'ララのしるしのうきだよ', note: 'LaRa のしるし、三日月のかたち。' },
  // ---------- 島の飾り ----------
  { id: 'ring', name: 'うきわ', kind: 'decor', price: 15, where: '桟橋', line: 'うきわ、桟橋にかけたよ', note: 'しましまのうきわ。桟橋の杭にかけておく。' },
  { id: 'castle', name: '砂のお城', kind: 'decor', price: 20, where: '砂浜', line: '砂のお城、できた！', note: '波が来ても、くずれないお城。' },
  { id: 'buoy', name: 'ブイ', kind: 'decor', price: 25, where: '海', line: '沖に、ブイを浮かべたよ', note: '波にゆられて、暗くなると小さく光る。' },
  { id: 'deckchair', name: 'デッキチェア', kind: 'decor', price: 30, where: '砂浜', line: 'ここで、ひとやすみしよう', note: '海を見ながら、ひとやすみ。LaRa も、ときどき寝ころぶ。' },
  { id: 'flag', name: '三日月の旗', kind: 'decor', price: 35, where: '桟橋', line: '旗、かっこいいでしょ', note: '桟橋の入口に立つ、LaRa のしるしの旗。' },
  { id: 'campfire', name: 'たき火', kind: 'decor', price: 45, where: '砂浜', line: '暗くなったら、火をつけるね', note: '夕方から夜に、火がともる。LaRa も、あたりに来る。' },
  { id: 'lights', name: '桟橋のあかり', kind: 'decor', price: 60, where: '桟橋', line: '夜の桟橋が、明るくなるよ', note: '夕方になると、ぽつぽつ灯る。' },
  { id: 'boat', name: '小さなボート', kind: 'decor', price: 80, where: '海', line: 'ボートだ！どこへ行こう', note: '桟橋のそばに、つないである。' },
  { id: 'lighthouse', name: '小さな灯台', kind: 'decor', price: 150, where: '海', line: '灯台だ！夜が楽しみだね', note: '夜になると、海をゆっくり照らす。' },
  // ---------- お店の中: 家具（模様替えで、好きな場所に置く） ----------
  { id: 'sidetable', name: '花のサイドテーブル', kind: 'furn', price: 15, where: 'お店の中', line: '花をかざったよ。いいでしょ', note: '小さな丸いテーブルに、ハイビスカスの花びん。' },
  { id: 'plant', name: 'ゴムの木', kind: 'furn', price: 20, where: 'お店の中', line: '水やりは、まかせてね', note: 'つやつやの葉っぱの鉢植え。LaRa が、ときどき水をやる。' },
  { id: 'cushion', name: 'ビーズクッション', kind: 'furn', price: 25, where: 'お店の中', line: 'ふかふか！ここで本を読もう', note: '体がすっぽり沈む、大きなクッション。LaRa が、本を読みにくる。' },
  { id: 'lamp', name: 'フロアランプ', kind: 'furn', price: 30, where: 'お店の中', line: '暗くなったら、つけるね', note: 'ラタンのかさのランプ。夕方から、ぽっと灯る。' },
  { id: 'plush', name: 'くじらのぬいぐるみ', kind: 'furn', price: 35, where: 'お店の中', line: 'くじらさん、よろしくね', note: '大きなくじらのぬいぐるみ。LaRa が、ときどき話しかける。' },
  { id: 'record', name: 'レコードプレーヤー', kind: 'furn', price: 50, where: 'お店の中', line: 'この曲、すき。おどっちゃう', note: 'レコードが、くるくる回る。LaRa が、つい踊りだす。' },
  { id: 'aquarium', name: '水槽', kind: 'furn', price: 70, where: 'お店の中', line: '小さな海が、お店に来たよ', note: '小さな魚が泳ぐ水槽。LaRa が、じっと眺めにくる。' },
  { id: 'stove', name: 'まきストーブ', kind: 'furn', price: 80, where: 'お店の中', line: 'さむい日は、あったまろう', note: '夕方から夜と、寒い季節に火が入る。LaRa も、あたりにくる。' },
  { id: 'telescope', name: '望遠鏡', kind: 'furn', price: 100, where: 'お店の中', line: '夜になったら、星を見よう', note: '暗くなると、LaRa が星をのぞきにくる。' },
  // ---------- お店の中: かべ飾り ----------
  { id: 'art-sea', name: '海の絵', kind: 'art', price: 20, where: 'かべ', line: '海の絵、いい色でしょ', note: '青い海と白い雲を描いた、小さな絵。' },
  { id: 'wreath', name: '貝がらのリース', kind: 'art', price: 25, where: 'かべ', line: '貝がらで、リースを作ったよ', note: '浜辺の貝がらを、まるくつないだリース。' },
  { id: 'clock', name: 'かべ時計', kind: 'art', price: 30, where: 'かべ', line: 'これで、時間がわかるね', note: '本当の時刻で動く、木の時計。' },
  { id: 'gyotaku', name: '魚拓', kind: 'art', price: 40, where: 'かべ', line: '大物の魚拓だよ。えっへん', note: '釣りの思い出。墨でうつした、大きな魚。' },
  { id: 'neon', name: '三日月のネオン', kind: 'art', price: 60, where: 'かべ', line: '夜に光るよ。たのしみ', note: 'LaRa のしるしの三日月。暗くなると、やさしく光る。' },
  // ---------- お店の中: かべ紙・ゆか・ラグ（替えると、すぐ変わる。いつものにも戻せる） ----------
  { id: 'wall-mint', name: 'ミントのかべ', kind: 'wall', price: 30, where: 'かべ紙', line: 'ミント色、さわやかだね', note: 'かべの板を、ミント色にぬる。' },
  { id: 'wall-sunset', name: '夕やけのかべ', kind: 'wall', price: 40, where: 'かべ紙', line: '夕やけの色に、ぬったよ', note: '下から上へ、夕やけの色がうつろう。' },
  { id: 'wall-wave', name: '波もようのかべ', kind: 'wall', price: 40, where: 'かべ紙', line: '波のもよう、海みたいだね', note: '白いかべに、青い波のもよう。' },
  { id: 'wall-star', name: '星空のかべ', kind: 'wall', price: 60, where: 'かべ紙', line: 'お店の中に、星空だよ', note: '紺色のかべに、星と三日月。' },
  { id: 'floor-white', name: '白い板のゆか', kind: 'floor', price: 30, where: 'ゆか', line: '白いゆか、明るくなったね', note: '白くぬった板のゆか。お店が明るくなる。' },
  { id: 'floor-check', name: '市松タイルのゆか', kind: 'floor', price: 40, where: 'ゆか', line: 'タイルのゆか、カフェっぽい', note: 'ミントと白の、市松もようのタイル。' },
  { id: 'floor-herring', name: 'ヘリンボーンのゆか', kind: 'floor', price: 45, where: 'ゆか', line: 'この並べ方、おしゃれでしょ', note: '木を、ななめに組んで並べたゆか。' },
  { id: 'rug-wave', name: '波のラグ', kind: 'rug', price: 20, where: 'ラグ', line: '波のラグを、しいたよ', note: '青い波がぐるりと回る、まるいラグ。' },
  { id: 'rug-hyuganatsu', name: '日向夏のラグ', kind: 'rug', price: 25, where: 'ラグ', line: '日向夏みたいな、まるいラグ', note: '輪切りの日向夏のかたち。' },
  { id: 'rug-moon', name: '三日月のラグ', kind: 'rug', price: 35, where: 'ラグ', line: 'ララのしるしのラグだよ', note: '紺色に、からし色の三日月。' },
  // ---------- 原っぱに置くもの（好きなマスに、自分で置く。いくつまで置けるかは yard.ts の YARD_SPECS） ----------
  { id: 'yard-hibiscus', name: 'ハイビスカスのなえ', kind: 'yard', price: 0, where: '原っぱ', line: 'お花、うえていいの？やった', note: 'はじめから持っている、赤いハイビスカス。原っぱに 12 こまで。', starter: true },
  { id: 'yard-himawari', name: 'ひまわり', kind: 'yard', price: 15, where: '原っぱ', line: 'ララより、せが高い', note: '夏の花。原っぱに 12 こまで置ける。' },
  { id: 'yard-fence', name: '木のさく', kind: 'yard', price: 20, where: '原っぱ', line: 'ならべると、おうちみたい', note: 'ならべると、つながる白いさく。原っぱに 40 こまで。' },
  { id: 'yard-stone', name: '飛び石', kind: 'yard', price: 15, where: '原っぱ', line: 'ぴょんぴょんする石だよ', note: '上を歩ける、丸い石。原っぱに 30 こまで。' },
  { id: 'yard-brick', name: 'れんがの道', kind: 'yard', price: 25, where: '原っぱ', line: '道ができた。どこ行こう', note: 'ならべると、道になる。原っぱに 40 こまで。' },
  { id: 'yard-hyuganatsu', name: '日向夏のなえ木', kind: 'yard', price: 40, where: '原っぱ', line: '実がなるまで、まってる', note: '黄色い実がなる、小さな木。原っぱに 6 こまで。' },
  { id: 'yard-palm', name: 'ヤシの木', kind: 'yard', price: 35, where: '原っぱ', line: 'これ、LuRu じゃないよ', note: '宮崎らしい、小さめのヤシの木。原っぱに 6 こまで。' },
  { id: 'yard-bench', name: '木のベンチ', kind: 'yard', price: 30, where: '原っぱ', line: 'すわるの、とくいだよ', note: 'LaRa が、ときどき座りに来る。原っぱに 4 つまで。' },
  { id: 'yard-lantern', name: 'ランタン', kind: 'yard', price: 30, where: '原っぱ', line: '夜になったら、つくからね', note: '暗くなると、ぽっと灯る。原っぱに 8 つまで。' },
  { id: 'yard-pond', name: '小さな池', kind: 'yard', price: 60, where: '原っぱ', line: '池に、ララがもうひとりいる', note: 'はすの葉がうかぶ、まるい池。原っぱに 2 つまで。' },
  { id: 'yard-picnic', name: 'ピクニックテーブル', kind: 'yard', price: 50, where: '原っぱ', line: 'おやつ、のせていい？', note: '木のテーブルと、長いいす。原っぱに 2 つまで。' },
  { id: 'yard-tent', name: 'しましまのテント', kind: 'yard', price: 80, where: '原っぱ', line: 'ここ、ララのへやにする', note: 'ミントと白の、三角のテント。原っぱに 1 つ。' },
  { id: 'yard-windmill', name: '風車', kind: 'yard', price: 100, where: '原っぱ', line: '目がまわるまで見てた', note: 'はねが、ゆっくり回る。原っぱに 1 つ。' },
  // ---------- 島のお客さんからのお礼（なかよくなると、もらえる。カタログには並ばない） ----------
  { id: 'turtle-stool', name: 'ウミガメのいす', kind: 'furn', price: 0, where: 'お店の中', line: 'ナギさんのいす。大事にするね', note: 'ナギがくれた、甲羅のかたちの小さないす。', gift: 'nagi' },
  { id: 'imo-basket', name: 'おいものかご', kind: 'furn', price: 0, where: 'お店の中', line: 'おいも、いいにおいがする', note: 'コウがくれた、海で洗ったおいものかご。', gift: 'kou' },
  { id: 'cape-art', name: '岬の夕やけの絵', kind: 'art', price: 0, where: 'かべ', line: 'ミサキちゃんの好きな夕やけ', note: 'ミサキがくれた、都井岬の夕やけと馬の絵。', gift: 'misaki' },
  // ---------- 来店ガチャ（お店に来た日に 1 回まわせる。カタログには並ばない） ----------
  { id: 'wear-ribbon', name: 'しっぽのリボン', kind: 'wear', price: 0, where: 'LaRa のしっぽ', line: 'しっぽがおしゃれになった', note: 'LaRa のしっぽにむすぶ、赤いリボン。', gacha: true },
  { id: 'wear-pochette', name: '日向夏のポシェット', kind: 'wear', price: 0, where: 'LaRa のかた', line: 'なに入れよう。おやつかな', note: 'まるい日向夏のかたちの、ななめがけ。', gacha: true },
  { id: 'wear-kazaguruma', name: 'かざぐるま', kind: 'wear', price: 0, where: 'LuRu のぼうし', line: 'LuRu のぼうし、まわってる', note: 'LuRu が遊びに来ると、ぼうしでくるくる回る。', gacha: true },
  { id: 'haniwa', name: 'はにわ', kind: 'decor', price: 0, where: 'お店の前', line: 'この人、ずっと口あいてる', note: '宮崎といえば、はにわ。お店の前に立っている。', gacha: true },
  { id: 'bubbles', name: 'しゃぼん玉', kind: 'decor', price: 0, where: 'お店の前', line: 'つかまえると、なくなるよ', note: 'ふわふわ、しゃぼん玉がとんでいく。', gacha: true },
  { id: 'fireflies', name: 'ほたるのあかり', kind: 'decor', price: 0, where: '花だんのそば', line: 'おしりが光ってる。いいな', note: '夜になると、花だんのまわりをほたるがとぶ。', gacha: true },
  { id: 'furin', name: '風りん', kind: 'decor', price: 0, where: 'テラス', line: 'ちりんって言った。だれ？', note: 'テラスの柱につるした、ガラスの風りん。', gacha: true },
  { id: 'luru-plush', name: 'LuRu のぬいぐるみ', kind: 'furn', price: 0, where: 'お店の中', line: '本物より、しずか', note: '小さくてやわらかい LuRu。いたずらはしない。', gacha: true },
  { id: 'duo-art', name: 'LaRa と LuRu の絵', kind: 'art', price: 0, where: 'かべ', line: 'ふたりで、かいたんだよ', note: '小さいころに、クレヨンでかいた絵。', gacha: true },
  { id: 'rug-palm', name: 'ヤシの葉のラグ', kind: 'rug', price: 0, where: 'ラグ', line: 'はっぱの上で、ねれる', note: 'ヤシの葉を、まるくならべたラグ。', gacha: true },
  { id: 'song-umi', name: 'なみのうた', kind: 'song', price: 0, where: 'LaRa のうた', line: 'なみの音を、まねしたの', note: 'LaRa がウクレレで作った、ゆっくりのうた。', gacha: true },
  { id: 'song-oyatsu', name: 'おやつのうた', kind: 'song', price: 0, where: 'LaRa のうた', line: '3時になると、うたいます', note: 'おなかがすくと出てくる、はずんだうた。', gacha: true },
  { id: 'yard-fountain', name: 'ふんすい', kind: 'yard', price: 0, where: '原っぱ', line: 'お水が、ずっとジャンプしてる', note: 'お水がはねる、白い石のふんすい。原っぱに 1 つ。', gacha: true },
  { id: 'yard-moonlamp', name: '三日月のランプ', kind: 'yard', price: 0, where: '原っぱ', line: 'お月さま、つかまえた', note: '夜になると光る、三日月のあかり。原っぱに 4 つまで。', gacha: true },
  { id: 'yard-kinoko', name: 'きのこのいす', kind: 'yard', price: 0, where: '原っぱ', line: '食べちゃだめなきのこ', note: 'LaRa が座りに来る、赤いきのこ。原っぱに 4 つまで。', gacha: true },
  { id: 'yard-kakashi', name: 'LuRu のかかし', kind: 'yard', price: 0, where: '原っぱ', line: '鳥さんも、だまされてる', note: 'LuRu にそっくりの、わらのかかし。原っぱに 1 つ。', gacha: true },
] as const

export const itemById = (id: string): ShopItem | undefined => ITEMS.find((i) => i.id === id)

// ---------- 貝がらのたまり方 ----------
const CATCH_SHELLS: Record<FishRarity, number> = { 1: 2, 2: 5, 3: 12, 4: 30 }
/** はじめて会えた生きものの、おまけ */
export const NEW_BONUS = 5
/** 浜辺のたからものを拾った日 */
export const FIND_SHELLS = 5
/** 来た日（スタンプを押した日・記録をつけた日）のおまけ */
export const VISIT_SHELLS = 10
/** えさのおかわり（1 日 1 回） */
export const BAIT_PACK = { n: 3, price: 10 }

/** 釣れたときにもらえる貝がら。めずらしいほど多い。大物は 1.5 倍、はじめては +NEW_BONUS。魚じゃないものは少し */
export function catchShells(f: Fish, size: number | null, isNew: boolean): number {
  const base = f.kind === 'other' ? (f.rarity >= 2 ? 3 : 1) : CATCH_SHELLS[f.rarity]
  return Math.ceil(base * (isBig(f, size) ? 1.5 : 1)) + (isNew ? NEW_BONUS : 0)
}

// ---------- 日替わりのカタログ ----------
/** 並ぶ順（うきと飾り、安いものと高いものが、毎日まざるように） */
export const CATALOG_ORDER = ['ring', 'float-hyuganatsu', 'deckchair', 'lights', 'castle', 'float-duck', 'flag', 'boat', 'buoy', 'float-star', 'campfire', 'lighthouse', 'float-moon'] as const
export const CATALOG_SIZE = 4
const dayNo = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000) }
/** お店の中のものが並ぶ順（家具・かべ飾り・かべ紙・ゆか・ラグ、安いものと高いものが、毎日まざるように。4 つずつ 6 日でひとまわり） */
export const ROOM_ORDER = [
  'sidetable', 'wall-mint', 'art-sea', 'rug-wave', 'cushion', 'floor-white', 'wreath', 'lamp', 'plant', 'wall-sunset', 'clock', 'record',
  'plush', 'floor-check', 'rug-hyuganatsu', 'aquarium', 'wall-wave', 'gyotaku', 'stove', 'floor-herring', 'rug-moon', 'neon', 'wall-star', 'telescope',
] as const
/** 原っぱのものが並ぶ順（安いものと高いものが、毎日まざるように。4 つずつ 3 日でひとまわり） */
export const YARD_ORDER = [
  'yard-himawari', 'yard-bench', 'yard-stone', 'yard-windmill', 'yard-fence', 'yard-hyuganatsu', 'yard-lantern', 'yard-pond', 'yard-brick', 'yard-palm', 'yard-picnic', 'yard-tent',
] as const
const daily = (order: readonly string[], date: string): ShopItem[] => {
  const n = order.length, start = (((dayNo(date) * CATALOG_SIZE) % n) + n) % n
  return Array.from({ length: CATALOG_SIZE }, (_, k) => itemById(order[(start + k) % n])!)
}
/** その日のカタログ（島とつりのもの 4 つ）。日付だけで決まる。並ぶ順を 4 つずつ進むので、4 日あればぜんぶの品がいちどは並ぶ */
export const dailyCatalog = (date: string): ShopItem[] => daily(CATALOG_ORDER, date)
/** その日のカタログ（お店の中のもの 4 つ）。6 日あれば、ぜんぶの品がいちどは並ぶ */
export const dailyRoomCatalog = (date: string): ShopItem[] => daily(ROOM_ORDER, date)
/** その日のカタログ（原っぱのもの 4 つ）。3 日あれば、ぜんぶの品がいちどは並ぶ */
export const dailyYardCatalog = (date: string): ShopItem[] => daily(YARD_ORDER, date)

// ---------- 持ちもの（端末に覚える） ----------
export interface ShellBook {
  /** いま持っている貝がら */
  n: number
  /** 買ったもの（id → 買った日） */
  owned: Record<string, string>
  /** しまってある飾り */
  off: string[]
  /** 使っているうき（null = いつもの赤と白） */
  float: string | null
  /** 「今日のぶん」を数えている日 */
  day: string | null
  /** 今日: たからものの貝がらをもらった / 来た日のおまけをもらった / えさのおかわりをした */
  find: boolean
  visit: boolean
  bait: boolean
  /** カタログを開いたことがある（まだなら、貝がらがたまったときに LaRa が 1 回だけ教える） */
  seen: boolean
}
const EMPTY: ShellBook = { n: 0, owned: {}, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }

export function readShells(key: string): ShellBook {
  try {
    const v = { ...EMPTY, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<ShellBook>) }
    return { ...v, n: Math.max(0, Math.floor(Number(v.n)) || 0), owned: v.owned && typeof v.owned === 'object' ? v.owned : {}, off: Array.isArray(v.off) ? v.off : [] }
  } catch { return { ...EMPTY } }
}
export function writeShells(key: string, b: ShellBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-shells'))
}

/** 日付が変わっていたら、「今日のぶん」を新しくする */
const onDay = (b: ShellBook, day: string): ShellBook => (b.day === day ? b : { ...b, day, find: false, visit: false, bait: false })
/** 貝がらをもらう */
export const earn = (b: ShellBook, n: number): ShellBook => ({ ...b, n: b.n + Math.max(0, Math.floor(n) || 0) })
/** 浜辺のたからものを拾った: 1 日 1 回。もうもらっていれば null */
export function gainFind(b: ShellBook, day: string): ShellBook | null {
  const t = onDay(b, day)
  return t.find ? null : { ...earn(t, FIND_SHELLS), find: true }
}
/** 浜辺のたからものを拾ったときに呼ぶ: 今日まだなら貝がらを足して覚える。もらえた数（0 か FIND_SHELLS）を返す */
export function takeFindShells(key: string, day: string): number {
  const next = gainFind(readShells(key), day)
  if (!next) return 0
  writeShells(key, next)
  return FIND_SHELLS
}
/** 来た日のおまけ: 1 日 1 回。もうもらっていれば null */
export function gainVisit(b: ShellBook, day: string): ShellBook | null {
  const t = onDay(b, day)
  return t.visit ? null : { ...earn(t, VISIT_SHELLS), visit: true }
}
/** あといくつ足りないか（足りていれば 0） */
export const shortBy = (b: ShellBook, price: number) => Math.max(0, price - b.n)
/** 買う。もう持っている・貝がらが足りないときは null。飾りはすぐ置かれ、うきはすぐ使う（お店の中のものを置くのは room.ts） */
export function buy(b: ShellBook, id: string, day: string): ShellBook | null {
  const item = itemById(id)
  if (!item || !isForSale(item) || b.owned[id] || b.n < item.price) return null
  return { ...b, n: b.n - item.price, owned: { ...b.owned, [id]: day }, off: b.off.filter((x) => x !== id), float: item.kind === 'float' ? id : b.float }
}
/** 今日は、えさのおかわりができるか */
export const baitOpen = (b: ShellBook, day: string) => !onDay(b, day).bait
/** 買えないものをもらう（島のお客さんのお礼・来店ガチャ）。もう持っていれば、そのまま */
export function receive(b: ShellBook, id: string, day: string): ShellBook {
  const item = itemById(id)
  if (!item || isForSale(item) || item.starter || b.owned[id]) return b
  return { ...b, owned: { ...b.owned, [id]: day }, off: b.off.filter((x) => x !== id) }
}
/** えさのおかわり（1 日 1 回）。今日はもうした・貝がらが足りないときは null */
export function buyBait(b: ShellBook, day: string): ShellBook | null {
  const t = onDay(b, day)
  if (t.bait || t.n < BAIT_PACK.price) return null
  return { ...t, n: t.n - BAIT_PACK.price, bait: true }
}
/** 飾りを置く（on）/ しまう。身につけるものは、つける / はずす */
export function setDecorOn(b: ShellBook, id: string, on: boolean): ShellBook {
  const kind = itemById(id)?.kind
  if (!b.owned[id] || (kind !== 'decor' && kind !== 'wear')) return b
  const off = b.off.filter((x) => x !== id)
  return { ...b, off: on ? off : [...off, id] }
}
/** うきを替える（null = いつもの赤と白）。持っていないうきには替えない */
export const setFloat = (b: ShellBook, id: string | null): ShellBook => (id === null || (b.owned[id] && itemById(id)?.kind === 'float') ? { ...b, float: id } : b)
/** いま島に置いてある飾り（カタログの順） */
export const decorShown = (b: ShellBook): string[] => ITEMS.filter((i) => i.kind === 'decor' && b.owned[i.id] && !b.off.includes(i.id)).map((i) => i.id)
/** いま身につけているもの（LaRa と LuRu） */
export const wearShown = (b: ShellBook): string[] => ITEMS.filter((i) => i.kind === 'wear' && b.owned[i.id] && !b.off.includes(i.id)).map((i) => i.id)
/** 持っている LaRa のうた */
export const songsOwned = (b: ShellBook): string[] => ITEMS.filter((i) => i.kind === 'song' && b.owned[i.id]).map((i) => i.id)
/** いま使っているうき（持っていなければ、いつものうき） */
export const floatShown = (b: ShellBook): string | null => (b.float && b.owned[b.float] ? b.float : null)
/** 持っているもの（カタログの順） */
export const ownedItems = (b: ShellBook): ShopItem[] => ITEMS.filter((i) => b.owned[i.id])
/** カタログがどこまでそろったか（ガチャのものは、ガチャの図鑑で数える: gacha.ts の gachaCount） */
export const ownedCount = (b: ShellBook) => ({ got: ownedItems(b).filter((i) => !i.gacha).length, all: ITEMS.filter((i) => !i.gacha && !i.starter).length })

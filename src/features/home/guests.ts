import { FISH, fishById, type FishBook } from './fishing'
import { ITEMS, itemById, type ShopItem } from './shells'

/**
 * 島のお客さん（LaRa のオリジナルの動物たち）。宮崎の海と岬から、日替わりで 1 ぴきずつ、お店の前の草地へ遊びに来る。
 * 話しかけると、その日の「お願い」をひとつ教えてくれる。かなえると、貝がら（ゲームの中だけ）と、なかよしのハートがもらえて、
 * ハートが GIFT_AT こたまると、その子だけのお礼の品（お店の中に置けるもの）をくれる。
 * かなえなくても何もなくならない（次の日は、また別の子の、別のお願い）。お願いは、その日のうちに、ふつうに遊んでいればかなうものだけ。
 * ここは決まりだけ（絵は shop3d/guestFigures.ts、画面は GuestUI.tsx、進め方は useGuest.ts）
 */

export type GuestId = 'nagi' | 'kou' | 'misaki'

export interface Guest {
  id: GuestId
  /** 名前 */
  name: string
  /** どんな生きものか（「アカウミガメ」など） */
  animal: string
  /** 紹介（シートの名前の下） */
  profile: string
  /** LaRa が呼ぶときの呼び方（「ナギさん」など） */
  call: string
  /** 仲よくなったときのお礼の品（shells.ts の ITEMS の id。カタログには並ばない） */
  gift: string
  /** 話し方（お願いの文の {x} には、魚・飾りの名前が入る） */
  say: {
    /** はじめて会ったとき */
    first: string
    /** 2 回目からのあいさつ（日ごとに 1 つ） */
    hello: string[]
    ask: Record<GuestAsk['kind'], string>
    /** お願いをかなえたとき */
    thanks: string[]
    /** お礼の品をわたすとき */
    gift: string
    /** 今日のお願いをかなえたあとに、もう一度話しかけたとき */
    after: string[]
  }
}

export const GUESTS: readonly Guest[] = [
  {
    id: 'nagi', name: 'ナギ', animal: 'アカウミガメ', call: 'ナギさん', gift: 'turtle-stool',
    profile: '遠くの海を旅してきた、のんびり屋のおばあちゃん。宮崎の砂浜で生まれた。',
    say: {
      first: 'はじめまして。ナギだよ。この浜で生まれたのさ',
      hello: ['今日も、いい波だねぇ', 'のんびり来たら、お昼になっちまった', 'ここの浜は、むかしと同じにおいがするねぇ'],
      ask: {
        fish: '{x}に、ひさしぶりに会いたいねぇ。釣れたら見せておくれ',
        find: '浜辺で光るもの、見つけたかい？ 見せておくれ',
        room: 'お店に{x}を置いてくれたら、うれしいねぇ',
        chat: '今日は、あんたたちの顔を見に来ただけさ',
      },
      thanks: ['ありがとうねぇ。長生きはするもんだ', 'いいものを見せてもらったよ'],
      gift: 'これは、お礼だよ。わたしの甲羅に似せた いすさ',
      after: ['もう少し、ここで日なたぼっこするよ', 'また明日も、来ようかねぇ'],
    },
  },
  {
    id: 'kou', name: 'コウ', animal: 'ニホンザル', call: 'コウくん', gift: 'imo-basket',
    profile: '幸島から来た、元気なおサル。海でおいもを洗って食べるのが得意。',
    say: {
      first: 'おいら、コウ！ おいも洗いの名人だよっ',
      hello: ['おいも、しょっぱくておいしいよ', 'へへ、また来ちゃった', '海の水で洗うと、おいしくなるんだ'],
      ask: {
        fish: '{x}って、どんな顔？ 釣って見せてよっ',
        find: '浜辺で、なんか光ってた！ 拾ったら見せてっ',
        room: 'お店に{x}ある？ 置いたら見せてよっ',
        chat: 'おいも洗ってたら、来ちゃった。あそぼ！',
      },
      thanks: ['すっげー！ ありがと！', 'へへっ、見せてくれてありがと！'],
      gift: 'これ、お礼！ 洗いたての、おいもだよっ',
      after: ['おいも、もう一個洗ってくる！', 'また明日も、あそぼうね！'],
    },
  },
  {
    id: 'misaki', name: 'ミサキ', animal: '御崎馬（都井岬の馬）', call: 'ミサキちゃん', gift: 'cape-art',
    profile: '岬の草原から、ぽくぽく歩いてきた子馬。はずかしがり屋で、夕やけが好き。',
    say: {
      first: 'あの…ミサキです。岬から、来ました',
      hello: ['ここの草も、おいしいです', 'また、来てしまいました…', '海の風が、気持ちいいですね'],
      ask: {
        fish: 'あの…{x}を、見てみたいです',
        find: '浜辺のきらきら…なんだろう。見てみたいです',
        room: 'お店に{x}があったら、見てみたいな…',
        chat: 'LaRa さんに、会いに来ました',
      },
      thanks: ['わあ…ありがとうございます', 'うれしいです。来てよかった'],
      gift: 'これ…お礼です。岬の夕やけを描きました',
      after: ['もう少しだけ、草を食べていきます', 'また、来てもいいですか'],
    },
  },
]
export const guestById = (id: string): Guest | undefined => GUESTS.find((g) => g.id === id)

/** お願いをかなえたときの貝がら（ゲームの中だけ） */
export const GUEST_THANKS = 15
/** お礼の品がもらえる、なかよしのハートの数 */
export const GIFT_AT = 3
/** なかよしのハートの上限 */
export const HEARTS_MAX = 10

// ---------- その日のお客さん ----------
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const dayNo = (date: string) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000)
/** 3 日ごとに 3 びきが 1 回ずつ来る（順番は日付で変わる）。区切りの前後で同じ子が続かない */
const PERMS: GuestId[][] = [['nagi', 'kou', 'misaki'], ['nagi', 'misaki', 'kou'], ['kou', 'nagi', 'misaki'], ['kou', 'misaki', 'nagi'], ['misaki', 'nagi', 'kou'], ['misaki', 'kou', 'nagi']]
function block(n: number): GuestId[] {
  const p = [...PERMS[hash(`guests/${n}`) % PERMS.length]]
  if (n > 0) {
    const prev = PERMS[hash(`guests/${n - 1}`) % PERMS.length]
    if (p[0] === prev[2]) [p[0], p[1]] = [p[1], p[0]]
  }
  return p
}
/** その日に来るお客さん（同じ日なら、どの端末でも同じ子） */
export function guestOfDay(date: string): Guest {
  const n = dayNo(date), b = Math.floor(n / 3)
  return guestById(block(b)[n - b * 3])!
}

// ---------- お願い ----------
/** fish: その魚を図鑑に入れる / find: 今日の浜辺のたからものを拾う / room: 持っている家具・かべ飾りをお店に置く / chat: おしゃべりするだけ */
export type GuestAsk = { kind: 'fish'; fish: string } | { kind: 'find' } | { kind: 'room'; item: string } | { kind: 'chat' }

/** その月に、いつでも（朝も夜も・どんな天気でも）釣れる、よくいる魚（お願いは、その日のうちにかなうものだけ） */
export function easyFish(month: number): string[] {
  return FISH.filter((f) => f.kind === 'fish' && f.rarity === 1 && !f.parts && !f.sky && !f.visit && (!f.months || f.months.includes(month))).map((f) => f.id)
}

export interface AskCtx {
  /** 今日の月（1〜12） */
  month: number
  /** 図鑑（まだ会っていない魚を、先にお願いする） */
  fish: FishBook
  /** 持っている家具・かべ飾り（お礼の品はのぞく）。しまってあるものを先に */
  owned: string[]
  /** そのうち、いまお店に置いてあるもの */
  placed: string[]
}
/** その日のお願いを決める（同じ日・同じ持ちものなら同じ。いちど決めたら useGuest が覚えておく） */
export function chooseAsk(guest: GuestId, date: string, ctx: AskCtx): GuestAsk {
  const h = hash(`${date}/${guest}/ask`)
  const fishAll = easyFish(ctx.month), fishNew = fishAll.filter((id) => !ctx.fish.caught[id])
  const fishList = fishNew.length ? fishNew : fishAll
  const stored = ctx.owned.filter((id) => !ctx.placed.includes(id))
  const roomList = stored.length ? stored : ctx.owned
  const kinds: [GuestAsk['kind'], number][] = [['fish', fishList.length ? 3 : 0], ['find', 2], ['room', roomList.length ? 2 : 0], ['chat', 1]]
  let r = h % kinds.reduce((s, [, n]) => s + n, 0), kind: GuestAsk['kind'] = 'chat'
  for (const [k, n] of kinds) { if (r < n) { kind = k; break } r -= n }
  const pick = (list: string[]) => list[Math.floor(h / 7) % list.length]
  if (kind === 'fish') return { kind, fish: pick(fishList) }
  if (kind === 'room') return { kind, item: pick(roomList) }
  return { kind }
}
/** お願いの文（{x} に魚・飾りの名前） */
export function askText(g: Guest, a: GuestAsk): string {
  const x = a.kind === 'fish' ? fishById(a.fish)?.name ?? '' : a.kind === 'room' ? itemById(a.item)?.name ?? '' : ''
  return g.say.ask[a.kind].replace('{x}', x)
}

/** かなったか見るための、いまのようす */
export interface AskState {
  fish: FishBook
  /** 今日の浜辺のたからものを、もう拾った */
  foundToday: boolean
  /** いまお店に置いてあるもの（家具・かべ飾り） */
  placed: string[]
}
export function askReady(a: GuestAsk, s: AskState): boolean {
  if (a.kind === 'fish') return !!s.fish.caught[a.fish]
  if (a.kind === 'find') return s.foundToday
  if (a.kind === 'room') return s.placed.includes(a.item)
  return true
}

// ---------- 覚えておくもの ----------
/** heard: 今日はもう話しかけて、お願いを聞いた / done: 今日のお願いをかなえた */
export interface GuestToday { day: string; guest: GuestId; ask: GuestAsk; heard: boolean; done: boolean }
export interface GuestBook {
  /** なかよしのハート */
  hearts: Partial<Record<GuestId, number>>
  /** はじめて会った日 */
  met: Partial<Record<GuestId, string>>
  /** お礼の品をもらった日 */
  gifts: Partial<Record<GuestId, string>>
  /** 今日のお願い（日が変わったら作り直す） */
  today: GuestToday | null
}
export const emptyGuests = (): GuestBook => ({ hearts: {}, met: {}, gifts: {}, today: null })
const isId = (v: unknown): v is GuestId => typeof v === 'string' && !!guestById(v)
function cleanAsk(v: unknown): GuestAsk | null {
  const a = v as Partial<{ kind: string; fish: string; item: string }> | null
  if (!a || typeof a !== 'object') return null
  if (a.kind === 'fish' && typeof a.fish === 'string' && fishById(a.fish)) return { kind: 'fish', fish: a.fish }
  if (a.kind === 'room' && typeof a.item === 'string' && itemById(a.item)) return { kind: 'room', item: a.item }
  if (a.kind === 'find' || a.kind === 'chat') return { kind: a.kind }
  return null
}
/** 端末に覚えた中身を読む（こわれていても、知らない子がまじっていても、読めるところだけ） */
export function readGuests(key: string): GuestBook {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<GuestBook> | null
    if (!v || typeof v !== 'object') return emptyGuests()
    const pick = <T>(o: unknown, ok: (x: unknown) => x is T) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, x]) => isId(k) && ok(x))) as Partial<Record<GuestId, T>>
    const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0
    const str = (x: unknown): x is string => typeof x === 'string'
    const hearts = pick(v.hearts, num)
    for (const k of Object.keys(hearts) as GuestId[]) hearts[k] = Math.min(HEARTS_MAX, Math.floor(hearts[k]!))
    const t = v.today as Partial<GuestToday> | null | undefined
    const ask = t ? cleanAsk(t.ask) : null
    const today = t && typeof t.day === 'string' && isId(t.guest) && ask ? { day: t.day, guest: t.guest, ask, heard: !!t.heard || !!t.done, done: !!t.done } : null
    return { hearts, met: pick(v.met, str), gifts: pick(v.gifts, str), today }
  } catch { return emptyGuests() }
}
export function writeGuests(key: string, b: GuestBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* private mode */ }
  window.dispatchEvent(new Event('lara-guests'))
}

/** 今日のお願い。まだ決まっていない日（はじめて開いた日）は決めて、会ったことにする */
export function openToday(b: GuestBook, date: string, ctx: AskCtx): GuestBook {
  const g = guestOfDay(date)
  if (b.today?.day === date && b.today.guest === g.id) return b
  return { ...b, met: b.met[g.id] ? b.met : { ...b.met, [g.id]: date }, today: { day: date, guest: g.id, ask: chooseAsk(g.id, date, ctx), heard: false, done: false } }
}
/** 話しかけて、今日のお願いを聞いた */
export function hear(b: GuestBook, date: string): GuestBook {
  const t = b.today
  return !t || t.day !== date || t.heard ? b : { ...b, today: { ...t, heard: true } }
}
/** はじめて会った日か（あいさつが、はじめましてになる） */
export const firstMeeting = (b: GuestBook, g: GuestId, date: string) => b.met[g] === date && !(b.hearts[g] ?? 0)
/** 日ごとのあいさつ */
export function helloOf(g: Guest, b: GuestBook, date: string): string {
  if (firstMeeting(b, g.id, date)) return g.say.first
  return g.say.hello[hash(`${date}/${g.id}/hello`) % g.say.hello.length]
}

export interface Granted { book: GuestBook; hearts: number; gift: ShopItem | null }
/** お願いをかなえた: ハートが 1 つふえる。GIFT_AT こになったら、お礼の品（1 回だけ）。今日もうかなえていたら null */
export function grant(b: GuestBook, date: string): Granted | null {
  const t = b.today
  if (!t || t.day !== date || t.done) return null
  const g = guestById(t.guest)!
  const hearts = Math.min(HEARTS_MAX, (b.hearts[g.id] ?? 0) + 1)
  const giveGift = hearts >= GIFT_AT && !b.gifts[g.id]
  const book: GuestBook = { ...b, hearts: { ...b.hearts, [g.id]: hearts }, gifts: giveGift ? { ...b.gifts, [g.id]: date } : b.gifts, today: { ...t, heard: true, done: true } }
  return { book, hearts, gift: giveGift ? itemById(g.gift) ?? null : null }
}
/** お礼の品まで、あといくつ（もらったあとは 0） */
export const heartsToGift = (b: GuestBook, g: GuestId) => (b.gifts[g] ? 0 : Math.max(0, GIFT_AT - (b.hearts[g] ?? 0)))

/** お礼の品の一覧（カタログには並ばない） */
export const GIFT_ITEMS: readonly ShopItem[] = ITEMS.filter((i) => i.gift)

// ---------- 3D の島で立つ場所（shop3d/outside.ts） ----------
export { GUEST_SPOTS, guestStand } from './shop3d/outside'

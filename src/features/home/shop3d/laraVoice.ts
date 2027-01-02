import type { LifePart, ResidentActivity, ResidentEvent } from './shopScene'
import type { LaraOutfit } from './outfit'
import { VOICE_LINES } from './voiceLines'
import { addDays, dateOf, dayPart, dayPartOfHour, today } from '@/lib/dates'
import type { LaraLineRow } from '@/lib/supabase/database.types'
import type { Weather } from '@/features/weather/jma'
import type { GardenLook, GardenNews } from '@/features/home/garden'
import { seasonOf, type SeasonNews } from '@/features/home/fourSeasons'
import type { TerraceItem } from '@/features/home/terrace'
import type { TreeStage } from '@/features/home/tree'
import type { DayEventId, SkyKind } from '@/features/home/events'

/**
 * LaRa のしゃべる言葉を選ぶ。セリフそのものは voiceLines.ts（場面ごとの key → 吹き出しの並びの一覧）。
 * 性格: のんきでマイペース、自由。天然でときどき的外れ、たまに素朴で哲学っぽいことを言う。食いしん坊でよく眠い。店主を責めない・急かさない。
 * 1 つのセリフは吹き出しの並び（1〜3 個。続けてしゃべる）。{n} には数が入る。
 */
export type Say = string[]

export interface VoiceCtx {
  activity: ResidentActivity
  life: LifePart
  /** 時（分は小数） */
  hour: number
  sleeping: boolean
  waking: boolean
  worried: boolean
  /** 着ている服（made: おようふくづくりで作ってもらった服） */
  outfit: LaraOutfit | 'made'
  /** 1〜12 */
  month: number
  /** 0 = 日曜 */
  weekday: number
  inbox: number
  /** まだ見ていない相談の答えの数 */
  answers: number
  recipes: number
  clips: number
  streak: number
  /** 今日のメニューがもう記録されている */
  menuToday: boolean
  /** いまの宮崎の空と気温（天気を映していないときは無し） */
  weather?: { sky: 'clear' | 'cloudy' | 'rain' | 'snow'; temp: number | null } | null
  /** お客さん（LaRa Club）のスタンプ: 全部の数、いまのカードがいっぱいになるまでの残り、今日もう押したか */
  stamps?: { total: number; left: number; today: boolean; half?: boolean } | null
}

/**
 * 話す相手。お店側のアプリでは店主（null）。LaRa Club ではお客さんで、呼び名で呼ぶ:
 * - お店の人に向けた話（トレイ・相談と「話す」・ネタ帳・今日出したメニュー）は言わない。記録や数の話（data.*）もしない。
 *   店主にだけ言う、なれなれしい寝言（「いっしょにねる？」など）も言わない
 * - 「店主さん」と呼ぶセリフは、お客さんの呼び方（「〇〇さん」）に言いかえる
 * - お客さん向けのセリフ（guest.*。{you} に呼び方が入る）を混ぜる
 */
let guest: string | null = null
const STAFF_TALK = /トレイ|「話す」|ネタ帳|相談|何出した|今日のメニュー|いっしょにねる|いっしょ…むにゃ/
/** 呼び方: 呼び名に「さん」を付ける（もう敬称が付いていればそのまま。呼び名が空なら「お客さん」） */
export const youName = (name: string) => { const n = name.trim(); return !n ? 'お客さん' : /(さん|ちゃん|くん|君|様|さま)$/.test(n) ? n : `${n}さん` }
/** 話す相手を決める（LaRa Club が、3D のお店を開くときに呼び名を渡す。null で店主に戻す） */
/** asIs: 入れた呼び名のまま呼ぶ（スマホのない子。「そら」なら「そら」。おうちの人が、呼んでほしい形で入れている） */
export function setVoiceGuest(name: string | null, asIs = false) { guest = name == null ? null : asIs && name.trim() ? name.trim() : youName(name) }

/**
 * いま、だれがしゃべるか。LaRa Club で、いちばんの友だちに LuRu を選んだ人のお店では、LuRu が宮崎弁で話す
 * （セリフは characters/luru/voiceLines.ts。key は LaRa と同じ。選んだ人だけが読みこむ）。お店側のアプリは、いつも LaRa。
 * 続けて呼ばれたら、あとから呼ばれたほうにする（読みこみを待っている間に、LaRa に戻されたら、LaRa のまま）
 */
export type Speaker = 'lara' | 'luru'
let speaker: Speaker = 'lara', wanted: Speaker = 'lara'
let luruBook: Record<string, Say[]> | null = null, luruItems: Record<string, string> = {}
export async function setVoiceSpeaker(id: Speaker) {
  wanted = id
  if (id === 'luru' && !luruBook) { const m = await import('@/characters/luru/voiceLines'); luruBook = m.LURU_VOICE_LINES; luruItems = m.LURU_ITEM_LINES }
  if (wanted === id) speaker = id
}
const luruTalks = () => speaker === 'luru' && !!luruBook
const book = () => (luruTalks() ? luruBook! : VOICE_LINES)
/** いま話しているのは、だれか（読みこみが済むまでは LaRa） */
export const voiceSpeaker = (): Speaker => (luruTalks() ? 'luru' : 'lara')
/** 主役の声の高さ（sound.voice の base。LaRa はいつもの高さ = undefined） */
export const voicePitch = (): number | undefined => (luruTalks() ? 380 : undefined)
/**
 * ひとつずつのひとこと（釣れた魚・買ったもの・拾ったもの・流れついたもの・夜空）。LaRa の分は、それぞれの持ち主の line。
 * LuRu が主役で、LuRu の言い方があれば、そちら（key は characters/luru/voiceItems.ts。x は {x} に入れる言葉）
 */
export function itemLine(key: string, lara: string, x?: string): string {
  const l = luruTalks() ? luruItems[key] : undefined
  return l ? (x === undefined ? l : l.replaceAll('{x}', x)) : lara
}

/** お店側: いま話している家族の呼び名（設定の「あなたの名前」）。「店主さん」のかわりに、これで呼ぶ。決めていなければ '' */
let family = ''
export function setVoiceFamily(name: string) { family = name.trim() }

/**
 * LaRa の新しいことば（表 lara_lines）: 話したことや毎日のできごとから増えた、お店だけのセリフ。key は learned.<場面>。
 * 増えるほど、よく言うようになる。ここ 3 日のものは learned.new にも入る。お店の中の話なので、お客さんには言わない
 */
let learned: Record<string, Say[]> = {}
export function setLearnedLines(rows: Pick<LaraLineRow, 'say' | 'scene' | 'until_date' | 'created_at'>[], day = today()) {
  learned = {}
  const fresh = addDays(day, -2)
  for (const r of rows) {
    if (r.until_date && r.until_date < day) continue
    for (const k of [r.scene, ...(dateOf(r.created_at) >= fresh && r.scene === 'any' ? ['new'] : [])]) (learned[`learned.${k}`] ??= []).push(r.say)
  }
}
/** 新しいことばの重み: 1 つ増えるごとに少しずつ、max まで */
const grown = (scene: string, max: number) => (guest ? 0 : Math.min(max, (learned[`learned.${scene}`]?.length ?? 0) * 0.4))

/** 家族のことで覚えていること（memory/quiz.ts）から作ったひとりごと。key は known.any。お客さんには言わない */
let known: Say[] = []
export function setKnownLines(says: Say[]) { known = says }

/** お客さんの好み（メニュー図鑑から見つけたこと。club/menuBook.ts の findings）。key は taste.any。その人の LaRa Club でだけ言う。by: だれの言い方で書いたか（その人が話しているときだけ言う） */
let taste: Say[] = [], tasteBy: 'lara' | 'luru' = 'lara'
export function setTasteLines(says: Say[], by: 'lara' | 'luru' = 'lara') { taste = says; tasteBy = by }

/** くもり・雨・雪の日には言わないセリフ（ひなた・お日さま・きらきら・お月さま・星の話） */
const SUNNY = /ひなた|日なた|お日さま|まぶし|きらきら|キラキラ|青空|お月さま|月が|星/
/** 冬の夕方、もう暗いときには言わないセリフ（夕やけの色・のびる影・「まだ早い」） */
export const SUNSET = /夕やけ|夕日|オレンジ|ピンク|カフェオレ色|みたいな色|影が|まだ早い|そろそろ出番|そろそろつけ/
/** いま空がくもっているか（セリフを選ぶたびに、そのときの天気で決める） */
let dull = false
const noteSky = (ctx: VoiceCtx) => { dull = !!ctx.weather && ctx.weather.sky !== 'clear' }
/** 場面のセリフの一覧。くもり・雨・雪の日は晴れた空の話を、もう暗い夕方は夕やけの話を外す（天気のセリフ自身は外さない。全部外れるときはそのまま） */
const lines = (key: string): Say[] => {
  // 好みのひとこと（taste.any）は、LaRa の言葉で作ってあるので、LuRu は言わない
  const all = key === 'taste.any' ? (guest && tasteBy === voiceSpeaker() ? taste : []) : key === 'known.any' ? (guest ? [] : known) : key.startsWith('learned.') ? (guest ? [] : learned[key] ?? []) : book()[key] ?? []
  // お客さんには、お店の人向けの話をしない（その場面のセリフが全部そうなら、その場面は言わない）
  const pool = guest ? all.filter((s) => !STAFF_TALK.test(s.join(''))) : all
  const dark = key.endsWith('.evening') && dayPart() === 'night'
  if ((!dull && !dark) || key.startsWith('weather.')) return pool
  const ok = pool.filter((s) => !(dull && SUNNY.test(s.join(''))) && !(dark && SUNSET.test(s.join(''))))
  return ok.length ? ok : pool
}

// 同じセリフが続かないよう、最近言ったものを覚えておく（開き直しても続けて同じにならないよう、この端末に少しだけ残す）
const RECENT_KEY = 'lara.voice.recent'
const RECENT_MAX = 80
let recent: string[] = []
try { recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[] } catch { recent = [] }
const remember = (say: Say) => {
  recent = [...recent.filter((x) => x !== say.join('/')), say.join('/')].slice(-RECENT_MAX)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)) } catch { /* private mode */ }
}

/** 一覧から 1 つ。最近言ったものはなるべく避ける（全部言ったあとは、言ってから時間がたった古い方の半分から）。{n} を数に置き換える */
function pickFrom(pool: Say[], n?: number): Say | null {
  if (!pool.length) return null
  const fresh = pool.filter((s) => !recent.includes(s.join('/')))
  const byAge = () => [...pool].sort((a, b) => recent.indexOf(a.join('/')) - recent.indexOf(b.join('/')))
  const src = fresh.length ? fresh : pool.length > 1 ? byAge().slice(0, Math.ceil(pool.length / 2)) : pool
  const say = src[Math.floor(Math.random() * src.length)]
  remember(say)
  const you = guest ?? family
  return say.map((x) => {
    const withN = n == null ? x : x.replaceAll('{n}', String(n))
    return you ? withN.replaceAll('{you}', you).replaceAll('店主さん', you) : withN
  })
}

/** 重み付きで候補（key と数）を選び、そこから 1 つ */
function pickWeighted(cands: { key: string; w: number; n?: number }[]): Say | null {
  const ok = cands.filter((c) => c.w > 0 && lines(c.key).length)
  let r = Math.random() * ok.reduce((s, c) => s + c.w, 0)
  for (const c of ok) { r -= c.w; if (r <= 0) return pickFrom(lines(c.key), c.n) }
  return ok.length ? pickFrom(lines(ok[ok.length - 1].key), ok[ok.length - 1].n) : null
}

/** 夜ふかし（夜 8〜11 時）に言い方が変わる行動は activityLate を先に */
const activityKey = (ctx: VoiceCtx) => {
  // 雨の日に窓を眺める・外にいるときは、雨の話（「お日さま、まぶしい」とは言わない）
  if (ctx.weather?.sky === 'rain' && (ctx.activity === 'window' || ctx.activity === 'outside')) return `weather.rain.${ctx.activity}`
  if (ctx.activity === 'counter') return `counter.${ctx.life}`
  if (ctx.life === 'late' && lines(`activityLate.${ctx.activity}`).length) return `activityLate.${ctx.activity}`
  return `activity.${ctx.activity}`
}

/** 天気の話: 雨・雪・くもりの日と、暑い日（30℃ から）・寒い日（8℃ まで）。晴れてふつうの気温の日は、ない */
const weatherCands = (ctx: VoiceCtx) => {
  const w = ctx.weather
  if (!w) return []
  const t = w.temp
  return [
    { key: `weather.${w.sky}`, w: w.sky === 'clear' ? 0 : 2.5 },
    { key: t != null && t >= 30 ? 'weather.hot' : t != null && t <= 8 ? 'weather.cold' : '', w: 1.2 },
  ]
}

/** アプリのデータの話（数が入る） */
const dataCands = (ctx: VoiceCtx) => [
  { key: 'data.recipes', w: ctx.recipes > 0 ? 1 : 0, n: ctx.recipes },
  { key: 'data.clips', w: ctx.clips > 0 ? 1 : 0, n: ctx.clips },
  { key: ctx.streak > 0 ? 'data.streak' : 'data.streakZero', w: 1, n: ctx.streak },
  { key: 'data.menuDone', w: ctx.menuToday ? 0.5 : 0 },
]

/** お客さんに言うこと: お店やこの画面の話と、スタンプの話（数が入る） */
const guestCands = (ctx: VoiceCtx) => {
  const st = ctx.stamps
  return [
    { key: 'guest.musing', w: 2 },
    // その人の好み: 見つかっているほど、少しだけよく言う
    { key: 'taste.any', w: Math.min(2.4, taste.length * 0.8) },
    ...(st ? [
      { key: st.total > 0 ? 'guest.stamps' : 'guest.noStamps', w: 1, n: st.total },
      { key: 'guest.left', w: st.total > 0 && st.left > 0 ? 1 : 0, n: st.left },
      { key: 'guest.today', w: st.today ? 1.2 : 0 },
      // カードがはんぶん・いっぱいになった日は、そのことをよく言う
      { key: 'guest.half', w: st.today && st.half ? 4 : 0 },
      { key: 'guest.full', w: st.today && st.total > 0 && st.left === 0 ? 4 : 0 },
    ] : []),
  ]
}

/** 起こされたとき: 昼寝なら昼寝の寝起き（夜の言葉を言わない）、夜なら夜の寝起き */
const wakeKey = (ctx: VoiceCtx) => (ctx.activity === 'nap' ? 'nap.wake' : 'sleep.wake')

/** ひとりごと（自分からしゃべる） */
export function monologue(ctx: VoiceCtx): Say {
  noteSky(ctx)
  if (ctx.waking) return pickFrom(lines(wakeKey(ctx))) ?? ['ん…']
  if (ctx.sleeping) return pickWeighted([{ key: ctx.activity === 'nap' ? 'activity.nap' : 'sleep.talk', w: 3 }, { key: 'learned.sleep', w: grown('sleep', 3) }]) ?? ['むにゃ…']
  if (!guest) {
    if (ctx.worried && Math.random() < 0.3) return pickFrom(lines('worried')) ?? []
    if (ctx.answers > 0 && Math.random() < 0.3) return pickFrom(lines('data.answers')) ?? []
    if (ctx.inbox > 0 && ctx.activity !== 'mailbox' && Math.random() < 0.2) return pickFrom(lines('data.inbox'), ctx.inbox) ?? []
  }
  return pickWeighted([
    { key: activityKey(ctx), w: 5 },
    { key: 'musing.any', w: 3 },
    { key: `musing.${ctx.life}`, w: 2 },
    // 新しいことば: 増えるほど、もとのセリフより多くなっていく
    { key: 'learned.any', w: grown('any', 7) },
    { key: 'learned.new', w: grown('new', 3) },
    { key: `learned.${ctx.life}`, w: grown(ctx.life, 3) },
    // 家族のことで覚えていること: 答えるほど、出てくる
    { key: 'known.any', w: guest ? 0 : Math.min(2, known.length * 0.5) },
    { key: `month.${ctx.month}`, w: 0.8 },
    { key: `weekday.${ctx.weekday}`, w: 0.6 },
    { key: `outfit.${ctx.outfit}`, w: 0.6 },
    ...weatherCands(ctx),
    ...(guest ? guestCands(ctx) : dataCands(ctx).map((c) => ({ ...c, w: c.w * 0.4 }))),
  ]) ?? ['…']
}

/** タップされたとき。taps は続けて何回目か（数秒あくと 1 に戻る） */
export function tapLine(ctx: VoiceCtx, taps: number, walking: boolean): Say {
  noteSky(ctx)
  if (ctx.waking || ctx.sleeping) return pickFrom(lines(wakeKey(ctx))) ?? ['ん…']
  if (taps >= 4) return pickFrom(lines('tap.many')) ?? []
  if (taps >= 2) return pickFrom(lines('tap.again')) ?? []
  if (walking) return pickFrom(lines('tap.walking')) ?? []
  if (!guest && ctx.worried && Math.random() < 0.5) return pickFrom(lines('worried')) ?? []
  return pickWeighted([
    { key: 'tap.first', w: 3 },
    { key: activityKey(ctx), w: 3 },
    { key: `outfit.${ctx.outfit}`, w: 1 },
    { key: 'musing.any', w: 1 },
    { key: 'learned.tap', w: grown('tap', 4) },
    { key: 'learned.new', w: grown('new', 1.5) },
    { key: 'taste.any', w: guest ? Math.min(1.5, taste.length * 0.5) : 0 },
    ...weatherCands(ctx).map((c) => ({ ...c, w: c.w * 0.6 })),
  ]) ?? ['ん？']
}

/** ボールをこっちへけったとき（n: 続けて何回目か・best: いままででいちばん続いた）。はじめの 1 回・5 回ごと・記録を抜いたときだけ、ひとこと */
export function ballLine(n: number, best: boolean): Say | null {
  const key = best ? 'ball.best' : n === 1 ? 'ball.catch' : n % 5 === 0 ? 'ball.rally' : null
  return key && pickFrom(lines(key), n)
}

/** 指でなでられたとき（お店側もお客さん側も同じ言葉）。asleep: 寝ている LaRa をなでた（起きずに、寝言） */
export function petLine(asleep: boolean): Say {
  return pickFrom(lines(asleep ? 'pet.asleep' : 'pet.awake')) ?? (asleep ? ['むにゃ…'] : ['えへへ…'])
}

/** アプリを開いたときの最初のひとこと。away: 久しぶり（2 日以上）/ さっきも来た（10 分以内）/ ふつう */
export function greetLine(ctx: VoiceCtx, away: 'long' | 'soon' | 'normal'): Say {
  noteSky(ctx)
  if (ctx.sleeping) return pickFrom(lines('sleep.talk')) ?? ['むにゃ…']
  // お客さんは、呼び名で迎える（久しぶり・さっきも来た、のときはそっちを言う）
  if (guest && away === 'normal') return pickFrom(lines('guest.greet')) ?? ['いらっしゃい']
  // 家族は、名前で迎えることもある
  if (!guest && family && away === 'normal' && Math.random() < 0.4) return pickFrom(lines('family.greet')) ?? ['おかえり']
  const key = away === 'long' ? 'greet.longAway' : away === 'soon' ? 'greet.soon' : `greet.${ctx.life}`
  return pickFrom(lines(key)) ?? pickFrom(lines(`counter.${ctx.life}`)) ?? ['やあ']
}

/**
 * タイル版ホーム（3D のお店を出さないとき）の LaRa のひとこと。お店の場面のセリフから、お店の絵が無くても通じるものだけ選ぶ
 * （黒板・チョークの話は除く。タイル版でも LaRa をタップすれば話せるので、その話は残す）。吹き出しは 1 つにつなげる
 */
export function tileLine(kind: 'answers' | 'worried' | 'greet', hour: number): string {
  const part = voicePart(hour)
  const pool = kind === 'answers' ? lines('data.answers')
    : kind === 'worried' ? lines('worried').filter((s) => /メニュー|今日のこと|今日は何出した/.test(s.join('')))
    : lines(`greet.${part}`)
  return (pickFrom(pool) ?? ['やあ']).join(' ')
}

/** 出来事（くしゃみ・つまずく など）の直後のひとこと。雨の日の出入りは、傘の話 */
export function eventLine(e: ResidentEvent, rain = false): Say | null {
  return pickFrom(lines(rain && (e === 'goOut' || e === 'comeHome') ? `events.${e}Rain` : `events.${e}`))
}

/** LaRa Club で家具をタップされたとき: その家具のことを、ひとこと（お店側ではページが開くので使わない） */
export function placeLine(place: 'clips' | 'recipes' | 'menu' | 'inbox' | 'add'): Say {
  return pickFrom(lines(`guest.tap.${place}`)) ?? ['それはね、ないしょ']
}

/**
 * 花壇のひとこと（features/home/garden.ts）。お店側では記録の話、LaRa Club ではお客さんが来てくれた日の話:
 * - 'intro': はじめて見せるとき（どうすると育つかを教える）
 * - 育ったことに気づいたとき（芽やつぼみ / 花 / 野菜 / ぜんぶ咲いた）
 */
export function gardenGrewLine(news: GardenNews | 'intro'): Say {
  const base = guest ? 'guest.garden' : 'garden'
  return pickFrom(lines(news === 'intro' ? `${base}.intro` : `${base}.grew.${news}`)) ?? ['花壇、育ったよ']
}
/** 季節が変わったのに気づいたとき（花壇の植えかえ・桜・紅葉。features/home/fourSeasons.ts。お店側もお客さん側も同じ） */
export function seasonLine(news: SeasonNews): Say {
  return pickFrom(lines(`season.${news}`)) ?? ['花壇、うえかえたよ']
}
/** 花束を飾ったとき（features/home/bouquets.ts）。'intro': はじめての花束（どうするとふえるかを教える） */
export function bouquetLine(news: 'intro' | 'new'): Say {
  return pickFrom(lines(`${guest ? 'guest.' : ''}bouquet.${news}`)) ?? ['花束、かざったよ']
}
/** 花壇をタップされたとき: いまの花壇の様子（まだ芽だけ / 育っている途中 / ぜんぶ咲いた）で、ひとこと。bouquets: これまでに飾った花束の数 */
export function gardenTapLine(look: GardenLook, bouquets = 0): Say {
  const base = guest ? 'guest.garden.tap' : 'garden.tap'
  // 花束を飾っていれば、3 回に 1 回くらいは、その話
  if (bouquets > 0 && Math.random() < 0.35) { const b = pickFrom(lines(`${guest ? 'guest.' : ''}bouquet.tap`), bouquets); if (b) return b }
  // 花が咲いていれば、半分くらいは季節の花のこと
  if (look !== 'bare' && Math.random() < 0.5) { const s = pickFrom(lines(`season.tap.${seasonOf(today())}`)); if (s) return s }
  return pickFrom(lines(`${base}.${look}`)) ?? pickFrom(lines(`${base}.growing`)) ?? ['花壇だよ']
}
/** 浜辺に何か落ちているのに気づいたとき（まだ拾っていない日に 1 回だけ。お店側もお客さん側も同じ） */
export function findHintLine(): Say {
  return pickFrom(lines('find.hint')) ?? ['浜辺で、何か光ってるよ']
}
/**
 * テラスに届いた家具を見せたとき（features/home/terrace.ts。arrived は届いた順）。いくつも届いていたら、まとめてひとこと。
 * お店側では記録の話、LaRa Club ではお客さんが来てくれた話
 */
export function terraceNewLine(arrived: TerraceItem[]): Say {
  const base = guest ? 'guest.terrace.new' : 'terrace.new'
  return pickFrom(lines(`${base}.${arrived.length === 1 ? arrived[0] : 'many'}`)) ?? ['テラスに、新しい家具がきたよ']
}
/** 指でなぞると見ている場所が動くことを、まだ動かしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function lookHintLine(): Say {
  return pickFrom(lines('look.hint')) ?? ['指でなぞると、あちこち見に行けるよ']
}
/** LaRa をタップすると話せることを、まだ話しかけたことがない人に教える（はじめの 1 回だけ。お店側だけ） */
export function talkHintLine(): Say {
  return pickFrom(lines('talk.hint')) ?? ['ララをタップすると、お話できるよ']
}
/** 外をタップすると、LaRa がそこへおでかけすることを、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function outHintLine(): Say {
  return pickFrom(lines('out.hint')) ?? ['外をタップすると、おさんぽに行くよ']
}
/** 桟橋で釣りができることを、まだ釣りをしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function fishHintLine(): Say {
  return pickFrom(lines('fish.hint')) ?? ['桟橋で、釣りができるよ']
}
/** 来店ガチャがまわせるのに、まだまわしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function gachaHintLine(): Say {
  return pickFrom(lines('gacha.hint')) ?? ['お店の前のガチャ、まわしてみて']
}
/** LaRa の木（features/home/tree.ts）の段が上がったところを見せたとき。いくつも上がっていたら、まとめてひとこと（お店側もお客さん側も同じ言葉） */
export function treeNewLine(news: Exclude<TreeStage, 'seed'>[]): Say {
  return pickFrom(lines(`tree.new.${news.length === 1 ? news[0] : 'many'}`)) ?? ['見て、木がのびてる']
}
/** LaRa の木をタップされたとき: いまの姿のことを、ひとこと */
export function treeTapLine(stage: TreeStage): Say {
  return pickFrom(lines(`tree.tap.${stage}`)) ?? ['みんなの木だよ']
}
/** 木の段が上がったのに、まだ見ていないとき（1 日 1 回） */
export function treeHintLine(): Say {
  return pickFrom(lines('tree.hint')) ?? ['お店の外の木、のびたみたい']
}
/** カタログをまだ開いたことがない人に（貝がらがたまったら、はじめの 1 回だけ） */
export function shellHintLine(): Say {
  return pickFrom(lines('shell.hint')) ?? ['左上の貝がらを押すと、カタログだよ']
}
/** はじめて家具を買った人に: 「模様替え」で場所を変えられることを教える（はじめの 1 回だけ） */
export function roomHintLine(): Say {
  return pickFrom(lines('room.hint')) ?? ['「模様替え」で、場所を変えられるよ']
}
/** はじめて原っぱの物を手に入れた人に: 立て札から置けることを教える（はじめの 1 回だけ） */
export function yardHintLine(): Say {
  return pickFrom(lines('yard.hint')) ?? ['原っぱの立て札を押すと、物が置けるよ']
}
/** はたけ（features/home/farm.ts）で野菜を育てられることを、まださわったことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function farmHintLine(): Say {
  return pickFrom(lines('farm.hint')) ?? ['外に、はたけがあるよ']
}
/** はたけに、とれる野菜があるとき（1 日 1 回） */
export function farmReadyLine(): Say {
  return pickFrom(lines('farm.ready')) ?? ['はたけのやさい、できたみたい']
}
/** 見はらし台のぼうえんきょう（features/home/scope.ts）を、まだのぞいたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function scopeHintLine(): Say {
  return pickFrom(lines('scope.hint')) ?? ['公園のおくに、見はらし台があるよ']
}
/** もうひとつの小島（features/home/isle.ts）へ、まだ行ったことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function isleHintLine(): Say {
  return pickFrom(lines('isle.hint')) ?? ['海の中に、小島があるよ']
}
/** かくれんぼ（features/home/hide.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function hideHintLine(): Say {
  return pickFrom(lines('hide.hint')) ?? ['かくれんぼ、しよう']
}
/** おかしづくり（features/home/sweets.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function sweetsHintLine(): Say {
  return pickFrom(lines('sweets.hint')) ?? ['おかし、作ろう']
}
/** すなのお城づくり（features/home/castle.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function castleHintLine(): Say {
  return pickFrom(lines('castle.hint')) ?? ['すなで、お城つくろう']
}
/** 星つなぎ（features/home/stars.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function starsHintLine(): Say {
  return pickFrom(lines('stars.hint')) ?? ['星、つないであそぼう']
}
/** 貝がらの音あそび（features/home/tunes.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function tunesHintLine(): Say {
  return pickFrom(lines('tunes.hint')) ?? ['貝がら、たたいてあそぼう']
}
/** たこあげ（features/home/kites.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function kitesHintLine(): Say {
  return pickFrom(lines('kites.hint')) ?? ['たこ、あげてあそぼう']
}
/** ころころコース（features/home/rolls.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function rollsHintLine(): Say {
  return pickFrom(lines('rolls.hint')) ?? ['玉を、ころがしてあそぼう']
}
/** お絵かきラテ（features/home/latte.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function latteHintLine(): Say {
  return pickFrom(lines('latte.hint')) ?? ['ラテに、絵をかこう']
}
/** おようふくづくり（features/home/clothes.ts）を、まだしたことがない人に教える（はじめの 1 回だけ。お店側もお客さん側も同じ） */
export function clothesHintLine(): Say {
  return pickFrom(lines('clothes.hint')) ?? ['おようふくを、作ろう']
}
/** テラスに家具が届いているのに、テラスが画面に見えていないとき（1 日 1 回。お店側もお客さん側も同じ） */
export function terraceHintLine(): Say {
  return pickFrom(lines('terrace.hint')) ?? ['テラスに、何か届いたみたい']
}

const SKY_WORD = { clear: '晴れ', cloudy: 'くもり', rain: '雨', snow: '雪' } as const
/**
 * 天気を聞かれたとき（上の天気のボタン）: いまの空と気温 → 今日これからの予報 → 雨の確率 → あしたの予報と気温。
 * 寝ているときは、いまの空だけむにゃむにゃ言う
 */
export function weatherReport(w: Weather, opts: { sleeping?: boolean } = {}): Say {
  const { now, today, tomorrow } = w
  const temp = now.temp != null ? `、${now.temp.toFixed(1).replace(/\.0$/, '')}℃` : ''
  const first = `いまの${w.place}は ${SKY_WORD[now.sky]}${temp}`
  // LuRu が言うときは、宮崎弁で（数字と予報の言葉は同じ）
  const lu = luruTalks()
  if (opts.sleeping) return [lu ? 'ぐー…' : 'むにゃ…', `${first}…`]
  const out: Say = [`${first}${lu ? 'やじ' : 'だよ'}`]
  if (today?.text) {
    out.push(`このあとは「${today.text}」`)
    if (today.pop != null) out.push(today.pop >= 50 ? `雨は ${today.pop}% くらい。${lu ? 'かさ、いるかもよ' : '傘、あるといいよ'}` : today.pop >= 20 ? `雨は ${today.pop}% くらい` : lu ? '雨は、ふらんみたいやね' : '雨の心配は、なさそう')
  }
  if (tomorrow?.text) {
    const t = tomorrow, range = t.tmin != null && t.tmax != null ? `${t.tmin}〜${t.tmax}℃` : t.tmax != null ? `最高 ${t.tmax}℃` : t.tmin != null ? `最低 ${t.tmin}℃` : ''
    out.push(`あしたは「${t.text}」${range ? `、${range}` : ''}`)
  }
  return out
}

/** 確認用: 場面ごとのセリフの数 */
export const voiceStats = () => Object.fromEntries(Object.entries(VOICE_LINES).map(([k, v]) => [k, v.length]))

/** セリフ用の時間帯。3D の LaRa（lifePart）と同じく時計で決めて、夜は late のセリフ */
export function voicePart(hour: number): 'morning' | 'day' | 'evening' | 'late' {
  const p = dayPartOfHour(hour)
  return p === 'night' ? 'late' : p
}
/** 特別な夜（花火・流星群・天の川・お月見・満月）に、「見に行こう」（1 晩に 1 回。お店側もお客さん側も同じ） */
export function skyHintLine(kind: SkyKind): Say {
  return pickFrom(lines(`sky.hint.${kind}`)) ?? ['今夜は、星がきれいだよ']
}
/** 行事の日（お正月・七夕・お月見・ハロウィン・クリスマス）のひとこと（1 日 1 回） */
export function dayEventLine(id: DayEventId): Say {
  return pickFrom(lines(`event.${id}`)) ?? ['今日は、特別な日だね']
}
/** あらしのあと、浜辺に何か流れついているとき（1 日 1 回） */
export function driftHintLine(kind: 'storm' | 'typhoon'): Say {
  return pickFrom(lines(`drift.hint.${kind}`)) ?? ['浜辺に、何か流れついてるよ']
}

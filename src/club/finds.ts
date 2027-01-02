/**
 * LaRa Club: 浜辺でひろったもの。1 日 1 つ、「LaRa のお店」の砂浜に落ちている（その日に何が落ちているかは、お店側と同じ決まり）。
 * この端末に、お店ごとに覚えておく（サーバーにも送って、機種を変えても残す。club/PlaySyncProvider.tsx）。減らない・拾い忘れても損がない。
 */
import type { ClubMemberRow } from '@/lib/supabase/database.types'
import { TREASURES, treasureOf } from '@/features/home/album'

/**
 * だれのお店の記録か: 自分だけのお店 = 会員番号、家族でいっしょのお店 = f + 家族の id。
 * 家族とつながっている間も、自分のお店の記録は、この端末にそのまま残る（ぬけたら戻れるように）
 */
export type ShopId = number | `f${string}`
/** だれの記録か: お店の記録の持ち主か、スマホのない子（k + その子の id。覚えるのは「食べたよ」だけ。club/kids.ts） */
export type PlayOwner = ShopId | `k${string}`
export const shopIdOf = (m: Pick<ClubMemberRow, 'member_no' | 'family_id'>): ShopId => (m.family_id ? `f${m.family_id}` : m.member_no)

export interface Finds {
  /** ひろったもの（id → 個数） */
  treasures: Record<string, number>
  /** 最後にひろった日（1 日 1 つ） */
  pickedOn: string | null
}

const key = (shop: PlayOwner) => `lara.club.finds:${shop}`

export function readFinds(shop: ShopId): Finds {
  try {
    const v = JSON.parse(localStorage.getItem(key(shop)) ?? '{}') as Partial<Finds>
    return { treasures: v.treasures && typeof v.treasures === 'object' ? v.treasures : {}, pickedOn: typeof v.pickedOn === 'string' ? v.pickedOn : null }
  } catch { return { treasures: {}, pickedOn: null } }
}

/** 今日のぶんをひろう。もうひろっていれば null */
export function pickFind(shop: ShopId, date: string) {
  const f = readFinds(shop)
  if (f.pickedOn === date) return null
  const t = treasureOf(date)
  try { localStorage.setItem(key(shop), JSON.stringify({ pickedOn: date, treasures: { ...f.treasures, [t.id]: (f.treasures[t.id] ?? 0) + 1 } } satisfies Finds)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-finds'))
  return t
}

/** 会員証のページに並べる: ひろったことのあるものだけ、決まった順で */
export function foundList(f: Finds) {
  return TREASURES.filter((t) => (f.treasures[t.id] ?? 0) > 0).map((t) => ({ id: t.id, emoji: t.emoji, name: t.name, n: f.treasures[t.id] }))
}

/** お店ごとに、この端末に覚えているもの（中身の形は、それぞれのファイルが決めている） */
export const playKeys = (shop: PlayOwner) => ({
  finds: key(shop),
  /** つり図鑑・貝がらと持ちもの・模様替えの置き方（features/home/fishing.ts・shells.ts・room.ts） */
  fish: `lara.club.fish:${shop}`,
  shells: `lara.club.shells:${shop}`,
  room: `lara.club.room:${shop}`,
  /** 原っぱに置いた物（features/home/yard.ts） */
  yard: `lara.club.yard:${shop}`,
  /** はたけにまいた野菜・とれた数（features/home/farm.ts） */
  farm: `lara.club.farm:${shop}`,
  /** 見はらし台で見つけたもの（features/home/scope.ts） */
  scope: `lara.club.scope:${shop}`,
  /** 小島でほり出したもの（features/home/isle.ts） */
  isle: `lara.club.isle:${shop}`,
  /** かくれんぼで見つけた場所（features/home/hide.ts） */
  hide: `lara.club.hide:${shop}`,
  /** おかしづくりで作ったおかし（features/home/sweets.ts） */
  sweets: `lara.club.sweets:${shop}`,
  /** 浜辺で作った、すなのお城（features/home/castle.ts） */
  castle: `lara.club.castle:${shop}`,
  /** 星つなぎで作った星座（features/home/stars.ts） */
  stars: `lara.club.stars:${shop}`,
  /** 貝がらの音あそびで作った歌（features/home/tunes.ts） */
  tunes: `lara.club.tunes:${shop}`,
  /** たこあげで、あげたたこ（features/home/kites.ts） */
  kites: `lara.club.kites:${shop}`,
  /** ころころコースで、作ったコース（features/home/rolls.ts） */
  rolls: `lara.club.rolls:${shop}`,
  /** お絵かきラテで、かいた絵（features/home/latte.ts） */
  lattes: `lara.club.lattes:${shop}`,
  /** おようふくづくりで、作ったふく（features/home/clothes.ts） */
  clothes: `lara.club.clothes:${shop}`,
  /** 前にいた「島のお客さん」との仲よし度（いまは出ない。記録だけ残す） */
  guests: `lara.club.guests:${shop}`,
  /** 見た行事と夜空のスタンプ・ねがいごと・流れついたもの（features/home/events.ts） */
  events: `lara.club.events:${shop}`,
  /** 来店ガチャを回した回数（features/home/gacha.ts） */
  gacha: `lara.club.gacha:${shop}`,
  /** メニュー図鑑: 自分で「食べたよ」を押したもの（club/menuBook.ts）。家族でいっしょのお店でも、これだけは自分のお店の番号で覚える */
  menu: `lara.club.menu:${shop}`,
  /** いちばんの友だち（LaRa か LuRu）。ひとりずつ選ぶので、これも自分の番号（子は、その子）で覚える（club/buddy.ts） */
  buddy: `lara.club.buddy:${shop}`,
  /** 「どっちと、なかよくなる？」を、もう聞いたか（この端末だけ。サーバーには送らない） */
  buddyAsked: `lara.club.buddyAsked:${shop}`,
  /** ボールがいちばん続いた回数（features/home/shop3d/ballPlay.ts） */
  ball: `lara.club.ball:${shop}`,
  /** サーバーと、前に合わせたときの姿（club/PlaySyncProvider.tsx） */
  mark: `lara.club.play:${shop}`,
}) as const
/** お店ごとではないもの（一度だけ教えることを、もう教えたか・花壇とテラスの「前に見た姿」・さいごに開いた時刻・友達が来た日） */
const SHARED_KEYS = ['fishHint', 'shellHint', 'roomHint', 'yardHint', 'farmHint', 'farmReady', 'scopeHint', 'isleHint', 'hideHint', 'sweetsHint', 'castleHint', 'starsHint', 'tunesHint', 'kitesHint', 'rollsHint', 'latteHint', 'clothesHint', 'guestHint', 'gachaHint', 'gardenSeen', 'findHint', 'bouquetSeen', 'terraceSeen', 'terraceHint', 'lookHint', 'outHint', 'lastSeen', 'visits'].map((k) => `lara.club.${k}`)

/** 家族からぬけたとき: この端末に覚えていた、その家族のお店の分を消す（サーバーの分は、残った家族のもの） */
export function forgetFamilyPlay(familyId: string) {
  try { for (const k of Object.values(playKeys(`f${familyId}`))) localStorage.removeItem(k) } catch { /* 消せなくても進む */ }
}

/** スマホのない子を消したとき・もういなかったとき: この端末に覚えていた、その子の分を消す */
export function forgetKidPlay(kidId: string) {
  try { for (const k of Object.values(playKeys(`k${kidId}`))) localStorage.removeItem(k) } catch { /* 消せなくても進む */ }
}

/** もういない子の分は、この端末にも残さない（家族のだれかが消した・家族からぬけた）。ids: いま家族のカードにいる子 */
export function forgetKidsExcept(ids: readonly string[]) {
  try {
    for (const k of Object.keys(localStorage)) { const m = /^lara\.club\.\w+:k(.+)$/.exec(k); if (m && !ids.includes(m[1])) localStorage.removeItem(k) }
  } catch { /* 消せなくても進む */ }
}

/** 「いま遊んでいるのは、だれ？」で選んだ子（会員ごとに、この端末に覚える。club/kids.ts） */
export const whoKey = (memberNo: number) => `lara.club.who:${memberNo}`

/** 退会したとき: この端末に覚えていたものも、全部消す（サーバーの分は、会員の行と一緒に消える） */
export function forgetClubPlay(memberNo: number | null) {
  try {
    // 家族でいっしょのお店の分（いま入っている家族も、前の家族も）と、スマホのない子の分
    for (const k of Object.keys(localStorage)) if (/^lara\.club\.\w+:[fk]/.test(k)) localStorage.removeItem(k)
    for (const k of [...(memberNo === null ? [] : [...Object.values(playKeys(memberNo)), whoKey(memberNo)]), ...SHARED_KEYS]) localStorage.removeItem(k)
  } catch { /* 消せなくても進む */ }
}

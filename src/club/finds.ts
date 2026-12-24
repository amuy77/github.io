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
export const shopIdOf = (m: Pick<ClubMemberRow, 'member_no' | 'family_id'>): ShopId => (m.family_id ? `f${m.family_id}` : m.member_no)

export interface Finds {
  /** ひろったもの（id → 個数） */
  treasures: Record<string, number>
  /** 最後にひろった日（1 日 1 つ） */
  pickedOn: string | null
}

const key = (shop: ShopId) => `lara.club.finds:${shop}`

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
export const playKeys = (shop: ShopId) => ({
  finds: key(shop),
  /** つり図鑑・貝がらと持ちもの・模様替えの置き方（features/home/fishing.ts・shells.ts・room.ts） */
  fish: `lara.club.fish:${shop}`,
  shells: `lara.club.shells:${shop}`,
  room: `lara.club.room:${shop}`,
  /** 島のお客さんとのなかよし（features/home/guests.ts） */
  guests: `lara.club.guests:${shop}`,
  /** 見た行事と夜空のスタンプ・ねがいごと・流れついたもの（features/home/events.ts） */
  events: `lara.club.events:${shop}`,
  /** 来店ガチャを回した回数（features/home/gacha.ts） */
  gacha: `lara.club.gacha:${shop}`,
  /** メニュー図鑑: 自分で「食べたよ」を押したもの（club/menuBook.ts）。家族でいっしょのお店でも、これだけは自分のお店の番号で覚える */
  menu: `lara.club.menu:${shop}`,
  /** ボールがいちばん続いた回数（features/home/shop3d/ballPlay.ts） */
  ball: `lara.club.ball:${shop}`,
  /** サーバーと、前に合わせたときの姿（club/PlaySyncProvider.tsx） */
  mark: `lara.club.play:${shop}`,
}) as const
/** お店ごとではないもの（一度だけ教えることを、もう教えたか・花壇とテラスの「前に見た姿」・さいごに開いた時刻・友達が来た日） */
const SHARED_KEYS = ['fishHint', 'shellHint', 'roomHint', 'guestHint', 'gachaHint', 'gardenSeen', 'findHint', 'terraceSeen', 'terraceHint', 'lookHint', 'outHint', 'lastSeen', 'visits'].map((k) => `lara.club.${k}`)

/** 家族からぬけたとき: この端末に覚えていた、その家族のお店の分を消す（サーバーの分は、残った家族のもの） */
export function forgetFamilyPlay(familyId: string) {
  try { for (const k of Object.values(playKeys(`f${familyId}`))) localStorage.removeItem(k) } catch { /* 消せなくても進む */ }
}

/** 退会したとき: この端末に覚えていたものも、全部消す（サーバーの分は、会員の行と一緒に消える） */
export function forgetClubPlay(memberNo: number | null) {
  try {
    // 家族でいっしょのお店の分（いま入っている家族も、前の家族も）
    for (const k of Object.keys(localStorage)) if (/^lara\.club\.\w+:f/.test(k)) localStorage.removeItem(k)
    for (const k of [...(memberNo === null ? [] : Object.values(playKeys(memberNo))), ...SHARED_KEYS]) localStorage.removeItem(k)
  } catch { /* 消せなくても進む */ }
}

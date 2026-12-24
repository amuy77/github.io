/**
 * LaRa Club: 浜辺でひろったもの。1 日 1 つ、「LaRa のお店」の砂浜に落ちている（その日に何が落ちているかは、お店側と同じ決まり）。
 * この端末に、会員ごとに覚えておく（サーバーにも送って、機種を変えても残す。club/PlaySyncProvider.tsx）。減らない・拾い忘れても損がない。
 */
import { TREASURES, treasureOf } from '@/features/home/album'

export interface Finds {
  /** ひろったもの（id → 個数） */
  treasures: Record<string, number>
  /** 最後にひろった日（1 日 1 つ） */
  pickedOn: string | null
}

const key = (memberNo: number) => `lara.club.finds:${memberNo}`

export function readFinds(memberNo: number): Finds {
  try {
    const v = JSON.parse(localStorage.getItem(key(memberNo)) ?? '{}') as Partial<Finds>
    return { treasures: v.treasures && typeof v.treasures === 'object' ? v.treasures : {}, pickedOn: typeof v.pickedOn === 'string' ? v.pickedOn : null }
  } catch { return { treasures: {}, pickedOn: null } }
}

/** 今日のぶんをひろう。もうひろっていれば null */
export function pickFind(memberNo: number, date: string) {
  const f = readFinds(memberNo)
  if (f.pickedOn === date) return null
  const t = treasureOf(date)
  try { localStorage.setItem(key(memberNo), JSON.stringify({ pickedOn: date, treasures: { ...f.treasures, [t.id]: (f.treasures[t.id] ?? 0) + 1 } } satisfies Finds)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event('lara-finds'))
  return t
}

/** 会員証のページに並べる: ひろったことのあるものだけ、決まった順で */
export function foundList(f: Finds) {
  return TREASURES.filter((t) => (f.treasures[t.id] ?? 0) > 0).map((t) => ({ id: t.id, emoji: t.emoji, name: t.name, n: f.treasures[t.id] }))
}

/** 会員ごとに、この端末に覚えているもの（中身の形は、それぞれのファイルが決めている） */
export const playKeys = (memberNo: number) => ({
  finds: key(memberNo),
  /** つり図鑑・貝がらと持ちもの・模様替えの置き方（features/home/fishing.ts・shells.ts・room.ts） */
  fish: `lara.club.fish:${memberNo}`,
  shells: `lara.club.shells:${memberNo}`,
  room: `lara.club.room:${memberNo}`,
  /** 島のお客さんとのなかよし（features/home/guests.ts） */
  guests: `lara.club.guests:${memberNo}`,
  /** 見た行事と夜空のスタンプ・ねがいごと・流れついたもの（features/home/events.ts） */
  events: `lara.club.events:${memberNo}`,
  /** 来店ガチャを回した回数（features/home/gacha.ts） */
  gacha: `lara.club.gacha:${memberNo}`,
  /** メニュー図鑑: 自分で「食べたよ」を押したもの（club/menuBook.ts） */
  menu: `lara.club.menu:${memberNo}`,
  /** ボールがいちばん続いた回数（features/home/shop3d/ballPlay.ts） */
  ball: `lara.club.ball:${memberNo}`,
  /** サーバーと、前に合わせたときの姿（club/PlaySyncProvider.tsx） */
  mark: `lara.club.play:${memberNo}`,
}) as const
/** 会員ごとではないもの（一度だけ教えることを、もう教えたか・花壇とテラスの「前に見た姿」・さいごに開いた時刻・友達が来た日） */
const SHARED_KEYS = ['fishHint', 'shellHint', 'roomHint', 'guestHint', 'gachaHint', 'gardenSeen', 'findHint', 'terraceSeen', 'terraceHint', 'lookHint', 'outHint', 'lastSeen', 'visits'].map((k) => `lara.club.${k}`)

/** 退会したとき: この端末に覚えていたものも、全部消す（サーバーの分は、会員の行と一緒に消える） */
export function forgetClubPlay(memberNo: number | null) {
  try {
    for (const k of [...(memberNo === null ? [] : Object.values(playKeys(memberNo))), ...SHARED_KEYS]) localStorage.removeItem(k)
  } catch { /* 消せなくても進む */ }
}

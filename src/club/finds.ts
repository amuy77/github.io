/**
 * LaRa Club: 浜辺でひろったもの。1 日 1 つ、「LaRa のお店」の砂浜に落ちている（その日に何が落ちているかは、お店側と同じ決まり）。
 * この端末に、会員ごとに覚えておく（サーバーには送らない）。減らない・拾い忘れても損がない。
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
  return t
}

/** 会員証のページに並べる: ひろったことのあるものだけ、決まった順で */
export function foundList(f: Finds) {
  return TREASURES.filter((t) => (f.treasures[t.id] ?? 0) > 0).map((t) => ({ id: t.id, emoji: t.emoji, name: t.name, n: f.treasures[t.id] }))
}

/** 退会したとき: この端末に覚えていたものも消す（ひろったもの・つり図鑑・貝がらと持ちもの・模様替え・島のお客さんとのなかよし・行事と夜空のスタンプ・花壇とテラスの「前に見た姿」） */
export function forgetClubPlay(memberNo: number | null) {
  try {
    if (memberNo !== null) {
      localStorage.removeItem(key(memberNo))
      // つり図鑑・貝がらと持ちもの・模様替えの置き方（features/home/fishing.ts・shells.ts・room.ts）
      localStorage.removeItem(`lara.club.fish:${memberNo}`)
      localStorage.removeItem(`lara.club.shells:${memberNo}`)
      localStorage.removeItem(`lara.club.room:${memberNo}`)
      // 島のお客さんとのなかよし（features/home/guests.ts）
      localStorage.removeItem(`lara.club.guests:${memberNo}`)
      // 見た行事と夜空のスタンプ・ねがいごと・流れついたもの（features/home/events.ts）
      localStorage.removeItem(`lara.club.events:${memberNo}`)
    }
    localStorage.removeItem('lara.club.fishHint')
    localStorage.removeItem('lara.club.shellHint')
    localStorage.removeItem('lara.club.roomHint')
    localStorage.removeItem('lara.club.guestHint')
    localStorage.removeItem('lara.club.gardenSeen')
    localStorage.removeItem('lara.club.findHint')
    localStorage.removeItem('lara.club.terraceSeen')
    localStorage.removeItem('lara.club.terraceHint')
  } catch { /* 消せなくても進む */ }
}

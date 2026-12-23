import { addDays, today } from '@/lib/dates'
import { getSettings } from '@/features/settings/useSettings'
import { readAlbum, treasureOf } from '@/features/home/album'
import { fishById, readFishBook, sizeText } from '@/features/home/fishing'
import { GARDEN_FULL, GARDEN_PLOTS, readGardenSeen } from '@/features/home/garden'
import { guestById, guestOfDay, readGuests } from '@/features/home/guests'
import { readShells } from '@/features/home/shells'
import { FRIENDS, visitedOn } from '@/characters'
import { outfitFor, outfitInfo, type LaraOutfit } from '@/features/home/shop3d/outfit'

// LaRa に話してもらうときの服の言い方（ほかの作品の名前は言わせない）
const wear = (id: LaraOutfit) => (id === 'baymax' ? '白くてふわふわの服' : outfitInfo(id).label)

/**
 * この端末の LaRa の島であったこと（釣り・浜辺・花壇・お客さん・服）を、短い文にする。
 * 会話のときに Claude へ渡して、「昨日は何してたの？」に、本当にあったことで答えられるようにする（_shared/laraLife.ts）
 */
export function lifeNotes(day = today()): string[] {
  const yesterday = addDays(day, -1)
  const when = (d: string | null | undefined) => (d === day ? '今日' : d === yesterday ? '昨日' : null)
  const out: string[] = []

  const pref = getSettings().outfit
  out.push(pref === 'auto' ? `服: 昨日は「${wear(outfitFor('auto', yesterday))}」、今日は「${wear(outfitFor('auto', day))}」` : `服: 「${wear(outfitFor(pref, day))}」`)

  const guests = readGuests('lara.guests')
  const friend = (d: string) => { const g = guestOfDay(d); return `${g.call}（${g.animal}）` }
  out.push(`遊びに来た友だち: 昨日は${friend(yesterday)}、今日は${friend(day)}`)
  if (guests.today?.done && when(guests.today.day)) out.push(`${when(guests.today.day)}、${guestById(guests.today.guest)?.call ?? '友だち'}のお願いを、いっしょにかなえた`)

  // 幼なじみの LuRu など（毎日は来ない）
  for (const f of FRIENDS) for (const d of [day, yesterday]) if (visitedOn(f.id, d)) out.push(`${when(d)}、${f.name}（${f.kana}）が遊びに来て、お店と浜辺で遊んだ`)

  const album = readAlbum()
  if (album.pickedOn && when(album.pickedOn)) out.push(`${when(album.pickedOn)}、浜辺で「${treasureOf(album.pickedOn).name}」を拾った`)

  const caught = Object.entries(readFishBook('lara.fish').caught).flatMap(([id, r]) => { const f = fishById(id); return f && r?.first ? [{ f, r }] : [] }).sort((a, b) => b.r.first.localeCompare(a.r.first))
  for (const { f, r } of caught.filter((x) => when(x.r.first)).slice(0, 3)) out.push(`${when(r.first)}、桟橋ではじめて「${f.name}」${f.kind === 'friend' ? 'に会った' : 'を釣った'}${f.size && r.best ? `（${sizeText(r.best)}）` : ''}`)
  if (caught.length) out.push(`図鑑にいるもの: ${caught.slice(0, 8).map((x) => x.f.name).join('・')}${caught.length > 8 ? ` など ${caught.length} 種類` : ''}`)

  const grown = readGardenSeen('lara.home.gardenSeen')?.filter((s) => s >= GARDEN_FULL).length
  if (grown !== undefined) out.push(`花壇: ${GARDEN_PLOTS} か所のうち ${grown} か所が、花や実まで育った`)
  const shells = readShells('lara.shells').n
  if (shells) out.push(`集めた貝がら: ${shells} 個`)
  return out
}

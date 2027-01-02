import { addDays, today } from '@/lib/dates'
import { getSettings } from '@/features/settings/useSettings'
import { readAlbum, treasureOf } from '@/features/home/album'
import { fishById, readFishBook, sizeText } from '@/features/home/fishing'
import { GARDEN_FULL, GARDEN_PLOTS, readGardenSeen } from '@/features/home/garden'
import { readBouquetSeen } from '@/features/home/bouquets'
import { cropById, farmView, readFarm } from '@/features/home/farm'
import { placeById, readHide } from '@/features/home/hide'
import { decode, readSweets, secretById, sweetName } from '@/features/home/sweets'
import { castleName, castleOf, countOf, readCastle, secretById as castleSecret } from '@/features/home/castle'
import { readStars, secretById as starSecret, starName } from '@/features/home/stars'
import { readTunes, secretById as songSecret, tuneName } from '@/features/home/tunes'
import { kiteName, meetById, readKites, secretById as kiteSecret } from '@/features/home/kites'
import { courseName, readRolls, secretById as courseSecret } from '@/features/home/rolls'
import { latteName, readLattes, secretById as latteSecret } from '@/features/home/latte'
import { clothesName, readClothes, secretById as clothesSecret, wornOn } from '@/features/home/clothes'
import { SHIP_PARTS, partsOn, readIsle, relicById, totalFound } from '@/features/home/isle'
import { readScope, thingById } from '@/features/home/scope'
import { readShells } from '@/features/home/shells'
import { FRIENDS, visitedOn } from '@/characters'
import { outfitFor, outfitInfo, type LaraOutfit } from '@/features/home/shop3d/outfit'

const wear = (id: LaraOutfit) => outfitInfo(id).label

/**
 * この端末の LaRa の島であったこと（釣り・浜辺・花壇・はたけ・LuRu が来たこと・服）を、短い文にする。
 * 会話のときに Claude へ渡して、「昨日は何してたの？」に、本当にあったことで答えられるようにする（_shared/laraLife.ts）
 */
export function lifeNotes(day = today()): string[] {
  const yesterday = addDays(day, -1)
  const when = (d: string | null | undefined) => (d === day ? '今日' : d === yesterday ? '昨日' : null)
  const out: string[] = []

  const pref = getSettings().outfit
  out.push(pref === 'auto' ? `服: 昨日は「${wear(outfitFor('auto', yesterday))}」、今日は「${wear(outfitFor('auto', day))}」` : `服: 「${wear(outfitFor(pref, day))}」`)

  // 幼なじみの LuRu など（毎日は来ない）
  for (const f of FRIENDS) for (const d of [day, yesterday]) if (visitedOn(f.id, d)) out.push(`${when(d)}、${f.name}（${f.kana}）が遊びに来て、お店と浜辺で遊んだ`)

  const album = readAlbum()
  if (album.pickedOn && when(album.pickedOn)) out.push(`${when(album.pickedOn)}、浜辺で「${treasureOf(album.pickedOn).name}」を拾った`)

  const caught = Object.entries(readFishBook('lara.fish').caught).flatMap(([id, r]) => { const f = fishById(id); return f && r?.first ? [{ f, r }] : [] }).sort((a, b) => b.r.first.localeCompare(a.r.first))
  for (const { f, r } of caught.filter((x) => when(x.r.first)).slice(0, 3)) out.push(`${when(r.first)}、桟橋ではじめて「${f.name}」${f.kind === 'friend' ? 'に会った' : 'を釣った'}${f.size && r.best ? `（${sizeText(r.best)}）` : ''}`)
  if (caught.length) out.push(`図鑑にいるもの: ${caught.slice(0, 8).map((x) => x.f.name).join('・')}${caught.length > 8 ? ` など ${caught.length} 種類` : ''}`)

  const grown = readGardenSeen('lara.home.gardenSeen')?.filter((s) => s >= GARDEN_FULL).length
  if (grown !== undefined) out.push(`花壇: ${GARDEN_PLOTS} か所のうち ${grown} か所が、花や実まで育った`)
  const bouquets = readBouquetSeen('lara.home.bouquetSeen')
  if (bouquets) out.push(`花壇の花で作って、お店に飾った花束: これまでに ${bouquets} こ`)
  const farm = readFarm('lara.farm'), beds = farmView(farm, day).flatMap((b) => (b ? [b] : []))
  const names = (ripe: boolean) => [...new Set(beds.filter((b) => (b.stage === 3) === ripe).map((b) => cropById(b.crop)!.name))].join('・')
  if (beds.length) out.push(`はたけ: ${[names(true) && `${names(true)}が、もうとれる`, names(false) && `${names(false)}が、そだっているところ`].filter(Boolean).join('。')}`)
  const fresh = Object.entries(farm.got).flatMap(([id, g]) => (when(g.first) && cropById(id) ? [`${when(g.first)}「${cropById(id)!.name}」`] : []))
  if (fresh.length) out.push(`はたけで、はじめてとれたもの: ${fresh.slice(0, 3).join('、')}`)
  const seen = Object.entries(readScope('lara.scope').seen).flatMap(([id, g]) => (when(g.first) && thingById(id) ? [`${when(g.first)}「${thingById(id)!.name}」`] : []))
  if (seen.length) out.push(`見はらし台のぼうえんきょうで、はじめて見つけたもの: ${seen.slice(0, 3).join('、')}`)
  const isle = readIsle('lara.isle'), parts = partsOn(totalFound(isle))
  const dug = Object.entries(isle.got).flatMap(([id, g]) => (when(g.first) && relicById(id) ? [`${when(g.first)}「${relicById(id)!.name}」`] : []))
  if (parts || dug.length) out.push(`小島: ${[dug.length && `はじめてほり出したもの、${dug.slice(0, 3).join('、')}`, parts && (parts < SHIP_PARTS.length ? `こわれた船は、${SHIP_PARTS.length} のうち ${parts} つまで直した` : '船は、ぜんぶ直った')].filter(Boolean).join('。')}`)
  const hide = readHide('lara.hide'), hid = Object.entries(hide.got).flatMap(([id, g]) => (when(g.first) && placeById(id) ? [`${when(g.first)}「${placeById(id)!.name}」`] : []))
  if (hid.length) out.push(`かくれんぼで、はじめて見つかった場所: ${hid.slice(0, 3).join('、')}`)
  const sweets = readSweets('lara.sweets'), baked = sweets.list.filter((r) => when(r.day)).slice(-3).reverse().flatMap((r) => { const s = decode(r.s); return s ? [`${when(r.day)}「${sweetName(s)}」`] : [] })
  if (baked.length) out.push(`いっしょに、おかしづくり（ごっこ遊び。お店のメニューではない）をして食べたもの: ${baked.join('、')}`)
  const secret = Object.entries(sweets.got).flatMap(([id, g]) => (when(g.first) && secretById(id) ? [`${when(g.first)}「${secretById(id)!.name}」`] : []))
  if (secret.length) out.push(`はじめてできた、ひみつのおかし: ${secret.slice(0, 3).join('、')}`)
  const castle = readCastle('lara.castle'), stands = castleOf(castle), row = castle.list.find((r) => r.id === castle.cur)
  if (row && countOf(stands)) out.push(`浜辺に、いっしょに作った、すなのお城が立っている: 「${castleName(stands)}」${when(row.day) ? `（${when(row.day)}もさわった）` : ''}`)
  const forts = Object.entries(castle.got).flatMap(([id, g]) => (when(g.first) && castleSecret(id) ? [`${when(g.first)}「${castleSecret(id)!.name}」`] : []))
  if (forts.length) out.push(`はじめてできた、ひみつのお城: ${forts.slice(0, 3).join('、')}`)
  const stars = readStars('lara.stars'), made = stars.list[stars.list.length - 1]
  if (made) out.push(`星つなぎで、いっしょに作った星座: 「${starName(made.w)}」${when(made.day) ? `（${when(made.day)}）` : ''}`)
  const found = Object.entries(stars.got).flatMap(([id, g]) => (when(g.first) && starSecret(id) ? [`${when(g.first)}「${starSecret(id)!.name}」`] : []))
  if (found.length) out.push(`はじめてできた、ひみつの星座: ${found.slice(0, 3).join('、')}`)
  const tunes = readTunes('lara.tunes'), song = tunes.list[tunes.list.length - 1]
  if (song) out.push(`貝がらの音あそびで、いっしょに作った歌: 「${tuneName(song)}」${when(song.day) ? `（${when(song.day)}）` : ''}`)
  const sung = Object.entries(tunes.got).flatMap(([id, g]) => (when(g.first) && songSecret(id) ? [`${when(g.first)}「${songSecret(id)!.name}」`] : []))
  if (sung.length) out.push(`はじめてできた、ひみつの歌: ${sung.slice(0, 3).join('、')}`)
  // たこあげ: いちばんあたらしいたこ（いまも、島の空に浮かんでいる）と、はじめてのもの
  const kites = readKites('lara.kites'), kite = kites.list[kites.list.length - 1]
  if (kite) out.push(`たこあげで、いっしょにあげたたこ（いまも島の空に浮かんでいる）: 「${kiteName(kite.k)}」${when(kite.day) ? `（${when(kite.day)}）` : ''}`)
  const flown = Object.entries(kites.got).flatMap(([id, g]) => (when(g.first) && kiteSecret(id) ? [`${when(g.first)}「${kiteSecret(id)!.name}」`] : []))
  if (flown.length) out.push(`はじめて見つけた、ひみつのたこ: ${flown.slice(0, 3).join('、')}`)
  const sky = Object.entries(kites.met).flatMap(([id, g]) => (when(g.first) && meetById(id) ? [`${when(g.first)}「${meetById(id)!.name}」`] : []))
  if (sky.length) out.push(`たこあげで、はじめて空で会ったもの: ${sky.slice(0, 3).join('、')}`)
  // ころころコース: いちばんあたらしいコース（いまも、浜べに立っている）と、はじめて見つけたもの
  const rolls = readRolls('lara.rolls'), course = rolls.list[rolls.list.length - 1]
  if (course) out.push(`ころころコースで、いっしょに作ったコース（いまも浜べに立っている）: 「${courseName(course.c)}」${when(course.day) ? `（${when(course.day)}）` : ''}`)
  const rolled = Object.entries(rolls.got).flatMap(([id, g]) => (when(g.first) && courseSecret(id) ? [`${when(g.first)}「${courseSecret(id)!.name}」`] : []))
  if (rolled.length) out.push(`はじめて見つけた、ひみつのコース: ${rolled.slice(0, 3).join('、')}`)
  // お絵かきラテ: いちばんあたらしい絵（いまも、カウンターの小さなカップにのっている）と、はじめて見つけたもの
  const lattes = readLattes('lara.lattes'), drawn = lattes.list[lattes.list.length - 1]
  if (drawn) out.push(`お絵かきラテで、いちばんあたらしい絵（ごっこ遊び。いまもカウンターの小さなカップにのっている）: 「${latteName(drawn)}」${when(drawn.day) ? `（${when(drawn.day)}）` : ''}`)
  const poured = Object.entries(lattes.got).flatMap(([id, g]) => (when(g.first) && latteSecret(id) ? [`${when(g.first)}「${latteSecret(id)!.name}」`] : []))
  if (poured.length) out.push(`はじめて見つけた、ひみつのラテ: ${poured.slice(0, 3).join('、')}`)
  // おようふくづくり: いま着ている、作ってもらった服・いちばんあたらしい服と、はじめて見つけたもの
  const closet = readClothes('lara.clothes'), sewn = closet.list[closet.list.length - 1], on = wornOn(closet, day, pref === 'auto')
  if (on) out.push(`いま LaRa が着ているのは、おようふくづくりで作ってもらった「${clothesName(on.row)}」（上の「服」の日でも、体にはこれを着ている${on.own ? '。今日は、自分でえらんだ' : ''}）`)
  if (sewn && sewn.id !== on?.row.id) out.push(`おようふくづくりで、いちばんあたらしい服（テラスの前のロープに、ほしてある）: 「${clothesName(sewn)}」${when(sewn.day) ? `（${when(sewn.day)}）` : ''}`)
  const wornFirst = Object.entries(closet.got).flatMap(([id, g]) => (when(g.first) && clothesSecret(id) ? [`${when(g.first)}「${clothesSecret(id)!.name}」`] : []))
  if (wornFirst.length) out.push(`はじめて見つけた、ひみつの服: ${wornFirst.slice(0, 3).join('、')}`)
  const shells = readShells('lara.shells').n
  if (shells) out.push(`集めた貝がら: ${shells} 個`)
  return out
}

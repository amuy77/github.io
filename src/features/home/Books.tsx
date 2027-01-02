import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { IconChevronRight, IconClothes, IconFish, IconKite, IconLatte, IconMusic, IconRoll, IconCastle, IconConstellation, IconCupcake, IconPeek, IconScope, IconShovel, IconSprout } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { bookCount, readFishBook } from './fishing'
import { farmCount, readFarm } from './farm'
import { hideCount, readHide } from './hide'
import { readSweets, sweetsCount } from './sweets'
import { castleCount, readCastle } from './castle'
import { readStars, starsCount } from './stars'
import { readTunes, tunesCount } from './tunes'
import { kitesCount, readKites } from './kites'
import { readRolls, rollsCount } from './rolls'
import { lattesCount, readLattes } from './latte'
import { clothesCount, readClothes } from './clothes'
import { isleCount, readIsle } from './isle'
import { readScope, scopeCount } from './scope'
import { webglAvailable } from './webgl'
import { Soft } from '@/components/ui/Soft'
import { today } from '@/lib/dates'
import { useSettings } from '@/features/settings/useSettings'

// 図かんの絵は、開いたときに読む（会員証のページを、軽いままにしておく）
const FishBookSheet = lazy(() => import('./FishBookSheet').then((m) => ({ default: m.FishBookSheet })))
const FarmBookSheet = lazy(() => import('./FarmBookSheet').then((m) => ({ default: m.FarmBookSheet })))
const ScopeBookSheet = lazy(() => import('./ScopeBookSheet').then((m) => ({ default: m.ScopeBookSheet })))
const IsleBookSheet = lazy(() => import('./IsleBookSheet').then((m) => ({ default: m.IsleBookSheet })))
const HideBookSheet = lazy(() => import('./HideBookSheet').then((m) => ({ default: m.HideBookSheet })))
const SweetsBookSheet = lazy(() => import('./SweetsBookSheet').then((m) => ({ default: m.SweetsBookSheet })))
const CastleBookSheet = lazy(() => import('./CastleBookSheet').then((m) => ({ default: m.CastleBookSheet })))
const StarsBookSheet = lazy(() => import('./StarsBookSheet').then((m) => ({ default: m.StarsBookSheet })))
const TunesBookSheet = lazy(() => import('./TunesBookSheet').then((m) => ({ default: m.TunesBookSheet })))
const KitesBookSheet = lazy(() => import('./KitesBookSheet').then((m) => ({ default: m.KitesBookSheet })))
const RollsBookSheet = lazy(() => import('./RollsBookSheet').then((m) => ({ default: m.RollsBookSheet })))
const LatteBookSheet = lazy(() => import('./LatteBookSheet').then((m) => ({ default: m.LatteBookSheet })))
const ClothesBookSheet = lazy(() => import('./ClothesBookSheet').then((m) => ({ default: m.ClothesBookSheet })))

type Which = 'fish' | 'farm' | 'scope' | 'isle' | 'hide' | 'sweets' | 'castle' | 'stars' | 'tunes' | 'kites' | 'rolls' | 'lattes' | 'clothes'
/** 覚えてある場所（お店側と、LaRa Club のお店ごとで別） */
export type BookKeys = Record<Which, string>
const EVENTS: Record<Which, string> = { fish: 'lara-fish', farm: 'lara-farm', scope: 'lara-scope', isle: 'lara-isle', hide: 'lara-hide', sweets: 'lara-sweets', castle: 'lara-castle', stars: 'lara-stars', tunes: 'lara-tunes', kites: 'lara-kites', rolls: 'lara-rolls', lattes: 'lara-lattes', clothes: 'lara-clothes' }
const read = (k: BookKeys) => ({ fish: readFishBook(k.fish), farm: readFarm(k.farm), scope: readScope(k.scope), isle: readIsle(k.isle), hide: readHide(k.hide), sweets: readSweets(k.sweets), castle: readCastle(k.castle), stars: readStars(k.stars), tunes: readTunes(k.tunes), kites: readKites(k.kites), rolls: readRolls(k.rolls), lattes: readLattes(k.lattes), clothes: readClothes(k.clothes) })

/**
 * 島であつめたもの: つり図鑑・やさい図かん・ぼうえんきょうで見つけたもの・小島のたから・かくれんぼで見つけた場所・ひみつのおかし。いくつ会えたかと、押すとその図かん。
 * 会員証のページと、お店側の「LaRa のアルバム」で同じ（そこまで行かなくても、見られるように）。
 * 数は減らない・しめ切りも無い。3D を出せない端末では集められないので、何も無ければ出さない（children = まわりの枠も）
 * guest: お客さん（LaRa Club）。手がかりの「来た日」の言い方が変わる
 */
export function Books({ keys, guest, frame }: { keys: BookKeys; guest: boolean; frame: (rows: ReactNode) => ReactNode }) {
  const { fish, farm, scope, isle, hide, sweets, castle, stars, tunes, kites, rolls, lattes, clothes } = keys
  const { outfit } = useSettings(), [books, setBooks] = useState(() => read(keys))
  const [open, setOpen] = useState<Which | null>(null)
  /** 一度開いたものは、置いておく（しまう動きが、とちゅうで消えないように） */
  const [made, setMade] = useState<Partial<Record<Which, true>>>({})
  const at = `${fish}|${farm}|${scope}|${isle}|${hide}|${sweets}|${castle}|${stars}|${tunes}|${kites}|${rolls}|${lattes}|${clothes}`, [was, setWas] = useState(at)
  if (was !== at) { setWas(at); setBooks(read(keys)) }
  useEffect(() => {
    const on = () => setBooks(read({ fish, farm, scope, isle, hide, sweets, castle, stars, tunes, kites, rolls, lattes, clothes }))
    for (const e of Object.values(EVENTS)) window.addEventListener(e, on)
    return () => { for (const e of Object.values(EVENTS)) window.removeEventListener(e, on) }
  }, [fish, farm, scope, isle, hide, sweets, castle, stars, tunes, kites, rolls, lattes, clothes])
  const rows: { id: Which; name: string; icon: ReactNode; tint: string; got: number; all: number; how: string }[] = [
    { id: 'fish', name: 'つり図鑑', icon: <IconFish size={24} />, tint: 'bg-[#dcecf1] text-[#2f6272]', ...bookCount(books.fish), how: 'さんばしで、つりができるよ' },
    { id: 'farm', name: 'やさい図かん', icon: <IconSprout size={24} />, tint: 'bg-[#e6efd3] text-[#4a6a24]', ...farmCount(books.farm), how: 'はたけに、たねをまけるよ' },
    { id: 'scope', name: 'ぼうえんきょう', icon: <IconScope size={24} />, tint: 'bg-[#fbe3da] text-[#a14a35]', ...scopeCount(books.scope), how: 'おかの上から、のぞけるよ' },
    { id: 'isle', name: '島のたから', icon: <IconShovel size={24} />, tint: 'bg-[#f7e6bd] text-[#7a5514]', ...isleCount(books.isle), how: '小島の砂に、うまっているよ' },
    { id: 'hide', name: 'かくれんぼ', icon: <IconPeek size={24} />, tint: 'bg-[#ebe3f2] text-[#6a4a80]', ...hideCount(books.hide), how: 'お店の前の切りかぶで、できるよ' },
    { id: 'sweets', name: 'ひみつのおかし', icon: <IconCupcake size={24} />, tint: 'bg-[#fbdfe2] text-[#97405a]', ...sweetsCount(books.sweets), how: 'お店のガラスのケースで、作れるよ' },
    { id: 'castle', name: 'ひみつのお城', icon: <IconCastle size={24} />, tint: 'bg-[#f3e3c3] text-[#7a5a22]', ...castleCount(books.castle), how: '浜べの赤いバケツで、作れるよ' },
    { id: 'stars', name: 'ひみつの星座', icon: <IconConstellation size={24} />, tint: 'bg-[#dfe3f5] text-[#2c3c7c]', ...starsCount(books.stars), how: 'テラスのおくの青いテントで、作れるよ' },
    { id: 'tunes', name: 'ひみつの歌', icon: <IconMusic size={24} />, tint: 'bg-[#d9eeea] text-[#205f56]', ...tunesCount(books.tunes), how: '浜べの貝がらを、たたくと作れるよ' },
    { id: 'kites', name: 'たこと、空のもの', icon: <IconKite size={24} />, tint: 'bg-[#dcebf6] text-[#28567d]', ...kitesCount(books.kites), how: '東の浜べの、たこの台からあげられるよ' },
    { id: 'rolls', name: 'ころころコース', icon: <IconRoll size={24} />, tint: 'bg-[#fbe3d6] text-[#a34a33]', ...rollsCount(books.rolls), how: '浜べの、たて長の板からころがせるよ' },
    { id: 'lattes', name: 'ひみつのラテ', icon: <IconLatte size={24} />, tint: 'bg-[#f1e2cf] text-[#76492a]', ...lattesCount(books.lattes), how: 'お店のコーヒーのきかいで、かけるよ' },
    { id: 'clothes', name: 'ひみつのふく', icon: <IconClothes size={24} />, tint: 'bg-[#e0eef5] text-[#2b5f7d]', ...clothesCount(books.clothes), how: 'テラスの前のロープで、作れるよ' },
  ]
  if (!rows.some((r) => r.got) && !webglAvailable()) return null
  const show = (id: Which) => { setMade((m) => ({ ...m, [id]: true })); setOpen(id) }
  const close = () => setOpen(null)
  return (
    <>
      {frame(
        <ul className="flex flex-col gap-1" data-testid="island-books">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => show(r.id)} data-book={r.id} data-got={r.got} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-[12px] px-2 py-1.5 text-left hover:bg-oat-50 active:bg-oat-100">
                <span className={cx('grid size-11 shrink-0 place-items-center rounded-full', r.tint)} aria-hidden>{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[16px] font-bold leading-tight">{r.name}</span>
                    {r.got > 0 && <span className="shrink-0 whitespace-nowrap text-[14px] font-bold tabular-nums text-muted">{r.got} / {r.all}</span>}
                  </span>
                  {r.got === 0 ? <Soft className="mt-0.5 block text-[14px] leading-tight text-muted">{r.how}</Soft>
                    : r.got >= r.all ? <span className="mt-0.5 block text-[14px] font-bold leading-tight text-green-700">ぜんぶそろったよ</span>
                      : <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-oat-100" aria-hidden><span className="block h-full rounded-full bg-mustard-400" style={{ width: `${Math.max(6, (r.got / r.all) * 100)}%` }} /></span>}
                </span>
                <IconChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>,
      )}
      <Suspense fallback={null}>
        {made.fish && <FishBookSheet open={open === 'fish'} onClose={close} book={books.fish} guest={guest} />}
        {made.farm && <FarmBookSheet open={open === 'farm'} onClose={close} book={books.farm} />}
        {made.scope && <ScopeBookSheet open={open === 'scope'} onClose={close} book={books.scope} />}
        {made.isle && <IsleBookSheet open={open === 'isle'} onClose={close} book={books.isle} />}
        {made.hide && <HideBookSheet open={open === 'hide'} onClose={close} book={books.hide} />}
        {made.sweets && <SweetsBookSheet open={open === 'sweets'} onClose={close} book={books.sweets} />}
        {made.castle && <CastleBookSheet open={open === 'castle'} onClose={close} book={books.castle} />}
        {made.stars && <StarsBookSheet open={open === 'stars'} onClose={close} book={books.stars} />}
        {made.tunes && <TunesBookSheet open={open === 'tunes'} onClose={close} book={books.tunes} />}
        {made.kites && <KitesBookSheet open={open === 'kites'} onClose={close} book={books.kites} />}
        {made.rolls && <RollsBookSheet open={open === 'rolls'} onClose={close} book={books.rolls} />}
        {made.lattes && <LatteBookSheet open={open === 'lattes'} onClose={close} book={books.lattes} />}
        {made.clothes && <ClothesBookSheet open={open === 'clothes'} onClose={close} book={books.clothes} storeKey={clothes} day={today()} own={guest || outfit === 'auto'} />}
      </Suspense>
    </>
  )
}

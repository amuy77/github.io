import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Toggle } from '@/components/ui/Toggle'
import { IconBook, IconShell, IconSofa, IconSprout, IconSound } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { ItemArt } from './ShopArt'
import { GACHA_ITEMS, GACHA_NAME, WEARS, gachaCount } from './gacha'
import { isRoomKind, type ShopItem } from './shells'
import { slotOf } from './room'
import { sound } from './sound'
import type { Gacha } from './useGacha'
import type { Room } from './useRoom'
import type { Shells } from './useShells'
import { itemLine } from './shop3d/laraVoice'
import { Soft } from '@/components/ui/Soft'

/** 小さな知らせの札（はじめて！・またあえたね） */
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900'
const ART_BG = { background: 'linear-gradient(#fbf6ea, #f1e7d2)' }
/** 出たものを、すぐたしかめるボタンの言葉（LuRu が身につけるものは、LuRu が来たときに見られるので、無し） */
const lookLabel = (i: ShopItem): string | null =>
  i.kind === 'song' ? 'きいてみる' : i.kind === 'wear' ? (WEARS[i.id] === 'lara' ? '見てみる' : null) : i.kind === 'rug' ? 'しいてみる' : isRoomKind(i.kind) ? 'お店に置く' : i.kind === 'yard' ? '原っぱに置く' : '見にいく'

export interface GachaPanelProps {
  gacha: Gacha
  shells: Shells
  room: Room
  /** お客さん（LaRa Club）。「来た日」の言い方が変わる */
  guest: boolean
  /** 出たものを見にいく（ガチャを終えて、カメラがそこへ） */
  onShow: (item: ShopItem) => void
  /** 模様替えへ */
  onRoomEdit: () => void
  onYardEdit: () => void
}

/**
 * 来店ガチャの間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。言葉は LaRa の言葉。
 * まわすのは、「まわす」か、3D の機械をタップ。まわせない日は、押せないボタンは出さずに、言葉で伝える
 */
export function GachaPanel({ gacha, shells, room, guest, onShow, onRoomEdit, onYardEdit }: GachaPanelProps) {
  const [listOpen, setListOpen] = useState(false)
  const { stage, got, left } = gacha
  if (stage === 'off') return null
  const n = gachaCount(shells.book.owned)
  const [line, sub]: [string, string | null] =
    stage === 'turning' ? ['なにが出るかな…', null]
    : left <= 0 ? [guest ? 'また、お店に来たらまわせるよ' : 'また、記録をつけたらまわせるよ', n.got ? `${n.all} しゅるいのうち、${n.got} しゅるい あつまったよ` : null]
    : ['レバーをまわしてみて', n.got ? `${n.all} しゅるいのうち、${n.got} しゅるい あつまったよ` : `${guest ? 'お店に来た日' : '記録をつけた日'}に 1 回。つかわない分も、なくならないよ`]
  const look = got && !got.dup ? lookLabel(got.item) : null
  const show = () => {
    if (!got) return
    if (got.item.kind === 'song') { gacha.sing(got.item.id); return }
    sound.play({ kind: 'click' })
    onShow(got.item)
  }
  return (
    <>
      <div role="group" aria-label={GACHA_NAME} data-testid="gacha-panel" data-stage={stage} data-left={left}
        className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
        {stage === 'got' && got ? <GachaCard got={got} left={left} /> : (
          <div role="status">
            <div className="flex min-h-8 items-center justify-between gap-3">
              <p className="min-w-0 text-[16px] font-bold leading-snug">{line}</p>
              {left > 0 && stage !== 'turning' && <Left n={left} />}
            </div>
            {sub && <p className="mt-1 text-[14px] leading-snug text-muted">{sub}</p>}
          </div>
        )}
        {/* まわっている間は、ボタン無し（カプセルが主役） */}
        {/* 小さいスマホ（幅 320）では、いちばんのボタンが入りきらない。押しつぶさずに、下の段へ送る */}
        {stage !== 'turning' && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={gacha.stop}>{stage === 'got' || left <= 0 ? 'おわる' : 'やめる'}</Button>
            {look && <Button variant={left > 0 ? 'secondary' : 'primary'} className={cx(left <= 0 && 'flex-1')} icon={got?.item.kind === 'song' ? <IconSound size={18} /> : undefined} data-testid="gacha-look" onClick={show}>{look}</Button>}
            {!look && <Button variant="secondary" className={cx(left <= 0 && 'flex-1')} icon={<IconBook size={18} />} data-testid="gacha-list-open" onClick={() => { sound.play({ kind: 'click' }); setListOpen(true) }}>あつめたもの</Button>}
            {left > 0 && <Button className="flex-1" data-testid="gacha-turn" onClick={gacha.turn}>{stage === 'got' ? 'もう 1 回' : 'まわす'}</Button>}
          </div>
        )}
      </div>
      <GachaListSheet open={listOpen} onClose={() => setListOpen(false)} gacha={gacha} shells={shells} room={room} guest={guest} onRoomEdit={() => { setListOpen(false); onRoomEdit() }} onYardEdit={() => { setListOpen(false); onYardEdit() }} />
    </>
  )
}

/** あと何回まわせるか */
const Left = ({ n }: { n: number }) => <p className="shrink-0 whitespace-nowrap rounded-chip bg-oat-100 px-2.5 py-1 text-[14px] font-bold" data-testid="gacha-left">あと {n} 回</p>

/** 出たもののカード: 絵・名前・LaRa のひとこと。かぶったときは、もらった貝がら */
function GachaCard({ got, left }: { got: NonNullable<Gacha['got']>; left: number }) {
  const reduced = useReducedMotion()
  const { item, dup, shells } = got
  return (
    <div role="status" aria-label={`${item.name}が出た`} data-testid="gacha-got" data-item={item.id} data-dup={dup ? '' : undefined}>
      <div className="flex items-center gap-3">
        <motion.div className="w-[36%] max-w-40 shrink-0 rounded-card p-1.5" style={ART_BG}
          initial={reduced ? false : { scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 15 }}>
          <ItemArt id={item.id} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <Soft as="p"><span className={BADGE}>{dup ? 'かぶったよ' : 'はじめて！'}</span></Soft>
            {left > 0 && <Left n={left} />}
          </div>
          <p className="font-display mt-1 text-[20px] font-bold leading-tight">{item.name}</p>
          {dup
            ? <p className="mt-1 flex items-center gap-1 text-[14px] font-bold" data-testid="gacha-shells"><IconShell size={16} aria-hidden />貝がら +{shells} に、かわったよ</p>
            : <p className="mt-1 text-[14px] leading-snug text-muted">{item.note}</p>}
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(`shop.${item.id}`, item.line)}」</p>
    </div>
  )
}

/** あつめたもの: 出たものは絵と名前、まだのものは影。押すと、くわしく（置く・つける・きく） */
export function GachaListSheet({ open, onClose, gacha, shells, room, guest, onRoomEdit, onYardEdit }: { open: boolean; onClose: () => void; gacha: Gacha; shells: Shells; room: Room; guest: boolean; onRoomEdit: () => void; onYardEdit: () => void }) {
  const [picked, setPicked] = useState<ShopItem | null>(null)
  const { book } = shells, n = gachaCount(book.owned)
  const own = !!picked && !!book.owned[picked.id]
  /** お店の中のものが、いまどうなっているか */
  const roomState = (i: ShopItem) => {
    if (i.kind === 'rug') return room.room.rug === i.id ? 'つかっているよ' : 'しまってあるよ'
    const at = slotOf(room.room, i.id)
    return at ? `${at.name}にあるよ` : 'しまってあるよ'
  }
  return (
    <>
      <Sheet open={open} onClose={onClose} title="あつめたもの" tall>
        <div data-testid="gacha-list">
          <Soft as="p" className="text-[16px] font-bold">{n.all} しゅるいのうち、{n.got} しゅるい あつまったよ</Soft>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">{guest ? 'お店に来た日' : '記録をつけた日'}に、1 回まわせるよ。</Soft>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {GACHA_ITEMS.map((i) => {
              const has = !!book.owned[i.id]
              return (
                <li key={i.id}>
                  <button type="button" onClick={() => { sound.play({ kind: 'click' }); setPicked(i) }} data-item={i.id} data-owned={has ? '' : undefined}
                    className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', has ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                    <span className="block w-full rounded-card" style={has ? ART_BG : undefined}><ItemArt id={i.id} className="block h-auto w-full" style={has ? undefined : { filter: 'brightness(0)', opacity: 0.16 }} /></span>
                    <span className="mt-1 text-[14px] font-bold leading-tight">{has ? i.name : '？？？'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (own ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="gacha-item" data-item={picked.id}>
            <div className="mx-auto w-52 max-w-full rounded-card p-2" style={ART_BG}><ItemArt id={picked.id} className="block h-auto w-full" style={own ? undefined : { filter: 'brightness(0)', opacity: 0.16 }} /></div>
            {!own ? <Soft as="p" className="mt-3 text-[16px] leading-relaxed">まだ、出てきていないよ。おたのしみに。</Soft> : (
              <>
                <p className="mt-3 text-[16px] leading-relaxed">{picked.note}</p>
                {(picked.kind === 'decor' || picked.kind === 'wear') && (
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <Soft as="p" className="text-[16px] font-bold">{picked.kind === 'decor' ? `${picked.where}に置く` : 'つける'}</Soft>
                    <Toggle label={picked.kind === 'decor' ? `${picked.name}を置く` : `${picked.name}をつける`} checked={!book.off.includes(picked.id)} onChange={(on) => { sound.play({ kind: 'click' }); shells.setDecorOn(picked.id, on) }} />
                  </div>
                )}
                {picked.kind === 'song' && <Button className="mt-4" full size="lg" icon={<IconSound size={20} />} data-testid="gacha-sing" onClick={() => gacha.sing(picked.id)}>きく</Button>}
                {picked.kind === 'yard' && <Button className="mt-3" variant="secondary" icon={<IconSprout size={18} />} onClick={() => { sound.play({ kind: 'click' }); setPicked(null); onYardEdit() }}>原っぱに物を置く</Button>}
                {isRoomKind(picked.kind) && (
                  <>
                    <p className="mt-3 text-[16px] font-bold">{roomState(picked)}</p>
                    <Button className="mt-3" variant="secondary" icon={<IconSofa size={18} />} onClick={() => { sound.play({ kind: 'click' }); setPicked(null); onRoomEdit() }}>模様替えをする</Button>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  )
}

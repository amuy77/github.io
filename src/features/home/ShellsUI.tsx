import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Toggle } from '@/components/ui/Toggle'
import { IconShell, IconSofa, IconSprout } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { ItemArt } from './ShopArt'
import { BAIT_PACK, isRoomKind, ownedCount, ownedItems, shortBy, type ShopItem } from './shells'
import { slotOf } from './room'
import { YARD_SPECS, leftOf, ownedYardItems } from './yard'
import type { Shells } from './useShells'
import type { Room } from './useRoom'
import type { Yard } from './useYard'
import { sound } from './sound'
import { Soft } from '@/components/ui/Soft'

/** 貝がらの数え方（アイコン + 数） */
function Price({ n, className }: { n: number; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 font-bold', className)}><IconShell size={16} aria-hidden />{n}<span className="sr-only"> こ</span></span>
}

/**
 * いま持っている貝がら（ホームの左上、天気のとなり）。押すとカタログ。ふえたときは、少しの間「+3」が出る。
 * large: お客さん版（LaRa Club）の大きさ（押すところは 44px 以上）
 */
export function ShellChip({ shells, onOpen, large, className }: { shells: Shells; onOpen: () => void; large?: boolean; className?: string }) {
  const reduced = useReducedMotion()
  if (!shells.ready) return null
  return (
    <span className={cx('relative inline-flex', className)}>
      <button type="button" onClick={onOpen} data-testid="shell-chip" data-shells={shells.n} aria-label={`貝がら ${shells.n} こ。カタログを開く`}
        className={cx('hit pointer-events-auto flex shrink-0 items-center gap-1 rounded-full border border-line bg-paper/90 font-bold text-espresso shadow-card backdrop-blur', large ? 'h-11 px-3.5 text-[14px]' : 'h-9 px-2.5 text-[13px]')}>
        <IconShell size={large ? 20 : 17} />{shells.n}
      </button>
      <AnimatePresence>
        {shells.plus && (
          <motion.span key={shells.plus.id} role="status" aria-label={`貝がら ${shells.plus.n} こ ふえた`} data-testid="shell-plus"
            className="pointer-events-none absolute left-full top-1/2 ml-1.5 whitespace-nowrap rounded-chip bg-mustard-300 px-2 py-0.5 text-[14px] font-bold text-espresso-900 shadow-card"
            initial={reduced ? { opacity: 0, y: '-50%' } : { opacity: 0, x: -8, y: '-50%', scale: 0.8 }} animate={{ opacity: 1, x: 0, y: '-50%', scale: 1 }} exit={{ opacity: 0, y: '-50%' }}>
            +{shells.plus.n}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

const ART_BG = { background: 'linear-gradient(#fbf6ea, #f1e7d2)' }

/**
 * カタログ: 今日の品（島とつり 4 つ・お店の中 4 つ・原っぱ 4 つ）・えさのおかわり・持ちもの（飾りを置く / しまう、うきを替える、お店の中のものは模様替えへ）。
 * guest: お客さん版（LaRa Club）。来た日のおまけの言い方が変わる。onBought: 買ったあと（LaRa にひとこと言ってもらう）。
 * room: 模様替えの置き方（お店の中のものが、どこにあるか）。onRoomEdit: 「模様替えをする」を押した。
 * yard: 原っぱに置いた物。onYardEdit: 「原っぱに物を置く」を押した
 */
export function CatalogSheet({ shells, room, yard, open, onClose, guest, onBought, onRoomEdit, onYardEdit }: { shells: Shells; room: Room; yard: Yard; open: boolean; onClose: () => void; guest: boolean; onBought: (item: ShopItem) => void; onRoomEdit: () => void; onYardEdit: () => void }) {
  const [picked, setPicked] = useState<ShopItem | null>(null)
  const { book, n } = shells
  const mine = ownedItems(book), count = ownedCount(book)
  const floats = mine.filter((i) => i.kind === 'float'), decor = mine.filter((i) => i.kind === 'decor'), inRoom = mine.filter((i) => isRoomKind(i.kind)), onYard = ownedYardItems(book.owned)
  /** お店の中のものが、いまどうなっているか */
  const roomState = (i: ShopItem) => {
    if (i.kind === 'wall' || i.kind === 'floor' || i.kind === 'rug') return room.room[i.kind] === i.id ? 'つかっているよ' : 'しまってあるよ'
    const at = slotOf(room.room, i.id)
    return at ? `${at.name}にあるよ` : 'しまってあるよ'
  }
  const shelf = (items: ShopItem[], testid: string) => (
    <ul className="mt-2 grid grid-cols-2 gap-2" data-testid={testid}>
      {items.map((i) => {
        const own = !!book.owned[i.id]
        return (
          <li key={i.id}>
            <button type="button" onClick={() => { sound.play({ kind: 'click' }); setPicked(i) }} data-item={i.id} data-owned={own ? '' : undefined}
              className="flex h-full min-h-11 w-full flex-col items-center rounded-card border border-line bg-paper px-2 pb-2.5 pt-2 text-center">
              <span className="block w-full rounded-card" style={ART_BG}><ItemArt id={i.id} className="mx-auto block h-auto w-[78%]" /></span>
              <span className="mt-1.5 text-[16px] font-bold leading-tight">{i.name}</span>
              <span className="mt-0.5 text-[14px] text-muted">{own ? 'もっているよ' : <Price n={i.price} className="text-espresso" />}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
  const short = picked ? shortBy(book, picked.price) : 0
  const baitShort = shortBy(book, BAIT_PACK.price)
  return (
    <>
      <Sheet open={open} onClose={onClose} title="カタログ" tall>
        <div data-testid="catalog">
          <p className="flex items-center gap-1.5 text-[20px] font-bold" data-testid="catalog-shells"><IconShell size={22} aria-hidden />貝がら {n} こ</p>
          <Soft as="p" className="mt-0.5 text-[14px] text-muted">釣り・浜辺のたからもの・{guest ? 'お店に来た日' : '記録をつけた日'}のおまけで、たまるよ。</Soft>

          <section className="mt-5">
            <h3 className="font-display text-[16px] font-bold">今日のカタログ</h3>
            <Soft as="p" className="text-[14px] text-muted">毎日、入れかわるよ。</Soft>
            <h4 className="mt-3 text-[14px] font-bold text-muted">島とつりのもの</h4>
            {shelf(shells.catalog, 'catalog-island')}
            <h4 className="mt-4 text-[14px] font-bold text-muted">お店の中のもの（模様替え）</h4>
            {shelf(shells.roomCatalog, 'catalog-room')}
            <h4 className="mt-4 text-[14px] font-bold text-muted">原っぱに置くもの（1 回買えば、いくつも置けるよ）</h4>
            {shelf(shells.yardCatalog, 'catalog-yard')}
          </section>

          <section className="mt-5">
            <h3 className="font-display text-[16px] font-bold">いつでも</h3>
            <div className="mt-2 rounded-card border border-line bg-paper p-3" data-testid="catalog-bait">
              <Soft as="p" className="text-[16px] font-bold">えさのおかわり（{BAIT_PACK.n} こ）</Soft>
              <Soft as="p" className="text-[14px] text-muted">今日の釣りのえさが、{BAIT_PACK.n} こ ふえるよ。1 日 1 回。</Soft>
              {!shells.baitOpen ? <Soft as="p" className="mt-2 text-[16px] font-bold">今日は、もうおかわりしたよ。また明日ね</Soft>
                : baitShort > 0 ? <Soft as="p" className="mt-2 text-[16px] font-bold">貝がらが、あと {baitShort} こ たりないよ</Soft>
                  : <Button className="mt-2" variant="secondary" icon={<IconShell size={18} />} onClick={() => { if (shells.buyBait()) sound.play({ kind: 'emote', ch: '♪' }) }}>{BAIT_PACK.price} こで、おかわり</Button>}
            </div>
          </section>

          <section className="mt-5" data-testid="catalog-mine">
            <h3 className="font-display text-[16px] font-bold">もちもの</h3>
            <Soft as="p" className="text-[14px] text-muted" data-testid="catalog-count">カタログとお礼の品は、{count.all} このうち {count.got} こ</Soft>
            {mine.length === 0 && <Soft as="p" className="mt-1 text-[16px]">まだ、何も持っていないよ。気に入ったものを、ひとつ選んでみてね。</Soft>}
            {decor.length > 0 && (
              <ul className="mt-2 flex flex-col gap-2">
                {decor.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 rounded-card border border-line bg-paper py-1.5 pl-2 pr-3" data-item={i.id}>
                    <span className="block w-16 shrink-0 rounded-card" style={ART_BG}><ItemArt id={i.id} className="block h-auto w-full" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold leading-tight">{i.name}</span>
                      <span className="block text-[14px] text-muted">{book.off.includes(i.id) ? 'しまってあるよ' : `${i.where}に置いてあるよ`}</span>
                    </span>
                    <Toggle label={`${i.name}を置く`} checked={!book.off.includes(i.id)} onChange={(on) => { sound.play({ kind: 'click' }); shells.setDecorOn(i.id, on) }} />
                  </li>
                ))}
              </ul>
            )}
            {inRoom.length > 0 && (
              <div data-testid="catalog-room-mine">
                <h4 className="mt-4 text-[14px] font-bold text-muted">お店の中のもの</h4>
                <ul className="mt-1 flex flex-col gap-2">
                  {inRoom.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 rounded-card border border-line bg-paper py-1.5 pl-2 pr-3" data-item={i.id}>
                      <span className="block w-16 shrink-0 rounded-card" style={ART_BG}><ItemArt id={i.id} className="block h-auto w-full" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-bold leading-tight">{i.name}</span>
                        <span className="block text-[14px] text-muted">{roomState(i)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <Button className="mt-2" variant="secondary" icon={<IconSofa size={18} />} onClick={() => { sound.play({ kind: 'click' }); onRoomEdit() }}>模様替えをする</Button>
              </div>
            )}
            {onYard.length > 0 && (
              <div data-testid="catalog-yard-mine">
                <h4 className="mt-4 text-[14px] font-bold text-muted">原っぱのもの</h4>
                <ul className="mt-1 flex flex-col gap-2">
                  {onYard.map((i) => {
                    const many = YARD_SPECS[i.id].many, put = many - leftOf(yard.list, i.id)
                    return (
                      <li key={i.id} className="flex items-center gap-3 rounded-card border border-line bg-paper py-1.5 pl-2 pr-3" data-item={i.id}>
                        <span className="block w-16 shrink-0 rounded-card" style={ART_BG}><ItemArt id={i.id} className="block h-auto w-full" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] font-bold leading-tight">{i.name}</span>
                          <span className="block text-[14px] text-muted">{put > 0 ? `${put} こ置いてあるよ` : 'しまってあるよ'}（{many} こまで）</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
                <Button className="mt-2" variant="secondary" icon={<IconSprout size={18} />} onClick={() => { sound.play({ kind: 'click' }); onYardEdit() }}>原っぱに物を置く</Button>
              </div>
            )}
            {floats.length > 0 && (
              <>
                <h4 className="mt-4 text-[14px] font-bold text-muted">釣りのうき</h4>
                <ul className="mt-1 flex flex-col gap-2" role="radiogroup" aria-label="釣りのうき">
                  {[null, ...floats].map((i) => {
                    const on = (book.float ?? null) === (i?.id ?? null)
                    return (
                      <li key={i?.id ?? 'plain'}>
                        <button type="button" role="radio" aria-checked={on} data-float={i?.id ?? 'plain'} onClick={() => { sound.play({ kind: 'click' }); shells.setFloat(i?.id ?? null) }}
                          className={cx('flex min-h-11 w-full items-center gap-3 rounded-card border bg-paper py-1.5 pl-2 pr-3 text-left', on ? 'border-2 border-green-600' : 'border-line')}>
                          {i ? <span className="block w-16 shrink-0 rounded-card" style={ART_BG}><ItemArt id={i.id} className="block h-auto w-full" /></span> : <span className="grid h-[51px] w-16 shrink-0 place-items-center rounded-card" style={ART_BG}><span className="size-6 rounded-full border-2 border-white bg-[#d94a38]" /></span>}
                          <span className="min-w-0 flex-1 text-[16px] font-bold leading-tight">{i ? i.name : 'いつものうき'}</span>
                          <span className={cx('shrink-0 text-[14px] font-bold', on ? 'text-green-700' : 'text-muted')}>{on ? 'つかっているよ' : 'これにする'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      </Sheet>

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked?.name ?? ''}>
        {picked && (
          <div data-testid="catalog-item" data-item={picked.id}>
            <div className="mx-auto w-52 max-w-full rounded-card p-2" style={ART_BG}><ItemArt id={picked.id} className="block h-auto w-full" /></div>
            <p className="mt-3 text-[16px] leading-relaxed">{picked.note}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
              <Soft as="dt" className="text-muted">{picked.kind === 'float' ? '使うところ' : picked.kind === 'wall' || picked.kind === 'floor' || picked.kind === 'rug' ? '替えるところ' : '置くところ'}</Soft><dd className="font-bold">{picked.where}</dd>
              <dt className="text-muted">貝がら</dt><dd className="font-bold">{picked.price} こ</dd>
            </dl>
            <div className="mt-4">
              {book.owned[picked.id] ? <p className="text-[16px] font-bold">もっているよ</p>
                : short > 0 ? <Soft as="p" className="text-[16px] font-bold" data-testid="catalog-short">貝がらが、あと {short} こ たりないよ</Soft>
                  : (
                    <Button full size="lg" icon={<IconShell size={20} />} onClick={() => {
                      const item = picked
                      if (!shells.buy(item)) return
                      // 飾りと家具は、現れるときに音がする（3D の世界が鳴らす）。うきと、かべ紙・ゆか・ラグは、ここで
                      if (item.kind !== 'decor' && item.kind !== 'yard' && item.kind !== 'furn' && item.kind !== 'art') sound.play({ kind: 'emote', ch: '☆' })
                      setPicked(null)
                      onBought(item)
                    }}>{picked.price} こで、これにする</Button>
                  )}
            </div>
          </div>
        )}
      </Sheet>
    </>
  )
}

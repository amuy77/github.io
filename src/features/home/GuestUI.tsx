import { useEffect, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { IconChat, IconFish, IconHeart, IconShell, IconSofa } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { GuestArt, ItemArt } from './ShopArt'
import { fishById } from './fishing'
import { itemById, type ShopItem } from './shells'
import { HEARTS_MAX, askText, heartsToGift, helloOf, type Guest } from './guests'
import type { Guests } from './useGuest'
import type { ShopScene } from './shop3d/shopScene'
import { sound } from './sound'

const ART_BG = { background: 'linear-gradient(#fbf6ea, #f1e7d2)' }
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
const pick = <T,>(list: readonly T[], key: string) => list[hash(key) % list.length]

/**
 * 島のお客さんに話しかけるボタン（お客さんの頭の上についていく）。お客さんそのものをタップしても同じ。
 * 出すのは、することがあるときだけ: まだ今日のお願いを聞いていない（「!」）・お願いがかなえられる（「♪」）。
 * それ以外のときは出さない（お店の前の家具や地面を隠さない）。お客さんそのものをタップすれば、いつでも話せる
 */
export function GuestTalk({ guests, sceneRef, boxRef, hidden, onOpen }: { guests: Guests; sceneRef: RefObject<ShopScene | null>; boxRef: RefObject<HTMLElement | null>; hidden: boolean; onOpen: () => void }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const t0 = guests.today
  const mark = !t0 ? null : !t0.heard ? 'new' : guests.canGrant ? 'ready' : null
  const on = guests.ready && !!guests.spot && !hidden && !!mark
  useEffect(() => {
    if (!on) return
    const place = () => {
      const p = sceneRef.current?.guestScreenPos(), box = boxRef.current?.getBoundingClientRect()
      if (!p || !box) { setPos(null); return }
      const x = Math.round(p.x - box.left), y = Math.round(p.y - box.top)
      // 画面の外・上のボタンの帯・下のボタンの帯にかかるときは出さない（お客さんそのものをタップすれば話せる）
      const inside = x > 40 && x < box.width - 40 && y > 130 && y < box.height - 70
      setPos((was) => (!inside ? null : was && Math.abs(was.x - x) < 3 && Math.abs(was.y - y) < 3 ? was : { x, y }))
    }
    place()
    const id = window.setInterval(place, 250)
    return () => window.clearInterval(id)
  }, [on, sceneRef, boxRef])
  const g = guests.guest
  if (!on || !pos || !g) return null
  return (
    <button type="button" aria-label={`${g.name}と話す`} data-testid="guest-talk" data-guest={g.id} data-mark={mark}
      onClick={() => { sceneRef.current?.greetGuest(); onOpen() }}
      className="pointer-events-auto absolute flex h-11 -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full border border-line bg-paper/95 pl-3 pr-3.5 text-[14px] font-bold text-espresso shadow-card backdrop-blur"
      style={{ left: pos.x, top: pos.y - 4 }}>
      <IconChat size={20} />{g.name}
      <span aria-hidden className={cx('absolute -right-1 -top-1 grid size-5 place-items-center rounded-full text-[12px] font-extrabold leading-none shadow-card', mark === 'new' ? 'bg-mustard-400 text-espresso-900' : 'bg-green-600 text-white')}>
        {mark === 'new' ? '!' : '♪'}
      </span>
    </button>
  )
}

/** なかよしのハート（HEARTS_MAX こ並べて、たまった分を塗る） */
function Hearts({ n }: { n: number }) {
  return (
    <span className="flex flex-wrap gap-0.5 text-brick-500" role="img" aria-label={`なかよしのハート ${n} こ`} data-testid="guest-hearts" data-hearts={n}>
      {Array.from({ length: HEARTS_MAX }, (_, i) => <IconHeart key={i} size={18} filled={i < n} className={i < n ? '' : 'text-espresso-900/20'} />)}
    </span>
  )
}

/** お願いがかなったかと、どうすればかなうか（LaRa の言葉で）。かなえるボタンの文字 */
function askPlan(guests: Guests) {
  const t = guests.today!, a = t.ask, ready = guests.canGrant
  if (a.kind === 'fish') {
    const name = fishById(a.fish)?.name ?? ''
    return { ready, how: ready ? `${name}、図鑑に入ってるね。見せてあげよう` : `${name}は、桟橋で釣れるよ。今日は、いつもより かかりやすいみたい`, label: `${name}を見せる`, go: 'fish' as const }
  }
  if (a.kind === 'room') {
    const name = itemById(a.item)?.name ?? ''
    return { ready, how: ready ? `${name}、お店に置いてあるね。見せてあげよう` : `「模様替え」で、${name}をお店に置いてね`, label: `${name}を見せる`, go: 'room' as const }
  }
  if (a.kind === 'find') return { ready, how: ready ? '今日拾ったもの、見せてあげよう' : '浜辺のどこかで、何か光ってるよ。見つけたら、タップしてね', label: '拾ったものを見せる', go: null }
  return { ready: true, how: 'ゆっくり、お話ししよう', label: 'おしゃべりする', go: null }
}

/**
 * 島のお客さんのシート: 紹介・その子のことば・なかよしのハート・今日のお願い（かなえるボタン / どうすればかなうか）。
 * かなえたら、お礼の貝がらと（ハートがたまっていたら）お礼の品を見せる。onFish / onRoomEdit: 「つりに行く」「模様替えをする」を押した。
 * onGift: お礼の品を「お店に置く」を押した（置くのは呼び出し側。シートは閉じる）。onClose(thanked): 閉じた（かなえたあとなら true）
 */
export function GuestSheet({ guests, open, onClose, onFish, onRoomEdit, onGift }: {
  guests: Guests; open: boolean; onClose: (thanked: boolean) => void; onFish: () => void; onRoomEdit: () => void; onGift: (item: ShopItem) => void
}) {
  const [thanks, setThanks] = useState<{ shells: number; gift: ShopItem | null; line: string[] } | null>(null)
  // 開くたびに、かなえたあとの画面は片づける
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) { setWasOpen(open); if (open) setThanks(null) }
  const g: Guest | null = guests.guest, t = guests.today
  const close = () => onClose(!!thanks)
  return (
    <Sheet open={open && !!g && !!t} onClose={close} title={g?.name ?? ''}>
      {g && t && (() => {
        const day = t.day, b = guests.book
        const hearts = b.hearts[g.id] ?? 0, toGift = heartsToGift(b, g.id), gotGift = b.gifts[g.id] ? itemById(g.gift) : null
        const words = thanks ? thanks.line : t.done ? [pick(g.say.after, `${day}/${g.id}/after`)] : [helloOf(g, b, day), askText(g, t.ask)]
        const plan = askPlan(guests)
        return (
          <div data-testid="guest-sheet" data-guest={g.id}>
            <div className="flex items-center gap-3">
              <span className="block w-28 shrink-0 rounded-card" style={ART_BG}><GuestArt id={g.id} className="block h-auto w-full" /></span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-muted">{g.animal}</p>
                <p className="text-[14px] leading-relaxed">{g.profile}</p>
              </div>
            </div>
            {/* その子のことば（友達の吹き出しと同じ、緑のふち） */}
            <div className="mt-4 rounded-card border-2 border-green-600/50 bg-paper px-3.5 py-2.5" role="status" data-testid="guest-says">
              <p className="text-[14px] font-bold text-green-700">{g.name}</p>
              {words.map((w, i) => <p key={i} className="text-[16px] font-bold leading-relaxed">{w}</p>)}
            </div>

            {thanks ? (
              <section className="mt-4" data-testid="guest-thanks">
                <p className="flex items-center gap-1.5 text-[16px] font-bold"><IconShell size={20} aria-hidden />お礼に、貝がらを {thanks.shells} こ もらったよ</p>
                <div className="mt-2 flex items-center gap-2"><Hearts n={hearts} /></div>
                {thanks.gift ? (
                  <div className="mt-3 rounded-card border border-line bg-paper p-3" data-testid="guest-gift" data-item={thanks.gift.id}>
                    <div className="mx-auto w-44 max-w-full rounded-card p-2" style={ART_BG}><ItemArt id={thanks.gift.id} className="block h-auto w-full" /></div>
                    <p className="mt-2 text-[16px] font-bold">{g.call}から、{thanks.gift.name}をもらったよ</p>
                    <p className="text-[14px] text-muted">{thanks.gift.note}</p>
                    <Button className="mt-3" full size="lg" icon={<IconSofa size={20} />} onClick={() => { const item = thanks.gift!; onGift(item) }}>お店に置く</Button>
                  </div>
                ) : <Button className="mt-4" full size="lg" onClick={close}>またね</Button>}
              </section>
            ) : (
              <>
                <section className="mt-4">
                  <h3 className="font-display text-[16px] font-bold">なかよし</h3>
                  <div className="mt-1"><Hearts n={hearts} /></div>
                  <p className="mt-1 text-[14px] text-muted">
                    {gotGift ? `${g.call}から、${gotGift.name}をもらったよ` : `お願いを、あと ${toGift} 回かなえると、何かくれるみたい`}
                  </p>
                </section>
                <section className="mt-4" data-testid="guest-ask" data-kind={t.ask.kind} data-ready={plan.ready ? '' : undefined}>
                  <h3 className="font-display text-[16px] font-bold">今日のお願い</h3>
                  {t.done ? <p className="mt-1 text-[16px] font-bold">今日のお願いは、かなえたよ。また明日ね</p> : (
                    <>
                      <p className="mt-1 text-[16px]">{plan.how}</p>
                      {plan.ready ? (
                        <Button className="mt-3" full size="lg" icon={t.ask.kind === 'chat' ? <IconChat size={20} /> : <IconHeart size={20} />} onClick={() => {
                          const got = guests.grant()
                          if (!got) return
                          sound.play({ kind: 'emote', ch: '♡' })
                          setThanks({ shells: got.shells, gift: got.gift, line: [pick(g.say.thanks, `${day}/${g.id}/thanks`), ...(got.gift ? [g.say.gift] : [])] })
                        }}>{plan.label}</Button>
                      ) : plan.go === 'fish' ? (
                        <Button className="mt-3" variant="secondary" icon={<IconFish size={18} />} onClick={() => { sound.play({ kind: 'click' }); onFish() }}>つりに行く</Button>
                      ) : plan.go === 'room' ? (
                        <Button className="mt-3" variant="secondary" icon={<IconSofa size={18} />} onClick={() => { sound.play({ kind: 'click' }); onRoomEdit() }}>模様替えをする</Button>
                      ) : null}
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        )
      })()}
    </Sheet>
  )
}

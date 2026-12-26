import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { IconCheck, IconEdit, IconPlus } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { ItemArt } from './ShopArt'
import { SLOTS, itemsFor, ownedRoomItems, slotOf, type RoomSlot, type StyleKind } from './room'
import { itemById } from './shells'
import type { ShopScene } from './shop3d/shopScene'
import type { Room } from './useRoom'
import { sound } from './sound'
import { Soft } from '@/components/ui/Soft'

const ART_BG = { background: 'linear-gradient(#fbf6ea, #f1e7d2)' }
/** かべ紙・ゆか・ラグ: 呼び名と、「いつもの」の名前と色 */
const STYLE: Record<StyleKind, { name: string; plain: string; color: string }> = {
  wall: { name: 'かべ紙', plain: 'いつものかべ', color: '#f1c9b4' },
  floor: { name: 'ゆか', plain: 'いつものゆか', color: '#d9b98b' },
  rug: { name: 'ラグ', plain: 'いつものラグ', color: '#cdb38a' },
}
const STYLE_KINDS: readonly StyleKind[] = ['wall', 'floor', 'rug']
/** 置き場所のボタンを、置き場所からどれだけ下にずらすか（px）: 床は家具の足元の手前、かべは飾りの下 */
const BELOW = { furn: 20, art: 34 }
const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-card border bg-paper py-1.5 pl-2 pr-3 text-left'

/**
 * 模様替えの画面（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。useRoom の edit の間だけ出す。
 * - 3D のお店の置き場所（床の輪・かべの枠）に、押せる丸いボタンを重ねる。押すと、そこに置くものをえらぶシート
 * - 下に、説明と「かべ紙 / ゆか / ラグを替える」（持っているものだけ）と「おわる」
 * bottomClass: 下のカードの余白（お店側はタブバーの上、LaRa Club は画面の下のふち）。above: カードの上に並べるボタン（「向きを戻す」）
 */
export function RoomEditor({ room, owned, sceneRef, bottomClass, above }: { room: Room; owned: Readonly<Record<string, string>>; sceneRef: RefObject<ShopScene | null>; bottomClass?: string; above?: ReactNode }) {
  const [slot, setSlot] = useState<RoomSlot | null>(null)
  const [style, setStyle] = useState<StyleKind | null>(null)
  // 置き場所のボタンは、3D の絵に合わせて毎コマ動かす（指で見まわしても、ついてくる）
  const btns = useRef(new Map<string, HTMLButtonElement>())
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const s = sceneRef.current
      for (const [id, el] of btns.current) {
        const p = s?.slotScreenPos(id)
        el.style.visibility = p ? 'visible' : 'hidden'
        // 置いたものが隠れないように、ボタンは置き場所のすぐ下（手前）に出す。位置は整数に（小数だと、ボタンがにじむ）
        if (p) el.style.transform = `translate(${Math.round(p.x) - 22}px, ${Math.round(p.y) - 22 + (el.dataset.kind === 'art' ? BELOW.art : BELOW.furn)}px)`
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [sceneRef])

  const styles = STYLE_KINDS.filter((k) => ownedRoomItems(owned, k).length > 0)
  const here = slot ? room.room.spots[slot.id] ?? null : null
  const choices = slot ? itemsFor(slot, owned) : []
  const skins = style ? ownedRoomItems(owned, style) : []
  return (
    <>
      {SLOTS.map((sl) => {
        const id = room.room.spots[sl.id], item = id ? itemById(id) : undefined
        return (
          <button key={sl.id} type="button" data-testid="room-slot" data-slot={sl.id} data-kind={sl.kind} data-item={id ?? ''}
            ref={(el) => { if (el) btns.current.set(sl.id, el); else btns.current.delete(sl.id) }}
            aria-label={`${sl.name}（${item ? `${item.name}を置いてあるよ` : '空いているよ'}）。置くものをえらぶ`}
            onClick={() => { sound.play({ kind: 'click' }); setSlot(sl) }}
            className="pointer-events-auto fixed left-0 top-0 grid size-11 place-items-center rounded-full border-2 border-green-600 bg-paper/95 text-green-700 shadow-card" style={{ visibility: 'hidden' }}>
            {item ? <IconEdit size={20} /> : <IconPlus size={22} />}
          </button>
        )
      })}

      <div className={cx('pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 pl-[max(16px,var(--safe-left))] pr-[max(16px,var(--safe-right))]', bottomClass ?? 'pb-3')}>
        {above && <div className="flex gap-2 empty:hidden">{above}</div>}
        <div role="group" aria-label="模様替え" data-testid="room-panel" className="pointer-events-auto rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-[16px] font-bold">模様替え</p>
              <Soft as="p" className="text-[14px] text-muted">しるしの場所を押して、置くものをえらんでね。</Soft>
            </div>
            <Button className="shrink-0" icon={<IconCheck size={18} />} onClick={() => { sound.play({ kind: 'click' }); room.stop() }}>おわる</Button>
          </div>
          {styles.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {styles.map((k) => <Button key={k} variant="secondary" data-style-kind={k} onClick={() => { sound.play({ kind: 'click' }); setStyle(k) }}>{STYLE[k].name}を替える</Button>)}
            </div>
          )}
        </div>
      </div>

      <Sheet open={!!slot} onClose={() => setSlot(null)} title={slot ? `${slot.name}に置くもの` : ''}>
        {slot && (
          <div data-testid="room-slot-sheet" data-slot={slot.id}>
            {choices.length === 0 ? (
              <Soft as="p" className="text-[16px] leading-relaxed">{slot.kind === 'art' ? 'かべ飾り' : '家具'}は、まだ持っていないよ。カタログの「お店の中」に並ぶから、のぞいてみてね。</Soft>
            ) : (
              <ul className="flex flex-col gap-2" role="radiogroup" aria-label={`${slot.name}に置くもの`}>
                {choices.map((i) => {
                  const on = here === i.id, other = on ? null : slotOf(room.room, i.id)
                  return (
                    <li key={i.id}>
                      <button type="button" role="radio" aria-checked={on} data-item={i.id} className={cx(ROW, on ? 'border-2 border-green-600' : 'border-line')}
                        onClick={() => { sound.play({ kind: 'click' }); if (!on) room.place(slot.id, i.id); setSlot(null) }}>
                        <span className="block w-16 shrink-0 rounded-card" style={ART_BG}><ItemArt id={i.id} className="block h-auto w-full" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] font-bold leading-tight">{i.name}</span>
                          {other && <span className="block text-[14px] text-muted">いまは「{other.name}」にあるよ</span>}
                        </span>
                        <span className={cx('shrink-0 text-[14px] font-bold', on ? 'text-green-700' : 'text-muted')}>{on ? 'ここにあるよ' : other ? 'ここへ動かす' : 'ここに置く'}</span>
                      </button>
                    </li>
                  )
                })}
                {here && (
                  <li>
                    <button type="button" role="radio" aria-checked={false} data-item="none" className={cx(ROW, 'border-line')}
                      onClick={() => { sound.play({ kind: 'click' }); room.place(slot.id, null); setSlot(null) }}>
                      <span className="min-w-0 flex-1 pl-1">
                        <span className="block text-[16px] font-bold leading-tight">何も置かない</span>
                        <span className="block text-[14px] text-muted">しまうだけで、なくならないよ</span>
                      </span>
                      <span className="shrink-0 text-[14px] font-bold text-muted">しまう</span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={!!style} onClose={() => setStyle(null)} title={style ? STYLE[style].name : ''}>
        {style && (
          <ul className="flex flex-col gap-2" role="radiogroup" aria-label={STYLE[style].name} data-testid="room-style-sheet" data-style-kind={style}>
            {[null, ...skins].map((i) => {
              const id = i?.id ?? null, on = (room.room[style] ?? null) === id
              return (
                <li key={id ?? 'plain'}>
                  <button type="button" role="radio" aria-checked={on} data-style={id ?? 'plain'} className={cx(ROW, on ? 'border-2 border-green-600' : 'border-line')}
                    onClick={() => { sound.play(on || !id ? { kind: 'click' } : { kind: 'emote', ch: '☆' }); if (!on) room.setStyle(style, id); setStyle(null) }}>
                    {i ? <span className="block w-16 shrink-0 rounded-card" style={ART_BG}><ItemArt id={i.id} className="block h-auto w-full" /></span>
                      : <span className="grid h-[51px] w-16 shrink-0 place-items-center rounded-card" style={ART_BG}><span className="h-7 w-10 rounded-[6px] border border-line" style={{ background: STYLE[style].color }} /></span>}
                    <span className="min-w-0 flex-1 text-[16px] font-bold leading-tight">{i ? i.name : STYLE[style].plain}</span>
                    <span className={cx('shrink-0 text-[14px] font-bold', on ? 'text-green-700' : 'text-muted')}>{on ? 'つかっているよ' : 'これにする'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Sheet>
    </>
  )
}

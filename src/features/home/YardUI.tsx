import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Button } from '@/components/ui/Button'
import { IconArrow, IconCheck, IconPlus, IconTurn, IconX } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { ItemArt } from './ShopArt'
import { itemById } from './shells'
import { autoYard, leftOf, moveTo, ownedYardItems, pieceAt, pieceKey, putAt, turnPiece, YARD_SPECS, type YardPiece } from './yard'
import type { ShopScene } from './shop3d/shopScene'
import type { Yard } from './useYard'
import { sound } from './sound'
import { Soft } from '@/components/ui/Soft'

const ART_BG = { background: 'linear-gradient(#fbf6ea, #f1e7d2)' }
const MOVES = [{ name: '左へ', dc: -1, dr: 0, deg: 180 }, { name: '奥へ', dc: 0, dr: -1, deg: -90 }, { name: '手前へ', dc: 0, dr: 1, deg: 90 }, { name: '右へ', dc: 1, dr: 0, deg: 0 }] as const
const SQUARE = 'grid size-11 shrink-0 place-items-center rounded-card border border-line bg-paper text-espresso disabled:opacity-35'

/**
 * 原っぱに物を置く画面（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。useYard の edit の間だけ出す。
 * - 下の棚から物をえらんで、3D の原っぱのマスを押すと、置かれる（続けて、いくつでも）
 * - 置いてある物を押すと、まわす・動かす（ほかのマスを押すか、矢印）・しまう
 * 3D の絵の中は指でしかさわれないので、キーボードと読み上げでは「空いているところに置く」と矢印で、同じことができる。
 * bottomClass: 下のカードの余白。above: カードの上に並べるボタン（「向きを戻す」）
 */
export function YardEditor({ yard, owned, sceneRef, bottomClass, above }: { yard: Yard; owned: Readonly<Record<string, string>>; sceneRef: RefObject<ShopScene | null>; bottomClass?: string; above?: ReactNode }) {
  const { list, save, cellRef } = yard
  /** 棚からえらんだ品 / 原っぱでえらんだ物のマス */
  const [tray, setTray] = useState<string | null>(null)
  const [at, setAt] = useState<string | null>(null)
  /** できなかったときの、わけ */
  const [no, setNo] = useState<string | null>(null)
  const items = ownedYardItems(owned)
  const piece = list.find((p) => pieceKey(p) === at) ?? null
  const name = (id: string) => itemById(id)?.name ?? ''

  useEffect(() => { sceneRef.current?.setYardMark(piece) }, [sceneRef, piece])
  useEffect(() => () => { sceneRef.current?.setYardMark(null) }, [sceneRef])

  const click = () => sound.play({ kind: 'click' })
  const refuse = (why: string) => { sound.play({ kind: 'tap' }); setNo(why) }
  function move(p: YardPiece, c: number, r: number) {
    const m = moveTo(list, p, c, r)
    if (!m) { refuse('そこには、もう物があるよ'); return }
    setNo(null); save(m.list); setAt(pieceKey(m.piece))
  }
  function turn(p: YardPiece) {
    if (YARD_SPECS[p.id].walk) return
    click(); setNo(null); save(list.map((q) => (q === p ? turnPiece(q) : q)))
  }
  function nudge(p: YardPiece, dc: number, dr: number) {
    // となりへ 1 マス。2 × 2 の物も、左奥のマスをずらすだけ（押したときのように、置き方をさがさない）
    const m = moveTo(list, p, p.c + dc, p.r + dr)
    if (m && m.piece.c === p.c + dc && m.piece.r === p.r + dr) { click(); setNo(null); save(m.list); setAt(pieceKey(m.piece)) } else refuse('そっちには、動かせないよ')
  }
  function place(id: string, next: ReturnType<typeof putAt>) {
    if (next === 'full') { refuse(`${name(id)}は、もう全部置いたよ`); return }
    if (next === 'room') { refuse(YARD_SPECS[id].w > 1 ? 'そこには入らないよ。広いところに置いてね' : 'そこには、もう物があるよ'); return }
    setNo(null); save(next.list)
    // 全部置いたら、えらんでいるのをやめる
    if (leftOf(next.list, id) <= 0) setTray(null)
  }
  function onCell(c: number, r: number) {
    const here = pieceAt(list, c, r)
    if (here && here !== piece) { click(); setNo(null); setTray(null); setAt(pieceKey(here)); return }
    // えらんでいる物を、もう一度押すと、まわる
    if (piece) { if (here) turn(piece); else move(piece, c, r); return }
    if (tray) place(tray, putAt(list, tray, c, r, 0))
    else refuse('下の棚から、置くものをえらんでね')
  }
  const onCellRef = useRef(onCell)
  useEffect(() => { onCellRef.current = onCell })
  useEffect(() => { cellRef.current = (c, r) => onCellRef.current(c, r); return () => { cellRef.current = () => {} } }, [cellRef])

  const hint = no ?? (piece ? 'ほかのマスを押すと、動くよ' : tray ? '原っぱのマスを押すと、置けるよ' : list.length ? '置くものをえらんでね。置いてある物を押すと、動かせるよ' : '置くものをえらんで、原っぱのマスを押してね')
  return (
    <div className={cx('pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 pl-[max(16px,var(--safe-left))] pr-[max(16px,var(--safe-right))]', bottomClass ?? 'pb-3')}>
      {above && <div className="flex gap-2 empty:hidden">{above}</div>}
      <div role="group" aria-label="原っぱに物を置く" data-testid="yard-panel" data-tray={tray ?? ''} data-piece={piece?.id ?? ''} className="pointer-events-auto rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Soft as="p" className="font-display text-[16px] font-bold">{piece ? name(piece.id) : tray ? `${name(tray)}を置く` : '原っぱ'}</Soft>
            <p role="status" data-testid="yard-hint" className={cx('text-[14px]', no ? 'font-bold text-espresso' : 'text-muted')}>{hint}</p>
          </div>
          <Button className="shrink-0" icon={<IconCheck size={18} />} onClick={() => { click(); yard.stop() }}>おわる</Button>
        </div>
        {piece ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!YARD_SPECS[piece.id].walk && <Button variant="secondary" icon={<IconTurn size={18} />} onClick={() => turn(piece)}>まわす</Button>}
            <Button variant="secondary" onClick={() => { click(); setNo(null); setAt(null); save(list.filter((p) => p !== piece)) }}>しまう</Button>
            <span className="flex gap-1.5" role="group" aria-label="1 マスずつ動かす">
              {MOVES.map((m) => <button key={m.name} type="button" aria-label={m.name} className={SQUARE} onClick={() => nudge(piece, m.dc, m.dr)}><IconArrow size={20} style={{ transform: `rotate(${m.deg}deg)` }} /></button>)}
            </span>
            <button type="button" aria-label="えらぶのをやめる" className={cx(SQUARE, 'ml-auto')} onClick={() => { click(); setNo(null); setAt(null) }}><IconX size={20} /></button>
          </div>
        ) : (
          <>
            <ul className="-mx-3 mt-2 flex gap-2 overflow-x-auto px-3 pb-1" aria-label="置けるもの" data-testid="yard-tray">
              {items.map((i) => {
                const left = leftOf(list, i.id), on = tray === i.id
                return (
                  <li key={i.id} className="shrink-0">
                    <button type="button" aria-pressed={on} disabled={left <= 0} data-item={i.id} data-left={left}
                      onClick={() => { click(); setNo(null); setTray(on ? null : i.id) }}
                      className={cx('flex h-full w-[88px] flex-col items-center rounded-card border bg-paper px-1 pb-1.5 pt-1 text-center', on ? 'border-2 border-green-600' : 'border-line', left <= 0 && 'opacity-45')}>
                      <span className="block w-full rounded-card" style={ART_BG}><ItemArt id={i.id} className="mx-auto block h-auto w-[72px]" /></span>
                      <span className="mt-1 text-[14px] font-bold leading-tight">{i.name}</span>
                      <span className="mt-auto text-[14px] text-muted">{left > 0 ? `あと ${left}` : '全部置いた'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {/* 見えないけれど、キーボードと読み上げでは押せる（マスは、指でしか押せないので） */}
            {tray && <Button className="key-only mt-2" variant="secondary" icon={<IconPlus size={18} />} onClick={() => { const a = autoYard(list, tray); if (a) { setTray(null); setAt(pieceKey(a.piece)); setNo(null); save(a.list) } else refuse('原っぱが、いっぱいだよ') }}>空いているところに置く</Button>}
            {!tray && list.length > 0 && <Button className="key-only mt-2" variant="secondary" onClick={() => { click(); setAt(pieceKey(list[0])) }}>置いてある物をえらぶ</Button>}
          </>
        )}
        {piece && list.length > 1 && <Button className="key-only mt-2" variant="secondary" onClick={() => { click(); setAt(pieceKey(list[(list.indexOf(piece) + 1) % list.length])) }}>つぎの物をえらぶ</Button>}
      </div>
    </div>
  )
}

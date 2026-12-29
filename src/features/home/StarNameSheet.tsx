import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { Soft } from '@/components/ui/Soft'
import { IconSparkles } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { StarsArt } from './StarsArt'
import { EMPTY_STARS, HOWS, THINGS, anyName, figureOf, linesOf, nameCode, secretOf, starName, wordsOf, type NameCode, type StarRow } from './stars'
import { sound } from './sound'

const WORD = 'hit inline-flex min-h-11 items-center whitespace-nowrap rounded-chip border px-3.5 text-[14px] font-bold'
type Words = { how: string | null; thing: string | null }
const from = (w: NameCode): Words => { const x = wordsOf(w); return { how: x?.how.c ?? null, thing: x?.thing.c ?? null } }

/**
 * 星座に名前をつける。言葉を 1 つずつ選んで、くっつける（自由には書かない: 小さい子でもつけられる・本当の名前などが入らない）。
 * ひみつの星座は、そのままの名前でもいい（2 つとも選んだら、自分の名前になる）
 */
export function StarNameSheet({ row, open, onClose, onName }: { row: StarRow | null; open: boolean; onClose: () => void; onName: (w: NameCode) => void }) {
  return (
    <Sheet open={open && !!row} onClose={onClose} title="名前をつける" tall>
      {row && <NameForm key={row.id + row.w} row={row} onClose={onClose} onName={onName} />}
    </Sheet>
  )
}
function NameForm({ row, onClose, onName }: { row: StarRow; onClose: () => void; onName: (w: NameCode) => void }) {
  const [now, setNow] = useState<Words>(() => from(row.w))
  const how = HOWS.find((x) => x.c === now.how), thing = THINGS.find((x) => x.c === now.thing)
  const code = how && thing ? nameCode(how, thing) : null
  /** ひみつの星座に、自分の名前をつけたあと: もとの名前にも、もどせる */
  const secret = row.w[0] === '*' ? null : secretOf(EMPTY_STARS, linesOf(row.s))
  const pick = (next: Words) => { sound.play({ kind: 'tap' }); setNow(next) }
  const list = (name: string, id: keyof Words, words: readonly { c: string; id: string; name: string }[], tail = '') => (
    <div role="group" aria-label={name} className="mt-4">
      <p className="text-[14px] font-bold text-muted">{name}</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {words.map((x) => (
          <button key={x.c} type="button" aria-pressed={now[id] === x.c} data-testid={`star-${id}-${x.id}`} onClick={() => pick({ ...now, [id]: x.c })}
            className={cx(WORD, now[id] === x.c ? 'border-mustard-400 bg-mustard-300 text-espresso-900' : 'border-line bg-paper')}>{x.name}{tail}</button>
        ))}
      </div>
    </div>
  )
  return (
    <div data-testid="star-name">
      <div className="sticky -top-4 z-10 -mx-4 border-b border-line bg-paper px-4 pb-3 pt-1">
        <div className="flex items-center gap-3">
          <StarsArt figure={figureOf(row)} className="block h-auto w-20 shrink-0" />
          <p className="font-display min-w-0 flex-1 text-[20px] font-bold leading-tight" role="status" data-testid="star-name-now"><Soft>{code ? starName(code) : !how && !thing ? starName(row.w) : `${how?.name ?? '？？？'}${thing?.name ?? '？？？'}座`}</Soft></p>
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <Button variant="secondary" icon={<IconSparkles size={18} />} data-testid="star-name-any" onClick={() => pick(from(anyName(code ?? row.w)))}>おまかせ</Button>
          <Button className="flex-1" disabled={!code || code === row.w} data-testid="star-name-ok" onClick={() => { if (code) { onName(code); onClose() } }}>この名前にする</Button>
        </div>
      </div>
      {list('どんな？', 'how', HOWS)}
      {list('なに？', 'thing', THINGS, '座')}
      {secret && <Button variant="secondary" className="mt-4 w-full" data-testid="star-name-own" onClick={() => { onName(`*${secret.c}`); onClose() }}>「{secret.name}」にもどす</Button>}
    </div>
  )
}

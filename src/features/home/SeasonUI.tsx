import { Button } from '@/components/ui/Button'
import { IconFire, IconMoon, IconPalm, IconShell, IconSparkles, IconStar, IconSun } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { DRIFT, STAMPS, type EventBook, type SkyKind, type StampId } from './events'
import type { Seasons } from './useSeasons'
import { Soft } from '@/components/ui/Soft'

/** 夜空の種類ごとのボタンの絵（線のアイコン） */
function SkyIcon({ kind, size }: { kind: SkyKind; size: number }) {
  if (kind === 'fireworks' || kind === 'newyear-fw' || kind === 'milkyway') return <IconSparkles size={size} />
  if (kind === 'tsukimi' || kind === 'fullmoon') return <IconMoon size={size} />
  return <IconStar size={size} />
}

/**
 * 「夜空を見る」ボタン（晴れた夜と、花火の夜だけ。お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * 特別な夜は名前が変わる（花火を見る・流れ星を見る・お月見をする…）。className は、となりのボタンと同じ形を渡す
 */
export function SkyButton({ sky, className, onStart }: { sky: Seasons['sky']; className: string; onStart: () => void }) {
  if (!sky.open || sky.watching) return null
  return (
    <button type="button" data-testid="sky-start" data-kind={sky.kind} className={className} onClick={onStart}>
      <SkyIcon kind={sky.kind} size={20} /> {sky.label}
    </button>
  )
}

/**
 * 夜空を見ている間、下のボタンの代わりに出すパネル。言葉は LaRa の言葉（寝ていても、ここを読めば分かる）。
 * 流れ星の通る夜は「ねがいごと」: 流れ星が見えているうちに押せたら、とどく（1 晩に 1 回、貝がら）
 */
export function SkyPanel({ sky, onStop }: { sky: Seasons['sky']; onStop: () => void }) {
  if (!sky.watching) return null
  return (
    <div role="group" aria-label="夜空" data-testid="sky-panel" data-kind={sky.kind} data-note={sky.note ?? ''}
      className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
      <div role="status">
        <p className="min-h-8 text-[16px] font-bold leading-snug">{sky.line}</p>
        {sky.sub && <p className="mt-1 text-[14px] leading-snug text-muted">{sky.sub}</p>}
        {/* もらったスタンプと貝がら（知らせの代わり。LaRa のことばの下に、少しの間だけ） */}
        {sky.gain && <p className="mt-2 inline-block rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900" data-testid="sky-gain">{sky.gain}</p>}
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <Button variant="secondary" onClick={onStop}>もどる</Button>
        {/* 流れ星は 1〜2 秒で消えるので、指が触れた瞬間にねがう（離すのを待たない）。キーボードと読み上げは click で */}
        {sky.canWish && (
          <Button className="min-w-0 flex-1" icon={<IconStar size={18} />} data-testid="sky-wish"
            onPointerDown={(e) => { e.preventDefault(); sky.wish() }} onClick={(e) => { if (e.detail === 0) sky.wish() }}>ねがいごと</Button>
        )}
      </div>
    </div>
  )
}

/** スタンプの絵（線のアイコン） */
function StampIcon({ id }: { id: StampId }) {
  const size = 22
  switch (id) {
    case 'fullmoon': case 'tsukimi': return <IconMoon size={size} />
    case 'meteor': case 'shower': case 'tanabata': return <IconStar size={size} />
    case 'newyear': return <IconSun size={size} />
    case 'halloween': return <IconFire size={size} />
    case 'storm': return <IconShell size={size} />
    default: return <IconSparkles size={size} />
  }
}
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/**
 * 行事と夜空のスタンプ帳（お店側のアルバムと、LaRa Club の会員証のページ）。
 * まだのものも名前といつ会えるかを出す（見のがしても、また来年。減るものは何もない）。下に、流れついたものと、ねがいごとの数
 */
export function EventStamps({ book }: { book: EventBook }) {
  const got = STAMPS.filter((s) => book.seen[s.id]).length
  const drift = DRIFT.filter((d) => (book.drift[d.id] ?? 0) > 0)
  return (
    <div className="flex flex-col gap-3" data-testid="event-stamps">
      <Soft as="p" className="text-[14px] text-muted">行事の日や、特別な夜にお店をのぞくと、スタンプが押されるよ（<span data-testid="event-stamps-count">{got}</span> / {STAMPS.length}）。見のがしても、また来年</Soft>
      {/* 幅 320 のスマホで 2 列にすると、名前が 3 文字ずつに折れる。せまいときは 1 列 */}
      <ul className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        {STAMPS.map((s) => {
          const at = book.seen[s.id]
          return (
            <li key={s.id} data-stamp={s.id} data-on={!!at} className={cx('flex items-start gap-2.5 rounded-card border p-2.5', at ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
              <span className={cx('grid size-10 shrink-0 place-items-center rounded-full', at ? 'bg-mustard-300 text-espresso-900' : 'bg-oat-100 text-muted')} aria-hidden><StampIcon id={s.id} /></span>
              <span className="min-w-0">
                <Soft className="block text-[14px] font-bold leading-snug">{s.name}</Soft>
                <Soft className="block text-[12px] leading-snug text-muted">{at ? `${md(at)} に見た` : s.hint}</Soft>
              </span>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-1.5 text-[14px] font-bold"><IconPalm size={18} className="text-muted" />あらしのあとに流れついたもの</p>
        <Soft as="p" className="text-[14px] text-muted" data-testid="event-drift">
          {drift.length ? drift.map((d) => `${d.name} × ${book.drift[d.id]}`).join('、') : '大雨や強い風の日のあと、浜辺に何か流れつくかも'}
        </Soft>
        {book.wishes > 0 && <Soft as="p" className="text-[14px] text-muted">流れ星にねがったこと: {book.wishes} 回</Soft>}
      </div>
    </div>
  )
}

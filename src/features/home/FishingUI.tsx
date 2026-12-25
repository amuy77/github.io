import { useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { IconBook, IconFish, IconShell } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { formatMD } from '@/lib/dates'
import { FishArt } from './FishArt'
import { BAIT_BONUS, BOOK_GROUPS, FISH, bookCount, hintOf, sizeText, type Fish, type FishBook, type FishRarity } from './fishing'
import type { Fishing } from './useFishing'
import { itemLine } from './shop3d/laraVoice'

const RARITY: Record<FishRarity, string> = { 1: 'よくいる', 2: 'ときどき', 3: 'めずらしい', 4: 'まぼろし' }
/** 小さな知らせの札（はじめて・大物・きろく更新） */
const BADGE = 'inline-block whitespace-nowrap rounded-chip bg-mustard-300 px-2.5 py-0.5 text-[14px] font-bold text-espresso-900'

/**
 * 釣りをしている間、下のボタンの代わりに出すパネル（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * 言葉は LaRa の言葉。LaRa が寝ていても、ここを読めば遊べる。
 * guest: お客さん（LaRa Club）。「来た日」の言い方が変わる
 */
export function FishingPanel({ fishing, guest, visited }: { fishing: Fishing; guest: boolean; visited: boolean }) {
  const reduced = useReducedMotion()
  const [bookOpen, setBookOpen] = useState(false)
  const { stage, note, got, bait, book } = fishing
  if (stage === 'off') return null
  const taught = book.taught
  const came = guest ? '来てくれた日' : '記録をつけた日'
  const perk = `${came}は、えさが ${BAIT_BONUS} つふえるよ`
  // LaRa が言うこと: 大きい字（えさの数のとなりに 1 行で収まる長さ）と、その下の小さい字
  const [line, sub]: [string, string | null] =
    stage === 'cast' ? ['えいっ！', null]
    : stage === 'wait' ? ['沈むまで、じっと待ってね', null]
    : stage === 'bite' ? ['いまだよ！', null]
    : stage === 'landing' ? ['よいしょ…！', null]
    : bait <= 0 ? ['今日のえさは、おしまい', visited ? 'また明日、釣ろうね' : `また明日ね。${perk}`]
    : note === 'early' ? ['まだ早かったみたい', 'うきが、ぐっと沈むまで待ってね']
    : note === 'late' ? ['あ、逃げられちゃった', '次は、もう少し長く待ってくれるよ']
    : !taught ? ['沈んだら「ひく！」だよ', 'うきを投げて、ぐっと沈むまで待ってね。ちょんちょん動くだけのときは、まだがまん']
    : ['さあ、何が釣れるかな', visited ? `${came}は、ふしぎな生きものも来るよ` : null]
  const bookBtn = <Button variant="secondary" icon={<IconBook size={18} />} onClick={() => setBookOpen(true)}>図鑑</Button>
  return (
    <>
      <div role="group" aria-label="つり" data-testid="fishing-panel" data-stage={stage}
        className="pointer-events-auto mx-auto w-full max-w-md rounded-card border border-line bg-paper/95 p-3 shadow-card backdrop-blur">
        {stage === 'got' && got ? (
          <FishCatchCard got={got} bait={bait} />
        ) : (
          <div role="status">
            <div className="flex min-h-8 items-center justify-between gap-3">
              <p className={cx('min-w-0 font-bold leading-snug', stage === 'bite' ? 'text-[20px] text-brick-500' : 'text-[16px]')}>{line}</p>
              <BaitCount n={bait} />
            </div>
            {sub && <p className="mt-1 text-[14px] leading-snug text-muted">{sub}</p>}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {(stage === 'ready' || stage === 'got') && (
            <>
              <Button variant="secondary" onClick={fishing.stop}>{stage === 'got' || bait <= 0 ? 'おわる' : 'やめる'}</Button>
              {bookBtn}
              {bait > 0 && <Button className="flex-1" icon={<IconFish size={18} />} onClick={fishing.cast}>{stage === 'got' ? 'もう 1 回' : '投げる'}</Button>}
            </>
          )}
          {(stage === 'wait' || stage === 'bite') && (
            <>
              <Button variant="secondary" onClick={fishing.stop}>やめる</Button>
              {/* 沈んだら、ボタンが大きく脈うつ（動きを減らす設定では、色と言葉だけ）。指が触れた瞬間に引く（離すのを待たない）。キーボードと読み上げは click で */}
              <motion.div className="min-w-0 flex-1" animate={stage === 'bite' && !reduced ? { scale: [1, 1.03, 1] } : { scale: 1 }} transition={stage === 'bite' && !reduced ? { duration: 0.45, repeat: Infinity } : { duration: 0.1 }}>
                <Button full size="lg" variant={stage === 'bite' ? 'danger' : 'primary'} data-testid="fishing-pull" onPointerDown={(e) => { e.preventDefault(); fishing.pull() }} onClick={(e) => { if (e.detail === 0) fishing.pull() }}>ひく！</Button>
              </motion.div>
            </>
          )}
          {/* うきが飛んでいる間・釣り上げている間は、ボタン無し（高さだけ取っておく） */}
          {(stage === 'cast' || stage === 'landing') && <div className="h-13" aria-hidden />}
        </div>
      </div>
      <FishBookSheet open={bookOpen} onClose={() => setBookOpen(false)} book={book} guest={guest} />
    </>
  )
}

/** えさの残り */
function BaitCount({ n }: { n: number }) {
  return <p className="shrink-0 whitespace-nowrap rounded-chip bg-oat-100 px-2.5 py-1 text-[14px] font-bold" data-testid="fishing-bait">えさ あと {n} こ</p>
}

/** 釣れた！のカード: 絵・名前・大きさ・LaRa のひとこと・図鑑のメモ */
function FishCatchCard({ got, bait }: { got: NonNullable<Fishing['got']>; bait: number }) {
  const reduced = useReducedMotion()
  const { fish, size, isNew, isBest, big, shells } = got
  return (
    <div role="status" aria-label={`${fish.name}${fish.kind === 'friend' ? 'に会えた' : 'が釣れた'}`} data-testid="fishing-catch" data-fish={fish.id}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[14px] font-bold text-muted">{fish.kind === 'friend' ? '会えた！' : '釣れた！'}</p>
        <BaitCount n={bait} />
      </div>
      <div className="mt-1 flex items-center gap-3">
        <motion.div className="w-[42%] max-w-44 shrink-0 rounded-card p-1.5" style={{ background: 'linear-gradient(#e3f1f4, #cfe6ea)' }}
          initial={reduced ? false : { scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
          <FishArt id={fish.id} className="block h-auto w-full" />
        </motion.div>
        <div className="min-w-0 flex-1">
          {isNew && <p><span className={BADGE}>はじめて！</span></p>}
          <p className="font-display mt-1 text-[20px] font-bold leading-tight">{fish.name}</p>
          {size !== null && <p className="mt-0.5 text-[16px] font-bold">{sizeText(size)}</p>}
          {(big || isBest) && (
            <p className="mt-1 flex flex-wrap gap-1">
              {big && <span className={BADGE}>大物！</span>}
              {isBest && <span className={BADGE}>きろく更新！</span>}
            </p>
          )}
          {shells > 0 && <p className="mt-1 flex items-center gap-1 text-[14px] font-bold text-muted" data-testid="fishing-shells"><IconShell size={16} aria-hidden />貝がら +{shells}</p>}
        </div>
      </div>
      <p className="mt-2 text-[16px] font-bold leading-snug">「{itemLine(`fish.${fish.id}`, fish.line)}」</p>
      <p className="mt-0.5 text-[14px] leading-snug text-muted">{fish.note}</p>
    </div>
  )
}

/** つり図鑑: 釣ったものは絵と名前、まだのものは影絵と手がかり。押すとくわしく */
export function FishBookSheet({ open, onClose, book, guest }: { open: boolean; onClose: () => void; book: FishBook; guest: boolean }) {
  const [picked, setPicked] = useState<Fish | null>(null)
  const { got, all } = bookCount(book)
  const rec = picked ? book.caught[picked.id] : undefined
  return (
    <>
      <Sheet open={open} onClose={onClose} title="つり図鑑" tall>
        <div data-testid="fish-book">
          <p className="text-[16px] font-bold">{all} 種類のうち、{got} 種類に会えたよ</p>
          <p className="mt-0.5 text-[14px] text-muted">時間・天気・季節で、会える生きものが変わるよ。影を押すと、手がかりが読めるよ。</p>
          {BOOK_GROUPS.map((g) => {
            const list = FISH.filter((f) => g.kinds.includes(f.kind)).sort((a, b) => a.rarity - b.rarity)
            return (
              <section key={g.title} className="mt-5">
                <h3 className="font-display text-[16px] font-bold">{g.title}</h3>
                <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {list.map((f) => {
                    const r = book.caught[f.id]
                    return (
                      <li key={f.id}>
                        <button type="button" onClick={() => setPicked(f)} data-fish={f.id} data-caught={r ? '' : undefined}
                          className={cx('flex h-full min-h-11 w-full flex-col items-center rounded-card border px-1.5 pb-2 pt-1.5 text-center', r ? 'border-line bg-paper' : 'border-dashed border-line bg-oat-50')}>
                          <FishArt id={f.id} silhouette={!r} className="block h-auto w-full" />
                          <span className="mt-0.5 text-[14px] font-bold leading-tight">{r ? f.name : '？？？'}</span>
                          <span className="mt-0.5 text-[12px] leading-tight text-muted">{r ? (r.best !== null ? sizeText(r.best) : `${r.n} 回`) : hintOf(f, guest)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </Sheet>
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? (rec ? picked.name : '？？？') : ''}>
        {picked && (
          <div data-testid="fish-detail" data-fish={picked.id}>
            <div className="mx-auto w-56 max-w-full rounded-card p-2" style={{ background: 'linear-gradient(#e3f1f4, #cfe6ea)' }}>
              <FishArt id={picked.id} silhouette={!rec} className="block h-auto w-full" />
            </div>
            <p className="mt-3 text-[14px] font-bold text-muted">{RARITY[picked.rarity]}</p>
            {rec ? (
              <>
                <p className="mt-1 text-[16px] leading-relaxed">{picked.note}</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
                  {rec.best !== null && (<><dt className="text-muted">いちばん大きかったの</dt><dd className="font-bold">{sizeText(rec.best)}</dd></>)}
                  <dt className="text-muted">{picked.kind === 'friend' ? '会えた回数' : '釣った回数'}</dt><dd className="font-bold">{rec.n} 回</dd>
                  <dt className="text-muted">はじめての日</dt><dd className="font-bold">{formatMD(rec.first)}</dd>
                  <dt className="text-muted">会えるとき</dt><dd className="font-bold">{hintOf(picked, guest)}</dd>
                </dl>
              </>
            ) : (
              <>
                <p className="mt-1 text-[16px] leading-relaxed">まだ会えていない生きもの。</p>
                <p className="mt-2 text-[16px]"><span className="text-muted">手がかり: </span><span className="font-bold">{hintOf(picked, guest)}</span></p>
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  )
}

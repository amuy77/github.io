import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Sheet } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { cx } from '@/lib/cx'
import { FISH, readFishBook } from '@/features/home/fishing'
import { useBuddy } from './buddy'
import { playKeys } from './finds'
import { stampById, stampLabel, stampShelves } from './friendStamps'
import { entryOf, lineOf, NOTE_MAX_WORDS, splitEntry, WORD_DRAWERS, wordsNow, type FillKind, type FriendWord } from './friendWords'
import { friendName, leaveNote, noteProblemText, type Friend } from './friends'
import { usePlayer } from './kids'
import { usePlaySync } from './playSyncContext'
import { NOTHING, useNoteThings, type Thing } from './useNoteThings'
import { Soft } from '@/components/ui/Soft'

/** えらべないときに、LaRa が言うこと */
const NO_THINGS: Record<FillKind, string> = { menu: 'メニューが、まだないみたい。', fish: 'まだ、つれていないみたい。村のさんばしで、つってみてね。' }

/** 引き出しの並びの最後に置く、絵の引き出し */
const STAMP_DRAWER = 'stamp'

/**
 * 友だちへの伝言を、言葉と絵から選んであずける（文字は打てない。言葉は 3 つまで、絵は 1 つ。絵だけでもいい）。
 * 前にあずけたものがあれば、そこから始める（あずけ直すと、入れかわる）。
 */
export function FriendNoteSheet({ friend, onClose, onDone }: { friend: Friend | null; onClose: () => void; onDone: () => Promise<unknown> }) {
  const toast = useToast()
  const { shop, ready } = usePlaySync()
  // 絵は、いま遊んでいる人のいちばんの友だち（LaRa か LuRu）から並べる
  const player = usePlayer()
  const shelves = stampShelves(useBuddy(ready ? player.buddyKeys : null).picked)
  const { menu, names } = useNoteThings(friend !== null)
  const [chosen, setChosen] = useState<string[]>([])
  const [miya, setMiya] = useState(false)
  const [stamp, setStamp] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(WORD_DRAWERS[0].id)
  const [filling, setFilling] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // 開くたびに、その友だちの分から始める。last: 閉じる動きの間も、名前を出しておく
  const [openFor, setOpenFor] = useState<string | null>(null)
  const [last, setLast] = useState<Friend | null>(null)
  const openId = friend?.id ?? null
  if (openId !== openFor) {
    setOpenFor(openId)
    if (friend) { setLast(friend); setChosen(friend.sent?.w ?? []); setMiya(friend.sent?.m ?? false); setStamp(friend.sent?.s ?? null); setDrawer(WORD_DRAWERS[0].id); setFilling(null); setProblem(null) }
  }

  // つった魚（つり図鑑にあるものだけ。家族でいっしょのお店なら、家族の図鑑）
  const fish = useMemo<Thing[]>(() => {
    if (openId === null || shop === null) return NOTHING
    const caught = readFishBook(playKeys(shop).fish).caught
    return FISH.filter((f) => (caught[f.id]?.n ?? 0) > 0).map((f) => ({ id: f.id, name: f.name }))
  }, [openId, shop])
  const things = (kind: FillKind) => (kind === 'menu' ? menu : fish)

  const name = last ? friendName(last) : ''
  const month = new Date().getMonth() + 1
  const current = WORD_DRAWERS.find((d) => d.id === drawer) ?? WORD_DRAWERS[0]
  const stamps = drawer === STAMP_DRAWER
  const picked = stampById(stamp ?? undefined)
  const empty = chosen.length === 0 && !picked
  const full = chosen.length >= NOTE_MAX_WORDS
  const entryFor = (w: FriendWord) => chosen.find((e) => splitEntry(e).id === w.id)
  const drop = (entry: string) => { setChosen((c) => c.filter((e) => e !== entry)); setProblem(null) }
  const add = (entry: string) => { setChosen((c) => (c.length >= NOTE_MAX_WORDS || c.includes(entry) ? c : [...c, entry])); setFilling(null); setProblem(null) }
  const tap = (w: FriendWord) => {
    const on = entryFor(w)
    if (on) { drop(on); setFilling(null); return }
    if (full) return
    if (w.fill) setFilling(filling === w.id ? null : w.id)
    else add(w.id)
  }

  const send = async () => {
    if (!last || empty) return
    setBusy(true); setProblem(null)
    const p = await leaveNote(last.id, { w: chosen, m: miya, ...(picked ? { s: picked.id } : {}) })
    if (p) { setBusy(false); setProblem(noteProblemText(p)); return }
    await onDone()
    setBusy(false)
    toast(`${name}への伝言を、あずかったよ。つぎにお店に来たら、わたすね。`, 'success')
    onClose()
  }

  return (
    <Sheet open={friend !== null} onClose={onClose} title={`${name}への伝言`} tall
      footer={(
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="min-h-11 px-1 text-[16px] font-bold text-espresso-700" onClick={onClose} disabled={busy}>やめる</button>
          <Button variant="primary" loading={busy} disabled={empty} onClick={() => void send()}>あずける</Button>
        </div>
      )}>
      <div className="flex flex-col gap-4">
        <section aria-label="えらんだ言葉" className="rounded-card bg-mustard-300/25 px-4 py-3" data-testid="note-chosen">
          <Soft as="h3" className="text-[14px] font-bold text-espresso-700">えらんだ言葉（{chosen.length} / {NOTE_MAX_WORDS}）</Soft>
          {chosen.length === 0 ? <Soft as="p" className="mt-1 text-[14px] text-espresso-700">下から、言葉を {NOTE_MAX_WORDS} つまでと、絵を 1 つえらべるよ。文字は、打てないよ。</Soft> : (
            <ol className="mt-2 flex flex-col gap-2">
              {chosen.map((e) => (
                <li key={e}>
                  <button type="button" onClick={() => drop(e)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] bg-paper px-3 py-2 text-left text-[16px] font-bold active:bg-oat-50 focus-visible:outline-2 focus-visible:outline-mustard-400">
                    <span className="min-w-0">{lineOf(e, miya, names)?.text}</span>
                    <span className="shrink-0 text-[14px] font-normal text-muted">とる</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {picked && (
            <button type="button" onClick={() => setStamp(null)} data-testid="note-stamp" className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] bg-paper px-3 py-1.5 text-left text-[16px] font-bold active:bg-oat-50 focus-visible:outline-2 focus-visible:outline-mustard-400">
              <span className="flex min-w-0 items-center gap-2"><img src={picked.src} alt="" className="size-11 shrink-0" />絵: {stampLabel(picked)}</span>
              <span className="shrink-0 text-[14px] font-normal text-muted">とる</span>
            </button>
          )}
          {chosen.some((e) => splitEntry(e).id === 'sad') && <Soft as="p" className="mt-2 text-[14px] text-espresso-700">おうちの人にも、話してみる？</Soft>}
          {full && <Soft as="p" className="mt-2 text-[14px] text-espresso-700">{NOTE_MAX_WORDS} つえらんだよ。かえるときは、上の言葉をおしてね。</Soft>}
        </section>

        <div className="flex flex-wrap gap-2" role="group" aria-label="言葉と絵の引き出し">
          {WORD_DRAWERS.map((d) => (
            <Chip key={d.id} active={!stamps && d.id === current.id} onClick={() => { setDrawer(d.id); setFilling(null) }} className="h-11 px-4 text-[14px]">{d.title}</Chip>
          ))}
          <Chip active={stamps} onClick={() => { setDrawer(STAMP_DRAWER); setFilling(null) }} className="h-11 px-4 text-[14px]">絵</Chip>
        </div>

        {stamps && shelves.map((shelf) => (
          <section key={shelf.who} className="flex flex-col gap-2" data-testid="note-stamps">
            <h3 className="text-[14px] font-bold text-espresso-700">{shelf.title}</h3>
            <ul className="grid grid-cols-3 gap-2" aria-label={shelf.title}>
              {shelf.stamps.map((s) => (
                <li key={s.id}>
                  <button type="button" aria-pressed={stamp === s.id} onClick={() => { setStamp(stamp === s.id ? null : s.id); setProblem(null) }}
                    className={cx('flex w-full flex-col items-center gap-0.5 rounded-[14px] border-2 px-1 pb-2 pt-1 text-[14px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-mustard-400',
                      stamp === s.id ? 'border-green-600 bg-mustard-300/25' : 'border-line bg-paper active:bg-oat-50')}>
                    <img src={s.src} alt="" className="aspect-square w-full max-w-24" />
                    <span>{s.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!stamps && (
          <ul className="flex flex-col gap-2" aria-label={current.title} data-testid="note-words">
            {wordsNow(current, month).map((w) => {
              const on = entryFor(w)
              const choices = w.fill ? things(w.fill) : NOTHING
              return (
                <li key={w.id} className="flex flex-col gap-2">
                  <button type="button" aria-pressed={!!on} aria-expanded={w.fill ? filling === w.id : undefined} disabled={!on && full} onClick={() => tap(w)}
                    className={cx('flex min-h-12 w-full flex-col justify-center rounded-[14px] border px-4 py-2 text-left text-[16px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-mustard-400 disabled:opacity-45',
                      on ? 'border-green-600 bg-green-600 text-white' : 'border-line bg-paper active:bg-oat-50')}>
                    <span>{on ? lineOf(on, miya, names)?.text : miya && w.miya ? w.miya : w.text}</span>
                    {w.means && <span className={cx('text-[14px] font-normal', on ? 'text-white/85' : 'text-muted')}>{w.means}</span>}
                  </button>
                  {w.fill && filling === w.id && (
                    <div className="flex flex-col gap-2 rounded-[14px] bg-oat-100 px-3 py-3" role="group" aria-label="〇〇 に入れるもの">
                      <Soft as="p" className="text-[14px] font-bold text-espresso-700">{choices.length > 0 ? 'どれにする？' : NO_THINGS[w.fill]}</Soft>
                      {choices.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {choices.map((c) => <Chip key={c.id} onClick={() => add(entryOf(w.id, c.id))} className="h-11 max-w-full px-4 text-[14px]"><span className="truncate">{c.name}</span></Chip>)}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex flex-col gap-1.5">
          <Chip active={miya} onClick={() => setMiya((m) => !m)} className="h-11 self-start px-4 text-[14px]">宮崎弁にする</Chip>
          <Soft as="p" className="text-[14px] text-muted">宮崎弁にできる言葉だけ、かわるよ。</Soft>
        </div>

        {problem && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem}</p>}
      </div>
    </Sheet>
  )
}

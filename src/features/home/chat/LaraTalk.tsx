import { Fragment, useMemo, useState, type RefObject } from 'react'
import { soft } from '@/lib/phrases'
import { IconChat, IconX } from '@/components/ui/icons'
import type { LaraTalk } from './useLaraTalk'
import { suggestions, type LaraAct } from './acts'
import { openExternal } from '@/features/planner/api'
import { Mascot } from '@/components/mascot/Mascot'
import { Link } from 'react-router'
import { paths } from '@/app/routes'
import { MemoryNotes } from '@/features/memory/MemoryNotes'
import { SECRET_LABEL } from '@/features/memory/quiz'
import { bubbleLines } from '../shop3d/bubbleLines'
import { useHeadMark, type Point } from '../useHeadMark'
import type { Via } from '@/features/ask/api'
import { useSettings } from '@/features/settings/useSettings'
import { PhoneLinks } from '@/features/ask/PhoneLinks'

/** 返事の出どころの言い方（設定で「返事の出どころを見る」にしたときだけ） */
const VIA: Record<Via, string> = { stock: 'ためてある返事', closed: '今日の分は、話しおわったよ', talk: 'その場で考えたよ', care: 'じっくり考えたよ（気になる話）', work: 'じっくり考えたよ（お店の相談）' }

const isExternal = (to: string) => /^https?:\/\//.test(to)

/** 会話の吹き出しの 1 行に入る文字数（14px・幅 300px） */
const TALK_LINE = 19
/** 短いひとことが 2 行になるときは、句読点で折る（「つり、し / よ？」にならないように）。長い返事は、文のまとまりで折る */
export function TalkText({ text }: { text: string }) {
  return text.split('\n').map((row, i) => {
    // 電話番号のある行は、決まった所で折らない（番号のまん中で折れてしまうので。番号は、下で 1 かたまりにする）
    const parts = [...row].length <= TALK_LINE * 2 && !/\d-\d/.test(row) ? bubbleLines(row, TALK_LINE) : [soft(row)]
    return <span key={i} className="soft">{i > 0 && '\n'}{parts.map((p, j) => <Fragment key={j}>{j > 0 && <br />}<NoBreakNumbers text={p} /></Fragment>)}</span>
  })
}
/** 電話番号（0120-0-78310）は、ハイフンのところで折らない（「0 / 120-0-78310」にならないように） */
function NoBreakNumbers({ text }: { text: string }) {
  if (!/\d-\d/.test(text)) return text
  return text.split(/(\d[\d-]*-[\d-]*\d)/).map((t, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{t}</span> : t))
}

/** LaRa のさそいに、ひと押しで答えるボタン（ひとりごとの吹き出しと、会話の吹き出しの両方で使う） */
export function AskButtons({ onAnswer, disabled }: { onAnswer: (yes: boolean) => void; disabled?: boolean }) {
  return (
    <div className="mt-2 flex gap-2">
      <button type="button" disabled={disabled} onClick={() => onAnswer(true)} className="min-h-11 flex-1 whitespace-nowrap rounded-chip bg-green-600 px-4 text-[14px] font-bold text-white">いいよ！</button>
      <button type="button" disabled={disabled} onClick={() => onAnswer(false)} className="min-h-11 flex-1 whitespace-nowrap rounded-chip border border-line bg-paper px-4 text-[14px] font-bold">あとでね</button>
    </div>
  )
}

/** 吹き出しの中身: 店主の言葉、LaRa の返事、開ける画面・預ける・次の答えのボタン */
export function TalkBubbleBody({ talk, onLink }: { talk: LaraTalk; onLink: (to: string) => void }) {
  const l = talk.line
  const { showVia } = useSettings()
  if (!l) return null
  return (
    <>
      {l.q && <p className="mb-1 truncate text-[11px] font-bold text-muted">「{l.q}」</p>}
      <p className="whitespace-pre-wrap"><TalkText text={l.text} /></p>
      <PhoneLinks text={l.text} />
      {showVia && l.via && <p data-testid="talk-via" className="mt-1 text-[11px] text-muted">{VIA[l.via]}</p>}
      <MemoryNotes notes={l.memory ?? []} onUndone={talk.undone} />
      {l.ask && <AskButtons disabled={talk.busy} onAnswer={(yes) => talk.answerAsk(yes)} />}
      {l.quiz && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {l.quiz.choices.map((x, i) => <button key={x.label} type="button" disabled={talk.busy} onClick={() => void talk.answerQuiz(i)} className="min-h-11 rounded-chip border border-green-600/40 bg-paper px-3 text-[14px] font-bold text-green-700">{x.label}</button>)}
          <button type="button" disabled={talk.busy} onClick={() => void talk.answerQuiz(-1)} className="min-h-11 rounded-chip px-2 text-[14px] font-bold text-muted">{SECRET_LABEL}</button>
        </div>
      )}
      {l.plan && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={talk.busy} onClick={() => void talk.answerPlan(true)} className="min-h-11 rounded-chip border border-green-600/40 bg-paper px-4 text-[14px] font-bold text-green-700">終わったよ</button>
          <button type="button" disabled={talk.busy} onClick={() => void talk.answerPlan(false)} className="min-h-11 rounded-chip border border-line bg-paper px-4 text-[14px] font-bold">まだだよ</button>
        </div>
      )}
      {(!!l.links?.length || l.consultOf || !!l.more) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {l.links?.map((x) => <button key={x.to + x.label} type="button" onClick={() => (isExternal(x.to) ? openExternal(x.to) : onLink(x.to))} className="rounded-chip border border-green-600/40 bg-paper px-2.5 py-1 text-[12px] font-bold text-green-700">{x.label} →</button>)}
          {l.consultOf && !l.consulted && <button type="button" onClick={() => void talk.consult()} disabled={talk.busy} className="rounded-chip bg-mustard-400 px-3 py-1 text-[12px] font-bold text-espresso-900">預ける</button>}
          {!!l.more && <button type="button" onClick={() => talk.next()} className="rounded-chip border border-line bg-paper px-2.5 py-1 text-[12px] font-bold">次の答え（あと {l.more}）→</button>}
        </div>
      )}
    </>
  )
}

/**
 * 話しかけている間、下に出す入力欄とすぐ送れる言葉。
 * focus: すぐ打てるようにキーボードを出す（LaRa をタップしたときは出さない: お店が隠れないように）。
 * can: いま LaRa といっしょにできること。onTouch: 入力欄や言葉にさわった・onDraft: 書きかけの文
 */
export function TalkBar({ talk, onClose, hideClose, focus = true, can = [], onTouch, onDraft }: { talk: LaraTalk; onClose: () => void; hideClose?: boolean; focus?: boolean; can?: LaraAct[]; onTouch?: () => void; onDraft?: (text: string) => void }) {
  const [text, setText] = useState('')
  const write = (s: string) => { setText(s); if (s) talk.typed(); onDraft?.(s) }
  const send = (q: string) => { write(''); void talk.send(q) }
  const key = can.join()
  // つらい話・こわい話をしているときに、遊びのさそいや「今日なにしよう？」を並べない
  const calm = talk.line?.via === 'care'
  const chips = useMemo(() => suggestions(new Date().getHours(), key ? key.split(',') as LaraAct[] : []), [key])
  // 探す・提案・味の相談は「LaRa に相談」の画面で
  const search = <Link to={paths.ask} className="shrink-0 rounded-chip border border-green-600/40 bg-paper/95 px-3 py-1.5 text-[12px] font-bold text-green-700 shadow-card backdrop-blur">🔍 くわしく探す →</Link>
  return (
    <div className="flex flex-col gap-2" onPointerDown={onTouch} onFocus={onTouch}>
      {!calm && <div className="scroll-x flex gap-1.5">
        {!can.length && search}
        {chips.map((s) => <button key={s} type="button" disabled={talk.busy} onClick={() => send(s)} className="shrink-0 rounded-chip border border-line bg-paper/95 px-3 py-1.5 text-[12px] font-bold shadow-card backdrop-blur">{s}</button>)}
        {!!can.length && search}
      </div>}
      <form className="flex items-center gap-2 rounded-card border border-line bg-paper/95 p-2 shadow-card backdrop-blur" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <input value={text} onChange={(e) => write(e.target.value)} placeholder="LaRa に話しかける" aria-label="LaRa に話しかける" enterKeyHint="send" autoFocus={focus}
          className="h-10 min-w-0 flex-1 rounded-chip border border-line bg-paper px-4 text-[16px] focus:border-green-600 focus:outline-none" />
        <button type="submit" disabled={!text.trim() || talk.busy} className="h-10 shrink-0 rounded-chip bg-green-600 px-4 text-[14px] font-bold text-white disabled:opacity-40">送る</button>
        {!hideClose && <button type="button" onClick={onClose} aria-label="話すのをやめる" className="hit grid size-10 shrink-0 place-items-center rounded-full text-muted"><IconX /></button>}
      </form>
    </div>
  )
}

/** タイル版ホームの、小さな「話す」ボタン（その場で LaRa が吹き出しで答える）。相談の答えが届いていたら点を付ける */
export function TalkButton({ onClick, dot }: { onClick: () => void; dot?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label="LaRa と話す" className="hit relative flex h-9 shrink-0 items-center gap-1 rounded-chip border border-line bg-paper py-0 pl-0.5 pr-3 text-[13px] font-bold">
      <Mascot size={28} /> 話す
      {dot && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-brick-500" aria-label="相談の答えが届いています" />}
    </button>
  )
}

/**
 * 3D のお店: 相談の答えが届いているときだけ、LaRa の頭の上に出るボタン（歩いてもついていく）。押すと、LaRa が答えを教えてくれる。
 * LaRa が画面にいないときは出さない（見えるところへ来たら出る。LaRa をタップしても同じ）
 */
export function AnswerMark({ on, boxRef, at, onOpen }: { on: boolean; boxRef: RefObject<HTMLElement | null>; at: () => Point | null | undefined; onOpen: () => void }) {
  const pos = useHeadMark(on, boxRef, at, 76, 100)
  if (!pos) return null
  return (
    <button type="button" data-testid="answer-mark" onClick={onOpen}
      className="absolute flex h-11 -translate-x-1/2 -translate-y-full items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-paper/95 pl-3 pr-3.5 text-[14px] font-bold text-espresso shadow-card backdrop-blur transition-[left,top] duration-100 ease-linear"
      style={{ left: pos.x, top: pos.y - 4 }}>
      <IconChat size={20} />答えがきたよ
      <span aria-hidden className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-mustard-400 text-[12px] font-extrabold leading-none text-espresso-900 shadow-card">!</span>
    </button>
  )
}

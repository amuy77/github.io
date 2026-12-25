import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { IconX } from '@/components/ui/icons'
import { Sheet } from '@/components/ui/Sheet'
import { Phrases } from '@/components/ui/Phrases'
import { PhoneLinks } from '@/features/ask/PhoneLinks'
import { TalkText } from '@/features/home/chat/LaraTalk'
import type { LaraAct } from '@/features/home/chat/acts'
import { HELP, phonesIn } from '../../../supabase/functions/_shared/laraRules'
import { clubChips } from './chips'
import type { ClubTalk } from './useClubTalk'
import type { TalkScene } from './useTalkScene'
import { Soft } from '@/components/ui/Soft'

/** はじめて話すときの知らせを、もう読んだか（この端末で 1 回だけ） */
const INTRO_KEY = 'lara.club.talkIntro'
const introSeen = () => { try { return localStorage.getItem(INTRO_KEY) === '1' } catch { return false } }
const markIntro = () => { try { localStorage.setItem(INTRO_KEY, '1') } catch { /* 覚えられなくても、話せる */ } }

/** はじめて話すときの知らせ: AI だということ・書かないでほしいこと・だれに見えるか（「どこにも残らない」とは言わない。docs/lara-village.md） */
const INTRO = ['{name} は AI だよ。|まちがえる|こともあるよ', '名前・|住んでいる所・|学校は、|書かないでね', '話したことは、|お店の人にも|見えないよ']

/** 電話できるところ（番号は _shared/laraRules.ts の HELP。公開の前に、もう一度確かめる）。名前は、LaRa が話すときと同じ（_shared/laraPersona.ts） */
const WINDOWS: { tels: string[]; who: string }[] = [
  { tels: [HELP.child], who: '子どもを|守るところ|（24 時間）' },
  { tels: [HELP.childSos], who: '子ども SOS|ダイヤル|（24 時間）' },
  { tels: [HELP.adult], who: 'よりそい|ホットライン|（大人も・|24 時間）' },
  { tels: ['110', '119'], who: 'いま、|あぶないとき' },
]

/** 下の入力欄の高さ（だいたい）。電話できるところの入った返事は、ここまでは下へのばしてよい */
const BAR_H = 136

/** 話しかけたときの、頭の上の吹き出し。まだ何も送っていない間は「ひとこと」、送ったあとは「返事」と読み上げる */
export function ClubTalkBubble({ ui, talk, name }: { ui: TalkScene; talk: ClubTalk; name: string }) {
  const l = talk.line, head = ui.head
  if (!ui.talking || !l || !head) return null
  const phones = phonesIn(l.text).length > 0
  // ふだんは、頭の上から、画面の上のほうまで。長い返事は、中で送って読む
  const bottom = head.y - 10, top = Math.min(60, bottom - 120)
  // 電話できるところの入った返事は、小さいスマホだと読むところが 2 行しか残らない。入りきらないときだけ、LaRa にかぶせて下へのばす（入力欄の上まで）
  const reach = phones ? Math.max(0, head.h - BAR_H - bottom) : 0
  return (
    <>
      <div className="pointer-events-none absolute z-10 flex -translate-x-1/2 flex-col justify-end transition-[left,top,height] duration-100 ease-linear" style={{ left: head.x, top, height: bottom + reach - top, width: 'max-content', maxWidth: head.w }}>
        {/* 出るときだけふわっと。消えるときはすぐ消す（お店側と同じ） */}
        <motion.div key={l.text} role="status" aria-label={l.q || talk.thinking ? `${name} の返事` : `${name} のひとこと`} initial={{ opacity: 0, y: 6, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          className="pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-paper px-3.5 py-2.5 text-[14px] font-bold leading-relaxed shadow-card">
          {/* 電話のボタンは、いつも見えるように、送りの外に置く */}
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {l.q && <p className="mb-1 truncate text-[11px] font-bold text-muted">「{l.q}」</p>}
            <p className="whitespace-pre-wrap"><TalkText text={l.text} /></p>
          </div>
          <div className="shrink-0"><PhoneLinks text={l.text} /></div>
        </motion.div>
        {/* 入りきるときは、この分だけ下を空けて、吹き出しを頭の上に止める。入りきらないときは、先にここが縮む */}
        {reach > 0 && <div aria-hidden style={{ flex: `0 100000 ${reach}px` }} />}
      </div>
      {!phones && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-hidden
        className="pointer-events-none absolute z-10 size-3 -translate-x-1/2 rotate-45 border-b border-r border-line bg-paper transition-[left,top] duration-100 ease-linear" style={{ left: head.hx, top: head.y - 16.5 }} />}
    </>
  )
}

/** こまったとき: 電話できるところ。話せる回数を使いきっていても、サーバーが止まっていても、いつでも開ける */
function HelpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="こまったとき">
      <div className="flex flex-col gap-3 text-[16px] leading-relaxed">
        <Soft as="p">こわいこと・つらいことがあったら、ひとりでがまんしないでね。電話すると、夜でも話を聞いてくれるよ。</Soft>
        <ul className="flex flex-col gap-2">
          {WINDOWS.map((w) => (
            <li key={w.who} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-card border border-line bg-paper px-4 py-1.5">
              <span className="text-[14px] font-bold"><Phrases text={w.who} /></span>
              <span className="flex gap-1.5">
                {w.tels.map((tel) => <a key={tel} href={`tel:${tel.replaceAll('-', '')}`} aria-label={`${tel} に電話する`} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-chip border border-green-600/40 bg-paper px-3 text-[14px] font-bold text-green-700">📞 {tel}</a>)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}

/**
 * 話している間、下に出す入力欄。LaRa をタップしただけのとき（ui.casual）は、入力欄だけ（することのボタンは、上に残る）。
 * さわったら、すぐ送れる言葉が出る。can: いま LaRa といっしょにできること。name: 話している相手の名前（LaRa か LuRu）
 */
export function ClubTalkBar({ ui, talk, can = [], name = 'LaRa' }: { ui: TalkScene; talk: ClubTalk; can?: LaraAct[]; name?: string }) {
  const [text, setText] = useState('')
  const [help, setHelp] = useState(false)
  const [intro, setIntro] = useState(() => !introSeen())
  const write = (s: string) => { setText(s); ui.draft(s) }
  const send = (q: string) => { write(''); void talk.send(q) }
  const key = can.join()
  // つらい話・こわい話をしているときに、遊びのさそいを並べない
  const calm = talk.line?.via === 'care'
  const chips = useMemo(() => clubChips(new Date().getHours(), key ? key.split(',') as LaraAct[] : []), [key])
  const left = talk.count?.left
  return (
    <div className="pointer-events-auto flex flex-col gap-2" onPointerDown={ui.touch} onFocus={ui.touch}>
      {/* はじめの 1 回だけ: AI だということと、書かないでほしいこと */}
      {intro && !ui.casual && (
        <div role="note" className="relative z-20 rounded-card border border-line bg-paper p-3 text-[14px] leading-relaxed shadow-card">
          <Soft as="p" className="font-bold">{name} とお話しできるよ</Soft>
          <ul className="mt-1 list-disc pl-5">
            {INTRO.map((t) => <li key={t}><Phrases text={t.replace('{name}', name)} /></li>)}
          </ul>
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={() => { markIntro(); setIntro(false) }} className="min-h-11 rounded-chip bg-green-600 px-5 text-[14px] font-bold text-white">わかった</button>
          </div>
        </div>
      )}
      {!ui.casual && !calm && !intro && (
        <div className="scroll-x flex gap-1.5">
          {chips.map((s) => <button key={s} type="button" disabled={talk.busy} onClick={() => send(s)} className="min-h-11 shrink-0 rounded-chip border border-line bg-paper/95 px-3.5 text-[14px] font-bold shadow-card backdrop-blur">{s}</button>)}
        </div>
      )}
      <div className="rounded-card border border-line bg-paper/95 p-2 shadow-card backdrop-blur">
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); send(text) }}>
          <input value={text} onChange={(e) => write(e.target.value)} placeholder={`${name} に話しかける`} aria-label={`${name} に話しかける`} enterKeyHint="send" maxLength={200} autoFocus={!ui.casual}
            className="h-11 min-w-0 flex-1 rounded-chip border border-line bg-paper px-4 text-[16px] focus:border-green-600 focus:outline-none" />
          <button type="submit" disabled={!text.trim() || talk.busy} className="h-11 shrink-0 rounded-chip bg-green-600 px-4 text-[14px] font-bold text-white disabled:opacity-40">送る</button>
          <button type="button" onClick={ui.stop} aria-label="話すのをやめる" className="grid size-11 shrink-0 place-items-center rounded-full text-muted"><IconX /></button>
        </form>
        <div className="mt-1 flex items-center justify-between gap-2 pl-2">
          <Soft as="p" className="min-w-0 text-[12px] text-muted" data-testid="talk-note">{name} は AI だよ{left !== undefined && <span className="whitespace-nowrap">・今日はあと {left} 回</span>}</Soft>
          <button type="button" onClick={() => setHelp(true)} className="min-h-11 shrink-0 whitespace-nowrap rounded-chip px-3 text-[14px] font-bold text-green-700">こまったとき</button>
        </div>
      </div>
      <HelpSheet open={help} onClose={() => setHelp(false)} />
    </div>
  )
}

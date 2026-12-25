import { useEffect, useRef, useState } from 'react'
import { inviteOf, type LaraAct } from '@/features/home/chat/acts'
import type { Speaker } from '@/features/home/shop3d/laraVoice'
import { mayNeedCare, soundsUrgent } from '../../../supabase/functions/_shared/laraDanger'
import { safeReply } from '../../../supabase/functions/_shared/laraRules'
import { askClubLara, isClubTalkOff, type ClubReply, type ClubTurn, type Via } from './api'
import { dropCall, OFF_LINES, talkLine } from './talkVoice'

/** 覚えておく発言の数（サーバーの側でも、長くなったら落とす） */
const KEEP = 20
/** しまってから、これより長くたったら、話のつづきにしない */
const TALK_TTL = 30 * 60_000

/** いまは話せないとき（サーバーの準備がまだ など） */
export const OFF_SAY = OFF_LINES.lara.off
/** いまは話せないときに、気になる話をされた: 電話できるところを、下のボタンで見られることを伝える */
export const OFF_CARE_SAY = OFF_LINES.lara.care

/**
 * 送った言葉を、どこで受けるか。
 * care: あぶない・気になる話（かもしれない）。そのあとの「うん」「ありがとう」も、しばらくは同じ → さそいとして受けとらずに、まっすぐサーバーへ。
 * act: 「つりしよう」などのさそい → LaRa が本当に始める（サーバーには聞かない。回数も使わない）
 */
export function routeOf(q: string, now: { via?: Via; recent: readonly ClubTurn[]; can: readonly LaraAct[]; speaker?: Speaker }): { care: boolean; act: LaraAct | null } {
  const care = mayNeedCare(q) || now.via === 'care' || now.recent.slice(-6).some((t) => t.role === 'user' && soundsUrgent(t.content))
  return { care, act: care ? null : inviteOf(dropCall(now.speaker ?? 'lara', q), [...now.can]) }
}

/**
 * 返事がもらえなかったときに、LaRa が言うこと。keep: 会話に残すか。
 * 命や体のあぶない話には、LaRa が考えられないときでも、電話できるところだけは必ず伝える
 */
export function missedSay(q: string, care: boolean, off: boolean, speaker: Speaker = 'lara'): { text: string; via?: Via; keep: boolean } {
  if (soundsUrgent(q)) return { text: safeReply(), via: 'care', keep: true }
  // いまは話せない（準備がまだ など）: 言い直しても直らないので、「もう一回言って」とは言わない
  if (off) return { text: care ? OFF_LINES[speaker].care : OFF_LINES[speaker].off, via: care ? 'care' : undefined, keep: false }
  // 電波などで届かなかった: もう一回言ってもらう。気になる話のとちゅうなら、次の「うん」も、サーバーへ行くように
  return { text: talkLine(speaker, 'talkMissed'), via: care ? 'care' : undefined, keep: false }
}

/** LaRa の返事 1 つ分（吹き出しに出す）。mood は返事をするときの仕草 */
export interface ClubLine {
  text: string
  /** お客さんが話しかけた言葉（吹き出しの上に小さく出す） */
  q?: string
  /** さそいにのって、LaRa がこれから始めること（始めるのは画面の側） */
  act?: LaraAct
  via?: Via
  mood: 'nod' | 'wave' | 'think' | 'happy'
}

/**
 * お客さんのお店で、LaRa に話しかけるときのやりとり。お店側（features/home/chat/useLaraTalk.ts）とのちがい:
 *  - **話したことは、端末に残さない**（家族で 1 台のスマホを使うことがある）。画面を開いている間だけ、つづきから話せる
 *  - お店のノート・予定・「覚えて」は無い。さそい（「つりしよう」）は、その場で始める。ほかは、サーバーの LaRa が答える
 *  - あぶない・気になる話（かもしれない）は、さそいとして受けとらずに、まっすぐサーバーへ。届かないときも、命や体のあぶない話には、電話できるところだけは必ず伝える
 * who: 「だれ？」で選んだ子の id。can: さそわれたら、LaRa がいま本当に始められること。preview: 見本の会員証。
 * speaker: お店にいる主役（いちばんの友だちに LuRu を選んだ人には、LuRu が宮崎弁で答える）
 */
export function useClubTalk({ who, can, preview, speaker = 'lara', ask = askClubLara }: { who: string | null; can: () => LaraAct[]; preview: boolean; speaker?: Speaker; ask?: typeof askClubLara }) {
  const name = speaker === 'luru' ? 'LuRu' : 'LaRa'
  const [line, setLine] = useState<ClubLine | null>(null)
  const [thinking, setThinking] = useState(false)
  /** 今日、あと何回話せるか（サーバーが答えるまでは、分からない） */
  const [count, setCount] = useState<{ left: number; limit: number } | null>(null)
  const history = useRef<ClubTurn[]>([])
  const lastAt = useRef(0)
  // LaRa のほうから言ったひとこと（まだ会話に入れていない）。返事をもらったら、その前の発言として会話に入れる
  const lead = useRef<string | null>(null)
  // あぶない話になった: しまったら、つづきも忘れる（あとで、ほかの人が話しかけても、つづきにならないように）
  const hush = useRef(false)
  // 話している人が変わったら（「だれ？」で、ほかの子にした）、つづきにしない
  const [whoWas, setWhoWas] = useState(who)
  if (whoWas !== who) { setWhoWas(who); setLine(null); setCount(null) }
  useEffect(() => { history.current = []; lead.current = null; hush.current = false }, [who])

  const forget = () => { history.current = []; hush.current = false }

  /** 話しかけ始め。said は、LaRa がいま言ったひとこと（タップされて言ったこと）。あれば「なあに？」のかわりに、それに返事ができる */
  const start = (said?: string) => {
    if (Date.now() - lastAt.current > TALK_TTL) forget()
    lead.current = said ?? null
    setLine(said ? { text: said, mood: 'happy' } : { text: talkLine(speaker, 'opener'), mood: 'wave' })
  }

  /** 話している間にもう一度タップされた: 別のひとこと。返事・考え中が出ているときは、消さない（false） */
  const chatter = (said: string) => {
    if (!line || thinking || line.q) return false
    lead.current = said
    setLine({ text: said, mood: 'happy' })
    return true
  }

  const say = (q: string, a: string, next: Omit<ClubLine, 'text' | 'q'>) => {
    history.current.push({ role: 'user', content: q }, { role: 'assistant', content: a })
    history.current = history.current.slice(-KEEP)
    lastAt.current = Date.now()
    setLine({ text: a, q, ...next })
  }

  const send = async (raw: string) => {
    const q = raw.trim()
    if (!q || thinking) return
    if (lead.current) { history.current.push({ role: 'user', content: `（${name} に話しかけた）` }, { role: 'assistant', content: lead.current }); lead.current = null }
    const able = can()
    const { care, act } = routeOf(q, { via: line?.via, recent: history.current, can: able, speaker })
    if (soundsUrgent(q)) hush.current = true
    if (act) { say(q, talkLine(speaker, `act_${act}`), { act, mood: 'happy' }); return }
    setThinking(true)
    setLine({ text: talkLine(speaker, 'thinking'), q, via: care && line?.via === 'care' ? 'care' : undefined, mood: 'think' })
    try {
      const ans: ClubReply = await ask([...history.current.slice(-KEEP), { role: 'user', content: q }], { who, can: able, preview, as: speaker })
      if ((ans.level ?? 0) >= 2) hush.current = true
      if (ans.left !== undefined && ans.limit !== undefined) setCount({ left: ans.left, limit: ans.limit })
      say(q, ans.text, { act: ans.act, via: ans.via, mood: ans.act ? 'happy' : 'nod' })
    } catch (e) {
      const m = missedSay(q, care, isClubTalkOff(e), speaker)
      if (m.keep) say(q, m.text, { via: m.via, mood: 'nod' })
      else setLine({ text: m.text, q, via: m.via, mood: 'think' })
    } finally { setThinking(false) }
  }

  return {
    line, thinking, busy: thinking, count, start, chatter, send,
    /** しまうだけ（画面を開いている間は、つづきから話せる）。あぶない話のあとは、つづきも忘れる */
    leave: () => { lead.current = null; if (hush.current) forget(); setLine(null) },
    /** やめる（×）: つづきも忘れる */
    stop: () => { lead.current = null; forget(); setLine(null) },
  }
}
export type ClubTalk = ReturnType<typeof useClubTalk>

import { useRef, useState } from 'react'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/ui/Toast'
import { addDays, today } from '@/lib/dates'
import type { HomeCounts } from '@/features/home/useCounts'
import { useRecipes } from '@/features/recipes/hooks'
import { useClips } from '@/features/clips/hooks'
import { useOthersClips, useOthersRecipes, useWriterOf } from '@/features/shopBook/api'
import { useMenuLogs } from '@/features/menu/hooks'
import { notServedRecently } from '@/features/menu/aggregate'
import { useEnqueueJob, useWhenRead } from '@/features/ai/hooks'
import { askLara, isTalkOff, type Via } from '@/features/ask/api'
import { paths } from '@/app/routes'
import { refreshAfterTalk, useMemories, useMemoryActions, type MemoryNote } from '@/features/memory/api'
import { markPlanAsked, planToAsk } from '@/features/memory/planAsk'
import { noteInto, noteQuizAnswer, noteQuizAsked, pickQuiz, quizText, readQuiz, SECRET_LABEL, type Quiz } from '@/features/memory/quiz'
import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { localReply, plannerDateOf, type LaraContext, type LaraReply } from './localLara'
import { AgendaError, agendaQuery, usePlannerAgenda } from '@/features/planner/api'
import { chatLine } from './chatVoice'
import { mayNeedCare, soundsUrgent } from '../../../../supabase/functions/_shared/laraDanger'
import { safeReply } from '../../../../supabase/functions/_shared/laraRules'
import { inviteOf, type LaraAct } from './acts'
import { answerOf } from './askOut'
import { markAnswersSeen, useUnseenAnswers, type UnseenAnswer } from './unseenAnswers'

// 会話は 30 分残す（シートを閉じたり画面を移ったりしても、戻ってきたら続きから）
const TALK_KEY = 'lara.talk.recent'
const TALK_TTL = 30 * 60_000
/** 覚えておく発言の数（Edge Function 側で、長くなったらまとめて落とす） */
const KEEP = 20
type SavedTalk = { at: number; line: TalkLine; history: { role: 'user' | 'assistant'; content: string }[] }
function loadTalk(): SavedTalk | null { try { const v = JSON.parse(sessionStorage.getItem(TALK_KEY) ?? 'null') as SavedTalk | null; return v && Date.now() - v.at < TALK_TTL ? v : null } catch { return null } }
function saveTalk(line: TalkLine | null, history: SavedTalk['history']) { try { if (line) sessionStorage.setItem(TALK_KEY, JSON.stringify({ at: Date.now(), line, history: history.slice(-KEEP) })); else sessionStorage.removeItem(TALK_KEY) } catch { /* 覚えられなくても会話はできる */ } }

/** 読み終わるのを待つ。圏外だと読みはじめないまま止まるので、待たない。遅すぎるときも、あきらめる（「考え中」のまま固まらないように） */
const soon = <T,>(read: () => Promise<T>): Promise<T> => onlineManager.isOnline()
  ? Promise.race([read(), new Promise<never>((_, ng) => { window.setTimeout(() => ng(new Error('slow')), 12_000) })])
  : Promise.reject(new Error('offline'))

/** LaRa の返事 1 つ分（吹き出しに出す）。mood は返事をするときの仕草 */
export interface TalkLine {
  text: string
  /** 店主が話しかけた言葉（吹き出しの上に小さく出す） */
  q?: string
  links?: LaraReply['links']
  /** 預けられる相談の文 */
  consultOf?: string
  consulted?: boolean
  /** まだ見せていない相談の答えが残っている */
  more?: number
  /** この返事でおぼえたこと */
  memory?: MemoryNote[]
  /** 「あれ、どうなった？」と聞いている、やりかけのこと */
  plan?: LaraMemoryRow
  /** LaRa が知りたがっていること（ひと押しで答えられる） */
  quiz?: Quiz
  /** さそいにのって、LaRa がこれから始めること（始めるのは画面の側） */
  act?: LaraAct
  /** LaRa のほうからさそっていること（「いいよ！」「あとでね」で答えられる） */
  ask?: LaraAct
  /** 返事の出どころ（設定で「出どころを出す」にしたときだけ見せる） */
  via?: Via
  mood: 'nod' | 'wave' | 'think' | 'happy'
}

const answerLine = (a: UnseenAnswer, more: number): TalkLine => ({
  text: `${chatLine('answerHead', { q: a.question.slice(0, 30) + (a.question.length > 30 ? '…' : '') })}\n\n${a.answer}`, more, mood: 'happy',
})

/**
 * ホームで LaRa に話しかけるときのやりとり。件数・予定・探しものは、その場でアプリのデータから。
 * あいさつ・なんでもない話・相談は、サーバーの LaRa が答える（お客さんの LaRa と同じ流れ。_shared/laraTalk.ts）。Claude が使えないときは、相談なら預かって（定期処理が答える）、なんでもない話なら決まったひとことで返す。
 * 返事に使うデータ（レシピ・ネタ・60 日分の記録・予定）は話しかけている間（active）だけ読む。ホームを開くたびに全部読まない。
 * can は、さそわれたら LaRa がいま本当に始められること（3D のホームだけ。ほかの画面では無し）。onAskNo は、LaRa のさそいに「あとでね」と言われたとき
 */
export function useLaraTalk({ counts, streak, active = true, can, onAskNo }: { counts: HomeCounts; streak: number; active?: boolean; can?: () => LaraAct[]; onAskNo?: () => void }) {
  const toast = useToast()
  const recipes = useRecipes(active)
  const clips = useClips(active)
  const othersRecipes = useOthersRecipes(active)
  const othersClips = useOthersClips(active)
  const writerOf = useWriterOf()
  const logs = useMenuLogs(addDays(today(), -60), today(), active)
  const enqueue = useEnqueueJob()
  const { when } = useWhenRead()
  const unseen = useUnseenAnswers()
  const memories = useMemories(active)
  const memory = useMemoryActions()
  const qc = useQueryClient()
  // 今日・明日の分は先に読んでおく（聞かれたらすぐ答えられるように）
  usePlannerAgenda('today', active)
  usePlannerAgenda('tomorrow', active)
  const [line, setLine] = useState<TalkLine | null>(null)
  const [thinking, setThinking] = useState(false)
  const queue = useRef<UnseenAnswer[]>([])
  const history = useRef<{ role: 'user' | 'assistant'; content: string }[]>([])
  const noKey = useRef(false)
  // 話しかけ始めの「なあに？」のまま、まだ何も言われていない
  const waiting = useRef(false)
  // LaRa のほうから言ったひとこと（まだ会話に入れていない）。返事をもらったら、その前の発言として会話に入れる
  const lead = useRef<string | null>(null)
  // あぶない話になった: この会話は、端末に残さない（閉じたあとに、ほかの人が開いても見えないように）。次に話しかけるまで
  const hush = useRef(false)
  const keep = (next: TalkLine) => { if (hush.current) saveTalk(null, []); else saveTalk(next, history.current) }
  // もう何か書きはじめている（LaRa のほうから聞くのは、やめておく）
  const typing = useRef(false)

  const showAnswer = () => {
    const a = queue.current.shift()
    if (!a) return false
    markAnswersSeen([a.id])
    setLine(answerLine(a, queue.current.length))
    return true
  }

  /**
   * 話しかけ始め: 届いた相談の答えがあれば先に伝える。30 分以内の会話があれば続きから。
   * said は、LaRa がいま言ったひとこと（タップされて言ったこと・ちょうどつぶやいていたこと）。あれば「なあに？」のかわりに、それに返事ができる。
   * ask は、そのひとことがさそい（「つり、しない？」）のとき、さそっていること
   */
  const start = (said?: string, ask?: LaraAct) => {
    queue.current = [...unseen]
    waiting.current = false
    lead.current = null
    typing.current = false
    hush.current = false
    if (showAnswer()) { history.current = []; return }
    const saved = loadTalk()
    history.current = saved?.history ?? []
    if (said) lead.current = said
    // 「うん、いこ」で終わっていたら、もう済んだこと。また「なあに？」から
    else if (saved && !saved.line.act) { setLine(saved.line); return }
    setLine(said ? { text: said, ask, mood: 'happy' } : { text: chatLine('opener'), mood: 'wave' })
    if (saved || ask) return
    waiting.current = true
    // 言ったばかりのひとことは、読めるだけ待ってから
    if (said) window.setTimeout(() => void askPlan(true), 1500 + said.length * 90)
    else void askPlan()
  }

  /** 話している間にもう一度タップされた: 別のひとこと。答え・考え中・聞いていることが出ているときは、消さない（false） */
  const chatter = (said: string) => {
    if (!line || thinking || line.q || line.plan || line.ask || line.quiz || line.more !== undefined) return false
    lead.current = said
    setLine({ text: said, mood: 'happy' })
    return true
  }

  /**
   * 前に「これからやる」と言っていたことがあれば、LaRa のほうから聞く（1 日 1 つまで。Claude は呼ばない）。
   * 無ければ、LaRa をタップしたとき（tapped）だけ、家族のことを 1 つ聞く（「話す」を押したのは、言いたいことがあるときなので、じゃましない）
   */
  const askPlan = async (tapped = false) => {
    const m = memories.data ?? (await memories.refetch()).data
    const plan = m?.ready ? planToAsk(m.rows) : null
    if (!waiting.current) return
    if (!plan) {
      const quiz = tapped && m?.ready && memory.canWrite && !typing.current ? pickQuiz(readQuiz(), today(), memory.you, m.rows) : null
      if (!quiz) return
      waiting.current = false
      noteQuizAsked(today())
      const text = quizText(quiz, memory.you)
      lead.current = null
      history.current = [{ role: 'user', content: '（LaRa に話しかけた）' }, { role: 'assistant', content: text }]
      setLine({ text, quiz, mood: 'wave' })
      return
    }
    waiting.current = false
    markPlanAsked(plan.id)
    const text = chatLine('planAsk', { title: plan.text })
    // 返事の相談に使えるように、LaRa が聞いたことも履歴に入れる（履歴は店主の発言から始まる）
    history.current = [{ role: 'user', content: '（LaRa に話しかけた）' }, { role: 'assistant', content: text }]
    setLine({ text, plan, mood: 'wave' })
  }

  /** 「どうなった？」に、ボタンで答える */
  const answerPlan = async (done: boolean) => {
    const plan = line?.plan
    if (!plan) return
    if (!done) { setLine({ text: chatLine('planYet'), mood: 'nod' }); return }
    try {
      await memory.remove.mutateAsync(plan.id)
      setLine({ text: chatLine('planDone'), memory: [{ op: 'drop', id: plan.id, kind: plan.kind, text: plan.text }], mood: 'happy' })
    } catch { /* 失敗は global のトーストが知らせる。聞いたままにしておく */ }
  }

  /** 「どっちがすき？」に答える（ボタンでも、ボタンの言葉を書いても）。i は選んだ番号、−1 は「ひみつ」 */
  const answerQuiz = async (i: number) => {
    const quiz = line?.quiz, choice = quiz?.choices[i], you = memory.you
    if (!quiz || thinking) return
    const q = choice?.label ?? SECRET_LABEL
    let text = choice?.reply ?? chatLine('quizSecret'), note: MemoryNote | null = null
    if (choice) {
      setThinking(true)
      try {
        // もう 1 人が書き足しているかもしれないので、読み直してから足す
        const { data, error } = await soon(() => memories.refetch())
        if (error || !data?.ready) throw error ?? new Error('memories')
        const to = noteInto(data.rows, you, choice.note)
        if (to.id) {
          await memory.update.mutateAsync({ id: to.id, text: to.text })
          note = { op: 'fix', id: to.id, kind: 'person', text: to.text, before: to.before, added: choice.note }
        } else note = { ...await memory.add.mutateAsync({ kind: 'person', text: to.text }), added: choice.note }
      } catch { text = chatLine('rememberFail') } finally { setThinking(false) }
    }
    if (!choice || note) noteQuizAnswer(quiz.id, today())
    history.current.push({ role: 'user', content: q }, { role: 'assistant', content: text })
    // うまくおぼえられなかったら、もう一度押せるように、聞いたままにしておく
    const next: TalkLine = choice && !note ? { text, quiz, mood: 'think' } : { text, q, memory: note ? [note] : undefined, mood: choice ? 'happy' : 'nod' }
    setLine(next); keep(next)
  }

  /** LaRa のさそいに答える（ボタンでも、「うん」「あとでね」と書いても） */
  const answerAsk = (yes: boolean, said = yes ? 'いいよ！' : 'あとでね') => {
    const act = line?.ask
    if (!act || thinking) return
    waiting.current = false
    // 話しているうちに、もうできなくなっていたら（だれかが先に拾った など）、いまは始めない
    const go = yes && !!can?.().includes(act)
    const text = chatLine(go ? 'askYes' : 'askNo')
    if (lead.current) { history.current.push({ role: 'user', content: '（LaRa に話しかけた）' }, { role: 'assistant', content: lead.current }); lead.current = null }
    history.current.push({ role: 'user', content: said }, { role: 'assistant', content: text })
    const next: TalkLine = { text, q: said, act: go ? act : undefined, mood: go ? 'happy' : 'nod' }
    setLine(next); keep(next)
    if (!yes) onAskNo?.()
  }

  /** サーバーの LaRa にきく。返事を会話に入れて、吹き出しに出す */
  const askServer = async (q: string, able: LaraAct[], more: LaraReply['links'] = []) => {
    const ans = await askLara([...history.current.slice(-KEEP), { role: 'user', content: q }], { light: true, can: able })
    const text = ans.text.replace(/\[\[([RC]\d+)\]\]/g, (_, k: string) => `「${ans.refs[k]?.title ?? k}」`)
    if ((ans.level ?? 0) >= 2) hush.current = true
    history.current.push({ role: 'user', content: q }, { role: 'assistant', content: text })
    // 話に出たレシピ・ネタは、すぐ開けるように（3 つまで）
    const links = [...Object.values(ans.refs).slice(0, 3).map((x) => ({ label: `${x.type === 'recipe' ? '📖' : '📌'} ${x.title}`, to: x.type === 'recipe' ? paths.recipe(x.id) : paths.clip(x.id) })), ...more]
    const next: TalkLine = { text, q, links, memory: ans.memory, act: ans.act, via: ans.via, mood: ans.act ? 'happy' : 'nod' }
    setLine(next); keep(next)
    refreshAfterTalk(qc, ans.memory)
  }

  /** あぶない・気になる話（かもしれない）。アプリの中だけの返事では、ぜったいに済ませない */
  const sendCare = async (q: string, able: LaraAct[]) => {
    if (soundsUrgent(q)) hush.current = true
    try { await askServer(q, able) } catch (e) {
      if (isTalkOff(e)) noKey.current = true
      // 気になる話のとちゅうなら、次の「うん」も、ここへ来るように
      if (!soundsUrgent(q)) { setLine({ text: chatLine('talkMissed'), q, via: line?.via === 'care' ? 'care' : undefined, mood: 'think' }); return }
      // 命や体のあぶない話には、LaRa が考えられないときでも、電話できるところだけは必ず伝える。つづきを話してもらえるように、この会話の中でだけおぼえておく
      history.current.push({ role: 'user', content: q }, { role: 'assistant', content: safeReply() })
      const next: TalkLine = { text: safeReply(), q, via: 'care', mood: 'nod' }
      setLine(next); keep(next)
    }
  }

  const send = async (raw: string) => {
    const q = raw.trim()
    if (!q || thinking) return
    const toAsk = line?.ask ? answerOf(q) : null
    if (toAsk !== null) { answerAsk(toAsk, q); return }
    // 「どっちがすき？」に、ボタンの言葉で返したら、押したのと同じ
    const aboutQuiz = line?.quiz
    const picked = aboutQuiz ? [...aboutQuiz.choices.map((x) => x.label), SECRET_LABEL].indexOf(q.replace(/[。！!〜ー]+$/, '')) : -1
    if (aboutQuiz && picked >= 0) { await answerQuiz(picked < aboutQuiz.choices.length ? picked : -1); return }
    waiting.current = false
    if (lead.current) { history.current.push({ role: 'user', content: '（LaRa に話しかけた）' }, { role: 'assistant', content: lead.current }); lead.current = null }
    // 「どうなった？」への返事は、短くても会話として考える
    const aboutPlan = !!line?.plan
    // 送ったらすぐ「考え中」（データを読み終わるまで前の言葉のままにしない）
    setThinking(true)
    setLine({ text: chatLine('thinking'), q, mood: 'think' })
    try {
    const able = can?.() ?? []
    // あぶない・気になる話（かもしれない）: さそい・「覚えて」・探しものとして受けとらず、データも待たずに、まっすぐサーバーの LaRa へ。
    // あぶない話のあとの「うん」「ありがとう」も、しばらくは同じ
    if (mayNeedCare(q) || line?.via === 'care' || history.current.slice(-6).some((t) => t.role === 'user' && soundsUrgent(t.content))) { await sendCare(q, able); return }
    // 「釣りしよう」などのさそい: LaRa が本当に始める（Claude も、データも要らない）
    const act = aboutPlan ? null : inviteOf(q, able)
    if (act) {
      const text = chatLine(`act_${act}`)
      history.current.push({ role: 'user', content: q }, { role: 'assistant', content: text })
      const next: TalkLine = { text, q, act, mood: 'happy' }
      setLine(next); keep(next)
      return
    }
    // 話しかけ始めてすぐだと、まだ読み終わっていないことがある。無ければ待つ（あればキャッシュからすぐ）。お店のほかの人の分は、読めなければ、自分の分だけで答える
    const read = <T,>(x: { data: T | undefined; refetch: () => Promise<{ data: T | undefined }> }) => x.data ?? soon(() => x.refetch()).then((y) => y.data, () => undefined)
    const [mine, notes, book, ors, ocs, known] = await Promise.all([read(recipes), read(clips), read(logs), read(othersRecipes), read(othersClips), read(memories)])
    const rs = mine ?? [], cs = notes ?? [], ls = book ?? []
    // 予定を聞かれたら、その日の分を Planner から読む（先読み済みならすぐ）
    let planner: LaraContext['planner']
    const planDate = plannerDateOf(q, today())
    if (planDate) {
      try {
        planner = { date: planDate, agenda: await soon(() => qc.fetchQuery(agendaQuery(planDate))) }
      } catch (e) {
        planner = { date: planDate, agenda: null, error: e instanceof AgendaError ? e.reason : 'network' }
      }
    }
    const local = localReply(q, { hour: new Date().getHours(), counts, streak, todayLogged: ls.some((l) => l.log_date === today()), recipes: [...rs, ...(ors ?? [])], clips: [...cs, ...(ocs ?? [])], writerOf, notServed: notServedRecently(ls, rs).map((x) => x.recipe), planner, memories: known?.ready && memory.canWrite ? known.rows : undefined })
    // 「どっちがすき？」に自分の言葉で返したら（「モンブラン」など）、探しものではなく、会話として考える
    const free = aboutQuiz && !planDate && !local.remember && !/[?？]$|教えて|おしえて/.test(q)
    const reply: LaraReply = aboutPlan && !local.remember ? { text: chatLine('consultOffer'), consult: true } : free ? { text: chatLine('quizFree'), talk: 'chat' } : local
    // 圏外などでノートを読めていないのに、「見つからなかった」「記録はまだ」と言わない
    if ((!mine || !notes || !book) && !reply.remember && !reply.talk && !reply.consult) { setLine({ text: chatLine('talkMissed'), q, mood: 'think' }); return }
    // 「覚えて」: その場でおぼえる
    if (reply.remember) {
      const note = await soon(() => memory.add.mutateAsync(reply.remember!)).catch(() => null)
      const text = note ? reply.text : chatLine('rememberFail')
      history.current.push({ role: 'user', content: q }, { role: 'assistant', content: text })
      const next: TalkLine = { text, q, memory: note ? [note] : undefined, mood: 'happy' }
      setLine(next); keep(next)
      return
    }
    // 相談・なんでもない話・見つからなかった探しもの: Claude に考えてもらう
    let missed = false
    if ((reply.consult || reply.talk) && !noKey.current) {
      setThinking(true)
      setLine({ text: chatLine('thinking'), q, mood: 'think' })
      try {
        await askServer(q, able, reply.links)
        return
      } catch (e) {
        if (isTalkOff(e)) noKey.current = true
        else missed = true
      } finally { setThinking(false) }
    }
    // 電波などで届かなかった: なんでもない話に、とんちんかんな返事をしない（もう一回言ってもらう。会話には残さない）
    if (missed && reply.talk === 'chat') { setLine({ text: chatLine('talkMissed'), q, mood: 'think' }); return }
    history.current.push({ role: 'user', content: q }, { role: 'assistant', content: reply.text })
    const next: TalkLine = { text: reply.text, q, links: reply.links, consultOf: reply.consult ? q : undefined, mood: reply.consult ? 'nod' : reply.links?.length ? 'happy' : 'wave' }
    setLine(next); keep(next)
    } finally { setThinking(false) }
  }

  const consult = async () => {
    const q = line?.consultOf
    if (!q) return
    try {
      await enqueue.mutateAsync({ kind: 'consult', payload: { question: q, recipe_id: null, compare_with_id: null } })
      setLine({ text: chatLine('consulted', { time: when() }), q, consulted: true, mood: 'happy' })
    } catch { toast('預けられませんでした。もう一度試してね', 'error') }
  }

  /** 「おぼえたよ」を元に戻したら、印を付ける */
  const undone = (id: string) => setLine((l) => {
    const next = l && { ...l, memory: l.memory?.map((n) => (n.id === id ? { ...n, undone: true } : n)) }
    if (next?.q) keep(next)
    return next
  })

  // やめる（×）は会話も消す。シートを閉じるだけ・画面を移るだけ・ほかの所をタップしてしまっただけ（leave）なら残る
  return { line, thinking, busy: thinking || enqueue.isPending, start, chatter, send, consult, answerPlan, answerAsk, answerQuiz, typed: () => { typing.current = true }, undone, next: showAnswer, leave: () => { waiting.current = false; lead.current = null; setLine(null) }, stop: () => { waiting.current = false; lead.current = null; setLine(null); saveTalk(null, []) } }
}
export type LaraTalk = ReturnType<typeof useLaraTalk>

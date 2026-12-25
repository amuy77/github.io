// LaRa Club: お客さんが LaRa と話す。返事の流れは、お店の LaRa（lara-chat）と同じ _shared/laraTalk.ts
// （見張り番 → ためた返事 → Sonnet → 気になる話は Opus）。ちがうところ:
//  - お店のノートは見ない・お店の相談にはならない・おぼえない・ひとりごとにもしない（話の中身は、うちのデータベースには残さない）
//  - 回数は、同じカードを使う家族で数える（ふだん 10・来店した日 30。来店したかは、データベースのスタンプを見る。アプリの言うことは信じない）
//  - お店全体で月 5,000 円をこえたら、ふだんの会話は、ためた返事だけ。気になる話の返事と電話の窓口は、止めない
//  - 1 日に何百回も呼ばれたら、その日は Claude を呼ばない（あぶない言葉には、電話の窓口だけは返す）
// データベースは、サーバーの鍵で、決まった関数だけを呼ぶ（20270103000000_club_talk.sql）。だれが呼んだかは、ログインの証明で確かめたもの。
//  - いちばんの友だちに LuRu を選んだ人には、LuRu が答える（as: 'luru'）。性格とためた返事だけが LuRu のもので、流れ・回数・子どもを守る決まりは同じ
//    （ためた返事は 20270104000000_club_luru_talk.sql。見張り番は、どちらのときも同じ）
// 秘密: ANTHROPIC_API_KEY（lara-chat と同じ）。
import Anthropic from 'npm:@anthropic-ai/sdk@0.128.0'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.117.2'
import { cors, json, jsonError } from '../_shared/cors.ts'
import { requireUser } from '../_shared/auth.ts'
import { CLUB_ROLE } from '../_shared/clubAuth.ts'
import { makeBook } from '../_shared/laraBook.ts'
import { splitMemo } from '../_shared/laraMemory.ts'
import { cleanActs, splitAct } from '../_shared/laraActs.ts'
import { cleanNotes } from '../_shared/laraLife.ts'
import { buildRequest, cleanTurns, costUsd, type Kind, type ModelReply, type Usage } from '../_shared/laraChat.ts'
import { soundsUrgent } from '../_shared/laraDanger.ts'
import { CARE_MODEL, safeReply, TALK_MODEL, WATCH_MODEL } from '../_shared/laraRules.ts'
import { CLOSED_TOPIC, pickReply, type StockReply } from '../_shared/laraStock.ts'
import { laraTalk, type TalkOut, type Via } from '../_shared/laraTalk.ts'
import { callsOver, CLUB_SAY, clubLeft, clubLimit, clubSituation, readState, talkerOf } from '../_shared/laraClub.ts'

function admin(): SupabaseClient | null {
  let key = ''
  try { const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>; key = keys.default ?? Object.values(keys)[0] ?? '' } catch { /* 下の古い名前へ */ }
  key ||= Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  return key ? createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
}

/** 返事の出どころ → 使った分につける名前。1 日の回数は、このうち TALK_MODEL の行を数える */
const MODEL_OF: Record<Via, string> = { stock: WATCH_MODEL, closed: WATCH_MODEL, talk: TALK_MODEL, care: CARE_MODEL, work: CARE_MODEL }
/** お客さんの LaRa は、ノートを持たない */
const NO_BOOK = makeBook([], [], new Map(), new Map())

/** 使った分を書きとめる（数だけ。話の中身は残さない） */
async function saveUsage(db: SupabaseClient, userId: string, { via, used }: TalkOut) {
  if (!used.length) return
  const sum = (k: keyof Usage) => used.reduce((n, x) => n + x.usage[k], 0)
  const cost = Number(used.reduce((n, x) => n + costUsd(x.usage, x.model), 0).toFixed(5))
  console.log(JSON.stringify({ club_talk_usage: { via, models: used.map((x) => ({ model: x.model, ...x.usage })), usd: cost } }))
  const { error } = await db.rpc('club_talk_used', { p_user: userId, p_model: MODEL_OF[via], p_rounds: Math.min(20, Math.max(1, sum('rounds'))), p_input: sum('input'), p_cache_write: sum('cache_write'), p_cache_read: sum('cache_read'), p_output: sum('output'), p_cost: cost })
  if (error) throw new Error(`usage: ${error.code ?? '?'}`)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) })
  if (req.method !== 'POST') return jsonError(req, 405, 'METHOD_NOT_ALLOWED', 'POST only')
  const user = await requireUser(req)
  if (!user) return jsonError(req, 401, 'UNAUTHORIZED', 'ログインが必要です')
  // お客さんだけ（役割は、認証サーバーが持っている値）。お店のメンバーは lara-chat を使う
  if (user.role !== CLUB_ROLE) return jsonError(req, 403, 'FORBIDDEN', 'お客さんのアカウントで使ってください')

  // who: アプリの「だれ？」で選んだ子の id（家族が入れた子と合うときだけ使う）。life: アプリの島であったこと。can: アプリの LaRa が、いまできること。as: だれが答えるか（'luru' のときだけ LuRu）
  let body: { messages?: unknown; who?: unknown; life?: unknown; can?: unknown; as?: unknown }
  try { body = await req.json() } catch { return jsonError(req, 400, 'BAD_REQUEST', 'JSON が読めません') }
  const turns = cleanTurns(body?.messages)
  if (!turns.length) return jsonError(req, 400, 'BAD_REQUEST', '話しかけが空です')
  const said = turns.at(-1)!.content
  const as = talkerOf(body.as), luru = as === 'luru', say = CLUB_SAY[as]
  /** Claude を呼べないときでも、あぶない言葉には、電話できるところだけは返す */
  const safe = () => json(req, 200, { text: safeReply(), via: 'care', level: 3, left: 0, limit: 0 })

  const db = admin(), apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!db || !apiKey) return soundsUrgent(said) ? safe() : jsonError(req, 503, db ? 'NO_API_KEY' : 'NOT_READY', '準備がまだです')

  const now = new Date()
  // LuRu のためた返事は、別の表（LaRa の返事に混ぜると、お店の LaRa が LuRu の言葉で話してしまう）
  const [read, luruTopics] = await Promise.all([
    db.rpc('club_talk_state', { p_user: user.userId, p_model: TALK_MODEL }),
    luru ? db.rpc('club_luru_topics', { p_user: user.userId }) : null,
  ])
  const state = read.error ? null : readState(read.data)
  if (!state) {
    if (soundsUrgent(said)) return safe()
    // 関数がまだ無い = データベースの更新の前
    if (read.error?.code === 'PGRST202') return jsonError(req, 503, 'NOT_READY', '準備がまだです')
    if (read.error) { console.error('club-chat state', read.error.code); return jsonError(req, 500, 'DB_ERROR', 'データを読めませんでした') }
    return jsonError(req, 403, 'FORBIDDEN', '会員のアカウントで使ってください')
  }
  const limit = clubLimit(state), left = clubLeft(state)
  if (callsOver(state)) return soundsUrgent(said) ? safe() : json(req, 200, { text: say.closed, via: 'closed', level: 0, left: 0, limit })

  const can = cleanActs(body.can)
  // LuRu の返事の表がまだ無い・読めないときは、ためた返事なしで話す（LaRa の返事は使わない）
  const luruKnown = luruTopics && !luruTopics.error && Array.isArray(luruTopics.data) ? (luruTopics.data as unknown[]).filter((t): t is string => typeof t === 'string') : []
  const known = luru ? luruKnown : state.topics
  const topics = known.filter((t) => t !== CLOSED_TOPIC)
  const situation = clubSituation({ now, state, who: body.who, notes: cleanNotes(body.life), can, as })
  const ready = () => Promise.resolve({ book: NO_BOOK, request: (kind: Kind, note?: string) => buildRequest({ kind, book: NO_BOOK, memory: null, situation: note ? `${situation}\n${note}` : situation, turns, who: 'club', as }) })

  /** ためておいた返事を 1 つ出して、「聞いた」印を付ける（印は、この家族の分） */
  const stock = async (topic: string, force: boolean) => {
    const { data, error } = await db.rpc(luru ? 'club_luru_replies' : 'club_talk_replies', { p_user: user.userId, p_topic: topic })
    const r = error ? null : pickReply((data ?? []) as StockReply[], { now, can, force })
    if (r) await db.rpc(luru ? 'club_luru_heard_mark' : 'club_talk_heard', { p_user: user.userId, p_reply: r.id })
    return r
  }

  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 })
  try {
    const out = await laraTalk({
      turns, work: false, shop: false, quiet: true, topics, left, ready, stock, closedSay: say.closed,
      create: (p) => client.beta.messages.create(p as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming) as unknown as Promise<ModelReply>,
    })
    const { via, level } = out
    // おぼえるしくみは無いけれど、しるしが付いていたら外す（相手に見せない）
    const { text, act } = splitAct(splitMemo(out.raw).text, can)
    await saveUsage(db, user.userId, out).catch((e) => console.error('usage failed', e))
    const count = { via, level, left: Math.max(0, left - (via === 'talk' ? 1 : 0)), limit }
    if (out.refused) return json(req, 200, { text: say.refused, ...count })
    // あぶない話のとちゅうで、遊びをはじめない
    const doing = level >= 2 ? undefined : out.act ?? act
    return json(req, 200, { text: text || (doing ? say.go : say.empty), act: doing, ...count })
  } catch (e) {
    if (soundsUrgent(said)) return safe()
    if (e instanceof Anthropic.RateLimitError) return jsonError(req, 429, 'RATE_LIMITED', '混み合っています。少し待ってからもう一度どうぞ')
    if (e instanceof Anthropic.AuthenticationError) return jsonError(req, 503, 'NO_API_KEY', '準備がまだです')
    if (e instanceof Anthropic.APIError && (e.status === 402 || /credit balance/i.test(e.message))) return jsonError(req, 503, 'NO_CREDIT', '準備がまだです')
    console.error('club-chat failed', e instanceof Anthropic.APIError ? { status: e.status, message: e.message } : e)
    return jsonError(req, 502, 'AI_ERROR', 'LaRa に届きませんでした')
  }
})

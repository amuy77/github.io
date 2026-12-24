// LaRa と話す・相談する。Claude API を呼ぶ。
// 返事の流れ（見張り番 → ためた返事 → Sonnet → Opus）は _shared/laraTalk.ts、性格は _shared/laraPersona.ts、渡し方・節約のしくみは _shared/laraChat.ts、
// 目次は _shared/laraBook.ts、会話でおぼえるしくみは _shared/laraMemory.ts、LaRa 自身の毎日は _shared/laraLife.ts、さそいにのるしくみは _shared/laraActs.ts。
// レシピとネタは、同じお店のみんなの分を読む（LaRa は家族共通なので、だれが相談しても同じノートを見て答える。
// 読めるのは DB の関数 shop_* が返すものだけ。20261223000000_lara_shop_book.sql）。回答中の [[R1]] などはアプリ側でカードへのリンクになる。
// 秘密: ANTHROPIC_API_KEY（Supabase の Edge Function Secrets）。無ければ 503 NO_API_KEY を返し、アプリは定期処理に回す。
import Anthropic from 'npm:@anthropic-ai/sdk@0.128.0'
import { cors, json, jsonError } from '../_shared/cors.ts'
import { requireStaff, type Caller } from '../_shared/auth.ts'
import { fetchAll } from '../_shared/fetchAll.ts'
import { makeBook, type BookClip, type BookRecipe, type Ref } from '../_shared/laraBook.ts'
import { MEMORY_MAX, memoryOps, memoryPrompt, splitMemo, type Memory, type MemoryChange } from '../_shared/laraMemory.ts'
import { sayOf } from '../_shared/laraLines.ts'
import { actLine, cleanActs, splitAct } from '../_shared/laraActs.ts'
import { cleanNotes, jstDay, lifeNow, todayLine, type LineRow, type WeatherRow } from '../_shared/laraLife.ts'
import { buildRequest, cleanTurns, costUsd, type Kind, type ModelReply, type Usage } from '../_shared/laraChat.ts'
import { soundsDangerous, soundsUrgent } from '../_shared/laraDanger.ts'
import { CARE_MODEL, safeReply, TALK_A_DAY, TALK_MODEL, WATCH_MODEL } from '../_shared/laraRules.ts'
import { CLOSED_TOPIC, pickReply, type StockReply } from '../_shared/laraStock.ts'
import { laraTalk, type TalkOut, type Via } from '../_shared/laraTalk.ts'

type Member = { shop_id: string; user_id: string; display_name: string }

/** 覚えていること。表がまだ無い（SQL を流す前）なら null で、おぼえるしくみごと使わない */
async function readMemories(sb: Caller['supabase']): Promise<Memory[] | null> {
  const { data, error } = await sb.from('lara_memories').select('id,kind,text,user_id,created_at').order('created_at', { ascending: false }).order('id').limit(MEMORY_MAX)
  // 古い順（新しくおぼえても、前の番号がずれない）
  return error ? null : (data as Memory[]).reverse()
}

/** おぼえる・なおす・わすれる。1 つ失敗しても、返事はそのまま返す */
async function applyMemory(user: Caller, shopId: string, ops: ReturnType<typeof memoryOps>): Promise<MemoryChange[]> {
  const t = () => user.supabase.from('lara_memories')
  const done = await Promise.all(ops.map(async (o): Promise<MemoryChange | null> => {
    if (o.op === 'add') {
      const { data, error } = await t().insert({ shop_id: shopId, user_id: user.userId, kind: o.kind, text: o.text }).select('id').single()
      return error ? null : { op: 'add', id: (data as { id: string }).id, kind: o.kind, text: o.text }
    }
    const { id, kind, text } = o.target
    const { data, error } = await (o.op === 'fix' ? t().update({ text: o.text }) : t().delete()).eq('id', id).select('id')
    if (error || !data?.length) return null
    return o.op === 'fix' ? { op: 'fix', id, kind, text: o.text, before: text } : { op: 'drop', id, kind, text }
  }))
  return done.filter((c): c is MemoryChange => !!c)
}

/** 返事の出どころ → 使った分につける名前。話した回数は、このうち TALK_MODEL の行を数える */
const MODEL_OF: Record<Via, string> = { stock: WATCH_MODEL, closed: WATCH_MODEL, talk: TALK_MODEL, care: CARE_MODEL, work: CARE_MODEL }

/** 使った分を書きとめる（数だけ。会話の中身は残さない）。1 回の返事で 1 行（見張り番の分も足す）。設定の「LaRa と話した分」になる */
async function saveUsage(user: Caller, shopId: string | undefined, { via, used }: TalkOut) {
  if (!used.length) return
  const sum = (k: keyof Usage) => used.reduce((n, x) => n + x.usage[k], 0)
  const cost = Number(used.reduce((n, x) => n + costUsd(x.usage, x.model), 0).toFixed(5))
  console.log(JSON.stringify({ lara_chat_usage: { via, models: used.map((x) => ({ model: x.model, ...x.usage })), usd: cost } }))
  if (!shopId) return
  // 書けなかったら、記録に残す（supabase-js は投げずに error で返す）
  const { error } = await user.supabase.from('lara_chat_usage').insert({ shop_id: shopId, user_id: user.userId, model: MODEL_OF[via], rounds: Math.max(1, sum('rounds')), input_tokens: sum('input'), cache_write_tokens: sum('cache_write'), cache_read_tokens: sum('cache_read'), output_tokens: sum('output'), cost_usd: cost })
  if (error) throw new Error(`usage: ${error.code ?? '?'}`)
}

/** 今日（日本時間）、もう何回話したか。お店のふたりの合計（LaRa は 1 匹なので） */
async function talkedToday(sb: Caller['supabase'], now: Date): Promise<number> {
  const { count, error } = await sb.from('lara_chat_usage').select('id', { count: 'exact', head: true }).eq('model', TALK_MODEL).gte('created_at', `${jstDay(now)}T00:00:00+09:00`)
  return error ? 0 : count ?? 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) })
  if (req.method !== 'POST') return jsonError(req, 405, 'METHOD_NOT_ALLOWED', 'POST only')
  const user = await requireStaff(req)
  if (!user) return jsonError(req, 401, 'UNAUTHORIZED', 'ログインが必要です')
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')

  // light: ホームで話しかけた（どんな話かは、見張り番が見る。無ければ、相談の画面から）。visit: お店に来た日（話せる回数が増える）。
  // life: アプリの島であったこと。can: アプリの LaRa が、いまできること
  let body: { messages?: unknown; recipe_id?: string; compare_with_id?: string; light?: boolean; visit?: boolean; life?: unknown; can?: unknown }
  try { body = await req.json() } catch { return jsonError(req, 400, 'BAD_REQUEST', 'JSON が読めません') }
  const turns = cleanTurns(body?.messages)
  if (!turns.length) return jsonError(req, 400, 'BAD_REQUEST', '質問が空です')
  if (!apiKey) return soundsUrgent(turns.at(-1)!.content) ? json(req, 200, { text: safeReply(), refs: {}, memory: [], via: 'care', level: 3 }) : jsonError(req, 503, 'NO_API_KEY', 'Claude API キーが未設定です')

  const sb = user.supabase
  const now = new Date()
  const since = new Date(now.getTime() - 90 * 86_400_000).toISOString().slice(0, 10)
  const limit = body.visit === true ? TALK_A_DAY.visit : TALK_A_DAY.usual
  // 考えるときの材料。見張り番が見ているあいだに読んでおく
  const reading = Promise.all([
    // PostgREST は 1000 行で切るので、ページを回して全部読む（as never: 型の無い rpc は、1 件か配列かが決まらない）
    fetchAll<BookRecipe>(sb.rpc('shop_recipes', {}, { get: true }).select('id,user_id,title,genre_id,ingredients,steps,notes,rating,family_id,variant_label,is_main,status,purpose,price,created_at').order('created_at').order('id') as never),
    fetchAll<BookClip>(sb.rpc('shop_clips', {}, { get: true }).select('id,user_id,type,title,note,shop_name,genre_id,tags,rating,purpose,created_at').order('created_at').order('id') as never),
    sb.rpc('shop_genres', {}, { get: true }),
    fetchAll(sb.rpc('shop_last_served', { p_since: since }, { get: true }).order('recipe_id')),
    readMemories(sb),
    // LaRa 自身の話の材料。読めなくても（表がまだ無くても）、無いまま話す
    sb.from('day_weather').select('day,sky,tmax,tmin,rain_mm').gte('day', jstDay(new Date(now.getTime() - 86_400_000))).order('day').limit(3),
    sb.from('lara_lines').select('say,created_at').order('created_at', { ascending: false }).order('id').limit(12),
  ])
  reading.catch(() => {}) // ためた返事で済んだときは、だれも待たない
  // topics と話した回数は、表がまだ無ければ「無い・0 回」のまま話す
  const [ms, topicRows, talked] = await Promise.all([
    sb.from('shop_members').select('shop_id,user_id,display_name'),
    body.light === true ? sb.rpc('lara_reply_topics') : null,
    talkedToday(sb, now),
  ])
  const topics = ((topicRows?.data ?? []) as string[]).filter((t) => t !== CLOSED_TOPIC)
  const members = (ms.data ?? []) as Member[]
  const me = members.find((m) => m.user_id === user.userId)
  const names = new Map(members.filter((m) => m.display_name).map((m) => [m.user_id, m.display_name]))
  const can = cleanActs(body.can)

  const prepare = async () => {
    const [rs, cs, gs, logs, memories, weather, lines] = await reading
    if (rs.error || cs.error) throw new Error('DB_ERROR')
    const genres = new Map(((gs.data ?? []) as { id: string; name: string }[]).map((g) => [g.id, g.name]))
    const lastServed = new Map((logs.data as { recipe_id: string; last_date: string }[]).map((x) => [x.recipe_id, x.last_date]))
    const book = makeBook(rs.data, cs.data, genres, lastServed, names)
    const memory = memories && me ? memoryPrompt(memories, names) : null

    // その日・その相談のこと。相談中のレシピは、はじめから中身も渡す（開きに行く 1 往復をはぶく）
    const situation = [todayLine(now)]
    if (names.size > 1) situation.push(`家族: ${[...names.values()].map((n) => `「${n}」`).join('')}。`)
    if (me?.display_name) situation.push(`いま話しているのは「${me.display_name}」。`)
    const life = lifeNow({ now, weather: (weather.data ?? []) as WeatherRow[], lines: (lines.data ?? []) as LineRow[], notes: cleanNotes(body.life) })
    if (life) situation.push(life)
    if (can.length) situation.push(actLine(can))
    const focus = body.recipe_id ? book.codeOf.get(body.recipe_id) : undefined
    const versus = body.compare_with_id ? book.codeOf.get(body.compare_with_id) : undefined
    if (focus) situation.push(`いま、このレシピについて相談しています（中身はこれで全部。もう一度開かなくてよい）。\n${book.entry(focus)}`)
    if (versus) situation.push(`比べている相手の版はこれです。違いを踏まえて答えてください。\n${book.entry(versus)}`)
    return { book, memories, request: (kind: Kind, note?: string) => buildRequest({ kind, book, memory, situation: [...situation, ...(note ? [note] : [])].join('\n'), turns }) }
  }
  let prepared: ReturnType<typeof prepare> | undefined
  const ready = () => (prepared ??= prepare())

  /** ためておいた返事を 1 つ出して、「聞いた」印を付ける */
  const stock = async (topic: string, force: boolean) => {
    const { data, error } = await sb.from('lara_replies').select('id,topic,say,part,season,act,heard_at').eq('topic', topic)
    const r = error ? null : pickReply((data ?? []) as StockReply[], { now, can, force })
    if (r) await sb.from('lara_replies').update({ heard_at: now.toISOString() }).eq('id', r.id)
    return r
  }

  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 })
  try {
    const out = await laraTalk({
      turns, work: body.light !== true || !!body.recipe_id, topics, left: limit - talked, ready, stock,
      create: (p) => client.beta.messages.create(p as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming) as unknown as Promise<ModelReply>,
    })
    const { via, level, topic } = out
    const { text: said, memo } = splitMemo(out.raw)
    const { text, act } = splitAct(said, can)
    const asked = turns.at(-1)!.content
    // あぶない話は、何もおぼえない・つぶやかない（ふたりとも見るところに残さない）。気になる話も、つぶやかない
    const memories = memo && me && level < 2 && !soundsDangerous(asked) ? (await ready()).memories : null
    const ops = memories ? memoryOps(memo, memories, asked) : []
    const say = memo && me && !out.refused && level === 0 ? sayOf(memo, asked) : null
    const mayCount = topic && me && ![...names.values()].some((n) => topic.includes(n))
    const [changes] = await Promise.all([
      ops.length ? applyMemory(user, me!.shop_id, ops).catch((e) => { console.error('memory failed', e); return [] }) : Promise.resolve([] as MemoryChange[]),
      saveUsage(user, me?.shop_id, out).catch((e) => console.error('usage failed', e)),
      // 思いついたひとりごと。あとで、お店でつぶやく（表がまだ無ければ、何も起きない）
      say ? sb.from('lara_lines').insert({ shop_id: me!.shop_id, say, scene: 'any', source: 'talk' }) : null,
      // よくある話しかけは、回数だけ数える（よく聞かれるものから、返事を増やす）
      mayCount ? sb.rpc('lara_topic_asked', { p_topic: topic }) : null,
    ])
    const count = { via, level, left: Math.max(0, limit - talked - (via === 'talk' ? 1 : 0)), limit }
    if (out.refused) return json(req, 200, { text: 'ごめんね、うまく答えられなかった。言い方を変えて、もう一回話してみて。', refs: {}, memory: [], ...count })
    const used: Record<string, Ref> = {}
    if (/\[\[[RC]\d+\]\]/.test(text)) {
      const { book } = await ready()
      for (const m of text.matchAll(/\[\[([RC]\d+)\]\]/g)) if (book.refs[m[1]]) used[m[1]] = book.refs[m[1]]
    }
    // あぶない話のとちゅうで、遊びをはじめない
    const doing = level >= 2 ? undefined : out.act ?? act
    return json(req, 200, { text: text || (doing ? 'うん、いこ。' : '（うまく言葉にできなかった。もう一回話してみて）'), refs: used, memory: changes, act: doing, ...count })
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return jsonError(req, 429, 'RATE_LIMITED', '混み合っています。少し待ってからもう一度どうぞ')
    if (e instanceof Anthropic.AuthenticationError) return jsonError(req, 503, 'NO_API_KEY', 'Claude API キーが正しくありません')
    // 前払いの残高が無い。アプリは、キーが無いときと同じように相談を預かる
    if (e instanceof Anthropic.APIError && (e.status === 402 || /credit balance/i.test(e.message))) return jsonError(req, 503, 'NO_CREDIT', 'Claude API の残高が足りません')
    if (e instanceof Error && e.message === 'DB_ERROR') return jsonError(req, 500, 'DB_ERROR', 'データを読めませんでした')
    console.error('lara-chat failed', e instanceof Anthropic.APIError ? { status: e.status, message: e.message } : e)
    if (e instanceof Anthropic.APIError) return jsonError(req, 502, 'AI_ERROR', `LaRa に届きませんでした（${e.status ?? '?'}）`)
    return jsonError(req, 502, 'AI_ERROR', 'LaRa に届きませんでした')
  }
})

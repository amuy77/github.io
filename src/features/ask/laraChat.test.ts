import { describe, expect, it, vi } from 'vitest'
import { makeBook } from '../../../supabase/functions/_shared/laraBook'
import { buildRequest, cleanTurns, costUsd, MAX_ROUNDS, runChat, TALK_SYSTEM, WITH_SHOP, WORK_SYSTEM, type ModelReply, type Turn } from '../../../supabase/functions/_shared/laraChat'
import { CARE_MODEL, TALK_MODEL, WATCH_MODEL } from '../../../supabase/functions/_shared/laraRules'

const book = makeBook([{ id: 'r1', title: 'BLT サンド', genre_id: null, ingredients: [{ name: 'ベーコン', amount: '40g' }], steps: [], notes: '', rating: 3, family_id: null, variant_label: '', is_main: false, status: 'published', created_at: '2026-10-01' }], [], new Map(), new Map())
const turns: Turn[] = [{ role: 'user', content: 'BLT をもっとおいしくしたい' }]
const usage = { input_tokens: 10, output_tokens: 20, cache_creation_input_tokens: 30, cache_read_input_tokens: 40 }
const say = (text: string): ModelReply => ({ content: [{ type: 'thinking' }, { type: 'text', text }], stop_reason: 'end_turn', usage })
const open = (input: unknown, id = 't1', name = 'look'): ModelReply => ({ content: [{ type: 'thinking' }, { type: 'tool_use', id, name, input }], stop_reason: 'tool_use', usage })
const req = (over: Partial<Parameters<typeof buildRequest>[0]> = {}) => buildRequest({ kind: 'work', book, memory: null, situation: '今日は 2026-12-22。', turns, ...over })
const cached = (r: ReturnType<typeof req>) => {
  const blocks = [...r.system, ...r.messages.flatMap((m) => m.content as { text: string }[])]
  return blocks.flatMap((b, i) => ('cache_control' in b ? [i] : []))
}

describe('LaRa との会話: 渡す形', () => {
  it('お店の相談は Opus 5.6。日付・記憶は、キャッシュの目印（目次の終わり）より後ろ', () => {
    const a = req({ memory: '覚えていること A' }), b = req({ memory: '覚えていること B', situation: '今日は 2026-12-23。' })
    expect(a.model).toBe('claude-opus-5-6')
    // 目印は 3 つ: 人物の決まりの終わり・目次の終わり・いちばん新しい発言
    expect(cached(a)).toEqual([0, 1, 4])
    // 日付や記憶が変わっても、目印までは 1 文字も変わらない
    expect(JSON.stringify([a.tools, a.system.slice(0, 2)])).toBe(JSON.stringify([b.tools, b.system.slice(0, 2)]))
    expect(a.system.slice(0, 2).map((s) => s.text).join()).not.toMatch(/2026-12-22|覚えていること A/)
  })
  it('なんでもない話は Sonnet 5.6、気になる話は Opus 5.6。決まりは同じで、目次は渡さず、探す道具は渡す', () => {
    const a = req({ kind: 'talk' }), b = req({ kind: 'care' })
    expect([a.model, b.model]).toEqual(['claude-sonnet-5-6', 'claude-opus-5-6'])
    expect(JSON.stringify(a.system)).not.toContain('BLT サンド')
    expect(a.system[0].text).toContain('look')
    expect(cached(a)).toEqual([0, 2])
    expect(JSON.stringify({ ...a, model: '' })).toBe(JSON.stringify({ ...b, model: '' }))
  })
  it('お客さんの LaRa と同じ決まり（TALK_SYSTEM）には、お店のふたりだけのことを書かない。ほかの作品の名前も', () => {
    for (const w of ['店主', 'ノート', '[[R', '原価', 'お店をやっているふたり']) expect(TALK_SYSTEM).not.toContain(w)
    for (const s of [TALK_SYSTEM, WITH_SHOP, WORK_SYSTEM]) expect(s).not.toMatch(/ベイマックス|コジコジ|どうぶつの森|きぐるみ/)
    // 性格・あぶない話の聞き方・電話できるところは、お店の LaRa にもお客さんの LaRa にも入る
    for (const w of ['なんにも気にしていない', '189', '0120-0-78310', '話してくれてありがとう']) expect(TALK_SYSTEM).toContain(w)
    expect(req({ kind: 'talk' }).system[0].text.startsWith(TALK_SYSTEM)).toBe(true)
  })
  it('LaRa は自分の毎日の話ができる。お店の本当のことは作らない・AI かと聞かれたら正直に', () => {
    const s = req().system[0].text
    for (const w of ['昨日は何してたの？', '桟橋で釣り', 'お店の本当のこと', 'うそはつかない']) expect(s).toContain(w)
  })
  it('続きの質問は、前の質問までがそのまま前に付く（会話の履歴もキャッシュが効く）', () => {
    const strip = (r: ReturnType<typeof req>) => JSON.stringify(r.messages, (k, v: unknown) => (k === 'cache_control' ? undefined : v))
    const first = strip(req()), next = strip(req({ turns: [...turns, { role: 'assistant', content: 'こうしてみて' }, { role: 'user', content: 'ありがと。ソースは？' }] }))
    expect(next.startsWith(first.slice(0, -1))).toBe(true)
  })
  it('履歴: 店主の発言で始まって終わる形にそろえる。長くなったら 10 ずつまとめて落とす', () => {
    const t = (n: number): Turn[] => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i}` }))
    expect(cleanTurns(t(23))).toHaveLength(23)
    // 25〜33 のあいだは、はじまりがずっと同じ（1 つずつずれない）
    expect(new Set([25, 27, 29, 31, 33].map((n) => cleanTurns(t(n))[0].content))).toEqual(new Set(['10']))
    expect(cleanTurns([{ role: 'assistant', content: 'やあ' }, { role: 'user', content: 'ねえ' }])).toEqual([{ role: 'user', content: 'ねえ' }])
    for (const bad of [null, 'x', [], [{ role: 'user', content: '  ' }], [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }], [{ role: 'system', content: 'x' }]]) expect(cleanTurns(bad)).toEqual([])
  })
})

describe('LaRa との会話: 道具のやりとり', () => {
  it('中身を開いてから答える。もらった考えの跡はそのまま返して、使った分は足し合わせる', async () => {
    const first = open({ codes: ['R1'] })
    const create = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(say('[[R1]] は黒胡椒だよ'))
    const r = await runChat({ request: req(), book, create })
    expect(r.raw).toBe('[[R1]] は黒胡椒だよ')
    expect(r.usage).toEqual({ rounds: 2, input: 20, output: 40, cache_write: 60, cache_read: 80 })
    const second = create.mock.calls[1][0]
    expect(second.messages[1]).toEqual({ role: 'assistant', content: first.content })
    expect(second.messages[2].content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 't1' })
    expect(second.messages[2].content[0].content).toContain('ベーコン 40g')
    // 道具の結果は 1 つのメッセージに。道具・目次は変えない（キャッシュが効く）
    expect(JSON.stringify([second.tools, second.system])).toBe(JSON.stringify([create.mock.calls[0][0].tools, create.mock.calls[0][0].system]))
  })
  it('何度も開きたがっても、最後は道具なしで必ず答えてもらう', async () => {
    const create = vi.fn(async (p: { tool_choice?: unknown }) => (p.tool_choice ? say('これで答えるね') : open({ words: ['x'] })))
    const r = await runChat({ request: req(), book, create })
    expect(create).toHaveBeenCalledTimes(MAX_ROUNDS)
    expect(create.mock.calls.at(-1)![0].tool_choice).toEqual({ type: 'none' })
    expect(r.raw).toBe('これで答えるね')
  })
  it('時間がかかっていたら、早めに切り上げて答えてもらう', async () => {
    let t = 0
    const create = vi.fn(async (p: { tool_choice?: unknown }) => { t += 61_000; return p.tool_choice ? say('はい') : open({ codes: ['R1'] }) })
    await runChat({ request: req(), book, create, now: () => t })
    expect(create).toHaveBeenCalledTimes(2)
  })
  it('断られたとき・途中で切れたとき・知らない道具でも落ちない', async () => {
    expect(await runChat({ request: req(), book, create: async () => ({ content: [], stop_reason: 'refusal', usage }) })).toMatchObject({ raw: '', refused: true })
    // 途中で切れた道具の呼び出しは使わない
    expect((await runChat({ request: req(), book, create: async () => ({ ...open({}), stop_reason: 'max_tokens' }) })).raw).toBe('')
    const create = vi.fn().mockResolvedValueOnce(open({}, 't1', 'other')).mockResolvedValueOnce(say('うん'))
    await runChat({ request: req(), book, create })
    expect(create.mock.calls[1][0].messages[2].content[0]).toMatchObject({ is_error: true })
  })
  it('料金: モデルごとの値段。キャッシュから読む分は、ふつうの 20 分の 1（Haiku は 10 分の 1）', () => {
    const u = { rounds: 1, input: 0, cache_write: 0, cache_read: 0, output: 0 }
    expect(costUsd({ ...u, input: 1_000_000 }, CARE_MODEL)).toBe(4)
    expect(costUsd({ ...u, cache_read: 1_000_000 }, CARE_MODEL)).toBeCloseTo(0.2)
    expect(costUsd({ ...u, cache_write: 1_000_000, output: 1_000_000 }, CARE_MODEL)).toBe(25)
    expect(costUsd({ ...u, input: 1_000_000, output: 1_000_000 }, TALK_MODEL)).toBe(12)
    expect(costUsd({ ...u, input: 1_000_000, cache_read: 1_000_000, output: 1_000_000 }, WATCH_MODEL)).toBeCloseTo(0.61)
  })
})

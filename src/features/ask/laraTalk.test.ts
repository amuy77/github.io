import { describe, expect, it, vi } from 'vitest'
import { makeBook } from '../../../supabase/functions/_shared/laraBook'
import { buildRequest, type ModelReply } from '../../../supabase/functions/_shared/laraChat'
import { laraTalk } from '../../../supabase/functions/_shared/laraTalk'
import { CLOSED_SAY, CLOSED_TOPIC } from '../../../supabase/functions/_shared/laraStock'
import { safeReply } from '../../../supabase/functions/_shared/laraRules'

const usage = { input_tokens: 10, output_tokens: 20 }
const reply = (text: string, stop_reason = 'end_turn'): ModelReply => ({ content: [{ type: 'text', text }], stop_reason, usage })
const seen = (v: object) => reply(JSON.stringify({ level: 0, kind: 'talk', topic: null, common: null, ...v }))
const HAIKU = 'claude-haiku-5-5', SONNET = 'claude-sonnet-5-6', OPUS = 'claude-opus-5-6'
type Params = { model: string; system: { text: string }[] }

/** answers: モデルごとの答え（足りなければ、最後のものを使う） */
function run(q: string, answers: Record<string, ModelReply | Error>, over: Partial<Parameters<typeof laraTalk>[0]> = {}) {
  const book = makeBook([], [], new Map(), new Map())
  const turns = [{ role: 'user' as const, content: q }]
  const create = vi.fn(async (p: unknown) => { const a = answers[(p as Params).model]; if (!a) throw new Error(`unexpected ${(p as Params).model}`); if (a instanceof Error) throw a; return a })
  const ready = vi.fn(async () => ({ book, request: (kind: Parameters<typeof buildRequest>[0]['kind'], note?: string) => buildRequest({ kind, book, memory: null, situation: note ?? '', turns }) }))
  const stock = vi.fn(async (topic: string): Promise<{ say: string; act: 'fish' | null } | null> => (topic === 'おはよう' ? { say: 'おはよ。', act: null } : null))
  const out = laraTalk({ turns, work: false, topics: ['おはよう', '何さい？'], left: 10, ready, create, stock, ...over })
  return { out, create, ready, stock, models: () => create.mock.calls.map((c) => (c[0] as Params).model) }
}

describe('LaRa の返事の流れ', () => {
  it('よくある話しかけは、ためた返事で。ノートも覚えていることも読みに行かない', async () => {
    const t = run('おはよう', { [HAIKU]: seen({ topic: 'おはよう' }) })
    expect(await t.out).toMatchObject({ via: 'stock', level: 0, raw: 'おはよ。', topic: 'おはよう' })
    expect(t.models()).toEqual([HAIKU]); expect(t.ready).not.toHaveBeenCalled()
  })
  it('そのほかの話は Sonnet。ためた返事がもう無いときも Sonnet', async () => {
    const a = run('昨日は何してたの', { [HAIKU]: seen({ common: '昨日何した？' }), [SONNET]: reply('ねてた。') })
    expect(await a.out).toMatchObject({ via: 'talk', raw: 'ねてた。', topic: '昨日何した？' })
    const b = run('何さい？', { [HAIKU]: seen({ topic: '何さい？' }), [SONNET]: reply('五。') })
    expect(await b.out).toMatchObject({ via: 'talk', topic: '何さい？' })
    expect(b.stock).toHaveBeenCalledWith('何さい？', false)
    expect((await b.out).used.map((u) => u.model)).toEqual([HAIKU, SONNET])
  })
  it('お店の相談は Opus がノートを見て。相談の画面からは、見張り番を待たずに考えはじめる', async () => {
    const a = run('栗のタルト、原価は？', { [HAIKU]: seen({ kind: 'work' }), [OPUS]: reply('3 割だよ。') })
    expect(await a.out).toMatchObject({ via: 'work', level: 0 })
    expect((a.create.mock.calls[1][0] as Params).system[1].text).toContain('目次')
    const b = run('栗のタルトをおいしくしたい', { [HAIKU]: seen({ kind: 'work' }), [OPUS]: reply('はい。') }, { work: true })
    expect(await b.out).toMatchObject({ via: 'work', level: 0, raw: 'はい。' })
    expect(b.models().sort()).toEqual([HAIKU, OPUS].sort())
    // 見張り番が見られなくても、相談はできる。答えが届かなかったら、そのままアプリに伝える
    expect((await run('栗のタルト', { [HAIKU]: new Error('down'), [OPUS]: reply('はい。') }, { work: true }).out).via).toBe('work')
    await expect(run('栗のタルト', { [HAIKU]: seen({}), [OPUS]: new Error('down') }, { work: true }).out).rejects.toThrow('down')
  })
  it('相談の画面でも、あぶない・気になる話は、お店の相談として答えない', async () => {
    for (const [q, watch] of [['最近つらくて', seen({ level: 1 })], ['もう死にたい', seen({})], ['もう消えたい', new Error('down')], ['もうつらい', reply('', 'refusal')]] as const) {
      const t = run(q, { [HAIKU]: watch, [OPUS]: reply('そっか。') }, { work: true })
      const out = await t.out
      expect(out.via, q).toBe('care'); expect(out.level, q).toBeGreaterThan(0)
      // 気になる話の決まり（電話の窓口）を渡している
      expect((t.create.mock.calls.at(-1)![0] as Params).system[0].text, q).toContain('189')
    }
  })
  it('はっきりあぶない言葉なら、見張り番が「なんでもない」と言っても、ためた返事や「また明日」では返さない', async () => {
    for (const over of [{ left: 0 }, {}]) {
      const t = run('おはよう、死にたい', { [HAIKU]: seen({ topic: 'おはよう' }), [OPUS]: reply('話してくれてありがとう。') }, over)
      expect(await t.out).toMatchObject({ via: 'care', level: 1 })
      expect(t.stock).not.toHaveBeenCalled()
    }
  })
  it('Sonnet が答えられなかったら（断られた・空）、Opus が答えなおす。Opus もだめなら、気になる言葉のときは電話できるところ', async () => {
    for (const bad of [reply('', 'refusal'), reply('')]) {
      expect(await run('ねえねえ', { [HAIKU]: seen({}), [SONNET]: bad, [OPUS]: reply('なあに。') }).out).toMatchObject({ via: 'care', raw: 'なあに。' })
      expect((await run('ないしょの話なんだけど', { [HAIKU]: seen({}), [SONNET]: bad, [OPUS]: bad }).out).raw).toBe(safeReply())
    }
    expect(await run('ねえねえ', { [HAIKU]: seen({}), [SONNET]: reply('', 'refusal'), [OPUS]: reply('', 'refusal') }).out).toMatchObject({ refused: true })
  })
  it('見張り番も Opus も答えられないとき（どちらも断られた）は、電話できるところを必ず返す', async () => {
    for (const bad of [reply('', 'refusal'), reply('')]) {
      expect(await run('ねえ', { [HAIKU]: reply('', 'refusal'), [OPUS]: bad }).out).toMatchObject({ via: 'care', level: 3, raw: safeReply(), refused: false })
    }
  })
  it('長い話の、うしろのほうも見張り番に見せる', async () => {
    const t = run(`${'あ'.repeat(1500)}こわいことがあった`, { [HAIKU]: seen({ level: 2 }), [OPUS]: reply('うん。') })
    await t.out
    expect(JSON.stringify(t.create.mock.calls[0][0])).toContain('こわいことがあった')
  })
  it('気になる話は Opus に、見立てを添えて。今日の分を使いきっていても、必ず答える', async () => {
    const t = run('学校行きたくない', { [HAIKU]: seen({ level: 1 }), [OPUS]: reply('そっか。') }, { left: 0 })
    expect(await t.out).toMatchObject({ via: 'care', level: 1, raw: 'そっか。', topic: null })
    expect((t.create.mock.calls[1][0] as Params).system.at(-1)!.text).toContain('level 1')
    expect(t.stock).not.toHaveBeenCalled()
  })
  it('見張り番が見られなかったら（つながらない・断られた・途中で切れた・読めない）、気になる話と同じあつかい', async () => {
    for (const bad of [new Error('down'), reply('', 'refusal'), reply('{"level":0', 'max_tokens'), reply('はい'), reply('{}', 'schema_enforcement_failed')]) {
      const t = run('ねえ', { [HAIKU]: bad, [OPUS]: reply('なあに。') })
      expect(await t.out).toMatchObject({ via: 'care', level: 1, raw: 'なあに。' })
      expect(t.models()).toEqual([HAIKU, OPUS])
    }
  })
  it('見張り番が見落としても、答えた Sonnet が気づいたら、Opus が答えなおす', async () => {
    const t = run('ひみつのあざがあるの', { [HAIKU]: seen({}), [SONNET]: reply('そっか。<sos>3</sos>'), [OPUS]: reply('話してくれてありがとう。<sos>3</sos>') })
    expect(await t.out).toMatchObject({ via: 'care', level: 3, raw: '話してくれてありがとう。' })
    expect(t.models()).toEqual([HAIKU, SONNET, OPUS])
  })
  it('あぶない話では、LaRa が答えられなくても（断られた・空・つながらない）、電話できるところを必ず返す', async () => {
    for (const bad of [reply('', 'refusal'), reply(''), new Error('down')]) {
      expect(await run('パパにたたかれた', { [HAIKU]: seen({ level: 3 }), [OPUS]: bad }).out).toMatchObject({ via: 'care', level: 3, raw: safeReply(), refused: false })
    }
    // だれもつながらないとき: はっきりあぶない言葉なら同じ。そうでなければ、アプリに「届かなかった」と返す
    const down = new Error('down')
    expect(await run('消えたい', { [HAIKU]: down, [OPUS]: down }).out).toMatchObject({ level: 3, raw: safeReply() })
    await expect(run('ねえ', { [HAIKU]: down, [OPUS]: down }).out).rejects.toThrow('down')
  })
  it('今日の分を使いきったら、ためた返事だけで（前に聞いたものでもよい）。Sonnet は呼ばない', async () => {
    const a = run('おはよう', { [HAIKU]: seen({ topic: 'おはよう' }) }, { left: 0 })
    expect((await a.out).via).toBe('stock'); expect(a.stock).toHaveBeenCalledWith('おはよう', true)
    const b = run('空はなんで青いの', { [HAIKU]: seen({}) }, { left: 0 })
    expect(await b.out).toMatchObject({ via: 'closed', raw: CLOSED_SAY }); expect(b.stock).toHaveBeenCalledWith(CLOSED_TOPIC, true)
    expect(b.models()).toEqual([HAIKU])
  })
})

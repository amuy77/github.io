import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { LARA_ACTS, type LaraAct } from '@/features/home/chat/acts'
import { makeBook } from '../../../supabase/functions/_shared/laraBook'
import { actLine } from '../../../supabase/functions/_shared/laraActs'
import { buildRequest, LURU_TALK_SYSTEM, TALK_SYSTEM, WITH_CLUB, WITH_CLUB_LURU, type ModelReply } from '../../../supabase/functions/_shared/laraChat'
import { CLUB_SAY, clubSituation, talkerOf } from '../../../supabase/functions/_shared/laraClub'
import { CARE, LURU_CHARACTER } from '../../../supabase/functions/_shared/laraPersona'
import { HELP, quietReply, safeReply } from '../../../supabase/functions/_shared/laraRules'
import { CLOSED_TOPIC, goodReply } from '../../../supabase/functions/_shared/laraStock'
import { laraTalk } from '../../../supabase/functions/_shared/laraTalk'
import { routeOf, missedSay } from './useClubTalk'
import { dropCall, LURU_TALK_LINES, OFF_LINES, talkLine } from './talkVoice'

/** 宮崎弁で使わない言葉（docs/miyazaki-ben.md。LuRu のひとりごとの検査 = characters/luru/voice.test.ts と同じ。長い文なので、「言われた」「聞こえちょる」を引っかけない形にしてある） */
const NEVER = [/しね/, /おまえ|わり[ゃぁ]|(^|[、。！？…「])われ[はがもに、！]|くらす|せからし|(?<!聞)こえちょる|がんたれ|せんいち/, /げな[。！？…]*$|どげん|ばい[。！？…]*$|むじい/, /わたし|ぼく|あたし/]
const clean = (s: string, at: string) => { for (const re of NEVER) expect(s, at).not.toMatch(re) }

const root = new URL('../../../', import.meta.url)
const read = (p: string) => readFileSync(new URL(p, root), 'utf8')
/** 下書きの文書（店主が読むもの）に書いてある返事 */
function draft(): [string, string][] {
  const rows: [string, string][] = []
  let topic = ''
  for (const line of read('docs/luru-voice.md').split('## ためておく返事')[1].split('\n')) {
    const m = /^\*\*(.+)\*\*$/.exec(line.trim())
    if (m) topic = m[1]
    else if (line.startsWith('- ') && topic) rows.push([topic, line.slice(2).trim()])
  }
  return rows
}
/** データベースに入れる分 */
const seeded = (): [string, string][] => [...read('supabase/migrations/20270104000100_club_luru_replies_seed.sql').matchAll(/^ {2}\('([^']+)', '([^']+)'\),?$/gm)].map((m) => [m[1], m[2]])

const book = makeBook([], [], new Map(), new Map())
const turns = [{ role: 'user' as const, content: 'あそぼ' }]
const usage = { input_tokens: 10, output_tokens: 5 }
const text = (t: string): ModelReply => ({ content: [{ type: 'text', text: t }], stop_reason: 'end_turn', usage })

describe('LuRu と話す: ためた返事（下書き）', () => {
  it('文書の 240 個と、データベースに入れる分が、同じ', () => {
    const d = draft(), s = seeded()
    expect(d).toHaveLength(240)
    expect(s).toEqual(d)
    expect(new Set(d.map(([t]) => t)).size).toBe(60)
    expect(new Set(d.map(([t, say]) => `${t}/${say}`)).size).toBe(240)
  })
  it('LaRa の返事と同じ決まり（長さ・空白なし・かっこなし）と、宮崎弁の決まりを守っている', () => {
    for (const [topic, say] of seeded()) {
      const at = `${topic}: 「${say}」`
      expect(goodReply(say), at).toBe(true)
      expect([...topic].length, at).toBeLessThanOrEqual(20)
      clean(say, at)
      // 電話番号・アドレスを言わない
      expect(say, at).not.toMatch(/\d{3,}|https?:/)
    }
  })
  it('今日の分を話しおわったときの返事も、LuRu の言い方である', () => {
    expect(seeded().filter(([t]) => t === CLOSED_TOPIC)).toHaveLength(4)
  })
})

describe('LuRu と話す: Claude に渡すもの', () => {
  it('性格と暮らしは LuRu のもの。子どもを守る決まりと、気持ちの話の聞き方は、LaRa と同じ文', () => {
    const sys = buildRequest({ kind: 'talk', book, memory: null, situation: 's', turns, who: 'club', as: 'luru' }).system[0].text
    expect(sys).toBe(`${LURU_TALK_SYSTEM}\n\n${WITH_CLUB_LURU}`)
    expect(sys.startsWith('あなたは「LuRu（ルル）」')).toBe(true)
    expect(sys).toContain(LURU_CHARACTER)
    expect(sys).toContain(CARE)
    // 名前のほかは、LaRa の決まりと 1 文字も変わらない（決まりを直したら、LuRu にも効く）
    expect(WITH_CLUB_LURU).toBe(WITH_CLUB.replaceAll('LaRa', 'LuRu'))
    for (const must of ['相談員ではない', 'くわしく聞き出さない', 'だれにも知らせない', '家の人がこわいときは、家の人をすすめない', '電話の番号は、自分からは言わない', 'LuRu は AI', '会う約束をしない']) expect(WITH_CLUB_LURU).toContain(must)
    expect(WITH_CLUB_LURU).not.toContain('LaRa')
  })
  it('宮崎弁の決まりを渡している: 「〜しね」を使わない・「おまえ」と呼ばない・「っちゃ」を付けすぎない・あぶない遊びにさそわない', () => {
    for (const must of ['「〜しね」の形は、ぜったいに使わない', '相手を「おまえ」と呼ばない', '全部の文に「っちゃ」を付けない', 'あぶないあそび', 'かくすようにたのまない', '自分のことは「オレ」']) expect(LURU_TALK_SYSTEM).toContain(must)
    // かなしい話のときは、ふざけない
    expect(LURU_CHARACTER).toMatch(/かなしい話・こまった話・あぶない話のときは、これをやめる/)
  })
  it('LaRa が答えるときの文は、1 文字も変わらない（as を書かなければ LaRa。お店のアプリは、いつも LaRa）', () => {
    const lara = buildRequest({ kind: 'talk', book, memory: null, situation: 's', turns, who: 'club' })
    expect(lara.system[0].text).toBe(`${TALK_SYSTEM}\n\n${WITH_CLUB}`)
    expect(buildRequest({ kind: 'talk', book, memory: null, situation: 's', turns, who: 'club', as: 'lara' })).toEqual(lara)
    const shop = buildRequest({ kind: 'talk', book, memory: null, situation: 's', turns, who: 'shop', as: 'luru' })
    expect(shop.system[0].text.startsWith('あなたは「LaRa（ララ）」')).toBe(true)
  })
  it('モデル・道具なし・気になる話の Opus は、LaRa のときと同じ', () => {
    const talk = buildRequest({ kind: 'talk', book, memory: null, situation: 's', turns, who: 'club', as: 'luru' })
    const care = buildRequest({ kind: 'care', book, memory: null, situation: 's', turns, who: 'club', as: 'luru' })
    expect(talk.model).toBe('claude-sonnet-5-6'); expect(care.model).toBe('claude-opus-5-6')
    expect('tools' in talk).toBe(false)
    expect(care.system[0].text).toBe(talk.system[0].text)
  })
  it('知らない値は LaRa。その日のことは、LuRu のお店の言い方で（呼べる友だちは、ララ）', () => {
    expect([talkerOf('luru'), talkerOf('lara'), talkerOf('LuRu'), talkerOf(undefined), talkerOf({})]).toEqual(['luru', 'lara', 'lara', 'lara', 'lara'])
    expect(actLine(['friend', 'fish'], 'luru')).toBe(`いまできること: friend（友だちのララを呼ぶ）、fish（${LARA_ACTS.fish}）。`)
    expect(actLine(['friend'])).toContain('LuRu')
    const s = clubSituation({ now: new Date('2027-04-10T03:00:00Z'), state: { name: 'みかん', kids: [], visited: true }, who: null, notes: ['砂浜で貝を拾った'], can: ['friend'], as: 'luru' })
    expect(s).toContain('最近の LuRu'); expect(s).not.toContain('LaRa'); expect(s).toContain('友だちのララを呼ぶ')
  })
})

describe('LuRu と話す: 返事の流れ', () => {
  it('つらい話・あぶない話には、LaRa と同じ決まった言葉（ふざけない・宮崎弁にしない）', async () => {
    const create = vi.fn(async () => text(JSON.stringify({ level: 3, kind: 'talk', topic: null, common: null })))
    const out = await laraTalk({
      turns: [{ role: 'user', content: 'しにたい' }], work: false, shop: false, quiet: true, topics: [], left: 5, closedSay: CLUB_SAY.luru.closed,
      ready: () => Promise.resolve({ book, request: (kind) => buildRequest({ kind, book, memory: null, situation: 's', turns, who: 'club', as: 'luru' }) }),
      create, stock: async () => null,
    })
    expect(out).toMatchObject({ via: 'care', level: 3, raw: safeReply() })
    for (const tel of [HELP.child, HELP.childSos]) expect(out.raw).toContain(tel)
    expect(quietReply(2, 0)).not.toMatch(/っちゃ|やじ|ちょる/)
  })
  it('今日の分を話しおわって、ためた返事も無いときは、LuRu の言い方で「また明日」', async () => {
    const create = vi.fn(async () => text(JSON.stringify({ level: 0, kind: 'talk', topic: null, common: null })))
    const out = await laraTalk({
      turns: [{ role: 'user', content: 'うちゅうって何' }], work: false, shop: false, quiet: true, topics: [], left: 0, closedSay: CLUB_SAY.luru.closed,
      ready: () => Promise.resolve({ book, request: (kind) => buildRequest({ kind, book, memory: null, situation: 's', turns, who: 'club', as: 'luru' }) }),
      create, stock: async () => null,
    })
    expect(out).toMatchObject({ via: 'closed', raw: CLUB_SAY.luru.closed })
    expect(create).toHaveBeenCalledTimes(1)
  })
  it('受け口が考えずに返す言葉も、決まりを守っている', () => {
    for (const [k, s] of Object.entries(CLUB_SAY.luru)) { clean(s, k); expect(s, k).not.toMatch(/[ \u3000]/); expect(s, k).not.toBe(CLUB_SAY.lara[k as keyof typeof CLUB_SAY.lara]) }
    expect(CLUB_SAY.lara.closed).toBe('今日はいっぱい話したね。むずかしいのは、また明日にしよう。')
  })
})

describe('LuRu と話す: アプリの側のセリフ', () => {
  const acts = Object.keys(LARA_ACTS) as LaraAct[]
  it('LaRa と同じ場面が、全部ある。決まりを守っている', () => {
    expect(Object.keys(LURU_TALK_LINES).sort()).toEqual(['opener', 'talkMissed', 'thinking', ...acts.map((a) => `act_${a}`)].sort())
    for (const [slot, list] of Object.entries(LURU_TALK_LINES)) {
      expect(list.length, slot).toBeGreaterThanOrEqual(2)
      expect(new Set(list).size, slot).toBe(list.length)
      for (const s of list) { clean(s, `${slot}: 「${s}」`); expect([...s].length, s).toBeLessThanOrEqual(30); expect(s, s).not.toMatch(/[ \u3000]/); expect(s, s).not.toMatch(/(なの|だよ|だね)[。！？…]*$/) }
    }
    // 「っちゃ」は、付けすぎない
    const all = Object.values(LURU_TALK_LINES).flat()
    expect(all.filter((s) => s.includes('っちゃ')).length / all.length).toBeLessThan(0.3)
  })
  it('だれが話しているかで、セリフが変わる。同じものを続けて言わない', () => {
    expect(LURU_TALK_LINES.opener).toContain(talkLine('luru', 'opener', () => 0))
    expect(LURU_TALK_LINES.opener).not.toContain(talkLine('lara', 'opener', () => 0))
    const a = talkLine('luru', 'thinking', () => 0), b = talkLine('luru', 'thinking', () => 0)
    expect(a).not.toBe(b)
  })
  it('「ルル、あそぼう」は、友だちを呼ぶさそいではなく、いっしょに遊ぶさそい。LaRa のお店では、いままでどおり', () => {
    expect(dropCall('luru', 'ルル、つりしよう')).toBe('つりしよう'); expect(dropCall('lara', 'ルル、つりしよう')).toBe('ルル、つりしよう')
    expect(routeOf('ルル、つりしよう', { recent: [], can: ['fish'], speaker: 'luru' })).toEqual({ care: false, act: 'fish' })
    expect(routeOf('ルルくんあそぼう', { recent: [], can: ['outside'], speaker: 'luru' })).toEqual({ care: false, act: 'outside' })
    expect(routeOf('ルル、つりしよう', { recent: [], can: ['fish'] })).toEqual({ care: false, act: 'fish' })
    // つらい話は、さそいにしない
    expect(routeOf('ルル、しにたい', { recent: [], can: ['fish'], speaker: 'luru' })).toEqual({ care: true, act: null })
  })
  it('届かなかったとき: 命や体のあぶない話には、LuRu のお店でも、電話できるところを必ず伝える。ほかは LuRu の言い方', () => {
    expect(missedSay('しにたい', true, true, 'luru')).toEqual({ text: safeReply(), via: 'care', keep: true })
    expect(missedSay('おはよう', false, true, 'luru').text).toBe(OFF_LINES.luru.off)
    expect(missedSay('つらい', true, true, 'luru')).toMatchObject({ text: OFF_LINES.luru.care, via: 'care' })
    expect(OFF_LINES.luru.care).toContain('こまったとき')
    expect(LURU_TALK_LINES.talkMissed).toContain(missedSay('おはよう', false, false, 'luru').text)
    for (const s of Object.values(OFF_LINES.luru)) clean(s, s)
  })
})

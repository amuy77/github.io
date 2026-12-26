import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AGAIN_DAYS, CLOSED_SAY, CLOSED_TOPIC, goodReply, partOf, pickReply, seasonOf, type StockReply } from '../../../supabase/functions/_shared/laraStock'
import { LARA_ACTS } from '../../../supabase/functions/_shared/laraActs'

const noon = new Date('2026-12-23T03:00:00Z') // 日本時間 12:00
const row = (say: string, over: Partial<StockReply> = {}): StockReply => ({ id: say, topic: 'おはよう', say, part: 'any', season: 'any', act: null, heard_at: null, ...over })
const ago = (days: number) => new Date(noon.getTime() - days * 86_400_000).toISOString()
const pick = (rows: StockReply[], over: Partial<Parameters<typeof pickReply>[1]> = {}) => pickReply(rows, { now: noon, can: [], random: () => 0, ...over })?.say

describe('ためておいた返事を選ぶ', () => {
  it('時間帯と季節（日本時間）', () => {
    const at = (h: number) => partOf(new Date(Date.UTC(2026, 11, 23, h - 9)))
    expect([5, 6, 9, 10, 16, 17, 19, 20, 23].map(at)).toEqual(['night', 'morning', 'morning', 'day', 'day', 'evening', 'evening', 'night', 'night'])
    expect([1, 2, 3, 5, 6, 8, 9, 11, 12].map((m) => seasonOf(new Date(Date.UTC(2026, m - 1, 15))))).toEqual(['winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter'])
  })
  it('まだ聞いたことのないものから。時間帯・季節の合わないものは言わない', () => {
    expect(pick([row('a', { heard_at: ago(1) }), row('朝', { part: 'morning' }), row('夏', { season: 'summer' }), row('冬の昼', { part: 'day', season: 'winter' })])).toBe('冬の昼')
    expect(pick([row('朝', { part: 'morning' })])).toBeUndefined()
  })
  it('ひと回りしたら、30 日たつまで同じ返事は出さない（その場で考える）。使いきった日（force）は、いちばん前に聞いたものを', () => {
    const rows = [row('a', { heard_at: ago(3) }), row('b', { heard_at: ago(20) })]
    expect(pick(rows)).toBeUndefined()
    expect(pick(rows, { force: true })).toBe('b')
    expect(pick([...rows, row('c', { heard_at: ago(AGAIN_DAYS) })])).toBe('c')
    expect(pick([])).toBeUndefined()
    expect(pick([], { force: true })).toBeUndefined()
  })
  it('いっしょに始める返事は、アプリの LaRa がいま本当にできるときだけ', () => {
    const rows = [row('つりしよう', { act: 'fish' })]
    expect(pick(rows)).toBeUndefined()
    expect(pick(rows, { can: ['fish'] })).toBe('つりしよう')
  })
  it('はじめの分: 全部が決まりどおり。重なりも、着ぐるみの話（LaRa は本物のねこ）も、ほかの作品の名前も無い', () => {
    const sql = readFileSync('supabase/migrations/20261226000100_lara_replies_seed.sql', 'utf8')
    const rows = [...sql.matchAll(/^ {2}\('([^']*)', '([^']*)', '(\w+)', '(\w+)', (?:'(\w+)'|null)\),?$/gm)]
    expect(rows).toHaveLength(717)
    expect(new Set(rows.map((r) => r[2])).size).toBe(rows.length)
    for (const [, topic, say, part, season, act] of rows) {
      expect(goodReply(say) || say, say).toBe(true)
      expect(say).not.toMatch(/きぐるみ|LaRa|ベイマックス|コジコジ|AI/)
      expect(['any', 'morning', 'day', 'evening', 'night']).toContain(part)
      expect(['any', 'spring', 'summer', 'autumn', 'winter']).toContain(season)
      if (act) expect(Object.keys(LARA_ACTS)).toContain(act)
      expect(topic.length).toBeLessThanOrEqual(20)
    }
    const closed = rows.filter((r) => r[1] === CLOSED_TOPIC)
    expect(closed.length).toBeGreaterThanOrEqual(15)
    expect(closed.map((r) => r[2])).toContain(CLOSED_SAY)
  })
  it('前にいた動物の友だちの名前が出る返事は、あとの SQL で外れる。外しても、どの話しかけにも返事が 8 つ以上残る', () => {
    const rows = [...readFileSync('supabase/migrations/20261226000100_lara_replies_seed.sql', 'utf8').matchAll(/^ {2}\('([^']*)', '([^']*)', /gm)]
    const gone = new RegExp(readFileSync('supabase/migrations/20270113000000_lara_replies_animal_friends.sql', 'utf8').match(/say ~ '([^']+)'/)![1])
    const left = rows.filter((r) => !gone.test(r[2]))
    expect(rows.length - left.length).toBe(37)
    expect(left.map((r) => r[2]).join('\n')).not.toMatch(/ナギ|コウ(くん|さん)|ミサキ|子馬|おサル/)
    const n = new Map<string, number>()
    for (const r of rows) n.set(r[1], 0)
    for (const r of left) n.set(r[1], n.get(r[1])! + 1)
    for (const [topic, k] of n) expect(k, topic).toBeGreaterThanOrEqual(8)
  })
  it('LaRa は幼なじみを「ルル」と呼ぶ: あとの SQL で、返事の文だけが変わる（話しかけの見出しは変わらない）', () => {
    const sql = readFileSync('supabase/migrations/20270114000000_lara_replies_ruru.sql', 'utf8')
    expect(sql).toMatch(/set say = replace\(say, 'LuRu', 'ルル'\)/)
    const says = [...readFileSync('supabase/migrations/20261226000100_lara_replies_seed.sql', 'utf8').matchAll(/^ {2}\('([^']*)', '([^']*)', /gm)].map((r) => r[2])
    const changed = says.filter((x) => x.includes('LuRu')).map((x) => x.replaceAll('LuRu', 'ルル'))
    expect(changed.length).toBeGreaterThan(0)
    for (const x of changed) expect(goodReply(x), x).toBe(true)
  })
})

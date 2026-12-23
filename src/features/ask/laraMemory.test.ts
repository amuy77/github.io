import { describe, expect, it } from 'vitest'
import { goodSay, sayOf } from '../../../supabase/functions/_shared/laraLines'
import { isSecretLike, MEMORY_MAX, memoryOps, memoryPrompt, splitMemo, type Memory } from '../../../supabase/functions/_shared/laraMemory'

const mem = (n: number, text: string, over: Partial<Memory> = {}): Memory => ({ id: `m${n}`, kind: 'shop', text, user_id: 'me', created_at: '2026-12-01T00:00:00Z', ...over })
const list = [mem(1, '開店は 2027 年 3 月'), mem(2, '侑磨は深煎りが好き', { kind: 'person' }), mem(3, '1 月に日向夏のタルトを試作する', { kind: 'plan', user_id: 'other' })]

describe('LaRa の記憶: 返事から読み取る', () => {
  it('<memo> は店主に見せる文から外す。閉じ忘れていても外す', () => {
    expect(splitMemo('いいね。\n<memo>\nおぼえる お店: A\n</memo>')).toEqual({ text: 'いいね。', memo: '\nおぼえる お店: A\n\n' })
    expect(splitMemo('いいね。\n<memo>\nおぼえる お店: A').text).toBe('いいね。')
    expect(splitMemo('ふつうの返事だよ')).toEqual({ text: 'ふつうの返事だよ', memo: '' })
  })
  it('おぼえる・なおす・わすれる を読む', () => {
    expect(memoryOps('おぼえる お店: 日向夏は山田農園から\n- おぼえる ふたり：苦いのが好き\nなおす M1: 開店は 4 月になった', list, '開店、4 月にした')).toEqual([
      { op: 'add', kind: 'shop', text: '日向夏は山田農園から' }, { op: 'add', kind: 'person', text: '苦いのが好き' }, { op: 'fix', target: list[0], text: '開店は 4 月になった' },
    ])
    expect(memoryOps('わすれる M3', list, 'タルトの試作、終わったよ')).toEqual([{ op: 'drop', target: list[2] }])
  })
  it('店主が言っていないのに、わすれない（ノートに書いてある文につられないように）', () => {
    expect(memoryOps('わすれる M1\nわすれる M2', list, 'さっぱりしたのが食べたい')).toEqual([])
  })
  it('同じこと・鍵や番号のようなもの・知らない番号は、おぼえない。1 回に 3 つまで', () => {
    expect(memoryOps('おぼえる お店: 開店は2027年3月。\nおぼえる お店: パスワードは abc\nなおす M9: ちがう\nただのひとりごと', list, 'x')).toEqual([])
    expect(memoryOps(['a1', 'b2', 'c3', 'd4', 'e5'].map((t) => `おぼえる お店: ${t}`).join('\n'), [], 'x')).toHaveLength(3)
    for (const s of ['https://example.com', '090-1234-5678', 'sk-ant-xxxx', 'a@example.com', '4111 1111 1111 1111']) expect(isSecretLike(s)).toBe(true)
    for (const s of ['2027 年 3 月 20 日に開店', '日向夏 200g と砂糖 80g', '席は 24、駐車場は 6 台']) expect(isSecretLike(s)).toBe(false)
  })
  it('いっぱいのときは、足さずに直すだけ', () => {
    const full = Array.from({ length: MEMORY_MAX }, (_, i) => mem(i + 1, `こと${i + 1}`))
    expect(memoryOps('おぼえる お店: あたらしい\nなおす M2: まとめたこと', full, 'x')).toEqual([{ op: 'fix', target: full[1], text: 'まとめたこと' }])
    expect(memoryPrompt(full, new Map())).toContain('いっぱい')
  })
  it('ないしょの話をしているときは、何もおぼえない（ふたりとも見えるので）', () => {
    expect(memoryOps('おぼえる ふたり: 5/3 にケーキを焼く', list, '5/3 に焼くケーキ、彩加にはないしょね')).toEqual([])
    expect(memoryOps('おぼえる ふたり: 5/3 はサプライズの日', list, '5/3 のこと考えてる')).toEqual([])
    expect(memoryOps('おぼえる 思い出: はじめて生地がさくさくに焼けた', list, '焼けた！')).toEqual([{ op: 'add', kind: 'moment', text: 'はじめて生地がさくさくに焼けた' }])
  })
  it('ひとりごと: 吹き出しに分ける。長すぎる・ないしょ・記号入りは言わない', () => {
    expect(sayOf('おぼえる お店: A\nひとりごと: タルト、さくさくだって／…LaRa のぶんは？', 'x')).toEqual(['タルト、さくさくだって', '…ララのぶんは？'])
    expect(sayOf('おぼえる お店: A', 'x')).toBeNull()
    expect(sayOf('ひとりごと: ケーキ、たのしみ', '彩加にはないしょでケーキ焼くの')).toBeNull()
    for (const bad of [['あ'.repeat(23)], ['a', 'b', 'c', 'd'], [], ['[[R1]] おいしい'], ['https://example.com'], ['サプライズ、たのしみ'], 'x', null]) expect(goodSay(bad), String(bad)).toBeNull()
    expect(goodSay([' ひるね  日和 ', ''])).toEqual(['ひるね 日和'])
    // 自分のことは「ララ」。店名はそのまま
    expect(goodSay(['LaRa、ねむい', 'これ LaRa のパン', 'LaRa Club で待ってる'])).toEqual(['ララ、ねむい', 'これララのパン', 'LaRa Club で待ってる'])
  })
  it('だれが言ったことかを書いて渡す（だれと話していても同じ。家族でひとつの LaRa）', () => {
    const p = memoryPrompt(list, new Map([['me', 'ゆま'], ['other', 'はな']]))
    expect(p).toContain('M1 [お店] 開店は 2027 年 3 月（ゆまから・2026-12-01）')
    expect(p).toContain('M3 [やりかけ] 1 月に日向夏のタルトを試作する（はなから・2026-12-01）')
  })
})

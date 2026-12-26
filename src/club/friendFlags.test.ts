import { describe, expect, it } from 'vitest'
import type { Friend } from './friends'
import { flagFriends, flagSay, flagsFor, initialOf } from './friendFlags'

const T = '2026-12-26', KID = '22222222-0000-4000-8000-000000000001'
const f = (n: number, o: Partial<Friend>): Friend => ({ id: `11111111-0000-4000-8000-00000000000${n}`, mine: null, name: '', sent: null, got: null, show: false, here: false, coming: null, ...o })

describe('友だちの旗', () => {
  it('立つのは、いま遊んでいる人の友だちで、いまいる人と、今日来る人だけ。いまいる人が先', () => {
    const all = [f(1, { mine: KID, name: 'はな', coming: T }), f(2, { mine: KID, name: 'そら', here: true }), f(3, { mine: KID, name: 'うみ', coming: '2026-12-27' }), f(4, { mine: KID, name: 'りく' }), f(5, { name: 'みさき', here: true })]
    expect(flagFriends(all, KID, T).map((x) => [x.name, x.open])).toEqual([['そら', true], ['はな', false]])
    expect(flagFriends(all, null, T).map((x) => x.name)).toEqual(['みさきさん'])
    // まだ読めていない・データベースの更新の前・見本の会員証は、何も立たない
    for (const none of [null, undefined, []]) expect(flagFriends(none, null, T)).toEqual([])
  })
  it('いて、今日の「行くよ」も出している人は、開いた旗 1 本', () => {
    expect(flagFriends([f(1, { name: 'みさき', here: true, coming: T })], null, T)).toEqual([{ id: f(1, {}).id, name: 'みさきさん', open: true }])
  })
  it('旗には頭文字。呼び名を付けていない人は「友」。色は、いつも同じ', () => {
    expect(initialOf(' はな')).toBe('は'); expect(initialOf('🐱ねこ')).toBe('🐱'); expect(initialOf('')).toBe('友')
    const [a, b] = flagsFor(flagFriends([f(1, { here: true }), f(2, { name: 'そら', here: true })], null, T))
    expect(a.initial).toBe('友'); expect(b.initial).toBe('そ')
    expect(flagsFor([{ id: a.id, name: '会員さん', open: false }])[0].color).toBe(a.color)
  })
  it('さわると、だれの旗か教える。3 つまで。LuRu は宮崎弁で', () => {
    const list = [1, 2, 3, 4, 5].map((n) => ({ id: String(n), name: `こ${n}`, open: n < 4 }))
    expect(flagSay(list.slice(0, 1), 'lara')).toEqual(['こ1、いま、ほんもののお店にいるよ'])
    expect(flagSay(list.slice(3, 4), 'luru')).toEqual(['こ4は、今日、来るとよ'])
    expect(flagSay(list.slice(0, 3), 'lara')).toHaveLength(3)
    expect(flagSay(list, 'lara')).toEqual(['こ1、いま、ほんもののお店にいるよ', 'こ2、いま、ほんもののお店にいるよ', 'ほかにも、旗が3本あるよ'])
  })
})

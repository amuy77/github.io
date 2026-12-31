import { describe, expect, it } from 'vitest'
import { inviteOf, LARA_ACTS, type LaraAct } from '@/features/home/chat/acts'
import { clubChips, playChip } from './chips'
import { routeOf } from './useClubTalk'

const ALL = Object.keys(LARA_ACTS) as LaraAct[]

describe('お客さんの「すぐ送れる言葉」', () => {
  it('さそいの言葉は、どれも、そのさそいとして伝わる（押したら、LaRa が本当に始める）', () => {
    for (const a of ALL) { const s = playChip(a); expect(s, a).toBeTruthy(); expect(inviteOf(s!, ALL), s).toBe(a) }
  })
  it('さそいの言葉が、あぶない話の見張りにひっかからない（「ころころしよう」の中の「ころし」など）', () => {
    for (const a of ALL) expect(routeOf(playChip(a)!, { recent: [], can: ALL }), playChip(a)).toEqual({ care: false, act: a })
  })
  it('いまできることだけを、3 つまで。お店の仕事の言葉は出さない', () => {
    expect(clubChips(9, [])).toEqual(['おはよう', 'なにしてたの？', 'すきなおやつは？', 'おなかすいた'])
    const c = clubChips(15, ['fish', 'outside', 'ball', 'sky', 'treasure'])
    expect(c.slice(0, 4)).toEqual(['こんにちは', '外であそぼう', 'ボールであそぼう', '星を見よう'])
    for (const s of clubChips(20, ALL)) expect(s).not.toMatch(/予定|確認|ネタ|相談|おつかれ/)
  })
})

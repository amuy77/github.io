import { describe, expect, it } from 'vitest'
import { FRIEND_MAX, friendName, friendProblemText, friendsOf, type FriendProblem } from './friends'

const A = 'a0000000-0000-4000-8000-000000000001', B = 'b0000000-0000-4000-8000-000000000002', KID = 'd0000000-0000-4000-8000-000000000003'

describe('friendsOf', () => {
  it('keeps the link id, whose friend it is, and the name — nothing else', () => {
    expect(friendsOf([{ id: A, mine: null, name: 'けん', member_no: 12, day: '2027-01-09' }, { id: B, mine: KID, name: 'るる' }]))
      .toEqual([{ id: A, mine: null, name: 'けん', sent: null, got: null }, { id: B, mine: KID, name: 'るる', sent: null, got: null }])
  })
  it('keeps the notes as word numbers only — whatever else came with them is dropped', () => {
    const [f] = friendsOf([{ id: A, mine: null, name: 'けん', sent: { w: ['yaho', 'again'], m: true, text: 'でんわして' }, got: { w: ['thanks', 'でんわして', 'no_such_word'], at: '2027-01-09' } }])
    expect(f.sent).toEqual({ w: ['yaho', 'again'], m: true })
    expect(f.got).toEqual({ w: ['thanks'], m: false })
    expect(friendsOf([{ id: A, mine: null, name: 'けん', got: { w: ['no_such_word'] }, sent: 'やっほー' }])[0]).toMatchObject({ sent: null, got: null })
  })
  it('drops rows of another shape, and never trusts a long or missing name', () => {
    expect(friendsOf(null)).toEqual([])
    expect(friendsOf({ friends: [] })).toEqual([])
    expect(friendsOf([null, 'x', { id: 'not-an-id', name: 'x' }, { name: 'no id' }])).toEqual([])
    expect(friendsOf([{ id: A, mine: 'someone', name: 5 }])).toEqual([{ id: A, mine: null, name: '', sent: null, got: null }])
    expect(friendsOf([{ id: A, mine: null, name: 'あ'.repeat(40) }])[0].name).toHaveLength(20)
  })
})

describe('friendName', () => {
  it('calls a grown-up 〜 さん, and a child by the name the family put in', () => {
    expect(friendName({ mine: null, name: 'けん' })).toBe('けん さん')
    expect(friendName({ mine: null, name: '' })).toBe('会員さん')
    expect(friendName({ mine: KID, name: 'るる' })).toBe('るる')
    expect(friendName({ mine: KID, name: '' })).toBe('お友だち')
  })
})

describe('friendProblemText', () => {
  it('has LaRa\'s words for every reason, and says why the shop visit matters', () => {
    const all: FriendProblem[] = ['bad_code', 'own_code', 'mismatch', 'wait', 'not_today', 'no_kid', 'full', 'their_full', 'busy', 'offline', 'not_ready', 'failed']
    for (const p of all) expect(friendProblemText(p)).toMatch(/[。]$/)
    expect(friendProblemText('not_today')).toContain('お店に来た日だけ')
    expect(friendProblemText('mismatch')).toContain('おとなどうし・子どもどうしだけ')
    expect(friendProblemText('full')).toContain(`${FRIEND_MAX} 人まで`)
    // 言ってはいけない形（宮崎弁の決まりではなく、LaRa の言葉の決まり: 命令の「〜しね」は使わない）
    for (const p of all) expect(friendProblemText(p)).not.toMatch(/しね/)
  })
})

import { describe, expect, it } from 'vitest'
import { comingText, FRIEND_MAX, friendName, friendProblemText, friendsOf, signsOf, type FriendProblem } from './friends'

const A = 'a0000000-0000-4000-8000-000000000001', B = 'b0000000-0000-4000-8000-000000000002', KID = 'd0000000-0000-4000-8000-000000000003'

describe('friendsOf', () => {
  it('keeps the link id, whose friend it is, and the name — nothing else', () => {
    expect(friendsOf([{ id: A, mine: null, name: 'けん', member_no: 12, day: '2027-01-09' }, { id: B, mine: KID, name: 'るる' }]))
      .toEqual([{ id: A, mine: null, name: 'けん', sent: null, got: null, show: false, here: false, coming: null }, { id: B, mine: KID, name: 'るる', sent: null, got: null, show: false, here: false, coming: null }])
  })
  it('keeps the notes as word numbers only — whatever else came with them is dropped', () => {
    const [f] = friendsOf([{ id: A, mine: null, name: 'けん', sent: { w: ['yaho', 'again'], m: true, text: 'でんわして' }, got: { w: ['thanks', 'でんわして', 'no_such_word'], at: '2027-01-09' } }])
    expect(f.sent).toEqual({ w: ['yaho', 'again'], m: true })
    expect(f.got).toEqual({ w: ['thanks'], m: false })
    expect(friendsOf([{ id: A, mine: null, name: 'けん', got: { w: ['no_such_word'] }, sent: 'やっほー' }])[0]).toMatchObject({ sent: null, got: null, show: false, here: false, coming: null })
  })
  it('drops rows of another shape, and never trusts a long or missing name', () => {
    expect(friendsOf(null)).toEqual([])
    expect(friendsOf({ friends: [] })).toEqual([])
    expect(friendsOf([null, 'x', { id: 'not-an-id', name: 'x' }, { name: 'no id' }])).toEqual([])
    expect(friendsOf([{ id: A, mine: 'someone', name: 5 }])).toEqual([{ id: A, mine: null, name: '', sent: null, got: null, show: false, here: false, coming: null }])
    expect(friendsOf([{ id: A, mine: null, name: 'あ'.repeat(40) }])[0].name).toHaveLength(20)
  })
})

describe('signs', () => {
  it('reads who is shown what — only a plain yes and a plain day count', () => {
    const [a, b] = friendsOf([{ id: A, mine: null, name: 'けん', show: true, here: true, coming: '2027-04-10' }, { id: B, mine: KID, name: 'るる', show: 'yes', here: 1, coming: '4/10 15:00' }])
    expect(a).toMatchObject({ show: true, here: true, coming: '2027-04-10' })
    expect(b).toMatchObject({ show: false, here: false, coming: null })
  })
  it('reads the signs this family has out, and drops empty or odd rows', () => {
    expect(signsOf([{ mine: null, here: '2027-04-10T06:30:00Z', coming: '2027-04-12' }, { mine: KID, coming: '2027-04-11' }, { mine: KID }, { mine: 'someone', here: '2027-04-10T06:30:00Z' }, null, { here: '2027-04-10T06:30:00Z' }, { mine: null, here: 'soon' }]))
      .toEqual([{ mine: null, here: Date.parse('2027-04-10T06:30:00Z'), coming: '2027-04-12' }, { mine: KID, here: null, coming: '2027-04-11' }])
    expect(signsOf(undefined)).toEqual([])
  })
  it('says the day in everyday words', () => {
    expect(comingText('2027-04-10', '2027-04-10')).toBe('今日')
    expect(comingText('2027-04-11', '2027-04-10')).toBe('あした')
    expect(comingText('2027-04-12', '2027-04-10')).toBe('4月12日（月）')
    expect(comingText('2028-01-02', '2027-12-30')).toBe('1月2日（日）')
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

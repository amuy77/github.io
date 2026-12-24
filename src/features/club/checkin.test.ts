import { describe, expect, it } from 'vitest'
import { outcomeOfError, outcomeOfGive, outcomeOfResult, outcomeOfTakeBack, outcomeOfUndo, outcomeText } from './checkin'

/** ごほうびが無いとき */
const none = { rewards: 0, rewardCard: null }

describe('outcomeOfResult', () => {
  it('reads a fresh stamp and a second visit on the same day apart', () => {
    expect(outcomeOfResult({ ok: true, already: false, member_no: 1001, name: 'はな', stamps: 3 })).toEqual({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 3, ...none })
    expect(outcomeOfResult({ ok: true, already: true, member_no: 1001, name: 'はな', stamps: 3 })).toEqual({ kind: 'already', name: 'はな', memberNo: 1001, stamps: 3, ...none })
  })
  it('says when the card is the family\'s, also when someone else of the family was stamped first', () => {
    const at = { member_no: 1002, name: 'けん', stamps: 6, rewards: 0, reward_card: null }
    const stamped = outcomeOfResult({ ok: true, already: false, ...at, family: true }), already = outcomeOfResult({ ok: true, already: true, ...at, family: true })
    expect(stamped).toEqual({ kind: 'stamped', name: 'けん', memberNo: 1002, stamps: 6, family: true, ...none })
    expect(outcomeText(stamped).body).toBe('家族のカードだよ。これで 6 個だよ。')
    expect(outcomeText(already)).toEqual({ tone: 'info', title: 'けん さんの家族のカードは、今日はもう押してあるよ', body: 'スタンプは、家族で 1 日 1 個。いま 6 個だよ。' })
    expect(outcomeOfResult({ ok: true, already: false, ...at, family: false })).toEqual({ kind: 'stamped', name: 'けん', memberNo: 1002, stamps: 6, ...none })
  })
  it('passes the reasons through and treats anything else as a failure', () => {
    expect(outcomeOfResult({ ok: false, reason: 'expired' })).toEqual({ kind: 'expired' })
    expect(outcomeOfResult({ ok: false, reason: 'no_member' })).toEqual({ kind: 'no_member' })
    expect(outcomeOfResult({ ok: false, reason: 'bad_code' })).toEqual({ kind: 'bad_code' })
    expect(outcomeOfResult(null)).toEqual({ kind: 'failed' })
    expect(outcomeOfResult({ ok: false, reason: 'something-new' } as never)).toEqual({ kind: 'failed' })
  })
})

describe('outcomeOfUndo', () => {
  it('shows how many stamps are left, also when today’s was already gone', () => {
    expect(outcomeOfUndo({ ok: true, removed: true, member_no: 1001, name: 'はな', stamps: 2 })).toEqual({ kind: 'undone', name: 'はな', memberNo: 1001, stamps: 2, ...none })
    expect(outcomeOfUndo({ ok: true, removed: false, member_no: 1001, name: null, stamps: 2 })).toEqual({ kind: 'nothing', name: '', memberNo: 1001, stamps: 2, ...none })
    expect(outcomeOfUndo({ ok: false, reason: 'no_member' })).toEqual({ kind: 'no_member' })
    expect(outcomeOfUndo(null)).toEqual({ kind: 'failed' })
  })
})

describe('rewards', () => {
  const at = { member_no: 1001, name: 'はな', stamps: 20 }
  it('says how many are waiting, and for which card', () => {
    expect(outcomeOfResult({ ok: true, already: false, ...at, rewards: 2, reward_card: 1 })).toEqual({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 20, rewards: 2, rewardCard: 1 })
  })
  it('treats a second press as handed over, not as an error', () => {
    for (const changed of [true, false]) expect(outcomeOfGive(1, { ok: true, changed, ...at, rewards: 1, reward_card: 2 })).toEqual({ kind: 'given', card: 1, name: 'はな', memberNo: 1001, stamps: 20, rewards: 1, rewardCard: 2 })
    expect(outcomeOfGive(3, { ok: false, reason: 'not_yet' })).toEqual({ kind: 'not_yet' })
    expect(outcomeOfGive(1, null)).toEqual({ kind: 'failed' })
  })
  it('tells a mark taken back from one that was not there any more', () => {
    expect(outcomeOfTakeBack(1, { ok: true, changed: true, ...at, rewards: 2, reward_card: 1 })).toMatchObject({ kind: 'taken_back', card: 1, rewards: 2 })
    expect(outcomeOfTakeBack(1, { ok: true, changed: false, ...at, rewards: 1, reward_card: 2 })).toMatchObject({ kind: 'not_given', card: 1 })
    expect(outcomeOfTakeBack(1, { ok: false, reason: 'no_member' })).toEqual({ kind: 'no_member' })
  })
  it('says what is left after handing one over', () => {
    const m = { name: 'はな', memberNo: 1001, stamps: 20, card: 1 }
    expect(outcomeText({ kind: 'given', ...m, rewards: 1, rewardCard: 2 })).toEqual({ tone: 'good', title: 'はな さんに、ごほうびを渡したよ', body: 'あと 1 つ、残ってるよ。' })
    expect(outcomeText({ kind: 'given', ...m, ...none }).body).not.toContain('残って')
  })
})

describe('outcomeOfError', () => {
  it('tells a missing function, a non-staff account and a bad connection apart', () => {
    expect(outcomeOfError({ code: 'PGRST202', message: 'Could not find the function public.club_checkin' })).toEqual({ kind: 'not_ready' })
    expect(outcomeOfError({ code: '42501', message: 'staff only' })).toEqual({ kind: 'not_staff' })
    expect(outcomeOfError({ message: 'TypeError: Failed to fetch' })).toEqual({ kind: 'offline' })
    expect(outcomeOfError({ code: 'XX000', message: 'boom' }, false)).toEqual({ kind: 'offline' })
    expect(outcomeOfError({ code: 'XX000', message: 'boom' })).toEqual({ kind: 'failed' })
  })
})

describe('outcomeText', () => {
  it('names the member, or falls back to the number when there is no name', () => {
    expect(outcomeText({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 3, ...none })).toEqual({ tone: 'good', title: 'はな さんに、スタンプを押したよ', body: 'これで 3 個だよ。' })
    expect(outcomeText({ kind: 'already', name: '', memberNo: 1002, stamps: 4, ...none }).title).toBe('No. 1002 の会員さんは、今日はもう押してあるよ')
  })
  it('says whose stamp was taken back, and what to do next', () => {
    expect(outcomeText({ kind: 'undone', name: 'はな', memberNo: 1001, stamps: 2, ...none })).toEqual({ tone: 'info', title: '今日のスタンプを取り消したよ', body: 'はな さんは、いま 2 個だよ。押しなおすときは、もう一度読んでね。' })
  })
  it('says so when the card is full', () => {
    expect(outcomeText({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 20, ...none }).body).toBe('これで 20 個。カードがいっぱいになったよ！')
  })
  it('has words for every way it can go wrong', () => {
    for (const kind of ['not_yet', 'expired', 'no_member', 'bad_code', 'not_card', 'not_ready', 'not_staff', 'offline', 'failed'] as const) {
      const t = outcomeText({ kind })
      expect(t.tone).toBe('warn')
      expect(t.title.length).toBeGreaterThan(4)
      expect(t.body.length).toBeGreaterThan(4)
    }
  })
})

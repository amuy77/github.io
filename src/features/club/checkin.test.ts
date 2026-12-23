import { describe, expect, it } from 'vitest'
import { outcomeOfError, outcomeOfResult, outcomeOfUndo, outcomeText } from './checkin'

describe('outcomeOfResult', () => {
  it('reads a fresh stamp and a second visit on the same day apart', () => {
    expect(outcomeOfResult({ ok: true, already: false, member_no: 1001, name: 'はな', stamps: 3 })).toEqual({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 3 })
    expect(outcomeOfResult({ ok: true, already: true, member_no: 1001, name: 'はな', stamps: 3 })).toEqual({ kind: 'already', name: 'はな', memberNo: 1001, stamps: 3 })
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
    expect(outcomeOfUndo({ ok: true, removed: true, member_no: 1001, name: 'はな', stamps: 2 })).toEqual({ kind: 'undone', name: 'はな', memberNo: 1001, stamps: 2 })
    expect(outcomeOfUndo({ ok: true, removed: false, member_no: 1001, name: null, stamps: 2 })).toEqual({ kind: 'nothing', name: '', memberNo: 1001, stamps: 2 })
    expect(outcomeOfUndo({ ok: false, reason: 'no_member' })).toEqual({ kind: 'no_member' })
    expect(outcomeOfUndo(null)).toEqual({ kind: 'failed' })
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
    expect(outcomeText({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 3 })).toEqual({ tone: 'good', title: 'はな さんに、スタンプを押したよ', body: 'これで 3 個だよ。' })
    expect(outcomeText({ kind: 'already', name: '', memberNo: 1002, stamps: 4 }).title).toBe('No. 1002 の会員さんは、今日はもう押してあるよ')
  })
  it('says whose stamp was taken back, and what to do next', () => {
    expect(outcomeText({ kind: 'undone', name: 'はな', memberNo: 1001, stamps: 2 })).toEqual({ tone: 'info', title: '今日のスタンプを取り消したよ', body: 'はな さんは、いま 2 個だよ。押しなおすときは、もう一度読んでね。' })
  })
  it('says so when the card is full', () => {
    expect(outcomeText({ kind: 'stamped', name: 'はな', memberNo: 1001, stamps: 20 }).body).toBe('これで 20 個。カードがいっぱいになったよ！')
  })
  it('has words for every way it can go wrong', () => {
    for (const kind of ['expired', 'no_member', 'bad_code', 'not_card', 'not_ready', 'not_staff', 'offline', 'failed'] as const) {
      const t = outcomeText({ kind })
      expect(t.tone).toBe('warn')
      expect(t.title.length).toBeGreaterThan(4)
      expect(t.body.length).toBeGreaterThan(4)
    }
  })
})

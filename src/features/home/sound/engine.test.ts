import { describe, expect, it } from 'vitest'
import { UKE_CHORDS, voiceNotes } from './engine'

describe('sound: voice notes', () => {
  it('gives the same line the same tune every time', () => {
    expect(voiceNotes('おはよう！', 560)).toEqual(voiceNotes('おはよう！', 560))
  })
  it('makes one note per character, with a single pause for punctuation', () => {
    const n = voiceNotes('うん、いいね。', 560)
    // う ん (間) い い ね — 終わりの「。」は間にしない
    expect(n).toHaveLength(6)
    expect(n[2]).toBeNull()
    expect(n.filter((x) => x === null)).toHaveLength(1)
    expect(n[n.length - 1]).not.toBeNull()
  })
  it('never starts with a pause, and never has two pauses in a row', () => {
    const n = voiceNotes('…！？ あ、、、い', 560)
    expect(n[0]).not.toBeNull()
    for (let i = 1; i < n.length; i++) expect(n[i] === null && n[i - 1] === null).toBe(false)
  })
  it('keeps long lines short (a babble, not a reading)', () => {
    expect(voiceNotes('あ'.repeat(80), 560).length).toBeLessThanOrEqual(12)
    expect(voiceNotes('あ'.repeat(80), 560, 5)).toHaveLength(5)
  })
  it('stays within about an octave around the base pitch (lower base = lower voice)', () => {
    for (const base of [380, 560]) {
      for (const f of voiceNotes('きょうもいいてんきだね', base)) {
        expect(f).not.toBeNull()
        expect(f!).toBeGreaterThan(base * 0.7)
        expect(f!).toBeLessThan(base * 1.6)
      }
    }
    const hi = voiceNotes('あいう', 560) as number[], lo = voiceNotes('あいう', 380) as number[]
    hi.forEach((f, i) => expect(lo[i]).toBeLessThan(f))
  })
  it('is silent for an empty or symbols-only line', () => {
    expect(voiceNotes('', 560)).toEqual([])
    expect(voiceNotes('……！', 560)).toEqual([])
  })
})

describe('sound: ukulele chords', () => {
  it('has four chords of four strings, all in the ukulele range', () => {
    expect(UKE_CHORDS).toHaveLength(4)
    for (const chord of UKE_CHORDS) {
      expect(chord).toHaveLength(4)
      for (const f of chord) { expect(f).toBeGreaterThanOrEqual(261); expect(f).toBeLessThan(900) }
    }
  })
})

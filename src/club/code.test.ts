import { describe, expect, it } from 'vitest'
import { clubCode, clubQrText, clubSecondsLeft, clubStep, parseClubCode } from './code'

const hex = (s: string) => Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, '0')).join('')
// RFC 6238 付録 B の見本（SHA-256）。8 けたの下 6 けたが、うちの 6 けた。データベース側のテスト（supabase/tests/club_access.sql）と同じ値
const SEED = hex('12345678901234567890123456789012')

describe('club code', () => {
  it('matches the RFC 6238 SHA-256 examples (and so the database)', async () => {
    expect(await clubCode(SEED, clubStep(59_000))).toBe('119246')
    expect(await clubCode(SEED, clubStep(1_111_111_109_000))).toBe('084774')
    expect(await clubCode(SEED, clubStep(2_000_000_000_000))).toBe('698825')
    expect(await clubCode(SEED, clubStep(20_000_000_000_000))).toBe('737706')
  })
  it('changes every 30 seconds and says how long is left', async () => {
    expect(clubStep(29_999)).toBe(0)
    expect(clubStep(30_000)).toBe(1)
    expect(clubSecondsLeft(0)).toBe(30)
    expect(clubSecondsLeft(29_999)).toBe(1)
    expect(clubSecondsLeft(30_000)).toBe(30)
    expect(await clubCode(SEED, 1)).not.toBe(await clubCode(SEED, 2))
  })
  it('reads a scanned QR and a hand-typed code, and nothing else', () => {
    expect(parseClubCode(clubQrText(1001, '012345'))).toEqual({ memberNo: 1001, code: '012345' })
    expect(parseClubCode('1001-012345')).toEqual({ memberNo: 1001, code: '012345' })
    expect(parseClubCode(' 1001 012345 ')).toEqual({ memberNo: 1001, code: '012345' })
    expect(parseClubCode('１００１ー０１２３４５')).toEqual({ memberNo: 1001, code: '012345' })
    expect(parseClubCode('https://example.com/?a=1001-012345')).toBeNull()
    expect(parseClubCode('LARACLUB:1001:12345')).toBeNull()
    expect(parseClubCode('LARACLUB:0:123456')).toBeNull()
    expect(parseClubCode('1001012345')).toBeNull()
    expect(parseClubCode('')).toBeNull()
  })
})

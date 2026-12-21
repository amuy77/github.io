import { afterEach, describe, expect, it, vi } from 'vitest'
import { PREVIEW_NO, PREVIEW_STAMPS, previewMember, previewVisits, readPreview, shopUrl, staffHere, startPreview } from './preview'
import { jstDay, stampCard } from './stamps'

/** localStorage / sessionStorage の代わり（テストは node で動く） */
function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k) },
    setItem: (k, v) => { m.set(k, String(v)) },
  }
}
afterEach(() => vi.unstubAllGlobals())

const URL_ = 'https://abcdefgh.supabase.co'
const NOW = Date.parse('2026-12-21T12:00:00+09:00')

describe('club preview', () => {
  it('shows the sample card only on a phone where the shop app is logged in', () => {
    const local = memoryStorage()
    vi.stubGlobal('localStorage', local)
    expect(staffHere(URL_)).toBe(false)
    local.setItem('sb-abcdefgh-auth-token', JSON.stringify({ access_token: '' }))
    expect(staffHere(URL_)).toBe(false)
    local.setItem('sb-abcdefgh-auth-token', 'not json')
    expect(staffHere(URL_)).toBe(false)
    // LaRa Club の自分のログイン（別の置き場所）は、お店の人のしるしにならない
    local.setItem('lara-club-auth', JSON.stringify({ access_token: 'member' }))
    expect(staffHere(URL_)).toBe(false)
    local.setItem('sb-abcdefgh-auth-token', JSON.stringify({ access_token: 'staff' }))
    expect(staffHere(URL_)).toBe(true)
    expect(staffHere(undefined)).toBe(false)
  })

  it('reads the mark the shop app leaves for this tab, with the name of whoever is logged in', () => {
    vi.stubGlobal('sessionStorage', memoryStorage())
    expect(readPreview()).toBeNull()
    startPreview('ユーマ')
    expect(readPreview()).toEqual({ name: 'ユーマ' })
    startPreview('とても長い名前とても長い名前とても長い名前')
    expect(readPreview()!.name).toHaveLength(20)
    sessionStorage.setItem('lara.club.preview', '{"name": 3}')
    expect(readPreview()).toBeNull()
  })

  it('remembers which shop screen to go back to, and only a plain screen path', () => {
    vi.stubGlobal('sessionStorage', memoryStorage())
    startPreview('ユーマ', '/shop-menu/public')
    expect(readPreview()).toEqual({ name: 'ユーマ', back: '/shop-menu/public' })
    startPreview('ユーマ', 'https://example.com/')
    expect(readPreview()).toEqual({ name: 'ユーマ' })
    sessionStorage.setItem('lara.club.preview', '{"name": "ユーマ", "back": "//evil.example"}')
    expect(readPreview()).toEqual({ name: 'ユーマ' })
  })

  it('makes a sample member that no real member can be', () => {
    const m = previewMember('ユーマ', NOW)
    expect(m).toMatchObject({ member_no: PREVIEW_NO, display_name: 'ユーマ' })
    // 本物の会員番号は 1001 から
    expect(PREVIEW_NO).toBeLessThan(1001)
  })

  it('makes sample visits: one a day at most, newest first, not today, a full card and part of the next', () => {
    const v = previewVisits(NOW)
    expect(v).toHaveLength(PREVIEW_STAMPS)
    const days = v.map((x) => x.day)
    expect(new Set(days).size).toBe(days.length)
    expect([...days].sort().reverse()).toEqual(days)
    expect(days).not.toContain(jstDay(NOW))
    expect(days[0]).toBe('2026-12-20')
    expect(stampCard(v.length)).toEqual({ cardNo: 2, filled: 3 })
  })

  it('goes back to the shop app from the club address', () => {
    expect(shopUrl('/settings', '/github.io/club/')).toBe('/github.io/#/settings')
    expect(shopUrl('/', '/github.io/club/')).toBe('/github.io/#/')
  })
})

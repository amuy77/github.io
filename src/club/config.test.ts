import { describe, expect, it } from 'vitest'
import { talkFlag } from './config'

describe('お客さんが LaRa と話せるビルドか', () => {
  it('スイッチ（VITE_CLUB_TALK=1）が入っているときだけ。入っていなければ、端末に印があっても話せない', () => {
    expect(talkFlag({ VITE_CLUB_TALK: '1', VITE_SUPABASE_URL: 'https://x.supabase.co' }, () => null)).toBe(true)
    for (const v of [undefined, '', '0', 'true']) expect(talkFlag({ VITE_CLUB_TALK: v, VITE_SUPABASE_URL: 'https://x.supabase.co' }, () => '1'), String(v)).toBe(false)
  })
  it('画面テスト用のビルドだけは、端末の印で入れられる', () => {
    expect(talkFlag({ VITE_SUPABASE_URL: 'https://lara-smoke.supabase.co' }, () => '1')).toBe(true)
    expect(talkFlag({ VITE_SUPABASE_URL: 'https://lara-smoke.supabase.co' }, () => null)).toBe(false)
  })
})

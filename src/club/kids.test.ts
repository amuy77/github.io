// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { greetLine, setVoiceGuest, type VoiceCtx } from '@/features/home/shop3d/laraVoice'
import { forgetClubPlay, forgetKidPlay, forgetKidsExcept, playKeys, whoKey } from './finds'
import { KID_MAX, KID_NAME_MAX, kidProblemText, readWho, tidyKidName, writeWho } from './kids'

describe('スマホのない子（「いま遊んでいるのは、だれ？」）', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => setVoiceGuest(null))

  it('呼び名: 前後の空白と見えない文字をとる・12 文字まで（絵文字や漢字も 1 文字と数える）', () => {
    expect(tidyKidName('  そらちゃん　')).toBe('そらちゃん')
    expect(tidyKidName('そら\nちゃん\u0000')).toBe('そらちゃん')
    expect(tidyKidName('   ')).toBe('')
    expect(Array.from(tidyKidName('あいうえおかきくけこさしすせそ'))).toHaveLength(KID_NAME_MAX)
    expect(tidyKidName('🐱'.repeat(20))).toBe('🐱'.repeat(KID_NAME_MAX))
    // 切ったあとに空白で終わらない（データベースは、前後の空白を受け取らない）
    expect(tidyKidName('あいうえおかきくけこさ すせそ')).toBe('あいうえおかきくけこさ')
  })

  it('だれが遊んでいるかは、会員ごとに、このスマホに覚える。えらび直すと知らせが出る', () => {
    let told = 0
    const on = () => { told++ }
    window.addEventListener('lara-who', on)
    try {
      expect(readWho(1001)).toBeNull()
      writeWho(1001, 'kid-a')
      expect(readWho(1001)).toBe('kid-a')
      expect(readWho(1002)).toBeNull()
      writeWho(1001, null)
      expect(readWho(1001)).toBeNull()
      expect(localStorage.getItem(whoKey(1001))).toBeNull()
      expect(told).toBe(2)
    } finally { window.removeEventListener('lara-who', on) }
  })

  it('消した子・もういない子の分は、このスマホに残さない。退会すると、選んだ子のことも残らない', () => {
    const put = (owner: Parameters<typeof playKeys>[0]) => { for (const k of [playKeys(owner).menu, playKeys(owner).mark]) localStorage.setItem(k, '{}') }
    put('ka'); put('kb'); put('kc'); put(1001); put('f9')
    forgetKidPlay('a')
    expect(localStorage.getItem(playKeys('ka').menu)).toBeNull()
    expect(localStorage.getItem(playKeys('kb').menu)).toBe('{}')
    // いま家族のカードにいるのは b だけ
    forgetKidsExcept(['b'])
    expect(Object.keys(localStorage).filter((k) => /:k/.test(k)).sort()).toEqual([playKeys('kb').menu, playKeys('kb').mark].sort())
    // 会員や家族のお店の分には、さわらない
    expect(localStorage.getItem(playKeys(1001).menu)).toBe('{}')
    expect(localStorage.getItem(playKeys('f9').menu)).toBe('{}')
    writeWho(1001, 'b')
    forgetClubPlay(1001)
    expect(Object.keys(localStorage)).toEqual([])
  })

  it('LaRa は、子どもを、おうちの人が入れた呼び名のまま呼ぶ（「さん」を足さない）。会員は今まで通り', () => {
    const c = { life: 'day', activity: 'window', inbox: 0, answers: 0, recipes: 0, clips: 0, streak: 0, menuToday: false, stamps: { total: 3, left: 7, today: true } } as unknown as VoiceCtx
    const said = (n: number) => Array.from({ length: n }, () => greetLine(c, 'normal').join('')).join('\n')
    setVoiceGuest(' そら ', true)
    const kid = said(200)
    expect(kid).toContain('そら')
    expect(kid).not.toContain('そらさん')
    setVoiceGuest('はな')
    expect(said(200)).toContain('はなさん')
    // 名前が空っぽなら、子どもでも「お客さん」
    setVoiceGuest('  ', true)
    expect(said(200)).toContain('お客さん')
  })

  it('うまくいかないときは、LaRa の言葉でわけを言う', () => {
    expect(kidProblemText('full')).toBe(`ひとりが入れられるのは、${KID_MAX} 人までだよ。`)
    for (const p of ['offline', 'gone', 'failed'] as const) expect(kidProblemText(p)).toMatch(/[。！]$/)
  })
})

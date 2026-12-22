import { describe, expect, it } from 'vitest'
import { asksMemory, parseRemember } from './remember'

describe('「覚えて」と言われたとき', () => {
  it('うしろに付けても、前に付けても、中身だけをおぼえる', () => {
    for (const q of ['日向夏は山田農園から仕入れるって覚えて', '日向夏は山田農園から仕入れる、覚えといてね', '日向夏は山田農園から仕入れるっておぼえておいて！', '覚えて：日向夏は山田農園から仕入れる', '覚えておいてね、日向夏は山田農園から仕入れる', 'LaRa、覚えて 日向夏は山田農園から仕入れる'])
      expect(parseRemember(q), q).toEqual({ kind: 'shop', text: '日向夏は山田農園から仕入れる' })
  })
  it('好みや誕生日は、ふたりのこと。ないしょの話は、ふたりとも見えるのでおぼえない', () => {
    for (const q of ['深煎りのコーヒーが好きって覚えて', '覚えて：5/3 は彩加の誕生日']) expect(parseRemember(q)).toMatchObject({ kind: 'person' })
    for (const q of ['5/3 はサプライズでケーキを焼くって覚えて', '覚えて：これは彩加にはないしょの話']) expect(parseRemember(q), q).toBe('private')
    expect(parseRemember('プレゼント用の箱は 3 種類って覚えて')).toMatchObject({ kind: 'shop' })
  })
  it('何のことか分からなければ聞き返す。パスワードや番号はおぼえない', () => {
    for (const q of ['覚えて', 'これ覚えて', 'それをおぼえといて']) expect(parseRemember(q), q).toBe('ask')
    for (const q of ['金庫の暗証番号は 1234 って覚えて', '覚えて：090-1234-5678']) expect(parseRemember(q), q).toBe('secret')
  })
  it('「覚えてる？」や、ふつうの話は、おぼえる合図ではない', () => {
    for (const q of ['なに覚えてる？', 'この前の話覚えてる？', 'BLT ある？', '覚えることが多いなあ', 'おはよう']) expect(parseRemember(q), q).toBeNull()
    expect(asksMemory('なに覚えてる？')).toBe(true)
    expect(asksMemory('おぼえたこと教えて')).toBe(true)
    // 長い聞き方は、相談として考える
    expect(asksMemory('この前話した日向夏のタルトの味のこと覚えてる？')).toBe(false)
    expect(asksMemory('BLT ある？')).toBe(false)
  })
})
